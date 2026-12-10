<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content\Edit;

/**
 * Which blocks of a range an edit really changes: the old and the new blocks are compared by their markdown, and a
 * block whose markdown is the same stays the element it was.
 *
 * Every distinct markdown gets an id through the keys of an array, so two texts are equal only when they are equal
 * byte for byte ("01" and "1" are two texts, not one number). The common head and tail are cut off; the rest goes
 * through the Myers algorithm with a limit of work: every diagonal looked at and every step along one is a unit.
 * When the limit runs out, the rest is one hunk of all its old blocks for all its new ones; the answer is the same
 * for the same input either way.
 */
final class BlockDiff
{
	public const MAX_DIFF_WORK = 4_000_000;

	private int $work = 0;

	public function __construct(private readonly int $maxWork = self::MAX_DIFF_WORK)
	{
	}

	/**
	 * @param list<string> $old markdown of the old blocks
	 * @param list<string> $new markdown of the new blocks
	 * @return list<BlockHunk> in the order of the blocks, neither overlapping nor touching
	 */
	public function diff(array $old, array $new): array
	{
		$this->work = 0;
		[$a, $b] = self::ids($old, $new);
		$n = count($a);
		$m = count($b);

		$head = 0;
		while ($head < $n && $head < $m && $a[$head] === $b[$head])
		{
			$head++;
		}
		$tail = 0;
		while ($tail < $n - $head && $tail < $m - $head && $a[$n - 1 - $tail] === $b[$m - 1 - $tail])
		{
			$tail++;
		}

		$a = array_slice($a, $head, $n - $head - $tail);
		$b = array_slice($b, $head, $m - $head - $tail);
		if ($a === [] && $b === [])
		{
			return [];
		}
		if ($a === [] || $b === [])
		{
			return [new BlockHunk($head, $n - $tail, $head, $m - $tail)];
		}

		$snakes = $this->snakes($a, $b);
		if ($snakes === null)
		{
			return [new BlockHunk($head, $n - $tail, $head, $m - $tail)];
		}

		return self::hunks($snakes, count($a), count($b), $head);
	}

	/**
	 * Units of work the last diff took.
	 */
	public function getWork(): int
	{
		return $this->work;
	}

	/**
	 * @param list<string> $old
	 * @param list<string> $new
	 * @return array{0: list<int>, 1: list<int>}
	 */
	private static function ids(array $old, array $new): array
	{
		// keys of a PHP array are compared as they are written, a numeric string turns into the same int only
		// when it is the canonical decimal form of that int, so the ids are as distinct as the texts
		$dictionary = [];
		$map = static function (string $markdown) use (&$dictionary): int
		{
			return $dictionary[$markdown] ??= count($dictionary);
		};

		return [array_map($map, $old), array_map($map, $new)];
	}

	/**
	 * Runs of equal blocks on a shortest way from the start of both lists to their end.
	 *
	 * @param list<int> $a
	 * @param list<int> $b
	 * @return list<array{0: int, 1: int, 2: int}>|null [x, y, length] in the order of the lists; null when the
	 *         limit of work ran out
	 */
	private function snakes(array $a, array $b): ?array
	{
		$n = count($a);
		$m = count($b);
		$v = [1 => 0];
		// the furthest x of every diagonal after every round, packed: the trace is what memory is spent on
		$trace = [];
		for ($d = 0, $max = $n + $m; $d <= $max; $d++)
		{
			for ($k = -$d; $k <= $d; $k += 2)
			{
				if (!$this->spend())
				{
					return null;
				}

				$x = ($k === -$d || ($k !== $d && $v[$k - 1] < $v[$k + 1])) ? $v[$k + 1] : $v[$k - 1] + 1;
				$y = $x - $k;
				while ($x < $n && $y < $m && $a[$x] === $b[$y])
				{
					if (!$this->spend())
					{
						return null;
					}
					$x++;
					$y++;
				}
				$v[$k] = $x;

				if ($x >= $n && $y >= $m)
				{
					return self::backtrack($trace, $d, $n, $m);
				}
			}
			$trace[$d] = self::pack($v, $d);
		}

		return null;
	}

	private function spend(): bool
	{
		if ($this->work >= $this->maxWork)
		{
			return false;
		}
		$this->work++;

		return true;
	}

	/**
	 * @param array<int, int> $v
	 */
	private static function pack(array $v, int $d): string
	{
		$row = [];
		for ($k = -$d; $k <= $d; $k += 2)
		{
			$row[] = $v[$k];
		}

		return pack('V*', ...$row);
	}

	/**
	 * @param array<int, string> $trace
	 * @return list<array{0: int, 1: int, 2: int}>
	 */
	private static function backtrack(array $trace, int $last, int $n, int $m): array
	{
		$snakes = [];
		$x = $n;
		$y = $m;
		for ($d = $last; $d > 0; $d--)
		{
			$previous = array_values(unpack('V*', $trace[$d - 1]));
			$at = static fn(int $k): int => $previous[intdiv($k + $d - 1, 2)];
			$k = $x - $y;
			$down = $k === -$d || ($k !== $d && $at($k - 1) < $at($k + 1));
			$previousK = $down ? $k + 1 : $k - 1;
			$previousX = $at($previousK);
			$previousY = $previousX - $previousK;
			$startX = $down ? $previousX : $previousX + 1;
			$startY = $down ? $previousY + 1 : $previousY;
			if ($x > $startX)
			{
				$snakes[] = [$startX, $startY, $x - $startX];
			}
			$x = $previousX;
			$y = $previousY;
		}
		if ($x > 0)
		{
			$snakes[] = [0, 0, $x];
		}

		return array_reverse($snakes);
	}

	/**
	 * @param list<array{0: int, 1: int, 2: int}> $snakes
	 * @return list<BlockHunk>
	 */
	private static function hunks(array $snakes, int $n, int $m, int $offset): array
	{
		$hunks = [];
		$x = 0;
		$y = 0;
		foreach ([...$snakes, [$n, $m, 0]] as [$snakeX, $snakeY, $length])
		{
			if ($snakeX > $x || $snakeY > $y)
			{
				$hunks[] = new BlockHunk($offset + $x, $offset + $snakeX, $offset + $y, $offset + $snakeY);
			}
			$x = $snakeX + $length;
			$y = $snakeY + $length;
		}

		return $hunks;
	}
}
