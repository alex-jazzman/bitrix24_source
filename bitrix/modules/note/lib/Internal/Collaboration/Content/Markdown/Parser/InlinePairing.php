<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content\Markdown\Parser;

/**
 * Pairing of the delimiters (emphasis, strikethrough, underline, highlight, colour markers) for {@see InlineParser}.
 *
 * Delimiters are resolved from left to right: one that can open looks for the delimiter that closes it. For `*` and
 * `_` the runs are counted: every run that only opens adds its length to what has to be closed and every run that
 * closes takes its length off. The pair found is cut out and its content is resolved on its own as an independent
 * text, so what stays inside is paired again there; the rest of a closing run starts a text of its own.
 */
trait InlinePairing
{
	private const FLAG_OPEN = 1;
	private const FLAG_CLOSE = 2;
	private const FLAG_BOTH = 4;
	private const FLAG_OPEN_SHORT = 8;
	private const MAX_NEST = 64;

	/** @var list<int> */
	private array $dPlain = [];
	/** @var array<int, list<array{0: int, 1: int}>> */
	private array $runCut = [];
	/** @var array<int, list<array{0: int, 1: int, 2: string}>> */
	private array $runMark = [];
	/** @var array<int, list<array{0: string, 1: list<array<string, mixed>>}>> */
	private array $pieces = [];

	/** @var list<int> */
	private array $xId = [];
	/** @var list<int> */
	private array $xPos = [];
	/** @var list<int> */
	private array $xLen = [];
	/** @var list<string> */
	private array $xChar = [];
	/** @var list<int> */
	private array $xNext = [];
	/** @var list<int> */
	private array $xRank = [];
	/** @var array<int, int> */
	private array $xFlags = [];
	/** @var array<string, list<int>> */
	private array $xList = [];
	/** @var array<string, array{0: list<int>, 1: list<int>}> */
	private array $xPotential = [];
	private int $xFrom = 0;
	private int $xTo = 0;
	private int $xBudget = 0;

	private function resetEmphasis(): void
	{
		$this->dPlain = [];
		$this->runCut = [];
		$this->runMark = [];
		$this->pieces = [];
	}

	/**
	 * Pairs the delimiters that come after the delimiter $bottom within the text from $from to $to.
	 */
	private function planPairs(int $bottom, int $from, int $to): void
	{
		$this->xId = [];
		$this->xPos = [];
		$this->xLen = [];
		$this->xChar = [];
		$this->xNext = [];
		$this->xRank = [];
		$this->xFlags = [];
		$this->xList = [];
		$this->xPotential = [];
		$this->xFrom = $from;
		$this->xTo = $to;
		$last = [];
		for ($id = $bottom >= 0 ? $this->dNext[$bottom] : $this->dHead; $id >= 0; $id = $this->dNext[$id])
		{
			$char = $this->dChar[$id];
			$index = count($this->xId);
			$this->xId[] = $id;
			$this->xPos[] = $this->dPos[$id];
			$this->xLen[] = $this->dOrig[$id];
			$this->xChar[] = $char;
			$this->xNext[] = -1;
			$this->xRank[] = count($this->xList[$char] ?? []);
			$this->xList[$char][] = $index;
			if (isset($last[$char]))
			{
				$this->xNext[$last[$char]] = $index;
			}
			$last[$char] = $index;
		}

		$count = count($this->xId);
		if ($count === 0)
		{
			return;
		}

		$this->xBudget = 2048 + 8 * $count;
		$this->resolveFrame($from, $to, null, 0, $count - 1, null, 0);

		foreach ($this->xId as $id)
		{
			$this->unlink($id);
		}
	}

	/**
	 * A frame is a text from $from to $to: the rest of a run in front ($lead), the delimiters $first to $last as they
	 * are and the rest of a run behind ($tail). A run is [index, position, length].
	 *
	 * @param array{0: int, 1: int, 2: int}|null $lead
	 * @param array{0: int, 1: int, 2: int}|null $tail
	 */
	private function resolveFrame(
		int $from,
		int $to,
		?array $lead,
		int $first,
		int $last,
		?array $tail,
		int $depth,
	): void
	{
		while (true)
		{
			$paired = false;
			$x = $lead !== null ? $first - 1 : $first;
			$stop = $tail !== null ? $last + 1 : $last;
			for (; $x <= $stop; $x++)
			{
				if ($this->xBudget <= 0)
				{
					return;
				}

				if ($lead !== null && $x === $first - 1)
				{
					$run = $lead;
				}
				elseif ($tail !== null && $x === $last + 1)
				{
					$run = $tail;
				}
				else
				{
					$run = [$x, $this->xPos[$x], $this->xLen[$x]];
				}

				$flags = $this->runFlags($run[0], $run[1], $run[2], $from, $to);
				if (($flags & self::FLAG_OPEN) === 0 || isset($this->dMix[$this->xId[$run[0]]]))
				{
					continue;
				}

				$char = $this->xChar[$run[0]];
				$emphasis = $char === '*' || $char === '_';
				$pair = $emphasis
					? $this->findEmphasis($run, $x, $flags, $from, $to, $first, $last, $tail)
					: $this->findSimple($run, $x, $from, $to, $last);
				if ($pair === null)
				{
					continue;
				}

				[$length, $closer, $closerIndex, $taken] = $pair;
				$closerIsTail = $tail !== null && $closerIndex === $last + 1;
				if ($emphasis)
				{
					$spent = min($length, $taken);
					$strip = $spent % 2 === 1 ? 1 : 2;
					$runEnd = $run[1] + $run[2];
					$contentFrom = $runEnd - $length + $strip;
					$contentTo = $closer[1] + $taken - $strip;
					$leftover = $contentFrom < $runEnd ? [$run[0], $contentFrom, $runEnd - $contentFrom] : null;
					$inside = $closer[1] < $contentTo ? [$closer[0], $closer[1], $contentTo - $closer[1]] : null;
				}
				else
				{
					$contentFrom = $run[1] + $run[2];
					$contentTo = $closer[1];
					$leftover = null;
					$inside = null;
				}

				if ($depth < self::MAX_NEST)
				{
					$this->resolveFrame(
						$contentFrom,
						$contentTo,
						$leftover,
						$lead !== null && $x === $first - 1 ? $first : $x + 1,
						$closerIsTail ? $last : $closerIndex - 1,
						$inside,
						$depth + 1,
					);
				}

				if ($emphasis)
				{
					$this->recordEmphasis($run, $length, $closer, $taken);
				}
				else
				{
					$this->recordSimple($run, $closer, $char);
				}

				$rest = $closer[2] - $taken;
				$from = $closer[1] + $taken;
				$lead = $rest > 0 ? [$closer[0], $from, $rest] : null;
				if ($closerIsTail)
				{
					$first = $last + 1;
					$tail = null;
				}
				else
				{
					$first = $closerIndex + 1;
				}
				$paired = true;

				break;
			}

			if (!$paired)
			{
				return;
			}
		}
	}

	/**
	 * How many backslashes stand right before the position.
	 */
	private function slashesBefore(int $position): int
	{
		$count = 0;
		while ($position - $count > 0 && $this->text[$position - $count - 1] === '\\')
		{
			$count++;
		}

		return $count;
	}

	/**
	 * Whether the delimiter lies in a zone that the frame from $from to $to holds whole: a zone cut by the
	 * edge of a pair is no zone in the content of the pair.
	 */
	private function inZone(int $id, int $from, int $to): bool
	{
		return $this->dZone[$id] && $this->dZoneFrom[$id] >= $from && $this->dZoneTo[$id] <= $to;
	}

	/**
	 * The flags of a delimiter of $length characters at $position in the frame: it opens, closes, does both by the
	 * shape of its neighbours (a frame is a text of its own: nothing is outside it).
	 */
	private function runFlags(int $index, int $position, int $length, int $from, int $to): int
	{
		$id = $this->xId[$index];
		if (
			$position === $this->xPos[$index]
			&& $length === $this->xLen[$index]
			&& $position > $from
			&& $position + $length < $to
			&& $this->text[$position - 1] !== '_'
		)
		{
			// The edges of the frame do not touch the run: it is what it was in the whole text.
			return $this->xFlags[$index] ??= $this->computeFlags($index, $position, $length, $from, $to);
		}

		return $this->computeFlags($index, $position, $length, $from, $to);
	}

	private function computeFlags(int $index, int $position, int $length, int $from, int $to): int
	{
		$char = $this->xChar[$index];
		$id = $this->xId[$index];
		if ($char === '+' || $char === '=')
		{
			return self::FLAG_OPEN | self::FLAG_CLOSE;
		}
		if ($char === 'c')
		{
			return ($this->dOpen[$id] ? self::FLAG_OPEN : 0) | ($this->dClose[$id] ? self::FLAG_CLOSE : 0);
		}

		$text = $this->text;
		$end = $position + $length;
		$beforeStd = $position <= $from
			? self::CLASS_SPACE
			: (isset($this->unitEnds[$position]) ? self::CLASS_PUNCT : $this->classBefore($position));
		$afterStd = $end < $to ? $this->classAfter($end) : self::CLASS_SPACE;

		$floor = max($from, $this->dPlain[$id]);
		$at = $position - 1;
		while ($at >= $floor && $text[$at] === '_')
		{
			$at--;
		}
		if ($at < $floor)
		{
			$previous = true;
		}
		elseif ($text[$at] === '*')
		{
			$previous = false;
		}
		else
		{
			$class = $this->classBefore($at + 1);
			$previous = $class === self::CLASS_SPACE || $class === self::CLASS_PUNCT;
		}

		$flags = 0;
		if ($char === '~')
		{
			$open = $afterStd !== self::CLASS_SPACE && ($afterStd !== self::CLASS_PUNCT || $previous);
			$close = $beforeStd !== self::CLASS_SPACE
				&& (
					$beforeStd !== self::CLASS_PUNCT
					|| $afterStd === self::CLASS_SPACE
					|| $afterStd === self::CLASS_PUNCT
				);
			$both = false;
		}
		elseif ($char === '*')
		{
			$tildeBefore = $position > $from && $text[$position - 1] === '~'
				&& $this->slashesBefore($position - 1) % 2 === 0;
			$tildeAfter = $end < $to && $text[$end] === '~';
			$before = $tildeBefore ? self::CLASS_OTHER : $beforeStd;
			$after = $tildeAfter ? self::CLASS_OTHER : $afterStd;
			$open = $after !== self::CLASS_SPACE && ($after !== self::CLASS_PUNCT || $previous);
			$close = $before !== self::CLASS_SPACE
				&& ($before !== self::CLASS_PUNCT || $after === self::CLASS_SPACE || $after === self::CLASS_PUNCT);
			$both = $close && $after !== self::CLASS_SPACE
				&& ($after !== self::CLASS_PUNCT || $before === self::CLASS_SPACE || $before === self::CLASS_PUNCT);
			if ($after !== self::CLASS_SPACE && $after !== self::CLASS_PUNCT)
			{
				$flags |= self::FLAG_OPEN_SHORT;
			}
		}
		else
		{
			$tildeAfter = $end < $to && $text[$end] === '~';
			$after = $tildeAfter ? self::CLASS_OTHER : $afterStd;
			$leftOpen = $after !== self::CLASS_SPACE && ($after !== self::CLASS_PUNCT || $previous);
			$leftStd = $afterStd !== self::CLASS_SPACE && ($afterStd !== self::CLASS_PUNCT || $previous);
			$right = $beforeStd !== self::CLASS_SPACE
				&& ($beforeStd !== self::CLASS_PUNCT
					|| $afterStd === self::CLASS_SPACE
					|| $afterStd === self::CLASS_PUNCT);
			$open = $leftOpen && (!$right || $beforeStd === self::CLASS_PUNCT);
			$close = $right && (!$leftStd || $afterStd === self::CLASS_PUNCT);
			$leftPlain = $after !== self::CLASS_SPACE
				&& (
					$after !== self::CLASS_PUNCT
					|| $beforeStd === self::CLASS_SPACE
					|| $beforeStd === self::CLASS_PUNCT
				);
			$both = $close && $leftPlain && ($beforeStd === self::CLASS_PUNCT || !$right);
			if ($open)
			{
				$flags |= self::FLAG_OPEN_SHORT;
			}
		}

		if ($open)
		{
			$flags |= self::FLAG_OPEN;
		}
		if ($close)
		{
			$flags |= self::FLAG_CLOSE;
		}
		if ($both)
		{
			$flags |= self::FLAG_BOTH;
		}

		return $flags;
	}

	/**
	 * The closer of a delimiter that is not a run of `*` or `_`: the nearest one of the same kind. Strikethrough
	 * counts the openers of its own length between, colour markers too; underline and highlight need a text between.
	 *
	 * @param array{0: int, 1: int, 2: int} $run
	 * @return array{0: int, 1: array{0: int, 1: int, 2: int}, 2: int, 3: int}|null
	 */
	private function findSimple(array $run, int $place, int $from, int $to, int $last): ?array
	{
		[$index, $position, $length] = $run;
		$char = $this->xChar[$index];
		$depth = 0;
		for ($next = $this->xNext[$place]; $next >= 0 && $next <= $last; $next = $this->xNext[$next])
		{
			if (--$this->xBudget < 0)
			{
				return null;
			}

			if ($char === '+' || $char === '=')
			{
				if ($this->xPos[$next] > $position + 2)
				{
					return [$length, [$next, $this->xPos[$next], $this->xLen[$next]], $next, $this->xLen[$next]];
				}

				continue;
			}

			$id = $this->xId[$next];
			if (
				($char === '~' && $this->xLen[$next] !== $length)
				|| ($this->dZone[$id] && $this->inZone($id, $from, $to))
			)
			{
				continue;
			}

			$flags = $this->runFlags($next, $this->xPos[$next], $this->xLen[$next], $from, $to);
			if (($flags & self::FLAG_CLOSE) !== 0)
			{
				if ($depth === 0)
				{
					return [$length, [$next, $this->xPos[$next], $this->xLen[$next]], $next, $this->xLen[$next]];
				}
				$depth--;
			}
			elseif (($flags & self::FLAG_OPEN) !== 0)
			{
				$depth++;
			}
		}

		return null;
	}

	/**
	 * Looks for the run that closes the opening run: the longest part of the run that has a closer is taken.
	 *
	 * @param array{0: int, 1: int, 2: int} $run
	 * @param array{0: int, 1: int, 2: int}|null $tail
	 * @return array{0: int, 1: array{0: int, 1: int, 2: int}, 2: int, 3: int}|null length of the opener taken, closer,
	 *     its place in the frame and how many characters of it are taken
	 */
	private function findEmphasis(
		array $run,
		int $place,
		int $flags,
		int $from,
		int $to,
		int $first,
		int $last,
		?array $tail,
	): ?array
	{
		[$index, $position, $length] = $run;
		$char = $this->xChar[$index];
		$hidden = null;
		$hiddenChecked = false;

		for ($s = $length; $s >= 1; $s--)
		{
			if ($s < $length && ($flags & self::FLAG_OPEN_SHORT) === 0 && $char === '*')
			{
				continue;
			}
			if ($this->xBudget <= 0)
			{
				return null;
			}

			if (!$hiddenChecked)
			{
				$hidden = $this->hiddenRange($char, $position, $to);
				$hiddenChecked = true;
				$slack = 2 * max($tail !== null ? $tail[2] : 0, $last >= $first ? $this->xLen[$last] : 0);
			}

			if ($hidden === null)
			{
				// The runs after the opener cannot pay for it even at the best: no need to count.
				[$potential, $greatest] = $this->potential($char, $s % 3);
				$rank = $this->xRank[$index];
				if (($greatest[$rank + 1] ?? PHP_INT_MIN) - $potential[$rank] + $slack < $s)
				{
					continue;
				}
			}

			$total = 0;
			$open = 0;
			$skipped = 0;
			if ($place > $last)
			{
				$walk = -1;
			}
			elseif ($place < $first)
			{
				$walk = $this->nextFrom($index, $first);
			}
			else
			{
				$walk = $this->xNext[$place];
			}
			$tailPending = $tail !== null && $place <= $last && $this->xChar[$tail[0]] === $char;
			while (true)
			{
				if ($walk >= 0 && $walk <= $last)
				{
					$entry = [$walk, $this->xPos[$walk], $this->xLen[$walk]];
					$walkIndex = $walk;
					$walk = $this->xNext[$walk];
				}
				elseif ($tailPending)
				{
					$entry = $tail;
					$walkIndex = $last + 1;
					$tailPending = false;
				}
				else
				{
					break;
				}

				if (--$this->xBudget < 0)
				{
					return null;
				}

				[$otherIndex, $otherPosition, $otherLength] = $entry;
				$otherId = $this->xId[$otherIndex];
				if ($this->dZone[$otherId] && $this->inZone($otherId, $from, $to))
				{
					continue;
				}
				if ($hidden !== null && $otherPosition >= $hidden[0] && $otherPosition < $hidden[1])
				{
					continue;
				}

				$otherFlags = $this->runFlags($otherIndex, $otherPosition, $otherLength, $from, $to);
				$opens = ($otherFlags & self::FLAG_OPEN) !== 0;
				$closes = ($otherFlags & self::FLAG_CLOSE) !== 0;
				if ($opens && !$closes)
				{
					$open += $otherLength;

					continue;
				}
				if (!$closes)
				{
					continue;
				}
				if (
					($otherFlags & self::FLAG_BOTH) !== 0
					&& ($s + $otherLength) % 3 === 0
					&& !($s % 3 === 0 && $otherLength % 3 === 0)
				)
				{
					$skipped += $otherLength;

					continue;
				}

				$before = $total;
				$total += $otherLength;
				if ($total >= $s + $open)
				{
					return [$s, $entry, $walkIndex, min($otherLength, $s + $open - $before + $skipped)];
				}
			}
		}

		return null;
	}

	/**
	 * What the runs of one kind that come later can pay for an opener of a length of the class $class: the sum of the
	 * lengths of the runs that close minus the sum of the lengths of the runs that only open, counted from the start
	 * of the text, and the greatest of these sums from every run to the end.
	 *
	 * @return array{0: list<int>, 1: list<int>}
	 */
	private function potential(string $char, int $class): array
	{
		$key = $char . $class;
		if (isset($this->xPotential[$key]))
		{
			return $this->xPotential[$key];
		}

		$potential = [];
		$sum = 0;
		foreach ($this->xList[$char] as $index)
		{
			$length = $this->xLen[$index];
			if ($this->dZone[$this->xId[$index]])
			{
				// in a frame inside, a run of a zone may close: counted as if it did, the bound stays a bound
				$flags = $this->runFlags($index, $this->xPos[$index], $length, $this->xFrom, $this->xTo);
				$sum += ($flags & self::FLAG_CLOSE) !== 0 ? $length : 0;
			}
			else
			{
				$flags = $this->runFlags($index, $this->xPos[$index], $length, $this->xFrom, $this->xTo);
				$closes = ($flags & self::FLAG_CLOSE) !== 0;
				if (($flags & self::FLAG_OPEN) !== 0 && !$closes)
				{
					$sum -= $length;
				}
				elseif (
					$closes
					&& !(
						($flags & self::FLAG_BOTH) !== 0
						&& ($class + $length) % 3 === 0
						&& !($class === 0 && $length % 3 === 0)
					)
				)
				{
					$sum += $length;
				}
			}
			$potential[] = $sum;
		}

		$greatest = [];
		$top = PHP_INT_MIN;
		for ($i = count($potential) - 1; $i >= 0; $i--)
		{
			$top = max($top, $potential[$i]);
			$greatest[$i] = $top;
		}

		return $this->xPotential[$key] = [$potential, $greatest];
	}

	/**
	 * The first run of the same kind as the run $index that is not before $first.
	 */
	private function nextFrom(int $index, int $first): int
	{
		$next = $this->xNext[$index];
		while ($next >= 0 && $next < $first)
		{
			$next = $this->xNext[$next];
		}

		return $next;
	}

	/**
	 * After a run of one kind, `__` then a single `*` then `__` (or `**`, `_`, `**` after a run of `_`) are not seen
	 * by the closers of the run: nothing from the first double run to the end of the second one can close it.
	 *
	 * @return array{0: int, 1: int}|null
	 */
	private function hiddenRange(string $char, int $position, int $limit): ?array
	{
		$text = $this->text;
		$other = $char === '*' ? '_' : '*';
		$at = $position + strspn($text, $char, $position);
		$at += strcspn($text, '*_', $at);
		$from = $at;
		if (($text[$at] ?? '') !== $other || strspn($text, $other, $at) !== 2)
		{
			return null;
		}
		$at += 2;
		$at += strcspn($text, '*_', $at);
		if (($text[$at] ?? '') !== $char || strspn($text, $char, $at) !== 1)
		{
			return null;
		}
		$at++;
		$at += strcspn($text, '*_', $at);
		if (($text[$at] ?? '') !== $other || strspn($text, $other, $at) < 2 || $at + 2 > $limit)
		{
			return null;
		}

		return [$from, $at + 2];
	}

	/**
	 * Takes the pair of runs into the accounts: the group over the items between the runs, the characters of the
	 * runs that are spent or marked.
	 *
	 * @param array{0: int, 1: int, 2: int} $opener
	 * @param array{0: int, 1: int, 2: int} $closer
	 */
	private function recordEmphasis(array $opener, int $length, array $closer, int $taken): void
	{
		$spent = min($length, $taken);
		$strip = $spent % 2 === 1 ? 1 : 2;
		$mark = ['type' => $strip === 1 ? 'italic' : 'bold'];
		$openId = $this->xId[$opener[0]];
		$closeId = $this->xId[$closer[0]];
		$openEnd = $opener[1] + $opener[2];
		$prefixEnd = $openEnd - $length;
		$contentFrom = $prefixEnd + $strip;
		$contentTo = $closer[1] + $taken - $strip;

		$this->pairLog[] = [$this->dPos[$openId], $this->dPos[$closeId]];
		$this->cutRun($openId, $prefixEnd, $contentFrom);
		$this->cutRun($closeId, $contentTo, $closer[1] + $taken);
		if ($contentFrom < $openEnd)
		{
			$this->runMark[$openId][] = [$contentFrom, $openEnd, $mark];
		}
		if ($closer[1] < $contentTo)
		{
			$this->runMark[$closeId][] = [$closer[1], $contentTo, $mark];
		}

		$this->addGroup($this->dItem[$openId] + 1, $this->dItem[$closeId] - 1, $mark);
	}

	/**
	 * @param array{0: int, 1: int, 2: int} $opener
	 * @param array{0: int, 1: int, 2: int} $closer
	 */
	private function recordSimple(array $opener, array $closer, string $char): void
	{
		$openId = $this->xId[$opener[0]];
		$closeId = $this->xId[$closer[0]];
		$openItem = $this->dItem[$openId];
		$closeItem = $this->dItem[$closeId];
		$mark = null;
		$trim = false;
		if ($char === '~')
		{
			$mark = ['type' => 'strike'];
		}
		elseif ($char === '+')
		{
			$mark = ['type' => 'underline'];
			$trim = true;
		}
		elseif ($char === '=')
		{
			$mark = ['type' => 'highlight'];
			$trim = true;
		}
		elseif ($this->dColor[$openId] !== null)
		{
			$mark = ['type' => 'textStyle', 'attrs' => ['color' => $this->dColor[$openId]]];
		}

		$this->pairLog[] = [$this->dPos[$openId], $this->dPos[$closeId]];
		$this->dCount[$openId] = 0;
		$this->dCount[$closeId] = 0;
		$this->str[$openItem] = '';
		$this->str[$closeItem] = '';
		if ($trim)
		{
			$this->trimItems($openItem + 1, $closeItem - 1);
		}
		if ($mark !== null)
		{
			$this->addGroup($openItem + 1, $closeItem - 1, $mark);
		}
	}

	/**
	 * @param array<string, mixed> $mark
	 */
	private function addGroup(int $from, int $to, array $mark): void
	{
		if ($from <= $to)
		{
			$this->gFrom[] = $from;
			$this->gTo[] = $to;
			$this->gMark[] = $mark;
		}
	}

	/**
	 * The characters from $from to $to of the run are spent: the item of the run keeps the others.
	 */
	private function cutRun(int $id, int $from, int $to): void
	{
		$this->runCut[$id][] = [$from, $to];
		$item = $this->dItem[$id];
		$this->str[$item] = str_repeat($this->dChar[$id], strlen($this->str[$item]) - ($to - $from));
	}

	/**
	 * Cuts the items of the runs into pieces: the spent characters are gone, the others carry their own marks.
	 */
	private function cutRuns(): void
	{
		foreach ($this->runCut as $id => $cuts)
		{
			$item = $this->dItem[$id];
			$start = $this->dPos[$id];
			$end = $start + $this->dOrig[$id];
			$marks = $this->runMark[$id] ?? [];
			$points = [$start => true, $end => true];
			foreach ($cuts as [$cutFrom, $cutTo])
			{
				$points[$cutFrom] = true;
				$points[$cutTo] = true;
			}
			foreach ($marks as [$markFrom, $markTo])
			{
				$points[$markFrom] = true;
				$points[$markTo] = true;
			}
			$points = array_keys($points);
			sort($points);

			$pieces = [];
			for ($i = 0, $n = count($points) - 1; $i < $n; $i++)
			{
				$left = $points[$i];
				$right = $points[$i + 1];
				$gone = false;
				foreach ($cuts as [$cutFrom, $cutTo])
				{
					if ($cutFrom <= $left && $right <= $cutTo)
					{
						$gone = true;

						break;
					}
				}
				if ($gone)
				{
					continue;
				}

				$own = [];
				foreach ($marks as [$markFrom, $markTo, $mark])
				{
					if ($markFrom <= $left && $right <= $markTo)
					{
						$own[] = $mark;
					}
				}
				$text = str_repeat($this->dChar[$id], $right - $left);
				$last = count($pieces) - 1;
				if ($last >= 0 && $pieces[$last][1] === $own)
				{
					$pieces[$last][0] .= $text;
				}
				else
				{
					$pieces[] = [$text, $own];
				}
			}

			$this->pieces[$item] = $pieces;
		}
	}
}
