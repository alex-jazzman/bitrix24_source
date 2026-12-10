<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content\Edit;

use Bitrix\Note\Internal\Collaboration\Content\Edit\Exception\AmbiguousMatchException;
use Bitrix\Note\Internal\Collaboration\Content\Edit\Exception\EditTooComplexException;
use Bitrix\Note\Internal\Collaboration\Content\Edit\Exception\InvalidEditException;
use Bitrix\Note\Internal\Collaboration\Content\Edit\Exception\MatchNotFoundException;

/**
 * Finds the texts of the edits of one request in the normalized markdown of a document.
 *
 * The work is linear in the length of the text and of what is looked for whatever both are: a short text is
 * looked for by strpos(), a longer one with a prefix function, since strpos() may go quadratic on a text made to
 * nearly match all over. The places to change are counted over all the edits of the request and refused past the
 * limit, so a one-letter "replace all" in a large document is refused before anything is built for it.
 */
final class Matcher
{
	public const MAX_MATCHES = 1000;

	/** Longest text that is looked for by strpos(). */
	private const SHORT_TEXT = 64;

	private int $matches = 0;
	private int $steps = 0;

	public function __construct(
		private readonly NormalizedText $text,
		private readonly int $maxMatches = self::MAX_MATCHES,
	)
	{
	}

	/**
	 * Occurrences of the text after normalizing both sides; they do not overlap and go from left to right.
	 * Without $all the text must occur exactly once.
	 *
	 * @return list<MatchRange> byte ranges of the source markdown
	 * @throws MatchNotFoundException
	 * @throws AmbiguousMatchException
	 * @throws EditTooComplexException more places than the limit for the whole request
	 * @throws InvalidEditException the text is blank
	 */
	public function find(string $old, bool $all): array
	{
		$needle = TextNormalizer::normalizeFind($old);
		if ($needle === '')
		{
			throw InvalidEditException::invalid('The "old" text must not be blank.', field: 'old');
		}

		// The trailing spaces of the last line are compared with the source: the document drops its own before
		// the search, and a line copied from it with a hard break at the end must still be found there.
		$core = rtrim($needle, " \t");
		$tail = substr($needle, strlen($core));
		$coreLength = strlen($core);
		$ranges = [];
		$count = 0;
		$free = 0;
		foreach ($this->occurrences($core, $tail !== '') as $start)
		{
			if ($start < $free)
			{
				continue;
			}
			$end = $this->text->toSourceEndOffset($start + $coreLength);
			if ($tail !== '' && substr($this->text->source, $end, strlen($tail)) !== $tail)
			{
				continue;
			}
			// within a line the spaces are in the normalized text too, at its end they are not
			$free = $start + $coreLength;
			if ($tail !== '' && substr($this->text->text, $free, strlen($tail)) === $tail)
			{
				$free += strlen($tail);
			}

			$count++;
			if (!$all && $count > 1)
			{
				continue;
			}

			$this->countMatch();
			$ranges[] = new MatchRange($this->text->toSourceOffset($start), $end + strlen($tail));
		}

		if ($count === 0)
		{
			throw MatchNotFoundException::create();
		}
		if ($count > 1 && !$all)
		{
			throw AmbiguousMatchException::create($count);
		}

		return $ranges;
	}

	/**
	 * Comparisons of bytes made so far by the prefix function, at most two per byte of the texts.
	 */
	public function getSteps(): int
	{
		return $this->steps;
	}

	private function countMatch(): void
	{
		$this->matches++;
		if ($this->matches > $this->maxMatches)
		{
			throw EditTooComplexException::matchLimit($this->maxMatches);
		}
	}

	/**
	 * @return \Generator<int> normalized offsets of the occurrences, left to right; with $overlapping every one,
	 *         without only those that do not overlap
	 */
	private function occurrences(string $needle, bool $overlapping = false): \Generator
	{
		$haystack = $this->text->text;
		$length = strlen($needle);
		if ($length <= self::SHORT_TEXT)
		{
			$offset = 0;
			while (($position = strpos($haystack, $needle, $offset)) !== false)
			{
				yield $position;
				$offset = $position + ($overlapping ? 1 : $length);
			}

			return;
		}

		$border = $this->borders($needle);
		$first = $needle[0];
		$size = strlen($haystack);
		$matched = 0;
		for ($i = 0; $i < $size; $i++)
		{
			if ($matched === 0)
			{
				// nothing is matched: skipping to the next possible start keeps the work linear
				$next = strpos($haystack, $first, $i);
				if ($next === false)
				{
					return;
				}
				$i = $next;
			}

			while ($matched > 0 && $haystack[$i] !== $needle[$matched])
			{
				$matched = $border[$matched - 1];
				$this->steps++;
			}
			$this->steps++;
			if ($haystack[$i] === $needle[$matched])
			{
				$matched++;
			}
			if ($matched === $length)
			{
				yield $i - $length + 1;
				// the next occurrence starts after this one unless they may overlap
				$matched = $overlapping ? $border[$length - 1] : 0;
			}
		}
	}

	/**
	 * Prefix function of the text: the length of the longest proper prefix of every prefix that is also its suffix.
	 *
	 * @return list<int>
	 */
	private function borders(string $needle): array
	{
		$length = strlen($needle);
		$border = [0];
		$matched = 0;
		for ($i = 1; $i < $length; $i++)
		{
			while ($matched > 0 && $needle[$i] !== $needle[$matched])
			{
				$matched = $border[$matched - 1];
				$this->steps++;
			}
			$this->steps++;
			if ($needle[$i] === $needle[$matched])
			{
				$matched++;
			}
			$border[$i] = $matched;
		}

		return $border;
	}
}
