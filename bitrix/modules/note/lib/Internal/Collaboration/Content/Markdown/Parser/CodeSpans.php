<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content\Markdown\Parser;

/**
 * Finds the code spans of a line of text: a run of backticks and the next run of the same length.
 */
final class CodeSpans
{
	/**
	 * @return list<array{0: int, 1: int}> start and end (exclusive) of every span, in the order of the text
	 */
	public static function ranges(string $text): array
	{
		if (!str_contains($text, '`'))
		{
			return [];
		}

		$positions = [];
		$lengths = [];
		$size = strlen($text);
		for ($at = strcspn($text, '`'); $at < $size; $at += $run + strcspn($text, '`', $at + $run))
		{
			$run = strspn($text, '`', $at);
			$position = $at;
			$length = $run;
			$slashes = 0;
			while ($position - $slashes > 0 && $text[$position - $slashes - 1] === '\\')
			{
				$slashes++;
			}
			if ($slashes % 2 === 1)
			{
				// The first backtick is escaped and does not belong to the run.
				$position++;
				$length--;
				if ($length === 0)
				{
					continue;
				}
			}
			$positions[] = $position;
			$lengths[] = $length;
		}

		$total = count($positions);
		$next = array_fill(0, $total, -1);
		$last = [];
		for ($i = $total - 1; $i >= 0; $i--)
		{
			$next[$i] = $last[$lengths[$i]] ?? -1;
			$last[$lengths[$i]] = $i;
		}

		$ranges = [];
		$i = 0;
		while ($i < $total)
		{
			$close = $next[$i];
			if ($close < 0)
			{
				$i++;

				continue;
			}
			$ranges[] = [$positions[$i], $positions[$close] + $lengths[$close]];
			$i = $close + 1;
		}

		return $ranges;
	}
}
