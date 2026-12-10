<?php

declare(strict_types=1);

namespace Bitrix\Note\Public\Provider;

use Bitrix\Note\Internal\Entity\Search\SearchHit;
use Bitrix\Note\Internal\Model\Document;
use Bitrix\Note\Internal\Repository\CollectionRepository;
use Bitrix\Note\Internal\Repository\DocumentRepository;
use Bitrix\Note\Internal\Repository\DocumentSearchRepository;
use Bitrix\Note\Internal\Repository\DocumentViewRepository;
use Bitrix\Note\Internal\Service\Document\DocumentLastChangeResolver;
use Bitrix\Note\Internal\Service\Search\SearchCache;
use Bitrix\Note\Internal\Service\Search\SearchDateOrder;
use Bitrix\Note\Internal\Service\Search\SearchEngine;
use Bitrix\Note\Internal\Service\Search\SearchFilter;
use Bitrix\Note\Internal\Service\Search\SearchFragmentBuilder;
use Bitrix\Note\Internal\Service\Search\SearchPreviewExcerpts;
use Bitrix\Note\Internal\Service\Search\SearchScope;
use Bitrix\Note\Internal\Service\Search\SearchScopeResolver;
use Bitrix\Note\Internal\Service\Search\SearchTitleRanking;
use Bitrix\Note\Internal\Service\Search\SearchWindowPager;
use Bitrix\Note\Public\Dto\Search\SearchDocumentRowDto;
use Bitrix\Note\Public\Dto\Search\SearchWindowPageDto;
use Bitrix\Note\Public\Provider\Param\Search\SearchWindowFilter;
use Bitrix\Note\Public\Provider\Param\Search\SearchWindowSort;
use Bitrix\Note\Public\Provider\Search\SearchWindowRowBuilder;

/**
 * Pages of the search window: the documents the user opened lately while nothing is typed, the ranked window of
 * the query otherwise. Every row carries what the window shows next to it - the path, the authors and the dates -
 * read for the whole page at once and without the body of a document.
 */
final class SearchWindowProvider
{
	public const SEARCH_LIMIT = 30;
	public const RECENT_LIMIT = 12;
	public const MAX_LIMIT = 100;
	public const COLLECTION_LIMIT = 3;
	public const RECENT_CANDIDATES = 100;

	private const RECENT_TEXT_LENGTH = 5000;

	private readonly SearchWindowPager $pager;
	private readonly SearchTitleRanking $ranking;
	private readonly SearchPreviewExcerpts $excerpts;
	private readonly SearchWindowRowBuilder $rows;

	public function __construct(
		private readonly SearchScopeResolver $scopeResolver = new SearchScopeResolver(),
		private readonly SearchEngine $engine = new SearchEngine(),
		DocumentRepository $documentRepository = new DocumentRepository(),
		CollectionRepository $collectionRepository = new CollectionRepository(),
		private readonly DocumentSearchRepository $searchRepository = new DocumentSearchRepository(),
		private readonly DocumentViewRepository $viewRepository = new DocumentViewRepository(),
		DocumentLastChangeResolver $lastChangeResolver = new DocumentLastChangeResolver(),
		SearchCache $cache = new SearchCache(),
	)
	{
		$this->pager = new SearchWindowPager($cache, $searchRepository, $documentRepository);
		$this->ranking = new SearchTitleRanking();
		$this->excerpts = new SearchPreviewExcerpts($documentRepository);
		$this->rows = new SearchWindowRowBuilder(
			$documentRepository,
			$collectionRepository,
			$lastChangeResolver,
			$engine,
		);
	}

	public function search(
		int $userId,
		string $query,
		SearchWindowFilter $filter,
		int $offset,
		int $limit = self::SEARCH_LIMIT,
		SearchWindowSort $sort = SearchWindowSort::Best,
		?array $after = null,
	): SearchWindowPageDto
	{
		$limit = $this->normalizeLimit($limit, self::SEARCH_LIMIT);
		$offset = max(0, $offset);
		$scope = $this->scopeResolver->forUser($userId, $filter->collectionId, $this->searchFilter($filter));
		$window = $this->engine->search($query, $scope);

		$hits = $window->hits();
		// A stored order belongs to one answer: the sort, the query, the bases and the filters it was taken for.
		$context = $sort->value . '|' . $window->query()->fingerprint() . '|' . md5($scope->fingerprint());
		$dateOrder = $this->dateOrder($sort);
		if ($dateOrder === null)
		{
			[$documents, $nextCursor] = $this->pager->bestPage(
				$userId,
				$scope,
				$context,
				fn(): array => array_map(
					static fn(SearchHit $hit): int => $hit->getDocumentId(),
					$this->ranking->titleMatchesFirst($hits, $window->query()),
				),
				$offset,
				$after,
				$limit,
			);
		}
		else
		{
			[$documents, $nextCursor] = $this->pager->datePage(
				$userId,
				$scope,
				$context,
				array_map(static fn(SearchHit $hit): int => $hit->getDocumentId(), $hits),
				$dateOrder,
				$after,
				$limit,
			);
		}
		$documentIds = array_keys($documents);
		$titles = [];
		foreach ($documents as $documentId => $document)
		{
			$titles[$documentId] = (string)$document->getTitle();
		}
		$titlesHtml = $this->engine->markTitles($window, $titles);
		$fragments = $documentIds === [] ? [] : $this->engine->fragments($window, $documentIds);
		$items = $this->items($userId, $scope, $documentIds, $documents, $fragments, $titlesHtml);

		$withCollections = $dateOrder === null
			&& $offset === 0 && $filter->collectionId === null && !$filter->hasPeopleOrDates()
		;

		return new SearchWindowPageDto(
			$items,
			$withCollections ? $this->rows->collections($window->query(), $scope, self::COLLECTION_LIMIT) : [],
			$nextCursor,
		);
	}

	/**
	 * The documents the user opened lately, newest first, that the user may still open and that pass the filters.
	 * The title-only mode has no query to apply to and is ignored.
	 */
	public function recent(
		int $userId,
		SearchWindowFilter $filter,
		int $limit = self::RECENT_LIMIT,
		SearchWindowSort $sort = SearchWindowSort::Best,
	): SearchWindowPageDto
	{
		$limit = $this->normalizeLimit($limit, self::RECENT_LIMIT);
		$viewedIds = $this->viewRepository->listRecentDocumentIdsOfUser($userId, self::RECENT_CANDIDATES);
		if ($viewedIds === [])
		{
			return new SearchWindowPageDto();
		}

		$scope = $this->scopeResolver->forUser(
			$userId,
			$filter->collectionId,
			$this->searchFilter($filter, withTitleOnly: false),
		);
		$documents = array_slice($this->pager->readVisible($viewedIds, $scope), 0, $limit, true);
		$documentIds = array_keys($documents);
		$dateOrder = $this->dateOrder($sort);
		if ($dateOrder !== null)
		{
			$documentIds = $this->pager->dateOrdered($documentIds, $dateOrder);
		}
		$viewedAt = $this->viewRepository->getViewedAtMap($userId, $documentIds);
		$texts = $this->searchRepository->fetchTexts(array_keys($documents), length: self::RECENT_TEXT_LENGTH);
		$fragmentBuilder = new SearchFragmentBuilder();
		$fragments = [];
		foreach (array_keys($documents) as $documentId)
		{
			$fragments[$documentId] = $fragmentBuilder->fromIndex($texts[$documentId] ?? '');
		}

		return new SearchWindowPageDto(
			$this->items($userId, $scope, $documentIds, $documents, $fragments, viewedAt: $viewedAt),
		);
	}

	/**
	 * Rows of a page in the order of $documentIds, with the opening blocks of their text.
	 *
	 * @param int[] $documentIds
	 * @param array<int, Document> $documents
	 * @param array<int, list<array>> $fragments
	 * @param array<int, string> $titlesHtml
	 * @param array<int, int>|null $viewedAt
	 * @return list<SearchDocumentRowDto>
	 */
	private function items(
		int $userId,
		SearchScope $scope,
		array $documentIds,
		array $documents,
		array $fragments,
		array $titlesHtml = [],
		?array $viewedAt = null,
	): array
	{
		$excerpts = $this->excerpts->build(array_keys($documents));

		return $this->rows->documents(
			$userId,
			$scope,
			$documentIds,
			$documents,
			$fragments,
			$excerpts,
			$titlesHtml,
			$viewedAt,
		);
	}

	private function searchFilter(SearchWindowFilter $filter, bool $withTitleOnly = true): SearchFilter
	{
		return new SearchFilter(
			titleOnly: $withTitleOnly && $filter->titleOnly,
			createdBy: $filter->createdBy,
			updatedBy: $filter->updatedBy,
			createdFrom: SearchFilter::withinToFrom($filter->createdWithin),
			updatedFrom: SearchFilter::withinToFrom($filter->updatedWithin),
		);
	}

	private function dateOrder(SearchWindowSort $sort): ?SearchDateOrder
	{
		return match ($sort)
		{
			SearchWindowSort::Best => null,
			SearchWindowSort::UpdatedDesc => SearchDateOrder::UpdatedDesc,
			SearchWindowSort::UpdatedAsc => SearchDateOrder::UpdatedAsc,
			SearchWindowSort::CreatedDesc => SearchDateOrder::CreatedDesc,
			SearchWindowSort::CreatedAsc => SearchDateOrder::CreatedAsc,
		};
	}

	private function normalizeLimit(int $limit, int $default): int
	{
		return $limit > 0 ? min($limit, self::MAX_LIMIT) : $default;
	}
}
