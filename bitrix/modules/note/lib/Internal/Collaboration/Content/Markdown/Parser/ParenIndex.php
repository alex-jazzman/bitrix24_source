<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content\Markdown\Parser;

/**
 * The parentheses of a text, counted once: a backslash with the character after it is one piece and counts for
 * nothing. Answers about any stretch of the text in logarithmic time, so that a link address tried at every `](` of a
 * long line does not count the rest of the line again and again.
 */
final class ParenIndex
{
	/** @var list<int> the positions of the parentheses that count */
	private array $position = [];
	/** @var list<int> closing minus opening ones, up to and with the parenthesis */
	private array $balance = [];
	/** @var array<int, int> */
	private array $greater = [];
	/** @var array<int, int> */
	private array $smaller = [];
	private int $firstGreater = -1;
	private int $firstSmaller = -1;
	/** @var list<int> every `)`, escaped too */
	private array $anyClose = [];

	public function __construct(string $text)
	{
		// a loop rather than a list of matches: an array for each match of a long line is many times the text
		$length = strlen($text);
		$balance = 0;
		for ($at = strcspn($text, '\\()'); $at < $length; $at += strcspn($text, '\\()', $at))
		{
			$char = $text[$at];
			if ($char === '\\')
			{
				$at += 2;

				continue;
			}

			$balance += $char === ')' ? 1 : -1;
			$this->position[] = $at;
			$this->balance[] = $balance;
			if ($this->firstGreater < 0 && $balance > 0)
			{
				$this->firstGreater = count($this->position) - 1;
			}
			if ($this->firstSmaller < 0 && $balance < 0)
			{
				$this->firstSmaller = count($this->position) - 1;
			}
			$at++;
		}

		$count = count($this->position);
		$this->greater = $count > 0 ? array_fill(0, $count, -1) : [];
		$this->smaller = $this->greater;
		$up = [];
		$down = [];
		for ($index = $count - 1; $index >= 0; $index--)
		{
			$value = $this->balance[$index];
			while ($up !== [] && $this->balance[$up[count($up) - 1]] <= $value)
			{
				array_pop($up);
			}
			$this->greater[$index] = $up === [] ? -1 : $up[count($up) - 1];
			$up[] = $index;
			while ($down !== [] && $this->balance[$down[count($down) - 1]] >= $value)
			{
				array_pop($down);
			}
			$this->smaller[$index] = $down === [] ? -1 : $down[count($down) - 1];
			$down[] = $index;
		}

		for ($at = strpos($text, ')'); $at !== false; $at = strpos($text, ')', $at + 1))
		{
			$this->anyClose[] = $at;
		}
	}

	/**
	 * The first `)` from $from on that closes more than opened since $from, if it is before $to; -1 otherwise.
	 */
	public function firstExtraClose(int $from, int $to): int
	{
		$index = $this->next($this->before($from), true);

		return $index >= 0 && $this->position[$index] < $to ? $this->position[$index] : -1;
	}

	/**
	 * Closing minus opening parentheses from $from to $to.
	 */
	public function balance(int $from, int $to): int
	{
		return $this->balanceAt($this->before($to)) - $this->balanceAt($this->before($from));
	}

	/**
	 * The last `)`, escaped or not, from $from to $to; -1 if there is none.
	 */
	public function lastClose(int $from, int $to): int
	{
		$low = 0;
		$high = count($this->anyClose);
		while ($low < $high)
		{
			$middle = ($low + $high) >> 1;
			if ($this->anyClose[$middle] < $to)
			{
				$low = $middle + 1;
			}
			else
			{
				$high = $middle;
			}
		}

		return $low > 0 && $this->anyClose[$low - 1] >= $from ? $this->anyClose[$low - 1] : -1;
	}

	/**
	 * After the first `)` from $from on that is in no parentheses opened since $from, when no parentheses opened
	 * since $from go two levels deep before it; -1 otherwise.
	 */
	public function shallowEnd(int $from): int
	{
		$start = $this->before($from);
		$close = $this->next($start, true);
		$open = $this->next($start, false);
		$deep = $open >= 0 ? $this->smaller[$open] : -1;
		if ($close >= 0 && ($deep < 0 || $close < $deep))
		{
			return $this->position[$close] + 1;
		}

		return -1;
	}

	/**
	 * The last parenthesis before the position, -1 if there is none.
	 */
	private function before(int $position): int
	{
		$low = 0;
		$high = count($this->position);
		while ($low < $high)
		{
			$middle = ($low + $high) >> 1;
			if ($this->position[$middle] < $position)
			{
				$low = $middle + 1;
			}
			else
			{
				$high = $middle;
			}
		}

		return $low - 1;
	}

	private function balanceAt(int $index): int
	{
		return $index >= 0 ? $this->balance[$index] : 0;
	}

	/**
	 * The next parenthesis after $index (-1 is the start of the text) where the balance is greater or smaller.
	 */
	private function next(int $index, bool $greater): int
	{
		if ($index < 0)
		{
			return $greater ? $this->firstGreater : $this->firstSmaller;
		}

		return $greater ? $this->greater[$index] : $this->smaller[$index];
	}
}
