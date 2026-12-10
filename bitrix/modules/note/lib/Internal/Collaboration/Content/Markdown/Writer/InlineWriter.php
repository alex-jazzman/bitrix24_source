<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content\Markdown\Writer;

use Bitrix\Note\Internal\Collaboration\Content\CanonicalJson;
use Bitrix\Note\Internal\Collaboration\Content\DocumentSchema;
use Bitrix\Note\Internal\Collaboration\Content\Markdown\AmbiguousText;
use Bitrix\Note\Internal\Collaboration\Content\Markdown\Escaper;
use Bitrix\Note\Internal\Collaboration\Content\Markdown\LossReason;
use Bitrix\Note\Internal\Collaboration\Content\Markdown\LossyAttributes;
use Bitrix\Note\Internal\Collaboration\Content\Markdown\MarkSyntax;

/**
 * The content of a paragraph, a heading or a table cell: text with marks and inline nodes. Writes the text,
 * hands the marks to {@see MarkRun} and reports the losses that show in the run.
 */
final class InlineWriter
{
	/** the run is part of a table cell that holds several blocks: its text is not checked for ambiguity */
	public const CONTEXT_PLAIN = 'plain';

	/** @var array<string, int> */
	private readonly array $codeTypes;

	public function __construct(
		private readonly DocumentSchema $schema,
		private readonly LossLog $losses,
		private readonly LeafWriter $leaves,
	)
	{
		$this->codeTypes = array_flip($schema->getCodeTypes());
	}

	/**
	 * @param list<array<string, mixed>> $children nodes of the run
	 * @param string $context one of `AmbiguousText::CONTEXT_*` (what the run is the content of) or `CONTEXT_PLAIN`
	 */
	public function run(array $children, string $context): string
	{
		$children = array_values($children);
		$count = count($children);
		$run = new MarkRun();

		$keys = $count > 0 ? self::keysOf($children[0]) : [];
		for ($i = 0; $i < $count; $i++)
		{
			$node = $children[$i];
			$marks = $node['marks'] ?? [];
			$nextKeys = $i + 1 < $count ? self::keysOf($children[$i + 1]) : [];
			$nextKeySet = array_fill_keys($nextKeys, true);
			$nextTypeSet = [];
			if ($i + 1 < $count)
			{
				foreach ($children[$i + 1]['marks'] ?? [] as $mark)
				{
					$nextTypeSet[$mark['type']] = true;
				}
			}

			$isText = $node['type'] === 'text';
			$this->auditMarks($marks);

			if ($isText)
			{
				$text = $this->writeText($node, $marks, $i, $children, $context);
				$run->text($marks, $keys, $text, $nextKeySet, $nextTypeSet);
			}
			else
			{
				$this->leaves->audit($node);
				$this->auditBreak($node, $context);
				$atomTypes = [];
				foreach ($marks as $mark)
				{
					$atomTypes[$mark['type']] = true;
				}
				$run->atom($this->leaves->inline($node), $atomTypes, $node['type'] === 'hardBreak');
			}

			$keys = $nextKeys;
		}

		if ($context === AmbiguousText::CONTEXT_HEADING && $count > 0)
		{
			$this->auditHeadingClosing($children[$count - 1]);
		}

		return $run->result();
	}

	/**
	 * Text of a code block: the text nodes as they are, no escaping and no marks.
	 *
	 * @param list<array<string, mixed>> $children
	 */
	public function codeText(array $children): string
	{
		$text = '';
		foreach ($children as $child)
		{
			if ($child['type'] === 'text')
			{
				$text .= $child['text'] ?? '';
			}
			else
			{
				$this->leaves->audit($child);
				$text .= $this->leaves->inline($child);
			}
		}

		return $text;
	}

	/**
	 * @param array<string, mixed> $node
	 * @param list<array<string, mixed>> $marks
	 * @param list<array<string, mixed>> $siblings
	 */
	private function writeText(array $node, array $marks, int $index, array $siblings, string $context): string
	{
		$raw = (string)($node['text'] ?? '');

		$isCode = false;
		$inLink = false;
		foreach ($marks as $mark)
		{
			$isCode = $isCode || isset($this->codeTypes[$mark['type']]);
			$inLink = $inLink || $mark['type'] === 'link';
		}
		$checked = $context !== self::CONTEXT_PLAIN;
		if ($isCode)
		{
			if ($checked && str_contains($raw, '`'))
			{
				$this->losses->add(LossReason::of(LossReason::AMBIGUOUS_TEXT, AmbiguousText::CODE_SPAN));
			}

			return $raw;
		}

		$escaped = Escaper::escapeText($raw);
		if (!$checked)
		{
			return $escaped;
		}

		$startsLine = $index === 0
			? !self::hasOpeningDelimiter($marks)
			: $siblings[$index - 1]['type'] === 'hardBreak';
		foreach (AmbiguousText::inspect($escaped, $context, $startsLine, $inLink) as $kind)
		{
			$this->losses->add(LossReason::of(LossReason::AMBIGUOUS_TEXT, $kind));
		}

		return $escaped;
	}

	/**
	 * @param list<array<string, mixed>> $marks
	 */
	private function auditMarks(array $marks): void
	{
		foreach ($marks as $mark)
		{
			$type = $mark['type'];
			if (!$this->schema->isCoreMark($type))
			{
				$this->losses->add(LossReason::of(LossReason::MARK_OUTSIDE_CORE, $type));
			}
			$attrs = $mark['attrs'] ?? null;
			if (is_array($attrs))
			{
				$this->losses->addAll(LossyAttributes::reasons($this->schema, $type, $attrs, true));
			}
			if ($type === 'textStyle' && !MarkSyntax::isSafeColor($attrs['color'] ?? null))
			{
				$this->losses->add(LossReason::UNSAFE_COLOR);
			}
		}
	}

	/**
	 * A line break splits a heading and a table cell in two.
	 *
	 * @param array<string, mixed> $node
	 */
	private function auditBreak(array $node, string $context): void
	{
		if ($node['type'] !== 'hardBreak')
		{
			return;
		}
		if ($context === AmbiguousText::CONTEXT_HEADING)
		{
			$this->losses->add(LossReason::of(LossReason::AMBIGUOUS_TEXT, AmbiguousText::HEADING_BREAK));
		}
		elseif ($context === AmbiguousText::CONTEXT_CELL)
		{
			$this->losses->add(LossReason::of(LossReason::AMBIGUOUS_TEXT, AmbiguousText::TABLE_CELL_BREAK));
		}
	}

	/**
	 * A heading loses a closing run of `#` at the end of its line: only a last text without a delimiter in front
	 * of it can end in one.
	 *
	 * @param array<string, mixed> $last
	 */
	private function auditHeadingClosing(array $last): void
	{
		if ($last['type'] !== 'text' || self::hasOpeningDelimiter($last['marks'] ?? []))
		{
			return;
		}
		if (AmbiguousText::hasHeadingClosing(Escaper::escapeText((string)($last['text'] ?? ''))))
		{
			$this->losses->add(LossReason::of(LossReason::AMBIGUOUS_TEXT, AmbiguousText::HEADING_CLOSING));
		}
	}

	/**
	 * @param list<array<string, mixed>> $marks
	 */
	private static function hasOpeningDelimiter(array $marks): bool
	{
		foreach ($marks as $mark)
		{
			if (MarkSyntax::opening($mark['type'], $mark['attrs'] ?? []) !== '')
			{
				return true;
			}
		}

		return false;
	}

	/**
	 * Identity of every mark of the node: marks are equal when the type and all attributes are.
	 *
	 * @param array<string, mixed> $node
	 * @return list<string>
	 */
	private static function keysOf(array $node): array
	{
		$keys = [];
		foreach ($node['marks'] ?? [] as $mark)
		{
			$attrs = $mark['attrs'] ?? null;
			$keys[] = $attrs === null || $attrs === []
				? $mark['type']
				: $mark['type'] . "\0" . serialize(CanonicalJson::normalize($attrs));
		}

		return $keys;
	}
}
