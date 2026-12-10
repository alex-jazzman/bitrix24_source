<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\PersonalList;

use Bitrix\Note\Internal\Access\PortalAdmin;
use Bitrix\Note\Internal\Access\Service\CollectionAccessService;
use Bitrix\Note\Internal\Access\Service\DocumentAccessService;
use Bitrix\Note\Internal\Model\FavoriteTable;
use Bitrix\Note\Internal\Model\SubscriptionTable;
use Bitrix\Note\Internal\Repository\DocumentRepository;
use Bitrix\Note\Internal\Repository\FavoriteRepository;
use Bitrix\Note\Internal\Repository\SubscriptionRepository;

/**
 * Who keeps a row of a personal list on the objects an event touched: the owners of the favorites on
 * them and of the direct `document/self` subscriptions, which are the rows the two sidebar lists show.
 *
 * The audience is either whole or nothing. Past DOCUMENT_LIMIT targets or AUDIENCE_LIMIT owners the
 * answer is `complete: false` with no ids at all, and the caller falls back to the broadcast its
 * clients re-read on. A partial list must never pass for the audience: whoever is cut off would keep
 * a stale row. Every source is read for one past the budget, so reaching it is told from fitting it.
 *
 * Rights are not checked: a row stays in the list after access to its object is gone, and its owner
 * has to learn that the row changed.
 */
class PersonalListAudienceResolver
{
	public const DOCUMENT_LIMIT = 1000;
	public const AUDIENCE_LIMIT = 5000;

	public function __construct(
		private readonly FavoriteRepository $favoriteRepository = new FavoriteRepository(),
		private readonly SubscriptionRepository $subscriptionRepository = new SubscriptionRepository(),
		private readonly DocumentRepository $documentRepository = new DocumentRepository(),
	)
	{
	}

	/**
	 * @param int[] $documentIds
	 * @return array{userIds: int[], complete: bool}
	 */
	public function forTargets(int $collectionId, array $documentIds, bool $includeCollection): array
	{
		$documentIds = $this->normalizeIds($documentIds);
		if (count($documentIds) > self::DOCUMENT_LIMIT)
		{
			return self::incomplete();
		}

		$sources = [
			fn(): array => $this->favoriteRepository->findOwnerUserIds(
				FavoriteTable::ENTITY_TYPE_DOCUMENT,
				$documentIds,
				self::AUDIENCE_LIMIT + 1,
			),
			fn(): array => $this->subscriptionRepository->findSubscriberUserIds(
				SubscriptionTable::SCOPE_DOCUMENT,
				$documentIds,
				SubscriptionTable::MODE_SELF,
				self::AUDIENCE_LIMIT + 1,
			),
		];
		if ($includeCollection && $collectionId > 0)
		{
			$sources[] = fn(): array => $this->favoriteRepository->findOwnerUserIds(
				FavoriteTable::ENTITY_TYPE_COLLECTION,
				[$collectionId],
				self::AUDIENCE_LIMIT + 1,
			);
		}

		$userIds = [];
		foreach ($sources as $source)
		{
			foreach ($source() as $userId)
			{
				$userIds[$userId] = true;
			}

			if (count($userIds) > self::AUDIENCE_LIMIT)
			{
				return self::incomplete();
			}
		}

		return ['userIds' => array_keys($userIds), 'complete' => true];
	}

	/**
	 * The audience of the knowledge base itself and of every document in it.
	 *
	 * @return array{userIds: int[], complete: bool}
	 */
	public function forCollection(int $collectionId): array
	{
		$documentIds = $this->documentRepository->getCollectionDocumentIds($collectionId, self::DOCUMENT_LIMIT + 1);
		if (count($documentIds) > self::DOCUMENT_LIMIT)
		{
			return self::incomplete();
		}

		return $this->forTargets($collectionId, $documentIds, true);
	}

	/**
	 * Who sees a knowledge base just created: its creator, the people its access codes expand to and the
	 * portal administrators. A base open to everyone by its policy has no audience to address.
	 *
	 * @param array<array{subjectCode?: string, level?: string|int}>|null $permissions as given to the creation
	 * @return array{userIds: int[], complete: bool}
	 */
	public function forCollectionCreate(int $collectionId, int $creatorId, ?array $permissions): array
	{
		if (CollectionAccessService::getCollectionPolicyLevel($collectionId) >= CollectionAccessService::LEVEL_VIEW)
		{
			return self::incomplete();
		}

		$subjectCodes = [];
		foreach ($permissions ?? [] as $permission)
		{
			$level = CollectionAccessService::normalizePermissionLevel($permission['level'] ?? null);
			if ($level >= CollectionAccessService::LEVEL_VIEW)
			{
				$subjectCodes[] = (string)($permission['subjectCode'] ?? '');
			}
		}

		$subjects = DocumentAccessService::resolveSubjectAudience($subjectCodes, self::AUDIENCE_LIMIT);
		if (!$subjects['complete'])
		{
			return self::incomplete();
		}

		$adminIds = PortalAdmin::listAdminUserIds(self::AUDIENCE_LIMIT + 1);
		if (count($adminIds) > self::AUDIENCE_LIMIT)
		{
			return self::incomplete();
		}

		$userIds = $this->normalizeIds(array_merge([$creatorId], $subjects['userIds'], $adminIds));
		if (count($userIds) > self::AUDIENCE_LIMIT)
		{
			return self::incomplete();
		}

		return ['userIds' => $userIds, 'complete' => true];
	}

	/**
	 * Whether the user keeps a row on the knowledge base or on any of the documents. Past the document
	 * budget the answer is yes without reading: one needless re-read by the user is cheaper than a read
	 * over every document of a large base.
	 *
	 * @param int[] $documentIds
	 */
	public function ownsAnyRow(int $userId, int $collectionId, array $documentIds): bool
	{
		if ($userId <= 0)
		{
			return false;
		}

		$documentIds = $this->normalizeIds($documentIds);
		if (count($documentIds) > self::DOCUMENT_LIMIT)
		{
			return true;
		}

		if (
			$collectionId > 0
			&& $this->favoriteRepository->findRow($userId, FavoriteTable::ENTITY_TYPE_COLLECTION, $collectionId)
		)
		{
			return true;
		}

		if (empty($documentIds))
		{
			return false;
		}

		return
			$this->favoriteRepository->findFavoriteEntityIds(
				$userId,
				FavoriteTable::ENTITY_TYPE_DOCUMENT,
				$documentIds,
			) !== []
			|| $this->subscriptionRepository->userHasSubscription(
				$userId,
				SubscriptionTable::SCOPE_DOCUMENT,
				$documentIds,
				SubscriptionTable::MODE_SELF,
			)
		;
	}

	/**
	 * @return array{userIds: int[], complete: bool}
	 */
	private static function incomplete(): array
	{
		return ['userIds' => [], 'complete' => false];
	}

	/**
	 * @param array<int|string> $ids
	 * @return int[]
	 */
	private function normalizeIds(array $ids): array
	{
		return array_values(array_unique(array_filter(
			array_map(static fn($id): int => (int)$id, $ids),
			static fn(int $id): bool => $id > 0,
		)));
	}
}
