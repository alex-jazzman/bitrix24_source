<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content\Markdown\Parser;

use Bitrix\Note\Internal\Collaboration\Content\Markdown\JsCompat;

/**
 * Reads a table: the header row, the delimiter row and the rows of the body. The text of the cells is left for
 * the inline parser; a cell becomes a list of paragraphs and attachments.
 */
final class TableReader
{
	/** A line of a table that is longer is not read as a table: the splitting of it is not worth the time. */
	public const MAX_LINE = 16384;
	/** Stands for an attachment while the marks of its cell are read: a letter for them, as in the editor. */
	public const ATTACHMENT_STAND_IN = "\u{E000}";

	private const ALIGNS = ['left' => true, 'center' => true, 'right' => true];

	public function __construct(private readonly ParseContext $context)
	{
	}

	/**
	 * What the header row and the delimiter row that follows it make: a table, perhaps after a paragraph of what
	 * stands left of its first cell, or a paragraph of the two rows that look like a table but are not one.
	 *
	 * @param list<string> $lines
	 * @param bool $exact only a header and a delimiter of equal width make a table, nothing is cut out of a row
	 * @return array{
	 *     before: string|null, text: string|null, header: list<string>, aligns: list<string>,
	 *     delimiter?: string, protect?: bool
	 * }|null
	 */
	public function shape(array $lines, int $start, int $count, bool $exact = false): ?array
	{
		if ($start + 1 >= $count)
		{
			return null;
		}

		$delimiterLine = $lines[$start + 1];
		$length = strlen($delimiterLine);
		if ($length === 0 || strspn($delimiterLine, " \t|:-") !== $length)
		{
			return null;
		}
		if (strpos($delimiterLine, '|') === false && strpos($delimiterLine, ':') === false)
		{
			return null;
		}

		$header = $lines[$start];
		if ($length > self::MAX_LINE || strlen($header) > self::MAX_LINE)
		{
			if (self::looksLikeDelimiter($delimiterLine))
			{
				$this->context->partial = true;
			}

			return null;
		}
		if (strspn($delimiterLine, ' ') > 3)
		{
			return null;
		}
		if (($header[strspn($header, ' ')] ?? '') === '[')
		{
			// a link definition is no header
			$definitions = [];
			if (ReferenceReader::extract($header, $definitions) === '')
			{
				return null;
			}
		}

		$aligns = self::delimiter($delimiterLine);
		if ($aligns === null && strpos($delimiterLine, '-') === false)
		{
			return null;
		}
		$columns = self::delimiterCells($delimiterLine);
		// the bars in code spans are kept from cutting cells only under a delimiter with a bar
		$protect = str_contains($delimiterLine, '|');
		$row = self::splitHeader($header, $protect);
		$width = count($row['cells']);
		if ($aligns !== null && $width === $columns)
		{
			return [
				'before' => null,
				'text' => null,
				'header' => $row['cells'],
				'aligns' => $aligns,
				'protect' => $protect,
			];
		}

		// A header that makes no table with its code spans makes it when they are not kept whole.
		$plain = $protect && strpos($header, '`') !== false ? self::splitHeader($header, false) : $row;
		$split = count($plain['cells']) > $width;
		if ($split && $width < $columns)
		{
			$row = $plain;
			$protect = false;
			$width = count($row['cells']);
			if ($aligns !== null && $width === $columns)
			{
				return [
					'before' => null,
					'text' => null,
					'header' => $row['cells'],
					'aligns' => $aligns,
					'protect' => false,
				];
			}
		}
		$exact = $exact && !$split;

		$last = strrpos($header, '|');
		if ($exact || $last === false || $last === 0 || strpos($delimiterLine, '|') === false)
		{
			return null;
		}

		if ($aligns !== null && $width > $columns)
		{
			$cut = $row['cuts'][$width - $columns - 1];
			$quoted = self::quoteText($header, $cut);
			if ($quoted !== null)
			{
				return [
					'before' => null,
					'text' => $quoted,
					'header' => [],
					'aligns' => [],
					'delimiter' => $delimiterLine,
				];
			}

			return [
				'before' => self::characters(substr($header, 0, $cut), true),
				'text' => null,
				'header' => array_slice($row['cells'], $width - $columns),
				'aligns' => $aligns,
			];
		}

		$text = self::quoteText($header, $last)
			?? self::characters(substr($header, 0, $last), false) . "\n" . substr($header, $last);

		return [
			'before' => null,
			'text' => $text,
			'header' => [],
			'aligns' => [],
			'delimiter' => $delimiterLine,
		];
	}

	/**
	 * Whether the line is a delimiter row: with a header above it, it ends the paragraph the header stands in even
	 * when the two do not make a table.
	 */
	public static function isDelimiterRow(string $line): bool
	{
		return $line !== '' && strspn($line, " \t|:-") === strlen($line) && self::delimiter($line) !== null;
	}

	/**
	 * A `>` among the characters that stand apart opens a quote there: it takes the rest of the header as one line.
	 */
	private static function quoteText(string $header, int $cut): ?string
	{
		$mark = strpos(substr($header, 0, $cut), '>');
		if ($mark === false || $mark === 0)
		{
			return null;
		}

		return self::characters(substr($header, 0, $mark), false) . "\n>\n" . substr($header, $mark + 1);
	}

	/**
	 * The characters of the text, each on a line of its own.
	 */
	private static function characters(string $text, bool $dropBlank): ?string
	{
		$parts = preg_split('//u', $text, -1, PREG_SPLIT_NO_EMPTY);
		if ($parts === false)
		{
			$parts = str_split($text);
		}
		if ($dropBlank)
		{
			while ($parts !== [] && trim($parts[count($parts) - 1], " \t") === '')
			{
				array_pop($parts);
			}
			if ($parts === [])
			{
				return null;
			}
		}

		return implode("\n", $parts);
	}

	/**
	 * The body of the table whose header and delimiter are read by {@see shape()}.
	 *
	 * @param list<string> $lines
	 * @param array{header: list<string>, aligns: list<string>, protect?: bool} $shape
	 * @return array{0: array<string, mixed>, 1: int} the table and the index of the line after it
	 */
	public function read(array $lines, int $start, int $count, array $shape): array
	{
		$aligns = $shape['aligns'];
		$headerCells = $shape['header'];
		$columns = count($aligns);

		$alignment = 'left';
		if (preg_match('/^<!--\s*b24-note-table-align:\s*([A-Za-z]*)\s*-->/', $headerCells[0], $marker) === 1)
		{
			$alignment = isset(self::ALIGNS[$marker[1]]) ? $marker[1] : 'left';
			$headerCells[0] = ltrim((string)substr($headerCells[0], strlen($marker[0])), " \t");
		}

		$protect = $shape['protect'] ?? true;
		$pipeInCode = false;
		foreach ($protect ? $headerCells : [] as $cell)
		{
			$pipeInCode = $pipeInCode || self::hasPipeInCode($cell);
		}

		$body = [];
		// the rows at the end of the body made of a line of blanks
		$blankRows = 0;
		$index = $start + 2;
		while ($index < $count)
		{
			$line = $lines[$index];
			$last = $index === $count - 1;
			if (preg_match('/^ {0,3}\t$/D', $line) === 1)
			{
				// a line of one tab is a row with empty cells, unless no line follows it
				$index++;
				if ($last)
				{
					break;
				}
				$body[] = array_fill(0, $columns, '');
				$blankRows++;

				continue;
			}
			if (LineTools::isBlank($line))
			{
				break;
			}
			$blank = JsCompat::trim($line) === '';
			if (self::endsTable($line, $last))
			{
				// The editor loses the first line of the block that follows a table with a pipe inside a code
				// span, or of the code right after the table with such a span in it.
				$index += $pipeInCode || ($protect && self::codeWithPipe($lines, $index, $count)) ? 1 : 0;

				break;
			}
			$pipeInCode = $pipeInCode || ($protect && self::hasPipeInCode($line));
			if (strlen($line) > self::MAX_LINE)
			{
				$this->context->partial = true;

				break;
			}

			$cells = self::splitRow($line, $protect);
			$size = count($cells);
			if ($size > $columns)
			{
				$cells = array_slice($cells, 0, $columns);
			}
			elseif ($size < $columns)
			{
				$cells = array_pad($cells, $columns, '');
			}
			$body[] = $cells;
			$blankRows = $blank ? $blankRows + 1 : 0;
			$index++;
			$this->context->madeNode();
		}
		if ($blankRows === count($body))
		{
			// a table with no body takes the lines of blanks after it, but they give no rows
			$body = [];
		}

		$rows = [];
		$headerEmpty = true;
		foreach ($headerCells as $cell)
		{
			if ($cell !== '')
			{
				$headerEmpty = false;

				break;
			}
		}
		if (!($headerEmpty && $body !== []))
		{
			$rows[] = $this->row($headerCells, $aligns, 'tableHeader');
		}
		foreach ($body as $cells)
		{
			$rows[] = $this->row($cells, $aligns, 'tableCell');
		}

		return [['type' => 'table', 'attrs' => ['alignment' => $alignment], 'content' => $rows], $index];
	}

	/**
	 * @return list<string>|null the alignment of every column ('' when not given)
	 */
	public static function delimiter(string $line): ?array
	{
		if (
			strspn($line, ' ') > 3
			|| strlen($line) > self::MAX_LINE
			|| strspn($line, ' |:-') !== strlen($line)
			|| (!str_contains($line, '|') && !str_contains($line, ':'))
		)
		{
			return null;
		}

		$text = trim($line, ' ');
		if ($text === '')
		{
			return null;
		}
		if ($text[0] === '|')
		{
			$text = substr($text, 1);
		}
		if ($text !== '' && $text[strlen($text) - 1] === '|')
		{
			$text = substr($text, 0, -1);
		}

		$aligns = [];
		foreach (explode('|', $text) as $part)
		{
			if (preg_match('/^ *(:?)-+(:?) *$/D', $part, $found) !== 1)
			{
				return null;
			}
			if ($found[1] !== '' && $found[2] !== '')
			{
				$aligns[] = 'center';
			}
			elseif ($found[1] !== '')
			{
				$aligns[] = 'left';
			}
			elseif ($found[2] !== '')
			{
				$aligns[] = 'right';
			}
			else
			{
				$aligns[] = '';
			}
		}

		return $aligns;
	}

	/**
	 * The number of the cells of a row of the delimiter kind, whether the row is a delimiter or not.
	 */
	private static function delimiterCells(string $line): int
	{
		$text = trim($line, " \t");
		if ($text !== '' && $text[0] === '|')
		{
			$text = substr($text, 1);
		}
		if ($text !== '' && $text[strlen($text) - 1] === '|')
		{
			$text = substr($text, 0, -1);
		}

		return substr_count($text, '|') + 1;
	}

	/**
	 * The cells of a header row and the places of the bars that separate them.
	 *
	 * @return array{cells: list<string>, cuts: list<int>}
	 */
	private static function splitHeader(string $line, bool $protect): array
	{
		$start = strspn($line, " \t");
		$end = strlen(rtrim($line, " \t"));
		if ($start < $end && $line[$start] === '|')
		{
			$start++;
			if ($start === $end)
			{
				// A lone bar is no cell.
				return ['cells' => [], 'cuts' => []];
			}
		}
		if ($end - 1 >= $start && $line[$end - 1] === '|' && !self::isEscaped($line, $end - 1))
		{
			$end--;
		}

		$text = (string)substr($line, $start, $end - $start);
		if (!str_contains($text, '|'))
		{
			return ['cells' => [self::cleanCell($text)], 'cuts' => []];
		}

		$ranges = $protect ? CodeSpans::ranges($text) : [];
		$rangeCount = count($ranges);
		$rangeIndex = 0;
		$cells = [];
		$cuts = [];
		$from = 0;
		$position = 0;
		while (($pipe = strpos($text, '|', $position)) !== false)
		{
			$position = $pipe + 1;
			while ($rangeIndex < $rangeCount && $ranges[$rangeIndex][1] <= $pipe)
			{
				$rangeIndex++;
			}
			if (
				($rangeIndex < $rangeCount && $ranges[$rangeIndex][0] <= $pipe)
				|| self::isEscaped($text, $pipe)
			)
			{
				continue;
			}

			$cells[] = self::cleanCell(substr($text, $from, $pipe - $from));
			$cuts[] = $start + $pipe;
			$from = $pipe + 1;
		}
		$cells[] = self::cleanCell((string)substr($text, $from));

		return ['cells' => $cells, 'cuts' => $cuts];
	}

	private static function looksLikeDelimiter(string $line): bool
	{
		return strspn($line, " \t|:-") === strlen($line) && str_contains($line, '|') && str_contains($line, '-');
	}

	/**
	 * Whether the lines of code from the given one up to a blank line have a code span with a bar in it.
	 *
	 * @param list<string> $lines
	 */
	private static function codeWithPipe(array $lines, int $index, int $count): bool
	{
		for (; $index < $count; $index++)
		{
			$line = $lines[$index];
			if (LineTools::isBlank($line) || LineTools::indent($line) < 4)
			{
				return false;
			}
			if (self::hasPipeInCode($line))
			{
				return true;
			}
		}

		return false;
	}

	/**
	 * Whether a line after the delimiter row ends the table: code, a quote, a heading, a rule, a fence
	 * with a line after it, a list marker and a blank after it (the number is 1 only), a block html tag.
	 */
	private static function endsTable(string $line, bool $last): bool
	{
		$bytes = 0;
		if (LineTools::indent($line, $bytes) >= 4)
		{
			return true;
		}
		$rest = (string)substr($line, $bytes);
		$first = $rest[0];
		if ($first === '>' || ($first === '#' && LineTools::atxHeading($line) !== null))
		{
			return true;
		}
		if (LineTools::isThematicBreak($line) || (!$last && LineTools::fenceOpening($line) !== null))
		{
			return true;
		}
		if (preg_match('/^(?:[-*+]|1[.)])[ \t]/', $rest) === 1)
		{
			return true;
		}

		return $bytes === 0 && LineTools::startsHtmlBlock($line, $last);
	}

	/**
	 * The cells of a row, trimmed, with the `\|` of the text turned into `|`.
	 *
	 * @return list<string>
	 */
	public static function splitRow(string $line, bool $protect = true): array
	{
		$text = trim($line, " \t");
		if ($text !== '' && $text[0] === '|')
		{
			$text = substr($text, 1);
		}
		$length = strlen($text);
		if ($length > 0 && $text[$length - 1] === '|' && !self::isEscaped($text, $length - 1))
		{
			$text = substr($text, 0, -1);
		}

		if (!str_contains($text, '|'))
		{
			return [self::cleanCell($text)];
		}

		$ranges = $protect ? CodeSpans::ranges($text) : [];
		$rangeCount = count($ranges);
		$rangeIndex = 0;
		$cells = [];
		$from = 0;
		$position = 0;
		while (($pipe = strpos($text, '|', $position)) !== false)
		{
			$position = $pipe + 1;
			while ($rangeIndex < $rangeCount && $ranges[$rangeIndex][1] <= $pipe)
			{
				$rangeIndex++;
			}
			if ($rangeIndex < $rangeCount && $ranges[$rangeIndex][0] <= $pipe)
			{
				continue;
			}
			if (self::isEscaped($text, $pipe))
			{
				continue;
			}

			$cells[] = self::cleanCell(substr($text, $from, $pipe - $from));
			$from = $pipe + 1;
		}
		$cells[] = self::cleanCell((string)substr($text, $from));

		return $cells;
	}

	private static function cleanCell(string $cell): string
	{
		$cell = JsCompat::trim($cell);

		return str_contains($cell, '\\|') ? str_replace('\\|', '|', $cell) : $cell;
	}

	public static function hasPipeInCode(string $text): bool
	{
		if (!str_contains($text, '|') || !str_contains($text, '`'))
		{
			return false;
		}
		// the spans go from left to right: the next bar after one span is searched again only past it
		$pipe = -1;
		foreach (CodeSpans::ranges($text) as [$from, $to])
		{
			if ($pipe < $from)
			{
				$pipe = strpos($text, '|', $from);
				if ($pipe === false)
				{
					return false;
				}
			}
			if ($pipe < $to)
			{
				return true;
			}
		}

		return false;
	}

	private static function isEscaped(string $text, int $position): bool
	{
		$slashes = 0;
		while ($position - $slashes > 0 && $text[$position - $slashes - 1] === '\\')
		{
			$slashes++;
		}

		return $slashes % 2 === 1;
	}

	/**
	 * @param list<string> $cells
	 * @param list<string> $aligns
	 * @return array<string, mixed>
	 */
	private function row(array $cells, array $aligns, string $type): array
	{
		$content = [];
		foreach ($cells as $index => $cell)
		{
			$attrs = ['colspan' => 1, 'rowspan' => 1, 'colwidth' => null, 'backgroundColor' => null];
			if ($aligns[$index] !== '')
			{
				$attrs['align'] = $aligns[$index];
			}
			$content[] = ['type' => $type, 'attrs' => $attrs, 'content' => $this->cellBlocks($cell)];
			// the cells are many nodes before the reader counts them: the memory is checked as they are made
			$this->context->madeNode();
		}

		return ['type' => 'tableRow', 'content' => $content];
	}

	/**
	 * @return list<array<string, mixed>>
	 */
	private function cellBlocks(string $text): array
	{
		if ($text === '')
		{
			return [['type' => 'paragraph']];
		}

		$blocks = [];
		foreach ($this->splitBreaks($text) as $part)
		{
			if ($part === '')
			{
				$blocks[] = ['type' => 'paragraph'];

				continue;
			}
			foreach ($this->splitAttachments($part) as $block)
			{
				$blocks[] = $block;
			}
		}

		return $blocks === [] ? [['type' => 'paragraph']] : $blocks;
	}

	/**
	 * @return list<string>
	 */
	private function splitBreaks(string $text): array
	{
		if (stripos($text, '<br') === false)
		{
			return [$text];
		}

		$found = self::breakTags($text);
		if ($found === [])
		{
			return [$text];
		}

		$ranges = CodeSpans::ranges($text);
		$rangeCount = count($ranges);
		$rangeIndex = 0;
		$parts = [];
		$from = 0;
		foreach ($found as $position => $size)
		{
			while ($rangeIndex < $rangeCount && $ranges[$rangeIndex][1] <= $position)
			{
				$rangeIndex++;
			}
			if ($rangeIndex < $rangeCount && $ranges[$rangeIndex][0] <= $position)
			{
				continue;
			}
			$parts[] = substr($text, $from, $position - $from);
			$from = $position + $size;
		}
		$parts[] = (string)substr($text, $from);

		$parts = array_map(JsCompat::trim(...), $parts);
		// the breaks at the edges of the cell are cut off
		while ($parts !== [] && $parts[0] === '')
		{
			array_shift($parts);
		}
		while ($parts !== [] && $parts[count($parts) - 1] === '')
		{
			array_pop($parts);
		}

		return $parts;
	}

	/**
	 * The tags `<br>`, `<br/>` and `<br />` in any case of the letters, without an array for each of them.
	 *
	 * @return array<int, int> the length of each tag by its position
	 */
	private static function breakTags(string $text): array
	{
		$found = [];
		for ($at = stripos($text, '<br'); $at !== false; $at = stripos($text, '<br', $at + 1))
		{
			$tail = substr($text, $at + 3, 3);
			if (str_starts_with($tail, '>'))
			{
				$found[$at] = 4;
			}
			elseif (str_starts_with($tail, '/>'))
			{
				$found[$at] = 5;
			}
			elseif ($tail === ' />')
			{
				$found[$at] = 6;
			}
		}

		return $found;
	}

	/**
	 * The attachments of a cell cut it into paragraphs, but the marks are read over the whole cell, as the editor does:
	 * `**a [[image fileId=1]] b**` is a bold "a ", the image and a bold " b". Such a cell is one paragraph with a
	 * stand-in for each attachment; `_split` keeps the paragraphs cut without the marks for the case a stand-in does
	 * not stay text {@see MarkdownReader::splitAtAttachments()}.
	 *
	 * @return list<array<string, mixed>>
	 */
	private function splitAttachments(string $text): array
	{
		if (!str_contains($text, '[[') && !str_contains($text, '){'))
		{
			return [['type' => 'paragraph', '_inline' => $text]];
		}

		$ranges = CodeSpans::ranges($text);
		$rangeCount = count($ranges);
		$rangeIndex = 0;
		$blocks = [];
		$joined = '';
		$from = 0;
		$position = 0;
		while (($open = strpos($text, '[', $position)) !== false)
		{
			$position = $open + 1;
			// `![x](u){..}` starts at the mark, `![[image fileId=1]]` at the bracket after it
			$found = null;
			foreach ($open > 0 && $text[$open - 1] === '!' ? [$open - 1, $open] : [$open] as $start)
			{
				while ($rangeIndex < $rangeCount && $ranges[$rangeIndex][1] <= $start)
				{
					$rangeIndex++;
				}
				if ($rangeIndex < $rangeCount && $ranges[$rangeIndex][0] <= $start)
				{
					continue;
				}

				$found = AssetMarker::at($text, $start) ?? EnrichedAsset::at($text, $start);
				if ($found !== null)
				{
					$open = $start;
					break;
				}
			}
			if ($found === null)
			{
				continue;
			}

			$before = substr($text, $from, $open - $from);
			if (trim($before, " \t") !== '')
			{
				$blocks[] = ['type' => 'paragraph', '_inline' => $before];
			}
			$joined .= $before . self::ATTACHMENT_STAND_IN;
			$blocks[] = $found[0];
			$from = $open + $found[1];
			$position = $from;
		}

		$rest = (string)substr($text, $from);
		if ($blocks === [])
		{
			return [['type' => 'paragraph', '_inline' => $text]];
		}
		if (trim($rest, " \t") !== '')
		{
			$blocks[] = ['type' => 'paragraph', '_inline' => $rest];
		}
		if (str_contains($text, "\u{E000}"))
		{
			return $blocks;
		}

		return [['type' => 'paragraph', '_inline' => $joined . $rest, '_split' => $blocks]];
	}
}
