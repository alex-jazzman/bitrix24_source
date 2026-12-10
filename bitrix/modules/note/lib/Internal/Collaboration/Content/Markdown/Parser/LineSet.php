<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content\Markdown\Parser;

/**
 * The lines of one container (the document, the content of a quote, of a list item, of a callout) and the
 * answers about them that must not be searched for again at every line: where the closing lines of a
 * callout are.
 */
final class LineSet
{
	public readonly int $count;
	/** @var array{0: list<int>, 1: list<int>}|null */
	private ?array $closers = null;
	/** @var list<int>|null */
	private ?array $lazyList = null;

	/**
	 * @param list<string> $lines
	 * @param array<int, true> $lazy the lines that do not close a callout: they are not marked as the container is
	 * @param array<int, true> $bare the lines that only go on a paragraph and lose their leading blanks there
	 * @param array<int, true> $glue the lines that only go on a paragraph and lose their code indent there
	 * @param bool $continues the first line goes on with a paragraph of the text in front of the lines
	 */
	public function __construct(
		public readonly array $lines,
		private readonly array $lazy = [],
		public readonly array $bare = [],
		public readonly array $glue = [],
		public readonly bool $continues = false,
	)
	{
		$this->count = count($lines);
	}

	public function isLazy(int $index): bool
	{
		return isset($this->lazy[$index]);
	}

	/**
	 * The last line that carries the prefix of the container itself.
	 */
	public function lastStrict(): int
	{
		$index = $this->count - 1;
		while ($index > 0 && isset($this->lazy[$index]))
		{
			$index--;
		}

		return $index;
	}

	/**
	 * Whether a fence opening at the line may cut a paragraph: it is not the last line of what the container
	 * itself holds, or the container took it as a lazy line.
	 */
	public function fenceMayCut(int $index): bool
	{
		return isset($this->lazy[$index]) || $index < $this->lastStrict();
	}

	/**
	 * The nearest line at or after $from that closes a callout. Found in one pass over the lines for all the
	 * openings of the container, so a text of unclosed openings is read once. An opening that is a lazy line is
	 * closed by a lazy line, an opening of the container itself by one of its own lines with no lazy line between.
	 */
	public function closerFrom(int $from, bool $lazyOpening = false): ?int
	{
		$key = $lazyOpening ? 1 : 0;
		if ($this->closers === null)
		{
			$this->closers = [[], []];
			foreach ($this->lines as $index => $line)
			{
				if (LineTools::isCalloutClosing($line))
				{
					$this->closers[isset($this->lazy[$index]) ? 1 : 0][] = $index;
				}
			}
		}

		$list = $this->closers[$key];
		$low = 0;
		$high = count($list);
		while ($low < $high)
		{
			$middle = ($low + $high) >> 1;
			if ($list[$middle] < $from)
			{
				$low = $middle + 1;
			}
			else
			{
				$high = $middle;
			}
		}

		$close = $list[$low] ?? null;
		if ($close === null || $lazyOpening || $this->lazy === [])
		{
			return $close;
		}
		$this->lazyList ??= array_keys($this->lazy);
		$low = 0;
		$high = count($this->lazyList);
		while ($low < $high)
		{
			$middle = ($low + $high) >> 1;
			if ($this->lazyList[$middle] < $from)
			{
				$low = $middle + 1;
			}
			else
			{
				$high = $middle;
			}
		}

		return isset($this->lazyList[$low]) && $this->lazyList[$low] < $close ? null : $close;
	}
}
