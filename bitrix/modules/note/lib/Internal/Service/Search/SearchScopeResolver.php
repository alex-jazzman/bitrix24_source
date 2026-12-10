<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Search;

use Bitrix\Note\Internal\Access\Service\CollectionAccessService;
use Bitrix\Note\Internal\Access\Service\DocumentAccessService;
use Bitrix\Note\Internal\Repository\DocumentSearchRepository;

final class SearchScopeResolver
{
	public function __construct(
		private readonly DocumentSearchRepository $searchRepository = new DocumentSearchRepository(),
		private readonly SearchCache $cache = new SearchCache(),
	) {}

	/**
	 * @param int|null $collectionId narrows the scope to one base and drops the personal grants:
	 *                               a document reached only by a grant is not "in this base"
	 */
	public function forUser(int $userId, ?int $collectionId = null, ?SearchFilter $filter = null): SearchScope
	{
		return $this->resolveForUser($userId, $collectionId)->withFilter($filter ?? SearchFilter::none());
	}

	private function resolveForUser(int $userId, ?int $collectionId): SearchScope
	{
		if ($userId <= 0)
		{
			return SearchScope::createEmpty();
		}

		if (DocumentAccessService::isPortalAdmin($userId))
		{
			if ($collectionId === null)
			{
				return new SearchScope(null, []);
			}
			if ($collectionId <= 0)
			{
				return SearchScope::createEmpty();
			}

			$liveDocuments = $this->liveDocumentsByCollection();

			return new SearchScope(
				[$collectionId],
				[],
				$liveDocuments[$collectionId] ?? 0,
				0,
				array_sum($liveDocuments),
			);
		}

		$accessCodes = CollectionAccessService::buildUserAccessCodes($userId);
		$liveDocuments = $this->liveDocumentsByCollection();
		$portalDocuments = array_sum($liveDocuments);
		$collectionIds = $this->readableLiveCollectionIds(
			CollectionAccessService::getAllUserLevels($accessCodes)['effective'] ?? [],
			$liveDocuments,
		);

		if ($collectionId !== null)
		{
			return in_array($collectionId, $collectionIds, true)
				? new SearchScope([$collectionId], [], $liveDocuments[$collectionId], 0, $portalDocuments)
				: SearchScope::createEmpty()
			;
		}

		$visibleDocuments = 0;
		foreach ($collectionIds as $id)
		{
			$visibleDocuments += $liveDocuments[$id];
		}

		$personalCodes = DocumentAccessService::personalCodes($accessCodes);
		$grantedDocuments = $this->searchRepository->countGrantedDocuments($personalCodes);

		return new SearchScope(
			$collectionIds,
			$grantedDocuments > 0 ? $personalCodes : [],
			$visibleDocuments,
			$grantedDocuments,
			$portalDocuments,
		);
	}

	/**
	 * @return array<int, int> collectionId => live documents
	 */
	private function liveDocumentsByCollection(): array
	{
		return $this->cache->liveDocumentsByCollection(
			fn(): array => $this->searchRepository->countLiveDocumentsByCollection(),
		);
	}

	/**
	 * Bases the user reads as a whole, by the view threshold the document lists apply. A base the counter of
	 * live documents does not know - in the recycle bin or in the archive - is out of the search as well.
	 *
	 * @param array<int|string, int|string> $collectionLevels collectionId => effective level
	 * @param array<int, int> $liveDocuments collectionId => live documents
	 * @return list<int>
	 */
	private function readableLiveCollectionIds(array $collectionLevels, array $liveDocuments): array
	{
		$ids = [];
		foreach ($collectionLevels as $collectionId => $level)
		{
			$collectionId = (int)$collectionId;
			if ((int)$level >= CollectionAccessService::LEVEL_VIEW && isset($liveDocuments[$collectionId]))
			{
				$ids[] = $collectionId;
			}
		}

		return $ids;
	}
}
