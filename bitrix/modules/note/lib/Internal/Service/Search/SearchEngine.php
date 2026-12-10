<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Search;

use Bitrix\Main\ArgumentException;
use Bitrix\Main\ObjectPropertyException;
use Bitrix\Main\SystemException;
use Bitrix\Note\Internal\Entity\Search\SearchHit;
use Bitrix\Note\Internal\Repository\DocumentSearchRepository;

/**
 * Builds the ranked window of a query: candidates by any word, by the title and by the phrase, a rescue of words
 * no candidate has, then two stages of ranking - by index hits for all of them, by texts for the best. A window
 * is kept for the next pages and entry points of the same query and scope, without its texts.
 */
final class SearchEngine
{
	public const BODY_LIMIT = 300;
	public const TITLE_LIMIT = 100;
	public const PHRASE_LIMIT = 50;
	public const RESCUE_LIMIT = 100;
	public const TEXT_RANK_LIMIT = 40;

	public function __construct(
		private readonly DocumentSearchRepository $repository = new DocumentSearchRepository(),
		private readonly SearchQueryParser $parser = new SearchQueryParser(),
		private readonly FulltextQueryBuilder $builder = new FulltextQueryBuilder(),
		private readonly SnippetExtractor $snippetExtractor = new SnippetExtractor(),
		private readonly ?SearchTextAnalyzer $analyzer = null,
		private readonly SearchCache $cache = new SearchCache(),
	) {}

	/**
	 * The ranked window of the documents of $scope that match $query.
	 *
	 * @throws ArgumentException
	 * @throws ObjectPropertyException
	 * @throws SystemException
	 */
	public function search(string $query, SearchScope $scope): SearchWindow
	{
		$parsedQuery = $this->parser->parse($query);
		$anyWord = $this->builder->anyWord($parsedQuery);
		if ($parsedQuery->isEmpty() || $anyWord === '' || $scope->isEmpty())
		{
			return new SearchWindow($parsedQuery, []);
		}

		$key = $this->cache->windowKey($parsedQuery, $scope);
		$cached = $this->restoreWindow($parsedQuery, $this->cache->window($key));
		if ($cached !== null)
		{
			return $cached;
		}

		$window = $this->compute($parsedQuery, $anyWord, $scope);
		$this->cache->storeWindow($key, $this->windowData($window));

		return $window;
	}

	/**
	 * A page of REST as REST has always listed it: every word of the query required, the order and the score of the
	 * full-text index, any depth by offset. One hit past $limit is read, so the window tells whether more follow.
	 *
	 * @throws ArgumentException
	 * @throws ObjectPropertyException
	 * @throws SystemException
	 */
	public function listAllWords(string $query, SearchScope $scope, int $offset, int $limit): SearchWindow
	{
		$parsedQuery = $this->parser->parse($query);
		$allWords = $this->builder->allWords($parsedQuery);
		if ($allWords === '' || $limit <= 0 || $scope->isEmpty())
		{
			return new SearchWindow($parsedQuery, []);
		}

		$titleWords = [];
		foreach ($parsedQuery->terms() as $term)
		{
			if ($term['indexable'])
			{
				$titleWords[] = $term['typed'];
			}
		}

		$hits = [];
		foreach ($this->repository->listMatching($allWords, $titleWords, $scope, $limit + 1, $offset) as $row)
		{
			$hits[] = new SearchHit(
				$row['documentId'],
				$row['collectionId'],
				$row['title'],
				$row['score'],
				$scope->isSharedAccess($row['collectionId']),
			);
		}

		return new SearchWindow($parsedQuery, $hits);
	}

	/**
	 * @throws ArgumentException
	 * @throws ObjectPropertyException
	 * @throws SystemException
	 */
	private function compute(ParsedQuery $parsedQuery, string $anyWord, SearchScope $scope): SearchWindow
	{
		$phrase = $this->builder->phrase($parsedQuery);
		$againstByKey = $this->againstByKey($parsedQuery, $phrase);
		$driveByVisibility = $scope->prefersVisibilityDrive();
		$candidateIds = $this->selectCandidates($anyWord, $phrase, $scope, $driveByVisibility, $knownMatches);
		if ($candidateIds === [])
		{
			$hits = [];
		}
		elseif ($scope->getFilter()->titleOnly && count($candidateIds) <= self::TEXT_RANK_LIMIT)
		{
			$hits = $this->titleOnlyHits($parsedQuery, $candidateIds, $againstByKey);
		}
		else
		{
			$hits = $this->repository->fetchWordHits($candidateIds, $againstByKey, $knownMatches);
		}

		$ranker = new SearchRanker($this->analyzer);
		$rescue = $scope->getFilter()->titleOnly
			? ''
			: $this->builder->rescueAnyWord($parsedQuery, $ranker->missingTerms($parsedQuery, $hits))
		;
		if ($rescue !== '')
		{
			$rescuedIds = array_values(array_diff(
				$this->repository->selectCandidates('BODY', $rescue, $scope, self::RESCUE_LIMIT, $driveByVisibility),
				$candidateIds,
			));
			if ($rescuedIds !== [])
			{
				$hits += $this->repository->fetchWordHits($rescuedIds, $againstByKey);
			}
		}

		if ($hits === [])
		{
			return new SearchWindow($parsedQuery, []);
		}

		return $this->rank($parsedQuery, $ranker, $hits, $scope);
	}

	/**
	 * Snippets of the documents of the window; other ids are skipped. Texts of the documents ranked by their
	 * texts come from the window, the rest are read at once.
	 *
	 * @param list<int> $documentIds
	 * @return array<int, string> document id => snippet, only for documents that have one
	 *
	 * @throws ArgumentException
	 * @throws ObjectPropertyException
	 * @throws SystemException
	 */
	public function snippets(SearchWindow $window, array $documentIds): array
	{
		$texts = $this->texts($window, $documentIds);

		$query = $window->query();
		$snippets = [];
		foreach ($texts as $documentId => $text)
		{
			$snippet = $this->snippetExtractor->extract($text, $query, $window->forms($documentId));
			if ($snippet !== '')
			{
				$snippets[$documentId] = $snippet;
			}
		}

		return $snippets;
	}

	/** @return array<int, list<string>> */
	public function fragments(SearchWindow $window, array $documentIds): array
	{
		$builder = new SearchFragmentBuilder();
		$fragments = [];
		foreach ($this->texts($window, $documentIds) as $documentId => $body)
		{
			$fragments[$documentId] = $builder->fromIndex($body, $window->query(), $window->forms($documentId));
		}

		return $fragments;
	}

	/** @return array<int, string> */
	private function texts(SearchWindow $window, array $documentIds): array
	{
		$texts = [];
		$unread = [];
		foreach ($documentIds as $id)
		{
			$documentId = (int)$id;
			if (isset($texts[$documentId]) || !$window->contains($documentId))
			{
				continue;
			}

			$text = $window->text($documentId);
			if ($text === null)
			{
				$unread[] = $documentId;
			}
			$texts[$documentId] = $text ?? '';
		}

		if ($unread !== [])
		{
			$texts = array_replace($texts, $this->repository->fetchTexts($unread));
		}

		return $texts;
	}

	/**
	 * Titles of the documents of the window with their words that count for the query marked; other ids are
	 * skipped.
	 *
	 * @param array<int, string> $titles document id => title
	 * @return array<int, string> document id => escaped title with <mark>
	 */
	public function markTitles(SearchWindow $window, array $titles): array
	{
		$query = $window->query();
		$marked = [];
		foreach ($titles as $documentId => $title)
		{
			if ($window->contains((int)$documentId))
			{
				$marked[$documentId] = $this->snippetExtractor->markTitle(
					$title,
					$query,
					$window->forms((int)$documentId),
				);
			}
		}

		return $marked;
	}

	/**
	 * Whether every indexable query word is in the title. Taken from the title alone, so a cached window keeps
	 * no flag of its own and the core runs no query for it.
	 */
	public function isTitleMatch(ParsedQuery $query, string $title): bool
	{
		$found = [];
		foreach (($this->analyzer ?? new SearchTextAnalyzer())->words($title) as $word)
		{
			$index = $query->matchTerm($word);
			if ($index !== null)
			{
				$found[$index] = true;
			}
		}

		foreach ($query->terms() as $index => $term)
		{
			if ($term['indexable'] && !isset($found[$index]))
			{
				return false;
			}
		}

		return $found !== [];
	}

	/**
	 * @param array{hits: list<array{int, int, string, float, bool}>, forms: array<int, list<string>>}|null $data
	 */
	private function restoreWindow(ParsedQuery $query, ?array $data): ?SearchWindow
	{
		if ($data === null)
		{
			return null;
		}

		$hits = [];
		foreach ($data['hits'] as $row)
		{
			if (!is_array($row) || count($row) !== 5)
			{
				return null;
			}
			[$documentId, $collectionId, $title, $score, $sharedAccess] = $row;
			$hits[] = new SearchHit(
				(int)$documentId,
				(int)$collectionId,
				(string)$title,
				(float)$score,
				(bool)$sharedAccess,
				$this->isTitleMatch($query, (string)$title),
			);
		}

		return new SearchWindow($query, $hits, [], $data['forms']);
	}

	/**
	 * The window as it is kept: its hits in order and the forms of the documents ranked by their texts.
	 *
	 * @return array{hits: list<array{int, int, string, float, bool}>, forms: array<int, list<string>>}
	 */
	private function windowData(SearchWindow $window): array
	{
		$hits = [];
		$forms = [];
		foreach ($window->hits() as $hit)
		{
			$documentId = $hit->getDocumentId();
			$hits[] = [
				$documentId,
				$hit->getCollectionId(),
				$hit->getTitle(),
				$hit->getScore(),
				$hit->isSharedAccess(),
			];
			if ($window->text($documentId) !== null)
			{
				$forms[$documentId] = $window->forms($documentId);
			}
		}

		return ['hits' => $hits, 'forms' => $forms];
	}

	/**
	 * Candidates of the three selections in the order body, title, phrase, each once. Only the body may start
	 * from the documents of the scope: the title and the phrase have few matches, and from the full-text index
	 * they cost less than a read of the whole scope.
	 *
	 * A selection that ends before its limit holds every document of the scope the expression matches: it goes to
	 * $knownMatches, and the hits answer that expression from it instead of a MATCH of their own. A selection that
	 * starts from the scope reads it another way and is not taken for one.
	 *
	 * @param array<string, list<int>>|null $knownMatches expression => all documents of the scope its body matches
	 * @return list<int>
	 */
	private function selectCandidates(
		string $anyWord,
		string $phrase,
		SearchScope $scope,
		bool $driveByVisibility,
		?array &$knownMatches = null,
	): array
	{
		$knownMatches = [];
		if ($scope->getFilter()->titleOnly)
		{
			return $this->repository->selectCandidates('TITLE', $anyWord, $scope, self::TITLE_LIMIT);
		}

		$body = $this->repository->selectCandidates('BODY', $anyWord, $scope, self::BODY_LIMIT, $driveByVisibility);
		$bodyByScope = $driveByVisibility && $scope->getCollectionIds() !== null;
		if (!$bodyByScope && count($body) < self::BODY_LIMIT)
		{
			$knownMatches[$anyWord] = $body;
		}
		$ids = [...$body, ...$this->repository->selectCandidates('TITLE', $anyWord, $scope, self::TITLE_LIMIT)];
		if ($phrase !== '')
		{
			$phraseIds = $this->repository->selectCandidates('BODY', $phrase, $scope, self::PHRASE_LIMIT);
			if (count($phraseIds) < self::PHRASE_LIMIT)
			{
				$knownMatches[$phrase] = $phraseIds;
			}
			$ids = [...$ids, ...$phraseIds];
		}

		return array_values(array_unique($ids));
	}

	/**
	 * Hits of the few candidates of a search by titles alone. Only the documents whose title matches stay, and
	 * every one of them is ranked by its text, so of the flags of the body only those of a word missing as it is
	 * from one of their titles weigh: the rest stay false. With a single word of the query its flag comes with
	 * the titles in one read; with more, the titles come first and only the flags that weigh are read after.
	 *
	 * @param list<int> $candidateIds
	 * @param array<string, string> $againstByKey
	 * @return array<int, array{title: string, collectionId: int, hits: array<string, bool>}>
	 *
	 * @throws ArgumentException
	 * @throws ObjectPropertyException
	 * @throws SystemException
	 */
	private function titleOnlyHits(ParsedQuery $query, array $candidateIds, array $againstByKey): array
	{
		$wordByKey = [];
		foreach ($query->terms() as $index => $term)
		{
			if ($term['indexable'])
			{
				$wordByKey[SearchRanker::termKey($index)] = $term['word'];
			}
		}
		$together = count($wordByKey) <= 1 ? array_intersect_key($againstByKey, $wordByKey) : [];

		$rows = array_filter(
			$this->repository->fetchWordHits($candidateIds, $together),
			fn(array $row): bool => $this->isTitleMatch($query, $row['title']),
		);
		if ($rows === [])
		{
			return [];
		}

		$analyzer = $this->analyzer ?? new SearchTextAnalyzer();
		$titleWords = array_map(static fn(array $row): array => $analyzer->words($row['title']), $rows);
		$needed = [];
		foreach ($wordByKey as $key => $word)
		{
			foreach ($titleWords as $words)
			{
				if (!in_array($word, $words, true))
				{
					$needed[$key] = $againstByKey[$key];
					break;
				}
			}
		}
		$flags = $together === [] && $needed !== []
			? $this->repository->fetchWordHits(array_keys($rows), $needed)
			: $rows
		;

		$misses = array_fill_keys(array_keys($againstByKey), false);
		foreach ($rows as $documentId => $row)
		{
			$hits = array_intersect_key($flags[$documentId]['hits'] ?? [], $needed);
			$rows[$documentId]['hits'] = array_merge($misses, $hits);
		}

		return $rows;
	}

	/**
	 * @return array<string, string>
	 */
	private function againstByKey(ParsedQuery $query, string $phrase): array
	{
		$againstByKey = [];
		foreach ($query->terms() as $index => $term)
		{
			$againstByKey[SearchRanker::termKey($index)] = $this->builder->term($term);
			$whole = $this->builder->whole($term);
			if ($whole !== '')
			{
				$againstByKey[SearchRanker::wholeKey($index)] = $whole;
			}
		}
		$againstByKey[SearchRanker::PHRASE_KEY] = $phrase;

		return $againstByKey;
	}

	/**
	 * The best by their texts first, then the rest by their hits. A score is that of its own stage, kept from
	 * rising along the window and from going below zero. One of the best leaves the window when no query word
	 * counted in its text; one of the rest, when its hits hold no query word (SearchRanker::holdsByHits()).
	 *
	 * @param array<int, array{title: string, collectionId: int, hits: array<string, bool>}> $hits
	 *
	 * @throws ArgumentException
	 * @throws ObjectPropertyException
	 * @throws SystemException
	 */
	private function rank(
		ParsedQuery $query,
		SearchRanker $ranker,
		array $hits,
		SearchScope $scope,
	): SearchWindow
	{
		$titleMatches = [];
		foreach ($hits as $documentId => $row)
		{
			$titleMatches[$documentId] = $this->isTitleMatch($query, $row['title']);
			if ($scope->getFilter()->titleOnly && !$titleMatches[$documentId])
			{
				unset($hits[$documentId]);
			}
		}

		$byHits = $ranker->rankByHits($query, $hits);
		$bestIds = array_slice(array_keys($byHits), 0, self::TEXT_RANK_LIMIT);
		$fetched = $this->repository->fetchTexts(
			$bestIds,
			$cutIds,
			DocumentSearchRepository::TEXT_LENGTH,
		);
		$cut = array_flip($cutIds);

		$texts = [];
		$titles = [];
		foreach ($bestIds as $documentId)
		{
			$texts[$documentId] = $fetched[$documentId] ?? '';
			$titles[$documentId] = $hits[$documentId]['title'];
		}

		$scores = [];
		$forms = [];
		foreach ($ranker->rankByTexts($query, $texts, $titles) as $documentId => $ranked)
		{
			if ($ranked['terms'] === [])
			{
				// A text read only in part may hold the word further on: such a document stays by its hits.
				$read = $ranked['whole'] && !isset($cut[$documentId]);
				unset($texts[$documentId]);
				if ($read || !$ranker->holdsByHits($query, $hits[$documentId]))
				{
					continue;
				}
			}

			$scores[$documentId] = $ranked['score'];
			$forms[$documentId] = $ranked['forms'];
		}

		foreach (array_slice($byHits, self::TEXT_RANK_LIMIT, null, true) as $documentId => $score)
		{
			if ($ranker->holdsByHits($query, $hits[$documentId]))
			{
				$scores[$documentId] = $score;
			}
		}

		$windowHits = [];
		$previous = PHP_FLOAT_MAX;
		foreach ($scores as $documentId => $score)
		{
			$previous = max(0.0, min($previous, $score));
			$collectionId = $hits[$documentId]['collectionId'];
			$windowHits[] = new SearchHit(
				$documentId,
				$collectionId,
				$hits[$documentId]['title'],
				$previous,
				$scope->isSharedAccess($collectionId),
				$titleMatches[$documentId],
			);
		}

		return new SearchWindow($query, $windowHits, $texts, $forms);
	}
}
