<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content\Markdown\Parser;

/**
 * How many empty paragraphs a run of blank lines stands for. The count depends on the line breaks of the
 * run, on where the run is (between two blocks, at the start or at the end of the content) and on the group of the
 * block in front of it.
 *
 * A series is a run of line breaks with nothing between them: a line of spaces or tabs ends it. Every two breaks
 * of a series are one paragraph.
 */
final class EmptyParagraphs
{
	/** A paragraph, a rule, code, a quote, a list. */
	public const PLAIN = 0;
	/** A heading, a link definition, a table. */
	public const HEADED = 1;
	/** A task, a callout, an attachment. */
	public const RICH = 2;

	/**
	 * @param list<string> $lines
	 * @param int $from the first blank line after the previous block
	 * @param int $to the last blank line before the next block
	 * @param int $group the group of the previous block
	 * @param bool $beforeTask the next block is a block of tasks
	 */
	public static function between(
		array $lines,
		int $from,
		int $to,
		int $group,
		bool $beforeTask = false,
		bool $table = false,
	): int
	{
		if ($table)
		{
			$from = self::skipTabLines($lines, $from, $to + 1);
		}
		$series = [];
		$current = 1;
		for ($index = $from; $index <= $to; $index++)
		{
			if ($lines[$index] !== '')
			{
				$series[] = $current;
				$current = 0;
			}
			$current++;
		}
		$series[] = $current;

		if ($beforeTask && count($series) > 1)
		{
			// the series next to the task does not count
			array_pop($series);
		}
		if ($group === self::RICH)
		{
			$series[0] = max(0, $series[0] - 1);
		}
		elseif ($group === self::HEADED && count($series) > 1)
		{
			array_shift($series);
		}

		return max(0, self::sum($series) - 1);
	}

	/**
	 * @param list<string> $lines
	 * @param int $last the last line of the last block
	 * @param int $group the group of the last block
	 */
	public static function atEnd(array $lines, int $last, int $group, bool $table = false): int
	{
		$count = count($lines);
		$from = $last + 1;
		if ($table)
		{
			$from = self::skipTabLines($lines, $from, $count);
		}
		if ($from >= $count)
		{
			return 0;
		}

		// the last line ends with no line break: it only closes the series
		$series = [];
		$current = 1;
		$spaced = 0;
		for ($index = $from; $index < $count; $index++)
		{
			if ($lines[$index] !== '')
			{
				$series[] = $current;
				$current = 0;
				$spaced++;
			}
			if ($index < $count - 1)
			{
				$current++;
			}
		}
		$series[] = $current;

		$tail = $count - $from;
		$closing = $lines[$count - 1];
		if ($group === self::RICH)
		{
			if (($tail === 1 && strlen($closing) === 1) || ($tail === 2 && $spaced === 0))
			{
				return 1;
			}
			$series[0] = max(0, $series[0] - 1);

			return self::sum($series);
		}
		if ($group === self::HEADED && $spaced > 0)
		{
			if ($spaced > 1 || $closing === '')
			{
				array_shift($series);

				return self::sum($series);
			}
			if ($table && $tail === 1)
			{
				return 0;
			}

			// a line of one blank at the very end counts as one more line break, a longer one wipes the run out
			return strlen($closing) === 1 ? intdiv($series[0] + 1, 2) : 0;
		}

		return self::sum($series);
	}

	/**
	 * @param list<string> $lines
	 * @param int $firstLine the first line of the first block, or the number of lines when there is no block
	 */
	public static function atStart(array $lines, int $firstLine): int
	{
		$sum = 0;
		$series = 0;
		for ($index = 0; $index < $firstLine; $index++)
		{
			if ($lines[$index] !== '')
			{
				$sum += intdiv($series, 2);
				$series = 0;
			}
			$series++;
		}

		return $sum + intdiv($series, 2);
	}

	/**
	 * The lines of spaces ending with one tab right after a table belong to the table.
	 *
	 * @param list<string> $lines
	 */
	private static function skipTabLines(array $lines, int $from, int $to): int
	{
		while ($from < $to && preg_match('/^ *\t$/D', $lines[$from]) === 1)
		{
			$from++;
		}

		return $from;
	}

	/**
	 * @param list<int> $series
	 */
	private static function sum(array $series): int
	{
		$sum = 0;
		foreach ($series as $length)
		{
			$sum += intdiv($length, 2);
		}

		return $sum;
	}
}
