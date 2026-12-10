<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content\Edit;

final class Splicer
{
	/**
	 * Indentation, blockquote markers, bullet or ordered list markers, task boxes and heading markers that may
	 * precede the content of a line.
	 */
	private const LINE_PREFIX = '/^(?:[ \t]|>|[-*+](?=[ \t])|\d{1,9}[.)](?=[ \t])'
		. '|\[[ xX]\](?=[ \t])|#{1,6}(?=[ \t]))*$/D';
	/** Every byte {@see LINE_PREFIX} may hold: a text with any other one is no prefix, and is not copied to tell. */
	private const LINE_PREFIX_BYTES = " \t>-*+0123456789.)[]xX#";

	/**
	 * Replaces the bytes [start, end) of the text.
	 */
	public static function replaceRange(string $text, int $start, int $end, string $replacement): string
	{
		return substr($text, 0, $start) . $replacement . substr($text, $end);
	}

	/**
	 * Markdown of the covering blocks with the matched ranges replaced, so the rest of the blocks survives.
	 * A result of only spaces, tabs and line feeds stands for removal of the blocks; control characters are text.
	 *
	 * @param list<array{0: MatchRange, 1: string}> $splices matches inside the blocks and their replacements, in the
	 *        order of the text, not overlapping
	 */
	public static function spliceBlocks(BlockLayout $layout, BlockRange $blocks, array $splices): string
	{
		$base = $layout->blocks[$blocks->fromIndex]->start;
		$limit = $layout->blocks[$blocks->toIndex - 1]->end;
		$text = $layout->getBlocksMarkdown($blocks->fromIndex, $blocks->toIndex);

		$ranges = [];
		foreach ($splices as [$match, $replacement])
		{
			$from = max($match->start, $base) - $base;
			$to = min($match->end, $limit) - $base;
			[$cutFrom, $cutTo] = $replacement === '' ? self::expandToWholeLines($text, $from, $to) : [$from, $to];

			$previous = count($ranges) - 1;
			if ($previous >= 0 && $cutFrom < $ranges[$previous][1])
			{
				// two removed lines next to each other claim the same line feed: neither may take the text of the other
				$cutFrom = max($cutFrom, $ranges[$previous][3]);
				$ranges[$previous][1] = min($ranges[$previous][1], $cutFrom);
			}
			$ranges[] = [$cutFrom, $cutTo, $replacement, $to];
		}

		// One pass over the text: a copy of the whole text per range would make many matches cost their number
		// times the size of the blocks.
		$result = '';
		$at = 0;
		foreach ($ranges as [$from, $to, $replacement])
		{
			$result .= substr($text, $at, $from - $at) . $replacement;
			$at = $to;
		}
		$result .= substr($text, $at);

		return trim($result, " \t\r\n") === '' ? '' : $result;
	}

	/**
	 * When the range covers the whole content of its first and last line (only a line prefix such as
	 * "> " or "- " and trailing whitespace are left outside), the range grows to the lines themselves
	 * and one line feed, so that removal does not leave a blank line that would split the block, nor a marker
	 * that would stay as an empty block.
	 *
	 * @return array{0: int, 1: int}
	 */
	private static function expandToWholeLines(string $text, int $start, int $end): array
	{
		$previousFeed = $start > 0 ? strrpos($text, "\n", $start - strlen($text) - 1) : false;
		$lineStart = $previousFeed === false ? 0 : $previousFeed + 1;
		$lineEnd = strpos($text, "\n", $end);
		$lineEnd = $lineEnd === false ? strlen($text) : $lineEnd;

		if (
			strspn($text, self::LINE_PREFIX_BYTES, $lineStart, $start - $lineStart) !== $start - $lineStart
			|| strspn($text, " \t\r", $end, $lineEnd - $end) !== $lineEnd - $end
			|| preg_match(self::LINE_PREFIX, substr($text, $lineStart, $start - $lineStart)) !== 1
		)
		{
			return [$start, $end];
		}

		if ($lineEnd < strlen($text))
		{
			return [$lineStart, $lineEnd + 1];
		}

		if ($lineStart > 0)
		{
			$lineStart--;
			if ($lineStart > 0 && $text[$lineStart - 1] === "\r")
			{
				$lineStart--;
			}
		}

		return [$lineStart, $lineEnd];
	}
}
