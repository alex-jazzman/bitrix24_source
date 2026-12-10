<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content\Markdown\Parser;

use Bitrix\Note\Internal\Collaboration\Content\Markdown\JsCompat;

/**
 * Cuts the lines of a markdown text into blocks. A container (a quote, a list item, a callout) takes its own
 * lines, strips what marks them and is read the same way again. The text of paragraphs and headings is left in
 * the `_inline` key of the node: the link definitions can come after the text that uses them.
 */
final class BlockParser
{
	private const DOC = 0;
	private const QUOTE = 1;
	private const CALLOUT = 2;
	private const ITEM = 3;
	private const TASK = 4;

	private const TASK_NONE = 0;
	private const TASK_FULL = 1;
	private const TASK_BARE = 2;

	private const ROLE_PLAIN = 0;
	private const ROLE_TASK = 1;
	private const ROLE_STRIP = 2;
	private const ROLE_TASK_REST = 3;

	private const PLAIN = 0;
	private const RICH = 1;
	private const INDENTED = 2;

	// what the line in front of a line of a quote was
	private const LINE_QUOTED = 0;
	private const LINE_LAZY = 1;
	private const LINE_GLUE = 2;
	private const LINE_CUT = 3;

	// what becomes of a line of a quote
	private const ROUTE_PLAIN = 0;
	private const ROUTE_GLUE = 1;
	private const ROUTE_RAW = 2;
	private const ROUTE_NEW = 3;
	private const ROUTE_MERGE = 4;

	// how a line in front of a setext underline splits the text of the heading
	private const BREAK_NONE = 0;
	private const BREAK_HARD = 1;
	private const BREAK_HASH = 2;
	private const BREAK_PIPE = 3;
	private const BREAK_TAG = 4;
	private const BREAK_INDENT = 5;
	private const BREAK_NUMBER = 6;
	private const BREAK_FENCE = 7;

	// how many lines are looked through for the link definitions a block starts with
	private const DEFINITION_LINES = 64;

	private readonly TableReader $tables;
	private bool $lastItem = false;

	public function __construct(private readonly ParseContext $context)
	{
		$this->tables = new TableReader($context);
	}

	/**
	 * @param list<string> $lines
	 * @return list<array{nodes: list<array<string, mixed>>, source: string}>
	 */
	public function parse(array $lines): array
	{
		$blocks = $this->blocks($lines, self::DOC, 0);
		$units = [];
		foreach ($this->arrange($lines, $blocks, self::DOC) as $entry)
		{
			if ($entry['nodes'] === [])
			{
				continue;
			}

			$source = '';
			if ($entry['first'] >= 0)
			{
				$length = $entry['last'] - $entry['first'] + 1;
				$source = JsCompat::trim(
					$length === 1
						? $lines[$entry['first']]
						: implode("\n", array_slice($lines, $entry['first'], $length)),
				);
			}
			$units[] = ['nodes' => $entry['nodes'], 'source' => $source];
			$this->context->budget?->assertBlocks(count($units));
		}

		return $units;
	}

	/**
	 * @param list<string> $lines
	 * @param array<int, true> $lazy
	 * @param array<int, true> $bare
	 * @param array<int, true> $glue
	 * @return list<array{nodes: list<array<string, mixed>>, first: int, last: int, kind: int}>
	 */
	private function blocks(
		array $lines,
		int $mode,
		int $depth,
		array $lazy = [],
		array $bare = [],
		array $glue = [],
		bool $continues = false,
	): array
	{
		$count = count($lines);
		$set = new LineSet($lines, $lazy, $bare, $glue, $continues);
		$blocks = [];
		$index = 0;
		while ($index < $count)
		{
			$line = $lines[$index];
			if ($line === '' || LineTools::isBlank($line))
			{
				$index++;

				continue;
			}

			$this->context->step();
			$index = $this->block($set, $index, $mode, $depth, $blocks);
		}

		return $blocks;
	}

	/**
	 * Puts the empty paragraphs the blank lines stand for between the blocks.
	 *
	 * @param list<string> $lines
	 * @param list<array{nodes: list<array<string, mixed>>, first: int, last: int, kind: int}> $blocks
	 * @return list<array{nodes: list<array<string, mixed>>, first: int, last: int}>
	 */
	private function arrange(array $lines, array $blocks, int $mode): array
	{
		$spaced = $mode !== self::TASK;
		$entries = [];
		if ($blocks === [])
		{
			if ($mode === self::DOC)
			{
				$amount = max(1, EmptyParagraphs::atStart($lines, count($lines) - 1));
				self::addEmpty($entries, $amount);
			}
			elseif ($mode === self::CALLOUT)
			{
				$amount = max(1, EmptyParagraphs::atStart($lines, count($lines) - 1));
				self::addEmpty($entries, $amount);
			}
			elseif ($mode === self::QUOTE && count($lines) >= 3)
			{
				// one or two empty lines are not a quote yet, more of them are its empty paragraphs
				self::addEmpty($entries, intdiv(count($lines) - 1, 2));
			}

			return $entries;
		}

		if ($spaced && $mode !== self::ITEM && !self::isTaskBlock($blocks[0]))
		{
			self::addEmpty($entries, EmptyParagraphs::atStart($lines, $blocks[0]['first']));
		}

		$previous = null;
		foreach ($blocks as $block)
		{
			$task = self::isTaskBlock($block);
			if ($spaced && $previous !== null && !($task && !self::keepsBreaks($previous)))
			{
				$amount = EmptyParagraphs::between(
					$lines,
					$previous['last'] + 1,
					$block['first'] - 1,
					self::groupOf($previous),
					$task && self::groupOf($previous) === EmptyParagraphs::HEADED,
					self::isTable($previous),
				);
				if ($mode !== self::ITEM && self::isTable($previous) && self::isTable($block))
				{
					$amount = max(0, $amount - 1);
				}
				self::addEmpty($entries, $amount);
			}
			$entries[] = $block;
			$previous = $block;
		}

		if ($spaced)
		{
			$amount = EmptyParagraphs::atEnd(
				$lines,
				$previous['last'],
				self::groupOf($previous),
				self::isTable($previous),
			);
			if ($mode === self::DOC && self::onlyDefinitions($blocks))
			{
				// the link definitions give no nodes, and a text has one paragraph at least
				$amount = max(1, $amount);
			}
			self::addEmpty($entries, $amount);
		}

		return $entries;
	}

	/**
	 * A block of tasks takes the blank lines in front of it: no empty paragraphs stand there.
	 *
	 * @param array<string, mixed> $block
	 */
	private static function isTaskBlock(array $block): bool
	{
		return ($block['nodes'][0]['type'] ?? '') === 'taskList' && $block['kind'] === self::RICH;
	}

	/**
	 * Which group of {@see EmptyParagraphs} a block is in: it tells how many line breaks after the block it takes.
	 *
	 * @param array<string, mixed> $block
	 */
	private static function groupOf(array $block): int
	{
		if ($block['kind'] === self::RICH)
		{
			return EmptyParagraphs::RICH;
		}
		$nodes = $block['nodes'];
		$type = $nodes === [] ? null : $nodes[count($nodes) - 1]['type'];

		return $type === null || $type === 'heading' || $type === 'table'
			? EmptyParagraphs::HEADED
			: EmptyParagraphs::PLAIN;
	}

	/**
	 * @param array<string, mixed> $block
	 */
	private static function isTable(array $block): bool
	{
		$nodes = $block['nodes'];

		return $nodes !== [] && $nodes[count($nodes) - 1]['type'] === 'table';
	}

	/**
	 * @param list<array<string, mixed>> $blocks
	 */
	private static function onlyDefinitions(array $blocks): bool
	{
		foreach ($blocks as $block)
		{
			if ($block['nodes'] !== [])
			{
				return false;
			}
		}

		return true;
	}

	/**
	 * A heading, a table, a link definition and indented code keep the empty paragraphs in front of a block of tasks.
	 *
	 * @param array<string, mixed> $block
	 */
	private static function keepsBreaks(array $block): bool
	{
		$type = $block['nodes'][0]['type'] ?? null;

		return $type === null || $type === 'heading' || $type === 'table' || $block['kind'] === self::INDENTED;
	}

	/**
	 * @param list<array{nodes: list<array<string, mixed>>, first: int, last: int}> $entries
	 */
	private static function addEmpty(array &$entries, int $amount): void
	{
		for ($i = 0; $i < $amount; $i++)
		{
			$entries[] = ['nodes' => [['type' => 'paragraph']], 'first' => -1, 'last' => -1];
		}
	}

	/**
	 * @param list<string> $lines
	 * @param list<array{nodes: list<array<string, mixed>>, first: int, last: int, kind: int}> $blocks
	 * @return list<array<string, mixed>>
	 */
	private function nodesOf(array $lines, array $blocks, int $mode): array
	{
		$nodes = [];
		foreach ($this->arrange($lines, $blocks, $mode) as $entry)
		{
			foreach ($entry['nodes'] as $node)
			{
				$nodes[] = $node;
			}
		}

		return $nodes;
	}

	/**
	 * @param list<array<string, mixed>> $nodes
	 * @param array<int, array<string, mixed>> $blocks
	 */
	private static function emit(array &$blocks, array $nodes, int $first, int $last, int $kind = self::PLAIN): void
	{
		$blocks[] = ['nodes' => $nodes, 'first' => $first, 'last' => $last, 'kind' => $kind];
	}

	/**
	 * Reads the block that starts at the line and returns the index of the line after it.
	 *
	 * @param array<int, array<string, mixed>> $blocks
	 */
	private function block(LineSet $set, int $index, int $mode, int $depth, array &$blocks): int
	{
		$lines = $set->lines;
		$count = $set->count;
		$line = $lines[$index];
		$bytes = 0;
		$indent = LineTools::indent($line, $bytes);
		$char = $line[$bytes];

		if ($char === ':' && LineTools::calloutType($line) !== null)
		{
			$next = $this->callout($set, $index, $bytes, $mode, $depth, $blocks);
			if ($next !== null)
			{
				return $next;
			}
		}

		if (($char === '-' || $char === '*' || $char === '+') && self::taskRest($line) !== null)
		{
			$next = $this->taskBlock($set, $index, $depth, $blocks);
			if ($next !== null)
			{
				return $next;
			}
		}

		if (
			$index === 0 && $bytes === 0 && $mode !== self::ITEM && $mode !== self::TASK
			&& $char !== '#' && $char !== '>'
		)
		{
			$next = $this->taskAfterCharacter($set, $index, $mode, $depth, $blocks);
			if ($next !== null)
			{
				return $next;
			}
		}

		if ($indent >= 4)
		{
			return $this->indentedCode($lines, $index, $count, $blocks);
		}

		if ($char === '`' || $char === '~')
		{
			$fence = LineTools::fenceOpening($line);
			if ($fence !== null)
			{
				return $this->fencedCode($lines, $index, $count, $fence, $mode, $blocks);
			}
		}

		if ($char === '#')
		{
			$heading = LineTools::atxHeading($line);
			if ($heading !== null)
			{
				$node = ['type' => 'heading', 'attrs' => ['level' => $heading[0]]];
				if ($heading[1] !== '')
				{
					$node['_inline'] = $heading[1];
				}
				self::emit($blocks, [$node], $index, $index);

				return $index + 1;
			}
		}

		if (($char === '-' || $char === '*' || $char === '_') && LineTools::isThematicBreak($line))
		{
			self::emit($blocks, [['type' => 'horizontalRule']], $index, $index);

			return $index + 1;
		}

		if ($char === '>')
		{
			$next = $this->quote($set, $index, $depth, $blocks);
			if ($next !== null)
			{
				return $next;
			}
		}

		if ($char === '-' || $char === '*' || $char === '+' || ($char >= '0' && $char <= '9'))
		{
			$marker = LineTools::listMarker($line);
			if ($marker !== null)
			{
				$next = $this->listAt($set, $index, $mode, $depth, $marker, $blocks);
				if ($next !== null)
				{
					return $next;
				}
			}
		}

		if ($char === '[')
		{
			$node = AssetMarker::fromLine($line);
			if ($node !== null)
			{
				self::emit($blocks, [$node], $index, $index, self::RICH);

				return $index + 1;
			}
		}

		if ($char === '[' || $char === '!')
		{
			$node = EnrichedAsset::fromLine($line);
			if ($node === false)
			{
				// the editor leaves the line out, its text is kept as it is written
				$this->context->assetWithoutKind = true;
				$text = ['type' => 'text', 'text' => JsCompat::trim($line)];
				self::emit($blocks, [['type' => 'paragraph', 'content' => [$text]]], $index, $index);

				return $index + 1;
			}
			if ($node !== null)
			{
				self::emit($blocks, [$node], $index, $index, self::RICH);

				return $index + 1;
			}
		}

		$shape = !$set->isLazy($index) && $set->isLazy($index + 1)
			? null
			: $this->tables->shape($lines, $index, $count, $mode === self::ITEM || $mode === self::TASK);
		if ($shape !== null)
		{
			return $this->tableAt($shape, $set, $index, $mode, $depth, $blocks);
		}

		return $this->paragraph($set, $index, $mode, $depth, $blocks);
	}

	/**
	 * A text that starts with one character, blanks of any kind and a task marker: the character is a paragraph
	 * of its own and the task starts a block of tasks on its line. A box that the line ends with cuts the character
	 * off too, but no task follows: the lines after it go on with the paragraph of the character less their code
	 * indent, unless a blank line stands between or the line may cut a paragraph.
	 *
	 * @param array<int, array<string, mixed>> $blocks
	 */
	private function taskAfterCharacter(LineSet $set, int $index, int $mode, int $depth, array &$blocks): ?int
	{
		$lines = $set->lines;
		$line = $lines[$index];
		$size = ParagraphSlicing::charLength($line, 0);
		if ($size === 0 || LineTools::listMarker($line) !== null)
		{
			return null;
		}

		$at = $index;
		if ($size + strspn($line, " \t", $size) < strlen($line))
		{
			$task = (string)substr($line, $size);
		}
		else
		{
			do
			{
				$at++;
			}
			while ($at < $set->count && LineTools::isBlank($lines[$at]));
			if ($at >= $set->count)
			{
				return null;
			}
			$task = $lines[$at];
		}

		$char = substr($line, 0, $size);
		if (self::taskRest($task) !== null)
		{
			$list = [];
			$next = $this->taskBlock($set, $at, $depth, $list, $at === $index ? $task : null);
			if ($next === null)
			{
				return null;
			}
			self::emit($blocks, [self::paragraphNode($char)], $index, $index);
			foreach ($list as $entry)
			{
				$blocks[] = $entry;
			}

			return $next;
		}

		if (
			$at >= $set->count - 1
			|| preg_match('/\G[-+*][ \t]+\[[ xX]\]\z/', $task, $found, 0, strspn($task, " \t")) !== 1
		)
		{
			return null;
		}

		$text = $char;
		$cursor = $at;
		if ($at <= $index + 1)
		{
			while ($cursor < $set->count)
			{
				$next = $cursor === $index ? $task : $lines[$cursor];
				if (
					LineTools::isBlank($next)
					|| (LineTools::indent($next) < 4 && $this->interrupts($set, $next, $cursor, $mode))
				)
				{
					break;
				}
				$text .= "\n" . LineTools::stripCodeIndent($next);
				$cursor++;
			}
		}
		if ($cursor === $at)
		{
			if ($at !== $index)
			{
				self::emit($blocks, [self::paragraphNode($char)], $index, $index);

				return $index + 1;
			}

			// what follows the character on its line is a block of its own
			$copy = $lines;
			$copy[$index] = $task;
			self::emit($blocks, [self::paragraphNode($char)], $index, $index);
			$rest = [];
			$next = $this->block(new LineSet($copy), $index, $mode, $depth, $rest);
			foreach ($rest as $entry)
			{
				$blocks[] = $entry;
			}

			return $next;
		}
		self::emit($blocks, [self::paragraphNode($text)], $index, $cursor - 1);

		return $cursor;
	}

	/**
	 * @param array{
	 *     before: string|null, text: string|null, header: list<string>, aligns: list<string>, delimiter?: string,
	 *     protect?: bool
	 * } $shape
	 * @param array<int, array<string, mixed>> $blocks
	 */
	private function tableAt(array $shape, LineSet $set, int $index, int $mode, int $depth, array &$blocks): int
	{
		$lostText = false;
		$protected = $shape['protect'] ?? true;
		for ($at = $index; $protected && $at < $set->count && !LineTools::isBlank($set->lines[$at]); $at++)
		{
			if (TableReader::hasPipeInCode($set->lines[$at]))
			{
				$probe = $shape['before'] ?? $shape['text'] ?? '';
				$lostText = $probe !== '' && $probe[0] !== '`';

				break;
			}
		}

		if ($shape['text'] !== null)
		{
			$delimiter = $shape['delimiter'] ?? '';
			if ($lostText)
			{
				// The editor keeps the first character of such a block and loses the rest of it.
				$quoted = self::splitAtQuoteMark($shape['text']);
				if ($quoted === null)
				{
					$first = explode("\n", $shape['text'], 2)[0];
					self::emit($blocks, [self::paragraphNode($first)], $index, $index);
					for ($at = $index + 1; $at < $set->count && !LineTools::isBlank($set->lines[$at]); $at++)
					{
					}

					return $at;
				}
				$shape['text'] = explode("\n", $quoted[0], 2)[0] . "\n>\n" . $quoted[1];
			}
			if ($this->interrupts($set, $delimiter, $index + 1, $mode))
			{
				return $this->paragraph($set, $index, $mode, $depth, $blocks, $shape['text'], 1);
			}

			return $this->paragraph($set, $index, $mode, $depth, $blocks, $shape['text'] . "\n" . $delimiter, 2);
		}

		if ($shape['before'] !== null)
		{
			$before = $lostText ? explode("\n", $shape['before'], 2)[0] : $shape['before'];
			self::emit($blocks, [self::paragraphNode($before)], $index, $index);
		}
		$table = $this->tables->read($set->lines, $index, $set->count, $shape);
		$next = $table[1];
		if (
			$next === $set->count - 1
			&& $mode !== self::ITEM
			&& $mode !== self::TASK
			&& preg_match('/^ {0,3}>[ \t]*$/D', $set->lines[$next]) === 1
		)
		{
			// An empty quote line that closes the table goes with it: there is nothing for the guard to keep.
			$next++;
		}
		self::emit($blocks, [$table[0]], $index, $next - 1);

		return $next;
	}

	/**
	 * @param array<int, array<string, mixed>> $blocks
	 */
	private function indentedCode(array $lines, int $index, int $count, array &$blocks): int
	{
		$end = $index;
		for ($i = $index + 1; $i < $count; $i++)
		{
			$line = $lines[$i];
			$indent = LineTools::indent($line);
			if (LineTools::isBlank($line))
			{
				// a blank line wider than the indent keeps what is left of it, even at the end of the code
				if ($indent > 4)
				{
					$end = $i;
				}

				continue;
			}
			if ($indent < 4)
			{
				break;
			}
			$end = $i;
		}

		$content = [];
		for ($i = $index; $i <= $end; $i++)
		{
			$content[] = LineTools::stripCodeIndent($lines[$i]);
		}
		self::emit($blocks, [self::code(implode("\n", $content), null)], $index, $end, self::INDENTED);

		return $end + 1;
	}

	/**
	 * @param array{0: string, 1: int, 2: string, 3: int} $fence
	 * @param array<int, array<string, mixed>> $blocks
	 */
	private function fencedCode(array $lines, int $index, int $count, array $fence, int $mode, array &$blocks): int
	{
		[$char, $length, $info, $indent] = $fence;
		$content = [];
		$i = $index + 1;
		$closed = false;
		for (; $i < $count; $i++)
		{
			if (LineTools::closesFence($lines[$i], $char, $length))
			{
				$closed = true;

				break;
			}
			$content[] = $indent > 0 ? LineTools::stripIndent($lines[$i], $indent) : $lines[$i];
		}

		$empty = 0;
		if (!$closed)
		{
			// an open fence keeps all but one of the blank lines at its end and the rest of them become paragraphs
			while ($content !== [] && $content[count($content) - 1] === '')
			{
				array_pop($content);
				$empty++;
			}
			$keep = max(0, $empty - ($content === [] ? 2 : 1));
			if ($keep > 0)
			{
				$content = array_merge($content, array_fill(0, $keep + ($content === [] ? 1 : 0), ''));
			}
		}

		$last = $closed ? $i : $count - 1;
		$language = $info === '' ? null : LinkSyntax::unescape($info, false);
		$nodes = [self::code(implode("\n", $content), $language)];
		if ($empty > 0 && ($mode === self::DOC || $mode === self::QUOTE))
		{
			for ($paragraphs = intdiv($empty, 2); $paragraphs > 0; $paragraphs--)
			{
				$nodes[] = ['type' => 'paragraph'];
			}
		}
		self::emit($blocks, $nodes, $index, $last);

		return $last + 1;
	}

	/**
	 * @return array<string, mixed>
	 */
	private static function code(string $text, ?string $language): array
	{
		$node = ['type' => 'codeBlock', 'attrs' => ['language' => $language]];
		if ($text !== '')
		{
			$node['content'] = [['type' => 'text', 'text' => $text]];
		}

		return $node;
	}

	/**
	 * What cuts a quote short in front of a line without its prefix.
	 */
	private function interruptsQuote(LineSet $set, string $line, int $index): bool
	{
		$bytes = 0;
		$indent = LineTools::indent($line, $bytes);
		if ($indent >= 4)
		{
			return false;
		}

		switch ($line[$bytes] ?? '')
		{
			case '#':
				return LineTools::atxHeading($line) !== null;
			case '`':
			case '~':
				return $index < $set->count - 1 && LineTools::fenceOpening($line) !== null;
			case '-':
			case '*':
			case '_':
				if (LineTools::isThematicBreak($line))
				{
					return true;
				}
			// no break
			case '+':
				$marker = LineTools::listMarker($line);

				return $marker !== null && (!$marker['empty'] || self::isSpacedBullet($line));
			case '1':
				$marker = LineTools::listMarker($line);

				return $marker !== null && $marker['number'] === 1
					&& (!$marker['empty'] || $line !== rtrim($line, " \t"));
			case '<':
				return $bytes === 0 && LineTools::startsHtmlBlock($line, $index >= $set->count - 1);
		}

		return false;
	}

	private function interrupts(LineSet $set, string $line, int $index, int $mode): bool
	{
		$bytes = 0;
		$indent = LineTools::indent($line, $bytes);
		$char = $line[$bytes] ?? '';
		if ($char === ':')
		{
			return LineTools::calloutType($line) !== null
				&& $set->closerFrom($index + 1, $set->isLazy($index)) !== null;
		}
		if ($indent >= 4)
		{
			// a task deep in an item is a list of its own
			return $mode === self::ITEM && ($char === '-' || $char === '*' || $char === '+')
				&& self::taskRest($line) !== null;
		}

		switch ($char)
		{
			case '#':
				return LineTools::atxHeading($line) !== null;
			case '>':
				return true;
			case '`':
			case '~':
				return $set->fenceMayCut($index) && LineTools::fenceOpening($line) !== null;
			case '-':
			case '*':
			case '_':
				if (LineTools::isThematicBreak($line))
				{
					return true;
				}
			// no break
			case '+':
				$marker = LineTools::listMarker($line);

				return $marker !== null && (!$marker['empty'] || self::isSpacedBullet($line));
			case '[':
				return AssetMarker::fromLine($line) !== null || EnrichedAsset::fromLine($line) !== null;
			case '!':
				return EnrichedAsset::fromLine($line) !== null;
			case '<':
				// html never cuts the paragraph of an item
				return $mode !== self::ITEM && $bytes === 0
					&& LineTools::startsHtmlBlock($line, $index >= $set->count - 1);
		}

		if ($char >= '0' && $char <= '9')
		{
			$marker = LineTools::listMarker($line);

			if ($marker === null)
			{
				return false;
			}
			if ($marker['empty'])
			{
				return $marker['number'] === 1 && $line !== rtrim($line, " \t");
			}

			return $marker['number'] === 1 || $mode === self::ITEM || $mode === self::TASK || $set->isLazy($index);
		}

		return false;
	}

	/**
	 * @param array<int, array<string, mixed>> $blocks
	 */
	private function paragraph(
		LineSet $set,
		int $index,
		int $mode,
		int $depth,
		array &$blocks,
		?string $head = null,
		int $headLines = 1,
	): int
	{
		$lines = $set->lines;
		$count = $set->count;
		$line = $lines[$index];

		if ($head === null && $mode !== self::ITEM)
		{
			$size = ParagraphSlicing::charLength($line, 0);
			if ($size > 0)
			{
				$spaces = strspn($line, ' ', $size);
				if ($mode !== self::TASK && $spaces <= 3 && substr($line, $size + $spaces, 2) === '[[')
				{
					$node = AssetMarker::fromLine((string)substr($line, $size + $spaces));
					if ($node !== null)
					{
						self::emit($blocks, [self::paragraphNode(substr($line, 0, $size))], $index, $index);
						self::emit($blocks, [$node], $index, $index, self::RICH);

						return $index + 1;
					}
				}

				$white = strspn($line, " \t", $size);
				if (
					substr($line, $size + $white, 3) === ':::'
					&& LineTools::calloutTypeAt($line, $size + $white + 3) !== null
					&& $set->closerFrom($index + 1, $set->isLazy($index)) !== null
				)
				{
					$mark = count($blocks);
					$next = $this->callout($set, $index, $size + $white, $mode, $depth, $blocks, $size);
					if ($next !== null)
					{
						array_splice(
							$blocks,
							$mark,
							0,
							[[
								'nodes' => [self::paragraphNode(substr($line, 0, $size))],
								'first' => $index,
								'last' => $index,
								'kind' => self::PLAIN,
							]],
						);

						return $next;
					}
				}
			}
		}

		if ($head === null && ($line[strspn($line, ' ')] ?? '') === '[' && !($set->continues && $index === 0))
		{
			// The definitions a block starts with are gone before the rest of it is read
			$end = $index + 1;
			$limit = min($count, $index + self::DEFINITION_LINES);
			while ($end < $limit && !LineTools::isBlank($lines[$end]) && !isset($set->glue[$end]))
			{
				$end++;
			}
			$text = implode("\n", array_slice($lines, $index, $end - $index));
			$rest = ReferenceReader::extract($text, $this->context->definitions);
			$taken = strlen($text) - strlen($rest);
			if ($taken > 0 && ($rest === '' || $text[$taken - 1] === "\n"))
			{
				$end -= $rest === '' ? 0 : substr_count($rest, "\n") + 1;
				self::emit($blocks, [], $index, $end - 1);

				return $end;
			}
		}

		if ($head === null)
		{
			$plan = $this->setextPlan($set, $index, $mode);
			if ($plan !== null)
			{
				return $this->setextBlocks($set, $index, $plan, $mode, $blocks);
			}
		}

		$end = $index + $headLines;
		$patch = [];
		while ($end < $count)
		{
			$next = $lines[$end];
			if ($next === '' || (LineTools::isBlank($next) && $end < $count - 1))
			{
				if (self::isTabLine($next, $mode))
				{
					$end++;

					continue;
				}

				break;
			}
			if (isset($set->glue[$end]))
			{
				$end++;

				continue;
			}

			$underline = self::isSpacedBullet($next) ? 0 : LineTools::setextUnderline($next, $mode === self::ITEM);
			if (
				$underline > 0 && !$set->isLazy($end)
				&& ($head === null || !str_contains($head, "\n>\n"))
				&& ($mode !== self::ITEM || !self::isRuleLine($next))
			)
			{
				$text = JsCompat::trim(
					$head === null
						? self::joinLines($set, $index, $end)
						: self::headedText($set, $index, $end, $head, $headLines),
				);
				$node = ['type' => 'heading', 'attrs' => ['level' => $underline]];
				if ($text !== '')
				{
					$node['_inline'] = $text;
				}
				self::emit($blocks, [$node], $index, $end);

				return $end + 1;
			}

			if ($head !== null && str_contains($head, "\n>\n") && preg_match('/^ {0,3}> ?(.*)$/D', $next, $inner) === 1)
			{
				$patch[$end++] = $inner[1];

				continue;
			}
			if ($this->interrupts($set, $next, $end, $mode))
			{
				break;
			}
			if (LineTools::indent($next) < 4 && $this->opensTable($set, $end, $mode))
			{
				$text = $set->isLazy($end) ? $this->lazyHeaderText($lines, $end, $count, $mode) : null;
				if ($text === null)
				{
					break;
				}
				$patch[$end] = $text;
			}
			$end++;
		}

		return $this->paragraphText($set, $index, $end, $mode, $blocks, $head, $headLines, $patch);
	}

	/**
	 * @param array<int, array<string, mixed>> $blocks
	 */
	private function paragraphText(
		LineSet $set,
		int $index,
		int $end,
		int $mode,
		array &$blocks,
		?string $head = null,
		int $headLines = 1,
		array $patch = [],
	): int
	{
		$line = $set->lines[$index];
		if ($head === null)
		{
			$text = $end - $index === 1
				? $line
				: self::joinLines($set, $index, $end, $mode === self::ITEM, $patch);
		}
		else
		{
			$text = self::headedText($set, $index, $end, $head, $headLines, $patch);
		}
		if ($head === null && ($text[strspn($text, ' ')] ?? '') === '[' && !($set->continues && $index === 0))
		{
			$text = ReferenceReader::extract($text, $this->context->definitions);
			if ($text === '')
			{
				self::emit($blocks, [], $index, $end - 1);

				return $end;
			}
			$break = strpos($text, "\n");
			if (LineTools::isBlank($break === false ? $text : substr($text, 0, $break)))
			{
				// the blank lines after the definitions are no paragraph, they part the blocks
				$end -= substr_count($text, "\n") + 1;
				self::emit($blocks, [], $index, $end - 1);

				return $end;
			}
		}

		$quoted = $head !== null || $patch !== [] ? self::splitAtQuoteMark($text) : null;
		if ($quoted !== null)
		{
			$nodes = [];
			foreach ($quoted as $key => $part)
			{
				if ($part !== '')
				{
					$sliced = $mode === self::ITEM || $mode === self::TASK ? $part : ParagraphSlicing::apply($part);
					$quoted[$key] = self::paragraphNode($sliced);
				}
			}
			if ($quoted[0] !== '')
			{
				$nodes[] = $quoted[0];
			}
			$quote = ['type' => 'blockquote'];
			if ($quoted[1] !== '')
			{
				$quote['content'] = [$quoted[1]];
			}
			$nodes[] = $quote;
			self::emit($blocks, $nodes, $index, $end - 1);

			return $end;
		}

		if ($text === '&nbsp;' || $text === "\u{A0}")
		{
			$node = ['type' => 'paragraph'];
		}
		else
		{
			if ($mode === self::ITEM && $this->lastItem && self::onlyBlankFrom($set, $end))
			{
				$text = rtrim($text, " \t");
			}
			$keep = [];
			if ($head === null && $patch === [])
			{
				foreach ($set->glue as $at => $true)
				{
					if ($at > $index && $at < $end)
					{
						$keep[$at - $index] = true;
					}
				}
			}
			$sliced = $mode === self::ITEM || $mode === self::TASK ? $text : ParagraphSlicing::apply($text, $keep);
			$node = self::paragraphNode($sliced);
		}
		self::emit($blocks, [$node], $index, $end - 1);

		return $end;
	}

	/**
	 * A line of the characters of a header that is a quote mark alone starts a quote that goes on lazily.
	 *
	 * @return array{0: string, 1: string}|null the text before the mark and the text after it
	 */
	private static function splitAtQuoteMark(string $text): ?array
	{
		if (!str_contains($text, "\n>\n") && !str_starts_with($text, ">\n") && !str_ends_with($text, "\n>"))
		{
			return $text === '>' ? ['', ''] : null;
		}

		$lines = explode("\n", $text);
		$at = array_search('>', $lines, true);
		if ($at === false)
		{
			return null;
		}

		return [implode("\n", array_slice($lines, 0, $at)), implode("\n", array_slice($lines, $at + 1))];
	}

	private static function onlyBlankFrom(LineSet $set, int $index): bool
	{
		for ($count = count($set->lines); $index < $count; $index++)
		{
			if (!LineTools::isBlank($set->lines[$index]))
			{
				return false;
			}
		}

		return true;
	}

	/**
	 * A line of blanks with a tab in it stays in the text of the paragraph above it.
	 */
	private static function isTabLine(string $line, int $mode): bool
	{
		return ($mode === self::DOC || $mode === self::CALLOUT) && $line !== '' && str_contains($line, "\t");
	}

	/**
	 * Looks for the setext underline of the text that starts at $index. The lines in front of it that split the
	 * heading are remembered: the heading begins after the last of them.
	 *
	 * @return array{0: int, 1: int, 2: int, 3: int}|null the splitting line or -1, the underline, the kind of the
	 *     splitting line and the level of the underline
	 */
	private function setextPlan(LineSet $set, int $index, int $mode): ?array
	{
		$lines = $set->lines;
		$count = $set->count;
		$splitter = -1;
		$kind = self::BREAK_NONE;
		$first = $this->breakKind($set, $lines[$index], $index, $mode, true);
		if ($first !== self::BREAK_NONE)
		{
			$splitter = $index;
			$kind = $first;
		}

		for ($end = $index + 1; $end < $count; $end++)
		{
			$next = $lines[$end];
			if ($next === '' || (LineTools::isBlank($next) && $end < $count - 1))
			{
				if (self::isTabLine($next, $mode))
				{
					continue;
				}

				return null;
			}

			$level = self::isSpacedBullet($next) ? 0 : LineTools::setextUnderline($next, $mode === self::ITEM);
			if ($level > 0 && !$set->isLazy($end) && ($mode !== self::ITEM || !self::isRuleLine($next)))
			{
				return [$splitter, $end, $kind, $level];
			}

			$current = $this->breakKind($set, $next, $end, $mode, false);
			if ($current === self::BREAK_HARD)
			{
				return null;
			}
			if ($current !== self::BREAK_NONE)
			{
				$splitter = $end;
				$kind = $current;
			}
		}

		return null;
	}

	/**
	 * Lines that end a paragraph are hard. Others are cut off the heading only when an underline follows them.
	 */
	private function breakKind(LineSet $set, string $line, int $index, int $mode, bool $first): int
	{
		$bytes = 0;
		$indent = LineTools::indent($line, $bytes);
		if ($indent >= 4)
		{
			return $first ? self::BREAK_NONE : self::BREAK_INDENT;
		}
		if (!$first && $this->opensTable($set, $index, $mode))
		{
			return self::BREAK_HARD;
		}

		$char = $line[$bytes] ?? '';
		$kind = self::BREAK_NONE;
		switch ($char)
		{
			case '#':
				$kind = LineTools::atxHeading($line) !== null ? self::BREAK_HARD : self::BREAK_HASH;
				break;
			case '|':
				$kind = trim($line, " \t|:") === '' ? self::BREAK_PIPE : self::BREAK_NONE;
				break;
			case ':':
				if (LineTools::calloutType($line) !== null)
				{
					$kind = $set->closerFrom($index + 1, $set->isLazy($index)) !== null
						? self::BREAK_HARD
						: self::BREAK_NONE;
				}
				else
				{
					$kind = trim($line, " \t|:") === '' && str_contains($line, '|')
						? self::BREAK_PIPE
						: self::BREAK_NONE;
				}
				break;
			case '<':
				if (preg_match('/^ *<\/?[A-Za-z][A-Za-z0-9-]*(?:[ \t][^<>]*)?\/?>[ \t]*$/', $line) === 1)
				{
					$kind = !$first && $bytes === 0 && LineTools::startsHtmlBlock($line)
						? self::BREAK_HARD
						: self::BREAK_TAG;
				}
				break;
			case '`':
			case '~':
				if (LineTools::fenceOpening($line) !== null)
				{
					$kind = !$first && $set->fenceMayCut($index) ? self::BREAK_HARD : self::BREAK_NONE;
				}
				elseif (substr($line, $bytes, 3) === '```')
				{
					$kind = self::BREAK_FENCE;
				}
				break;
			case '>':
				$kind = self::BREAK_HARD;
				break;
			case '-':
			case '*':
			case '_':
			case '+':
				if (LineTools::isThematicBreak($line))
				{
					$solid = $char !== '-' && trim($line, " \t") === str_repeat($char, strlen(trim($line, " \t")));
					$kind = $solid ? self::BREAK_NONE : self::BREAK_HARD;
					break;
				}
				$marker = LineTools::listMarker($line);
				$kind = $marker !== null && (!$marker['empty'] || self::isSpacedBullet($line))
					? self::BREAK_HARD
					: self::BREAK_NONE;
				break;
			default:
				if ($char >= '0' && $char <= '9')
				{
					$kind = $this->numberKind($set, $line, $index, $mode);
				}
		}

		if ($first && $kind !== self::BREAK_HASH && $kind !== self::BREAK_PIPE && $kind !== self::BREAK_TAG
			&& $kind !== self::BREAK_FENCE)
		{
			return self::BREAK_NONE;
		}

		return $kind;
	}

	private function numberKind(LineSet $set, string $line, int $index, int $mode): int
	{
		$marker = LineTools::listMarker($line);
		if ($marker === null)
		{
			return self::BREAK_NONE;
		}
		if ($marker['empty'])
		{
			return $marker['number'] === 1 && $line !== rtrim($line, " \t") ? self::BREAK_HARD : self::BREAK_NONE;
		}
		if ($marker['number'] === 1 || $mode === self::ITEM || $mode === self::TASK || $set->isLazy($index))
		{
			return self::BREAK_HARD;
		}

		return self::BREAK_NUMBER;
	}

	/**
	 * @param array{0: int, 1: int, 2: int, 3: int} $plan
	 * @param array<int, array<string, mixed>> $blocks
	 */
	private function setextBlocks(LineSet $set, int $index, array $plan, int $mode, array &$blocks): int
	{
		[$splitter, $underline, $kind, $level] = $plan;
		$heading = function (int $from) use ($set, $underline, $level, &$blocks): int {
			$text = JsCompat::trim(self::joinLines($set, $from, $underline));
			$node = ['type' => 'heading', 'attrs' => ['level' => $level]];
			if ($text !== '')
			{
				$node['_inline'] = $text;
			}
			self::emit($blocks, [$node], $from, $underline);

			return $underline + 1;
		};
		if ($splitter < 0)
		{
			return $heading($index);
		}
		if ($splitter + 1 < $underline)
		{
			// With a splitting line above, a `-` underline takes the last line for the heading, a `=` one none
			if ($level === 1)
			{
				return $this->paragraphText($set, $index, $underline + 1, $mode, $blocks);
			}
			$this->paragraphText($set, $index, $underline - 1, $mode, $blocks);

			return $heading($underline - 1);
		}

		$rule = $level === 2 && LineTools::isThematicBreak($set->lines[$underline]);
		if (!$rule)
		{
			return $this->paragraphText($set, $index, $underline + 1, $mode, $blocks);
		}

		if ($kind === self::BREAK_INDENT)
		{
			$parts = [];
			foreach (array_slice($set->lines, $index, $splitter - $index + 1) as $part)
			{
				$parts[] = ltrim($part, " \t");
			}
			$text = implode("\n", $parts);
			$item = $mode === self::ITEM || $mode === self::TASK;
			$node = self::paragraphNode($item ? $text : ParagraphSlicing::apply($text));
			self::emit($blocks, [$node], $index, $splitter);

			return $splitter + 1;
		}
		if ($kind === self::BREAK_NUMBER)
		{
			if ($splitter > $index)
			{
				$this->paragraphText($set, $index, $splitter, $mode, $blocks);
			}

			return $splitter;
		}

		if ($splitter > $index)
		{
			$this->paragraphText($set, $index, $splitter, $mode, $blocks);
		}

		return $this->paragraphText($set, $splitter, $splitter + 1, $mode, $blocks);
	}

	/**
	 * @param list<string> $lines
	 */
	private function opensTable(LineSet $set, int $index, int $mode): bool
	{
		$lines = $set->lines;
		$count = $set->count;
		if ($index + 1 >= $count || (!$set->isLazy($index) && $set->isLazy($index + 1)))
		{
			return false;
		}
		if ($mode === self::ITEM || $mode === self::TASK)
		{
			return $this->tables->shape($lines, $index, $count, true) !== null;
		}

		return TableReader::isDelimiterRow($lines[$index + 1]);
	}

	/**
	 * @param array<int, string> $patch
	 */
	private static function headedText(
		LineSet $set,
		int $index,
		int $end,
		string $head,
		int $headLines,
		array $patch = [],
	): string
	{
		return $end > $index + $headLines
			? $head . "\n" . self::joinLines($set, $index + $headLines, $end, false, $patch)
			: $head;
	}

	/**
	 * A header of no table that stands in a line a quote took lazily goes on the paragraph above it: its text is the
	 * characters of the header, each on a line of its own.
	 *
	 * @param list<string> $lines
	 */
	private function lazyHeaderText(array $lines, int $index, int $count, int $mode): ?string
	{
		$shape = $this->tables->shape($lines, $index, $count, $mode === self::ITEM || $mode === self::TASK);

		return $shape !== null ? $shape['text'] : null;
	}

	/**
	 * @param array<int, string> $patch the text that stands for a line
	 */
	private static function joinLines(LineSet $set, int $from, int $to, bool $item = false, array $patch = []): string
	{
		$parts = array_slice($set->lines, $from, $to - $from);
		foreach ($patch as $at => $text)
		{
			if ($at >= $from && $at < $to)
			{
				$parts[$at - $from] = $text;
			}
		}
		if ($set->bare !== [] || $set->glue !== [] || $item)
		{
			foreach ($parts as $key => $part)
			{
				if (isset($set->glue[$from + $key]))
				{
					$parts[$key] = LineTools::stripCodeIndent($part);
				}
				elseif (isset($set->bare[$from + $key]))
				{
					$parts[$key] = ltrim($part, " \t");
				}
				elseif ($item && $key > 0 && $part !== '' && $part[0] === ' ' && LineTools::indent($part) >= 4)
				{
					$parts[$key] = LineTools::stripIndent($part, 4);
				}
			}
		}

		return implode("\n", $parts);
	}

	/**
	 * A bullet and only blanks after it: an empty item that is read as an item even right under a paragraph.
	 */
	private static function isSpacedBullet(string $line): bool
	{
		$marker = LineTools::listMarker($line);

		return $marker !== null && $marker['empty'] && !$marker['ordered']
			&& $line !== rtrim($line, " \t");
	}

	/**
	 * Three dashes or more are a rule under a paragraph of a list item, not the underline of a heading.
	 */
	private static function isRuleLine(string $line): bool
	{
		return LineTools::isThematicBreak($line) && trim($line, " \t") !== '' && str_contains($line, '-');
	}

	/**
	 * @return array<string, mixed>
	 */
	private static function paragraphNode(string $text): array
	{
		return $text === '' ? ['type' => 'paragraph'] : ['type' => 'paragraph', '_inline' => $text];
	}

	/**
	 * @param array<int, array<string, mixed>> $blocks
	 * @param int $skip the characters in front of the opening that belong to the text before it
	 */
	private function callout(
		LineSet $set,
		int $index,
		int $whitespace,
		int $mode,
		int $depth,
		array &$blocks,
		int $skip = 0,
	): ?int
	{
		$lines = $set->lines;
		$close = $set->closerFrom($index + 1, $set->isLazy($index));
		if ($close === null)
		{
			return null;
		}

		$type = LineTools::calloutType($skip > 0 ? substr($lines[$index], $skip) : $lines[$index]);
		if ($type === null)
		{
			return null;
		}

		if ($this->context->containersExhausted())
		{
			// refused anyway, and the body would be copied again for every opening above the same closing
			return null;
		}

		$width = $skip > 0 ? $whitespace - $skip : $whitespace;
		$body = array_slice($lines, $index + 1, $close - $index - 1);
		if (!$this->context->allowContainer(self::bytes($body), $depth + 1))
		{
			return null;
		}

		$body = self::stripCommon($body, $width);
		$inner = $this->blocks($body, self::CALLOUT, $depth + 1);
		$nodes = $this->nodesOf($body, $inner, self::CALLOUT);
		self::emit(
			$blocks,
			[[
				'type' => 'callout',
				'attrs' => ['type' => $type],
				'content' => $nodes === [] ? [['type' => 'paragraph']] : $nodes,
			]],
			$index,
			$close,
			self::RICH,
		);

		return $close + 1;
	}

	/**
	 * @param list<string> $lines
	 * @return list<string>
	 */
	private static function stripCommon(array $lines, int $width): array
	{
		if ($width === 0)
		{
			$width = PHP_INT_MAX;
			foreach ($lines as $line)
			{
				$white = strspn($line, " \t");
				if ($white < strlen($line) && $white < $width)
				{
					$width = $white;
				}
			}
			if ($width === PHP_INT_MAX)
			{
				$width = 0;
			}
		}
		if ($width === 0)
		{
			return $lines;
		}

		foreach ($lines as $key => $line)
		{
			$lines[$key] = (string)substr($line, min($width, strspn($line, " \t")));
		}

		return $lines;
	}

	/**
	 * @param list<string> $lines
	 */
	private static function bytes(array $lines): int
	{
		$bytes = 0;
		foreach ($lines as $line)
		{
			$bytes += strlen($line) + 1;
		}

		return $bytes;
	}

	private static function quoteContent(string $line): ?string
	{
		$bytes = 0;
		$indent = LineTools::indent($line, $bytes);
		if ($indent >= 4 || ($line[$bytes] ?? '') !== '>')
		{
			return null;
		}

		$rest = (string)substr($line, $bytes + 1);
		$char = $rest[0] ?? '';
		if ($char === ' ')
		{
			return (string)substr($rest, 1);
		}

		return $char === "\t" ? (string)substr($rest, 1) : $rest;
	}

	/**
	 * Reads a quote. The lines without the prefix that follow the prefixed ones (a lazy group) are read together
	 * with the prefixed lines after them as a text of their own, and what they give is put after what the quote
	 * has; a paragraph they start goes on with a paragraph the quote ends with.
	 *
	 * @param array<int, array<string, mixed>> $blocks
	 */
	private function quote(LineSet $set, int $index, int $depth, array &$blocks): ?int
	{
		if ($depth + 1 > ParseContext::MAX_CONTAINER_DEPTH || $this->context->containersExhausted())
		{
			// refused anyway, and the scan would read all the quoted lines below for every one of them
			return null;
		}

		$lines = $set->lines;
		$count = $set->count;
		$content = [];
		// the marks of the lines of each part, by the number of the line in the part
		$lazy = [[]];
		$glue = [[]];
		// where each separately read part of the content starts and whether it goes on with a paragraph
		$parts = [[0, false]];
		$isTable = function (string $header, string $delimiter): bool {
			$shape = $this->tables->shape([$header, $delimiter], 0, 2);

			return $shape !== null && $shape['text'] === null;
		};
		$tracker = new LazyTracker($isTable);
		$bytes = 0;
		$i = $index;
		$previous = self::LINE_QUOTED;
		$tabLines = 0;
		for (; $i < $count; $i++)
		{
			$line = $lines[$i];
			$stripped = self::quoteContent($line);
			if ($stripped === null && $line !== '' && str_contains($line, "\t") && LineTools::isBlank($line))
			{
				// a blank line with a tab in it does not end the quote, the text after it is read apart
				$content[] = '';
				$bytes++;
				$tabLines++;
				$previous = self::LINE_CUT;

				continue;
			}

			$at = count($content);
			$route = self::ROUTE_PLAIN;
			if ($stripped !== null)
			{
				$line = $stripped;
				if ($previous === self::LINE_CUT)
				{
					$route = self::ROUTE_NEW;
				}
				elseif ($previous === self::LINE_GLUE)
				{
					// the prefixed lines after a lazy line glued to the paragraph are read as lazy lines
					$route = LineTools::isBlank($line)
						? self::ROUTE_NEW
						: self::routeLazy($line, $tracker->state(), $previous);
				}
				$previous = $route === self::ROUTE_GLUE && $previous === self::LINE_GLUE
					? self::LINE_GLUE
					: self::LINE_QUOTED;
			}
			else
			{
				if ($line === '' || LineTools::isBlank($line))
				{
					break;
				}
				$state = $tracker->state();
				if ($state === LazyTracker::BLANK && $previous === self::LINE_CUT)
				{
					$state = LazyTracker::CLOSED;
				}
				// the line after a lazy line of the outer container belongs to this quote whatever it is
				$sticky = $i > $index && $set->isLazy($i - 1) && !$set->isLazy($i);
				if (
					!$sticky
					&& (
						$state === LazyTracker::FENCE
						|| $state === LazyTracker::BLANK
						// a prefixed line that went lazily on a paragraph of a deeper quote in an item ends the quote
						|| $tracker->wasLazy() && $tracker->isInItem()
						|| $this->interruptsQuote($set, $line, $i)
					)
				)
				{
					break;
				}
				$route = $sticky ? self::ROUTE_RAW : self::routeLazy($line, $state, $previous);
				if ($route === self::ROUTE_PLAIN && preg_match('/^ {0,3}(?:=+|-+) *$/D', $line) === 1)
				{
					// a run of `=` or `-` lower in the group is kept from underlining what is above it
					$line = '    ' . ltrim($line, ' ');
				}
				$previous = $route === self::ROUTE_GLUE ? self::LINE_GLUE : self::LINE_LAZY;
			}
			$tabLines = 0;

			if ($route === self::ROUTE_NEW || $route === self::ROUTE_MERGE)
			{
				$parts[] = [$at, $route === self::ROUTE_MERGE];
				$lazy[] = [];
				$glue[] = [];
				$tracker = new LazyTracker($isTable);
			}
			elseif ($route === self::ROUTE_GLUE)
			{
				$glue[count($glue) - 1][$at - $parts[count($parts) - 1][0]] = true;
			}
			elseif ($route === self::ROUTE_RAW)
			{
				$lazy[count($lazy) - 1][$at - $parts[count($parts) - 1][0]] = true;
			}
			$content[] = $line;
			$bytes += strlen($line) + 1;
			if ($route !== self::ROUTE_RAW)
			{
				// a line that goes into a container of the quote leaves the container the last block
				$more = $i + 1 < $count && ($stripped === null || self::quoteContent($lines[$i + 1]) !== null);
				$tracker->feed($line, $more);
			}
		}

		if ($tabLines > 0)
		{
			// blank lines with a tab at the end of the quote are left to the text after it
			$content = array_slice($content, 0, count($content) - $tabLines);
			$i -= $tabLines;
		}
		if (!$this->context->allowContainer($bytes, $depth + 1))
		{
			return null;
		}

		$inner = [];
		$total = count($content);
		foreach ($parts as $key => [$start, $continues])
		{
			$length = ($parts[$key + 1][0] ?? $total) - $start;
			$part = $this->blocks(
				array_slice($content, $start, $length),
				self::QUOTE,
				$depth + 1,
				$lazy[$key],
				[],
				$glue[$key],
				$continues,
			);
			foreach ($part as $position => $block)
			{
				$block['first'] += $start;
				$block['last'] += $start;
				if ($position === 0 && $continues && $block['first'] === $start && self::joinParagraph($inner, $block))
				{
					continue;
				}
				$inner[] = $block;
			}
		}

		$nodes = $this->nodesOf($content, $inner, self::QUOTE);
		$node = ['type' => 'blockquote'];
		if ($nodes !== [])
		{
			$node['content'] = $nodes;
		}
		self::emit($blocks, [$node], $index, $i - 1);

		return $i;
	}

	/**
	 * Where a line without the quote prefix goes, by the last block of the quote and the line in front of it.
	 */
	private static function routeLazy(string $line, int $state, int $previous): int
	{
		if ($state === LazyTracker::CALLOUT)
		{
			// a callout with no closing line among the quoted lines is a paragraph of them
			$state = LazyTracker::PARAGRAPH;
		}
		if (
			$state === LazyTracker::PARAGRAPH && $previous !== self::LINE_LAZY && LineTools::indent($line) >= 4
			&& preg_match('/^[ \t]*[-*+][ \t]+\[[ xX]\][ \t]/', $line) !== 1
		)
		{
			return self::ROUTE_GLUE;
		}
		if ($state === LazyTracker::NESTED)
		{
			return self::ROUTE_RAW;
		}
		if ($previous === self::LINE_LAZY)
		{
			return self::ROUTE_PLAIN;
		}

		return $state === LazyTracker::PARAGRAPH && $previous !== self::LINE_CUT ? self::ROUTE_MERGE : self::ROUTE_NEW;
	}

	/**
	 * Adds a line of text to the paragraph the node is or ends with, looking into the quotes it ends with. A null
	 * text is a line the editor leaves out (an attachment of no kind): it joins the paragraph and adds nothing.
	 *
	 * @param array<string, mixed> $node
	 */
	private static function appendToParagraph(array &$node, ?string $text): bool
	{
		if ($node['type'] === 'blockquote' && !empty($node['content']))
		{
			return self::appendToParagraph($node['content'][count($node['content']) - 1], $text);
		}
		if ($node['type'] !== 'paragraph' || !isset($node['_inline']))
		{
			return false;
		}
		if ($text !== null)
		{
			$node['_inline'] .= "\n" . $text;
		}

		return true;
	}

	/**
	 * Puts the text of the paragraph the block starts with after the text of the paragraph the blocks end with.
	 *
	 * @param list<array{nodes: list<array<string, mixed>>, first: int, last: int, kind: int}> $blocks
	 * @param array{nodes: list<array<string, mixed>>, first: int, last: int, kind: int} $block
	 */
	private static function joinParagraph(array &$blocks, array $block): bool
	{
		$last = count($blocks) - 1;
		if ($last < 0 || $block['nodes'] === [] || ($block['nodes'][0]['type'] ?? '') !== 'paragraph')
		{
			return false;
		}
		$tail = count($blocks[$last]['nodes']) - 1;
		$text = isset($block['nodes'][0]['content']) ? null : $block['nodes'][0]['_inline'] ?? '';
		if ($tail < 0 || !self::appendToParagraph($blocks[$last]['nodes'][$tail], $text))
		{
			return false;
		}

		foreach (array_slice($block['nodes'], 1) as $more)
		{
			$blocks[$last]['nodes'][] = $more;
			$blocks[$last]['kind'] = $block['kind'];
		}
		$blocks[$last]['last'] = $block['last'];

		return true;
	}

	/**
	 * @param array{indent: int, ordered: bool, number: int, delimiter: string, offset: int, rest: string,
	 *     empty: bool} $marker
	 * @param array<int, array<string, mixed>> $blocks
	 */
	private function listAt(LineSet $set, int $index, int $mode, int $depth, array $marker, array &$blocks): ?int
	{
		$lines = $set->lines;
		$count = $set->count;
		$ordered = $marker['ordered'];
		$delimiter = $marker['delimiter'];
		$raws = [];
		$last = $index;
		$position = $index;
		$previousEnd = $index - 1;
		while (true)
		{
			$this->context->step();
			$raw = $this->readItem(
				$lines,
				$count,
				$position,
				$marker,
				$ordered,
				$raws !== [] && $raws[0]['kind'] !== self::TASK_FULL,
				$set,
			);
			$raw['blankBefore'] = $raws !== [] && $position - $previousEnd - 1 > 0;
			if (!$this->context->allowContainer($raw['bytes'], $depth + 1))
			{
				if ($raws === [])
				{
					return null;
				}

				break;
			}

			$raws[] = $raw;
			$last = $raw['end'];
			$previousEnd = $raw['end'];

			$next = $raw['cursor'];
			while ($next < $count && LineTools::isBlank($lines[$next]))
			{
				$next++;
			}
			if ($next >= $count)
			{
				break;
			}
			$candidate = LineTools::listMarker($lines[$next]);
			if (
				$candidate === null
				|| $candidate['ordered'] !== $ordered
				|| LineTools::isThematicBreak($lines[$next])
				|| ($set->isLazy($raw['end']) && !$set->isLazy($next))
			)
			{
				break;
			}
			if ($candidate['delimiter'] !== $delimiter)
			{
				// tasks of one block may change the bullet
				if (
					$ordered
					|| $next !== $raw['end'] + 1
					|| $raw['kind'] !== self::TASK_FULL
					|| self::taskKind($candidate['rest']) !== self::TASK_FULL
				)
				{
					break;
				}
				$delimiter = $candidate['delimiter'];
			}

			$marker = $candidate;
			$position = $next;
		}

		// the blanks at the end of the last item are cut off before a box in it is looked at
		$tail = count($raws) - 1;
		$lastLine = count($raws[$tail]['lines']) - 1;
		$text = $raws[$tail]['lines'][$lastLine];
		if ($lastLine === 0 || self::taskRest($text) !== null)
		{
			$raws[$tail]['lines'][$lastLine] = rtrim($text, " \t");
			if ($lastLine === 0)
			{
				$raws[$tail]['kind'] = self::taskKind($raws[$tail]['lines'][0]);
			}
		}

		$nodes = [];
		$group = [];
		$groupTask = false;
		$groupPart = self::ROLE_PLAIN;
		$flush = function () use (&$nodes, &$group, &$groupTask, $ordered, $index, $lines): void
		{
			if ($group === [])
			{
				return;
			}
			if ($groupTask)
			{
				$nodes[] = ['type' => 'taskList', 'content' => $group];
			}
			elseif ($ordered)
			{
				$list = ['type' => 'orderedList', 'content' => $group];
				$start = (int)LineTools::listMarker($lines[$index])['number'];
				if ($start >= 2)
				{
					$list['attrs'] = ['start' => $start];
				}
				$nodes[] = $list;
			}
			else
			{
				$nodes[] = ['type' => 'bulletList', 'content' => $group];
			}
			$group = [];
		};

		$roles = $this->roles($raws, $ordered);
		$total = count($raws);
		foreach ($raws as $key => $raw)
		{
			$task = $roles[$key] === self::ROLE_TASK || $roles[$key] === self::ROLE_TASK_REST;
			$part = $task ? $roles[$key] : self::ROLE_PLAIN;
			// blank lines split the tasks of a block, not those of a mixed list
			$split = $task && $raw['blankBefore'] && $raws[0]['kind'] === self::TASK_FULL;
			if ($group !== [] && ($part !== $groupPart || $split))
			{
				$flush();
			}
			$groupPart = $part;
			$groupTask = $task;
			if ($task)
			{
				$group[] = $this->taskItem($raw, $lines, $depth);
			}
			else
			{
				$group[] = $this->plainItem($raw, $roles[$key] === self::ROLE_STRIP, $key < $total - 1, $depth);
			}
		}
		$flush();

		self::emit($blocks, $nodes, $index, $last);

		return $last + 1;
	}

	/**
	 * What follows the bullet of a line that starts a block of tasks: a bullet, blanks, a box and a blank in
	 * the line; any indent before the bullet. Null for any other line.
	 */
	private static function taskRest(string $line): ?string
	{
		$white = strspn($line, " \t");
		$marker = LineTools::listMarker($white > 0 ? (string)substr($line, $white) : $line);
		if ($marker === null || $marker['ordered'] || self::taskKind($marker['rest']) !== self::TASK_FULL)
		{
			return null;
		}

		return $marker['rest'];
	}

	/**
	 * A block of tasks. The base of a task is the number of blank characters in front of its bullet, a tab is
	 * one character. A line indented deeper than the base goes on with the task: its first base + 2 characters are
	 * cut off whatever they are and the rest is read as blocks of the task. A task line not deeper than the base is
	 * the next task; any other line ends the block, and so does a blank line unless a deeper line follows it.
	 *
	 * @param array<int, array<string, mixed>> $blocks
	 */
	private function taskBlock(LineSet $set, int $index, int $depth, array &$blocks, ?string $first = null): ?int
	{
		$lines = $set->lines;
		if ($first !== null)
		{
			$lines[$index] = $first;
		}
		$count = $set->count;
		$items = [];
		$position = $index;
		$end = $index;
		$bytes = 0;
		while (true)
		{
			$this->context->step();
			$rest = (string)self::taskRest($lines[$position]);
			$base = strspn($lines[$position], " \t");
			$body = [];
			$end = $position;
			$cursor = $position + 1;
			while ($cursor < $count)
			{
				$line = $lines[$cursor];
				if ($line === '' || LineTools::isBlank($line))
				{
					$next = $cursor + 1;
					while ($next < $count && LineTools::isBlank($lines[$next]))
					{
						$next++;
					}
					if ($next >= $count || strspn($lines[$next], " \t") <= $base)
					{
						break;
					}
					for (; $cursor < $next; $cursor++)
					{
						$body[] = self::sliceChars($lines[$cursor], $base + 2);
					}

					continue;
				}
				if (strspn($line, " \t") <= $base)
				{
					break;
				}
				$body[] = self::sliceChars($line, $base + 2);
				$bytes += strlen($line) + 1;
				$end = $cursor;
				$cursor++;
			}
			$items[] = [$rest, $body];
			$bytes += strlen($rest) + 1;

			if (
				$cursor >= $count
				|| $cursor !== $end + 1
				|| self::taskRest($lines[$cursor]) === null
				|| ($set->isLazy($end) && !$set->isLazy($cursor))
			)
			{
				break;
			}
			$position = $cursor;
		}

		if (!$this->context->allowContainer($bytes, $depth + 1))
		{
			return null;
		}

		$content = [];
		foreach ($items as [$rest, $body])
		{
			$nodes = [self::paragraphNode((string)substr($rest, 3 + strspn($rest, " \t", 3)))];
			if ($body !== [])
			{
				foreach ($this->nodesOf($body, $this->blocks($body, self::TASK, $depth + 1), self::TASK) as $node)
				{
					$nodes[] = $node;
				}
			}
			$content[] = ['type' => 'taskItem', 'attrs' => ['checked' => $rest[1] !== ' '], 'content' => $nodes];
		}
		self::emit($blocks, [['type' => 'taskList', 'content' => $content]], $index, $end, self::RICH);

		return $end + 1;
	}

	/**
	 * What every item of a bullet list is: a task, an item that loses its checkbox text, or an item as it is.
	 *
	 * @param list<array<string, mixed>> $raws
	 * @return list<int>
	 */
	private function roles(array $raws, bool $ordered): array
	{
		$total = count($raws);
		$roles = [];
		if ($ordered)
		{
			foreach ($raws as $raw)
			{
				$roles[] = $raw['kind'] === self::TASK_FULL ? self::ROLE_STRIP : self::ROLE_PLAIN;
			}

			return $roles;
		}

		$start = 0;
		while ($start < $total && $raws[$start]['kind'] === self::TASK_FULL)
		{
			$roles[] = self::ROLE_TASK;
			$start++;
		}
		if ($start === $total)
		{
			return $roles;
		}

		$allTaskLike = true;
		for ($i = $start; $i < $total; $i++)
		{
			$kind = $raws[$i]['kind'];
			if ($kind === self::TASK_NONE || ($kind === self::TASK_BARE && self::isLast($raws, $i)))
			{
				$allTaskLike = false;

				break;
			}
		}

		for ($i = $start; $i < $total; $i++)
		{
			$kind = $raws[$i]['kind'];
			if ($allTaskLike)
			{
				$roles[] = $kind === self::TASK_FULL ? self::ROLE_STRIP : self::ROLE_PLAIN;
			}
			elseif ($kind === self::TASK_FULL || ($kind === self::TASK_BARE && !self::isLast($raws, $i)))
			{
				$roles[] = $start > 0 ? self::ROLE_TASK_REST : self::ROLE_TASK;
			}
			else
			{
				$roles[] = self::ROLE_PLAIN;
			}
		}

		return $roles;
	}

	/**
	 * A box at the end of the last item is no task: nothing follows it, not even a line break.
	 *
	 * @param list<array<string, mixed>> $raws
	 */
	private static function isLast(array $raws, int $i): bool
	{
		return $i === count($raws) - 1 && count($raws[$i]['lines']) === 1;
	}

	private static function taskKind(string $rest): int
	{
		if (!isset($rest[2]) || $rest[0] !== '[' || $rest[2] !== ']')
		{
			return self::TASK_NONE;
		}
		$box = $rest[1];
		if ($box !== ' ' && $box !== 'x' && $box !== 'X')
		{
			return self::TASK_NONE;
		}
		$after = $rest[3] ?? '';
		if ($after === '')
		{
			return self::TASK_BARE;
		}

		return $after === ' ' || $after === "\t" ? self::TASK_FULL : self::TASK_NONE;
	}

	/**
	 * Reads the lines of the list item that starts at $position.
	 *
	 * @param list<string> $lines
	 * @param array<string, mixed> $marker
	 * @return array<string, mixed>
	 */
	private function readItem(
		array $lines,
		int $count,
		int $position,
		array $marker,
		bool $ordered,
		bool $laterInMixed,
		LineSet $set,
	): array
	{
		$indent = $marker['indent'];
		$width = $indent + 2;
		$rest = $marker['rest'];
		$kind = self::taskKind($rest);
		$full = !$ordered && $kind === self::TASK_FULL;
		$lazy = !$marker['empty'] && (!$full || $laterInMixed);
		$itemLines = [$rest];
		$fence = null;
		$limit = min(3, $marker['offset'] - 1);
		$open = self::leavesOpen($rest, $fence, $limit);
		$bare = [];
		$lazyLines = [];
		$closing = false;
		$before = false;
		$bytes = strlen($rest) + 1;
		$end = $position;
		$cursor = $position + 1;
		$blanks = 0;
		while ($cursor < $count)
		{
			$line = $lines[$cursor];
			if ($line === '' || LineTools::isBlank($line))
			{
				if ($marker['empty'] && $cursor === $position + 1)
				{
					break;
				}
				$itemLines[] = '';
				$open = false;
				$blanks++;
				$cursor++;

				continue;
			}

			$white = strspn($line, " \t");
			$tabs = $white > 0 ? substr_count($line, "\t", 0, $white) : 0;
			if ($tabs > 0 && $line[0] === ' ' || $tabs > 1)
			{
				// a tab counts as four columns wherever it stands
				$line = str_repeat(' ', $white + $tabs * 3) . substr($line, $white);
			}

			$lineIndent = LineTools::indent($line);
			if ($lineIndent >= $width)
			{
				$stripped = LineTools::stripIndent($line, $width);
				$itemLines[] = $stripped;
				$before = $open;
				$open = self::leavesOpen($stripped, $fence, $limit);
				$bytes += strlen($stripped) + 1;
				$blanks = 0;
				$end = $cursor;
				$cursor++;

				continue;
			}

			if (
				$lazy && $blanks === 0 && !self::endsItem($line, $marker['offset'])
				&& !($set->isLazy($cursor - 1) && !$set->isLazy($cursor))
			)
			{
				if (!$open)
				{
					$closing = true;

					break;
				}
				if ($lineIndent >= 4)
				{
					$bare[count($itemLines)] = true;
				}
				$lazyLines[count($itemLines)] = true;
				$itemLines[] = $line;
				$before = true;
				$bytes += strlen($line) + 1;
				$end = $cursor;
				$cursor++;

				continue;
			}

			break;
		}

		$trailing = 0;
		while ($itemLines !== [] && $itemLines[count($itemLines) - 1] === '' && count($itemLines) > 1)
		{
			array_pop($itemLines);
			$trailing++;
		}

		return [
			'lines' => $itemLines,
			'bare' => $bare,
			'lazy' => $lazyLines,
			'closing' => $closing && $before
				&& preg_match('/^ {0,3}-{3,}[ \t]*$/', $itemLines[count($itemLines) - 1]) === 1,
			'trailing' => $trailing,
			'kind' => $kind,
			'start' => $position,
			'end' => $end,
			'cursor' => $cursor,
			'bytes' => $bytes,
		];
	}

	/**
	 * The line without its first $width characters.
	 */
	private static function sliceChars(string $line, int $width): string
	{
		$position = 0;
		$length = strlen($line);
		for ($i = 0; $i < $width && $position < $length; $i++)
		{
			$size = ParagraphSlicing::charLength($line, $position);
			$position += $size > 0 ? $size : 1;
		}

		return (string)substr($line, $position);
	}

	/**
	 * Whether a line that is not indented enough ends the list item instead of going on with it.
	 */
	private static function endsItem(string $line, int $offset): bool
	{
		$bytes = 0;
		$indent = LineTools::indent($line, $bytes);
		if ($indent >= 4)
		{
			return false;
		}

		return ($line[$bytes] ?? '') === '>'
			|| LineTools::listMarker($line) !== null
			|| LineTools::isThematicBreak($line)
			|| LineTools::fenceOpening($line) !== null
			|| ($line[$bytes] ?? '') === '#'
			|| ($indent < $offset && LineTools::looksLikeHtml(substr($line, $bytes)));
	}

	/**
	 * Tells whether a line of an item lets a lazy line that follows it into the item, and keeps the fence
	 * state. A blank line and a line of code do not; nor does a line of `#`, a rule or a fence that stands no deeper
	 * than $limit in the item. Any other line does: a container in the item (a list, a quote) decides on its own
	 * whether the lazy line goes on in it.
	 *
	 * @param array{0: string, 1: int}|null $fence
	 */
	private static function leavesOpen(string $line, ?array &$fence, int $limit): bool
	{
		if ($fence !== null)
		{
			if (LineTools::closesFence($line, $fence[0], $fence[1]))
			{
				$fence = null;
			}

			return false;
		}

		$bytes = 0;
		$indent = LineTools::indent($line, $bytes);
		$char = $line[$bytes] ?? '';
		if ($indent >= 4 || $char === '')
		{
			return false;
		}
		$opening = LineTools::fenceOpening($line);
		if ($opening !== null)
		{
			$fence = [$opening[0], $opening[1]];

			return $indent > $limit;
		}
		if ($char === '#' || LineTools::isThematicBreak($line))
		{
			return $indent > $limit;
		}

		return true;
	}

	/**
	 * @param array<string, mixed> $raw
	 * @return array<string, mixed>
	 */
	private function plainItem(array $raw, bool $strip, bool $hasNext, int $depth): array
	{
		$lines = $raw['lines'];
		if ($strip)
		{
			$lines[0] = (string)preg_replace('/^\[[ xX]\][ \t]+/', '', $lines[0]);
		}
		if ($raw['closing'])
		{
			$lines[count($lines) - 1] = '===';
		}
		for ($i = $hasNext ? $raw['trailing'] : 0; $i > 0; $i--)
		{
			$lines[] = '';
		}

		$outer = $this->lastItem;
		$this->lastItem = !$hasNext;
		$inner = $this->blocks($lines, self::ITEM, $depth + 1, [], $raw['bare']);
		$this->lastItem = $outer;
		$nodes = $this->nodesOf($lines, $inner, self::ITEM);
		foreach ($nodes as $key => $node)
		{
			if ($node['type'] === 'heading')
			{
				$nodes[$key]['type'] = 'paragraph';
				unset($nodes[$key]['attrs']);
			}
		}
		if ($nodes === [])
		{
			$nodes = [['type' => 'paragraph']];
		}
		elseif (
			$lines[0] === '' && in_array($nodes[0]['type'], ['bulletList', 'orderedList', 'taskList'], true)
		)
		{
			array_unshift($nodes, ['type' => 'paragraph']);
		}

		return ['type' => 'listItem', 'content' => $nodes];
	}

	/**
	 * A task of a mixed list: the first line is a paragraph of its own, the other lines of the item are a text
	 * of their own once their common indent (in characters) and the blanks around them are cut off.
	 *
	 * @param array<string, mixed> $raw
	 * @param list<string> $source
	 * @return array<string, mixed>
	 */
	private function taskItem(array $raw, array $source, int $depth): array
	{
		$first = $raw['lines'][0];
		$checked = $first[1] !== ' ';
		$text = (string)substr($first, 3);
		$text = (string)substr($text, strspn($text, " \t"));
		$nodes = [self::paragraphNode($text)];
		$rest = array_slice($source, $raw['start'] + 1, $raw['end'] - $raw['start']);
		$common = PHP_INT_MAX;
		foreach ($rest as $key => $line)
		{
			if (LineTools::isBlank($line))
			{
				$rest[$key] = '';
			}
			else
			{
				$common = min($common, strspn($line, " \t"));
			}
		}
		if ($common !== PHP_INT_MAX)
		{
			foreach ($rest as $key => $line)
			{
				$rest[$key] = (string)substr($line, $common);
			}
			$rest = explode("\n", JsCompat::trim(implode("\n", $rest)));
			$inner = $this->blocks($rest, self::TASK, $depth + 1);
			foreach ($this->nodesOf($rest, $inner, self::TASK) as $node)
			{
				$nodes[] = $node;
			}
		}

		return ['type' => 'taskItem', 'attrs' => ['checked' => $checked], 'content' => $nodes];
	}
}
