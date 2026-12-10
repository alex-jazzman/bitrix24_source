<?php

declare(strict_types=1);

namespace Bitrix\Note\Public\Provider;

use Bitrix\Main\ArgumentException;
use Bitrix\Main\Engine\CurrentUser;
use Bitrix\Main\ObjectPropertyException;
use Bitrix\Main\Provider\Params\Pager;
use Bitrix\Main\SystemException;
use Bitrix\Note\Internal\Entity\Search\SearchHit;
use Bitrix\Note\Internal\Entity\Search\SearchResult;
use Bitrix\Note\Internal\Entity\Search\SearchResultCollection;
use Bitrix\Note\Internal\Service\Search\SearchEngine;
use Bitrix\Note\Internal\Service\Search\SearchScopeResolver;
use Bitrix\Note\Internal\Service\Search\SearchWindow;
use Bitrix\Note\Public\Provider\Param\Search\SearchQuery;

final class SearchProvider
{
	public function __construct(
		private readonly SearchScopeResolver $scopeResolver = new SearchScopeResolver(),
		private readonly SearchEngine $engine = new SearchEngine(),
	) {}

	/**
	 * A page of REST: documents with every word of the query, in the order and with the score of the full-text
	 * index, paged by offset as deep as the pagination allows; hasMore says whether more documents match.
	 *
	 * @param int|null $collectionId restricts the search to one collection; a collection the caller
	 *                               cannot see yields an empty answer rather than a refusal
	 *
	 * @throws ArgumentException
	 * @throws ObjectPropertyException
	 * @throws SystemException
	 */
	public function listAllWords(
		SearchQuery $query,
		Pager $pager,
		bool $withSnippets = true,
		?int $collectionId = null,
	): SearchResultCollection
	{
		$scope = $this->scopeResolver->forUser((int)CurrentUser::get()->getId(), $collectionId);
		$limit = $pager->getLimit();
		$window = $this->engine->listAllWords($query->getQuery(), $scope, max(0, $pager->getOffset()), $limit);

		return $this->page($window, 0, $limit, $withSnippets, $window->size() > $limit);
	}

	/**
	 * @throws ArgumentException
	 * @throws ObjectPropertyException
	 * @throws SystemException
	 */
	private function page(
		SearchWindow $window,
		int $offset,
		int $limit,
		bool $withSnippets,
		bool $hasMore,
	): SearchResultCollection
	{
		$hits = $window->slice($offset, $limit);
		$documentIds = array_map(static fn (SearchHit $hit): int => $hit->getDocumentId(), $hits);
		$snippets = $withSnippets ? $this->engine->snippets($window, $documentIds) : [];
		$collection = new SearchResultCollection();
		foreach ($hits as $hit)
		{
			$collection->add(new SearchResult(
				$hit->getDocumentId(),
				$hit->getCollectionId(),
				$hit->getTitle(),
				$hit->getScore(),
				$snippets[$hit->getDocumentId()] ?? '',
				$hit->isSharedAccess(),
			));
		}
		$collection->markHasMore($hasMore);

		return $collection;
	}
}
