<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Search;

use Bitrix\Note\Internal\Entity\Search\SearchHit;

/**
 * The order of the best matches in the search window: the hits of the engine with the titles matching the query
 * put first.
 */
final class SearchTitleRanking
{
	/**
	 * The window in three parts: the titles that begin with the query, the other titles holding it, the matches in
	 * the text only. Each part keeps the order of the engine, its true ties are put in the natural order of titles.
	 *
	 * @param SearchHit[] $hits
	 * @return list<SearchHit>
	 */
	public function titleMatchesFirst(array $hits, ParsedQuery $query): array
	{
		$analyzer = new SearchTextAnalyzer();
		// The terms of the query words in the order they were typed: a title begins with the query when its first
		// words count for them one by one.
		$sequence = array_map($query->matchTerm(...), $query->phraseWords());
		$parts = [[], [], []];
		foreach ($hits as $hit)
		{
			if (!$hit->isTitleMatch())
			{
				$parts[2][] = $hit;

				continue;
			}
			$titleWords = $analyzer->wordsAndTokens($hit->getTitle())[1];
			$parts[$this->beginsWith($titleWords, $sequence, $query) ? 0 : 1][] = $hit;
		}

		return array_merge(...array_map($this->orderTies(...), $parts));
	}

	/**
	 * @param list<string> $words the whole tokens of a title, normalized: one per word, as the query words are
	 * @param list<int|null> $sequence
	 */
	private function beginsWith(array $words, array $sequence, ParsedQuery $query): bool
	{
		if ($sequence === [] || count($words) < count($sequence))
		{
			return false;
		}
		foreach ($sequence as $index => $term)
		{
			if ($term === null || $query->matchTerm($words[$index]) !== $term)
			{
				return false;
			}
		}

		return true;
	}

	/**
	 * Hits of an equal score in the natural order of their titles ("Example 2" before "Example 10"), then by the id
	 * as the engine breaks ties. The engine caps a score by the one before it, so an equal score of hits from its two
	 * stages is no tie: a run is a true tie only when the engine gave it by the id, from the larger one down.
	 *
	 * @param list<SearchHit> $hits
	 * @return list<SearchHit>
	 */
	private function orderTies(array $hits): array
	{
		$out = [];
		$count = count($hits);
		for ($start = 0; $start < $count; $start = $end)
		{
			$end = $start + 1;
			$byId = true;
			while ($end < $count && $hits[$end]->getScore() === $hits[$start]->getScore())
			{
				$byId = $byId && $hits[$end]->getDocumentId() < $hits[$end - 1]->getDocumentId();
				$end++;
			}
			$run = array_slice($hits, $start, $end - $start);
			if ($byId && count($run) > 1)
			{
				usort($run, static fn(SearchHit $a, SearchHit $b): int =>
					strnatcmp(mb_strtolower($a->getTitle()), mb_strtolower($b->getTitle()))
					?: $b->getDocumentId() <=> $a->getDocumentId()
				);
			}
			array_push($out, ...$run);
		}

		return $out;
	}
}
