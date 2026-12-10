<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content\Markdown\Writer;

use Bitrix\Note\Internal\Collaboration\Content\DocumentSchema;
use Bitrix\Note\Internal\Collaboration\Content\Markdown\AmbiguousText;
use Bitrix\Note\Internal\Collaboration\Content\Markdown\Escaper;
use Bitrix\Note\Internal\Collaboration\Content\Markdown\JsCompat;
use Bitrix\Note\Internal\Collaboration\Content\Markdown\LossReason;
use Bitrix\Note\Internal\Collaboration\Content\Markdown\Parser\ParseContext;
use Bitrix\Note\Internal\Collaboration\Content\Markdown\RenderTooLargeException;

/**
 * Markdown of the block nodes of a document: paragraphs, headings, quotes, callouts, lists, code, tables and the
 * leaves. A top-level block is written with {@see writeBlock()} between {@see beginBlock()} and {@see endBlock()};
 * the reasons the block is not lossless are collected on the way.
 *
 * A container writes its children first and then repeats its prefix on each of their lines, so the texts it holds
 * meanwhile and the text it builds are measured with the texts held above it ({@see RenderBudget}). Every level of
 * nesting copies the lines below it once more, so the bytes the containers write in all are limited too: as many as
 * the longest text written at the deepest nesting the parser reads back.
 */
final class NodeWriter
{
	private const MAX_HEADING_LEVEL = 64;
	private const QUOTE_PIECE_BYTES = 65536;
	// a quoted line that is blank in the sense of Whitespace::isBlank(), which is written as a bare `>`
	private const BLANK_QUOTED_LINE = '/(*LF)^> (?:[ \t\x0B\x0C\r]|\xC2\xA0|\xE1\x9A\x80'
		. '|\xE2\x80[\x80-\x8A\xA8\xA9\xAF]|\xE2\x81\x9F|\xE3\x80\x80|\xEF\xBB\xBF)*+$/m';
	// the bytes a line blank in that sense may begin with
	private const BLANK_LINE_STARTS = [' ', "\t", "\x0B", "\x0C", "\r", "\xC2", "\xE1", "\xE2", "\xE3", "\xEF"];

	private readonly LossLog $losses;
	private readonly LeafWriter $leaves;
	private readonly InlineWriter $inline;
	private readonly TableWriter $tables;

	/** how many table cells the node being written is inside of */
	private int $cellDepth = 0;
	/** bytes the containers have written since the writer was made */
	private int $copied = 0;

	public function __construct(
		private readonly DocumentSchema $schema,
		private readonly RenderBudget $budget,
	)
	{
		$this->losses = new LossLog();
		$this->leaves = new LeafWriter($schema, $this->losses);
		$this->inline = new InlineWriter($schema, $this->losses, $this->leaves);
		$this->tables = new TableWriter($schema, $this->losses, $budget);
	}

	public function beginBlock(): void
	{
		$this->losses->begin();
		$this->cellDepth = 0;
	}

	/**
	 * @return list<string> reasons the block written since {@see beginBlock()} is not lossless
	 */
	public function endBlock(): array
	{
		return $this->losses->end();
	}

	/**
	 * @param array<string, mixed> $node
	 * @param bool $afterEmptyParagraph the sibling in front of the node is a paragraph without content
	 * @throws RenderTooLargeException
	 */
	public function writeBlock(array $node, bool $afterEmptyParagraph): string
	{
		$type = (string)$node['type'];
		if ($type === 'text')
		{
			return Escaper::escapeText((string)($node['text'] ?? ''));
		}

		$this->leaves->audit($node);

		return match ($type)
		{
			'paragraph' => $this->paragraph($node, $afterEmptyParagraph),
			'heading' => $this->heading($node),
			'blockquote' => $this->copied($this->quote($node)),
			'callout' => $this->copied($this->callout($node)),
			'bulletList', 'orderedList', 'taskList' => $this->copied($this->list($node)),
			'codeBlock' => $this->codeBlock($node),
			'table' => $this->copied($this->tables->write($node, $this->cellText(...))),
			'tableRow', 'tableCell', 'tableHeader' => $this->withoutRule($type),
			default => $this->leaves->block($node) ?? $this->leaves->inline($node),
		};
	}

	/**
	 * @param array<string, mixed> $node
	 */
	private function paragraph(array $node, bool $afterEmptyParagraph): string
	{
		$content = $node['content'] ?? [];
		if ($content === [])
		{
			return $afterEmptyParagraph ? '&nbsp;' : '';
		}

		return $this->inline->run($content, $this->paragraphContext());
	}

	/**
	 * @param array<string, mixed> $node
	 */
	private function heading(array $node): string
	{
		$content = $node['content'] ?? [];
		if ($content === [])
		{
			return '';
		}

		$level = self::headingLevel($node['attrs']['level'] ?? null);

		return str_repeat('#', $level) . ' ' . $this->inline->run($content, AmbiguousText::CONTEXT_HEADING);
	}

	/**
	 * @param array<string, mixed> $node
	 */
	private function quote(array $node): string
	{
		$texts = $this->childTexts($node);
		$this->budget->release($texts);
		$quoted = '';
		foreach ($texts as $index => $text)
		{
			$quoted .= $index > 0 ? "\n>\n" : '';
			// a piece of whole lines at a time: an array of the lines of a text of many short lines would take many
			// times its size
			for ($at = 0; ; $at = $end + 1)
			{
				$end = strpos($text, "\n", min(strlen($text), $at + self::QUOTE_PIECE_BYTES));
				$piece = $end === false ? substr($text, $at) : substr($text, $at, $end - $at);
				$prefixed = '> ' . str_replace("\n", "\n> ", $piece);
				$quoted .= self::mayHaveBlankLine($piece)
					? preg_replace(self::BLANK_QUOTED_LINE, '>', $prefixed) ?? $prefixed
					: $prefixed
				;
				$this->budget->check(strlen($quoted));
				if ($end === false)
				{
					break;
				}
				$quoted .= "\n";
			}
		}

		return $quoted;
	}

	/**
	 * Whether some line of the text may be blank, by the first byte of every line alone: a look at every line with
	 * a regex costs more than the rest of the quote, and the lines of nested containers begin with their markers.
	 */
	private static function mayHaveBlankLine(string $text): bool
	{
		if ($text === '' || $text[0] === "\n" || str_ends_with($text, "\n") || str_contains($text, "\n\n"))
		{
			return true;
		}
		foreach (self::BLANK_LINE_STARTS as $byte)
		{
			if ($text[0] === $byte || str_contains($text, "\n" . $byte))
			{
				return true;
			}
		}

		return false;
	}

	/**
	 * @param array<string, mixed> $node
	 */
	private function callout(array $node): string
	{
		$type = $node['attrs']['type'] ?? null;
		$texts = $this->childTexts($node);
		$this->budget->release($texts);

		$text = ':::' . (JsCompat::isTruthy($type) ? JsCompat::toString($type) : 'info')
			. "\n" . implode("\n\n", $texts) . "\n:::";
		$this->budget->check(strlen($text));

		return $text;
	}

	/**
	 * @param array<string, mixed> $list
	 */
	private function list(array $list): string
	{
		$texts = $this->itemTexts($list);
		$this->budget->release($texts);
		$text = implode("\n", $texts);
		$this->budget->check(strlen($text));

		return $text;
	}

	/**
	 * @param array<string, mixed> $list
	 * @param bool $bare write every item on its own, without the numbering of the list it belongs to
	 * @return list<string> held texts, released by the caller when it joins them
	 */
	private function itemTexts(array $list, bool $bare = false): array
	{
		$texts = [];
		foreach (array_values($list['content'] ?? []) as $index => $item)
		{
			$itemType = (string)$item['type'];
			if ($itemType !== 'listItem' && $itemType !== 'taskItem')
			{
				$texts[] = $text = $this->writeBlock($item, false);
			}
			else
			{
				$this->leaves->audit($item);
				$texts[] = $text = $this->listItem($item, $this->marker($list, $item, $index, $bare));
			}
			$this->budget->hold(strlen($text));
		}

		return $texts;
	}

	/**
	 * @param array<string, mixed> $list
	 * @param array<string, mixed> $item
	 */
	private function marker(array $list, array $item, int $index, bool $bare): string
	{
		$kind = $bare ? ($item['type'] === 'taskItem' ? 'taskList' : 'bulletList') : $list['type'];

		return match ($kind)
		{
			'orderedList' => OrderedMarker::label(
				$list['attrs']['start'] ?? null,
				$index,
				$list['attrs']['type'] ?? null,
			),
			'taskList' => JsCompat::isTruthy($item['attrs']['checked'] ?? null) ? '- [x] ' : '- [ ] ',
			default => '- ',
		};
	}

	/**
	 * The first child shares the line with the marker, the others hang under it with a two space indent whatever
	 * the width of the marker is; a paragraph is parted from what is above it by an empty line, other blocks are not.
	 *
	 * @param array<string, mixed> $item
	 */
	private function listItem(array $item, string $marker): string
	{
		$children = array_values($item['content'] ?? []);
		if ($children === [])
		{
			return '';
		}

		$texts = $this->childTexts($item);
		$this->budget->release($texts);
		$text = $marker . $texts[0];
		for ($i = 1, $count = count($texts); $i < $count; $i++)
		{
			$text .= ($children[$i]['type'] === 'paragraph' ? "\n\n" : "\n")
				. '  ' . str_replace("\n", "\n  ", $texts[$i]);
			$this->budget->check(strlen($text));
		}

		return $this->copied($text);
	}

	private function copied(string $text): string
	{
		$this->copied += strlen($text);
		RenderTooLargeException::check($this->copied, $this->budget->maxBytes * ParseContext::MAX_CONTAINER_DEPTH);

		return $text;
	}

	/**
	 * @param array<string, mixed> $node
	 */
	private function codeBlock(array $node): string
	{
		$language = $node['attrs']['language'] ?? null;
		$code = $this->inline->codeText($node['content'] ?? []);
		if (AmbiguousText::closesFence($code))
		{
			$this->losses->add(LossReason::of(LossReason::AMBIGUOUS_TEXT, AmbiguousText::CODE_FENCE));
		}

		return '```' . (JsCompat::isTruthy($language) ? JsCompat::toString($language) : '') . "\n" . $code . "\n```";
	}

	private function withoutRule(string $type): string
	{
		$this->losses->add(LossReason::of(LossReason::NODE_WITHOUT_RULE, $type));

		return '';
	}

	/**
	 * Texts of the children of a container, each written knowing whether the child above is an empty paragraph.
	 *
	 * @param array<string, mixed> $node
	 * @return list<string> held texts, released by the caller when it joins them
	 */
	private function childTexts(array $node): array
	{
		$texts = [];
		$afterEmpty = false;
		foreach ($node['content'] ?? [] as $child)
		{
			$texts[] = $text = $this->writeBlock($child, $afterEmpty);
			$this->budget->hold(strlen($text));
			$afterEmpty = $child['type'] === 'paragraph' && ($child['content'] ?? []) === [];
		}

		return $texts;
	}

	/**
	 * A cell on one line. One block is written as it is. Several blocks are written as the bare content of each,
	 * glued without prefixes and markers, and parted by a line break; the grid has no room for more.
	 *
	 * @param array<string, mixed> $cell
	 */
	private function cellText(array $cell): string
	{
		$blocks = array_values($cell['content'] ?? []);
		$first = $blocks[0] ?? null;
		if (
			count($blocks) > 1
			|| ($first !== null && $first['type'] !== 'paragraph' && !$this->isLeaf((string)$first['type']))
		)
		{
			$this->losses->add(LossReason::TABLE_CELL_BLOCKS);
		}

		$this->cellDepth++;
		$pieces = [];
		foreach ($blocks as $block)
		{
			$pieces[] = $piece = count($blocks) === 1 ? $this->writeBlock($block, false) : $this->bareContent($block);
			$this->budget->hold(strlen($piece));
		}
		$this->cellDepth--;
		$this->budget->release($pieces);

		return self::oneLine(implode("\n", array_map(Escaper::escapeTableCellPlainPipes(...), $pieces)));
	}

	/**
	 * @param array<string, mixed> $block
	 */
	private function bareContent(array $block): string
	{
		$type = (string)$block['type'];
		$children = $block['content'] ?? [];
		if ($children === [])
		{
			return $this->writeBlock($block, false);
		}

		$this->leaves->audit($block);
		if ($type === 'paragraph' || $type === 'heading')
		{
			return $this->inline->run($children, InlineWriter::CONTEXT_PLAIN);
		}
		if ($type === 'codeBlock')
		{
			return $this->inline->codeText($children);
		}

		$texts = in_array($type, ['bulletList', 'orderedList', 'taskList'], true)
			? $this->itemTexts($block, true)
			: $this->childTexts($block)
		;
		$this->budget->release($texts);

		return implode('', $texts);
	}

	/**
	 * Line breaks of the text become `<br>` together with the spaces around them, every other run of whitespace
	 * becomes one space, and the edges are cut.
	 */
	private static function oneLine(string $text): string
	{
		if (str_contains($text, "\n"))
		{
			$parts = explode("\n", $text);
			$last = count($parts) - 1;
			foreach ($parts as $i => $part)
			{
				if ($i < $last)
				{
					$part = self::trimBeforeBreak($part);
				}
				$parts[$i] = $i > 0 ? ltrim($part, " \t") : $part;
			}
			$text = implode('<br>', $parts);
		}

		$collapsed = preg_replace('/[' . JsCompat::WS . ']+/u', ' ', $text);

		return trim($collapsed ?? $text, ' ');
	}

	private static function trimBeforeBreak(string $part): string
	{
		if (str_ends_with($part, "\r"))
		{
			$part = substr($part, 0, -1);
		}

		return rtrim($part, " \t");
	}

	private function isLeaf(string $type): bool
	{
		return $this->schema->getNodeSpec($type)?->isLeaf() ?? false;
	}

	private function paragraphContext(): string
	{
		return $this->cellDepth > 0 ? AmbiguousText::CONTEXT_CELL : AmbiguousText::CONTEXT_BLOCK;
	}

	/**
	 * `parseInt(level, 10)` the way the editor reads a level: a falsy value is level 1, a value without leading
	 * digits is NaN and writes no `#` at all.
	 */
	private static function headingLevel(mixed $value): int
	{
		if (!JsCompat::isTruthy($value))
		{
			return 1;
		}

		$text = JsCompat::toString($value);
		$text = substr($text, Whitespace::leading($text));
		if (preg_match('/^([+-]?)([0-9]+)/', $text, $m) !== 1 || $m[1] === '-')
		{
			return 0;
		}

		return min((int)$m[2], self::MAX_HEADING_LEVEL);
	}
}
