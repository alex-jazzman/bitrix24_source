<?php

declare(strict_types=1);

namespace Bitrix\Note\Public\Provider;

use Bitrix\Note\Internal\Access\Service\CollectionAccessService;
use Bitrix\Note\Internal\Service\Favorite\FavoriteListService;
use Bitrix\Note\Internal\Service\Sidebar\SidebarPullWatchService;

/**
 * Read side of the favorites block: one page of the caller's own list.
 *
 * The page is personal, so the provider resolves the access codes of that very user and hands them
 * to the list service together with the pagination parameters; assembling the rows (titles, rights,
 * coverage, chevron) is the service's job and stays batched there.
 */
final class FavoriteProvider
{
	public function __construct(
		private readonly FavoriteListService $listService = new FavoriteListService(),
		private readonly SidebarPullWatchService $pullWatchService = new SidebarPullWatchService(),
	) {}

	/**
	 * @param array{position: int, id: int}|null $afterCursor
	 * @return array{items: array<int, array<string, mixed>>, nextCursor: array{position: int, id: int}|null}
	 */
	public function getPage(
		int $userId,
		int $limit = FavoriteListService::DEFAULT_LIMIT,
		?array $afterCursor = null,
	): array
	{
		if ($userId <= 0)
		{
			return ['items' => [], 'nextCursor' => null];
		}

		return $this->listService->listPage(
			$userId,
			CollectionAccessService::buildUserAccessCodes($userId),
			min(
				FavoriteListService::MAX_LIMIT,
				$limit > 0 ? $limit : FavoriteListService::DEFAULT_LIMIT,
			),
			$afterCursor,
		);
	}

	/**
	 * Visible rows of the caller's list, at most $cap.
	 */
	public function count(int $userId, int $cap = FavoriteListService::COUNT_CAP): int
	{
		if ($userId <= 0)
		{
			return 0;
		}

		return $this->listService->countVisible(
			$userId,
			CollectionAccessService::buildUserAccessCodes($userId),
			$cap,
		);
	}

	/**
	 * One row of the caller's own list, of the same shape `getPage()` returns in `items`.
	 * `null` when there is no such favorite row or its object is not visible to that user.
	 *
	 * @return array<string, mixed>|null
	 */
	public function getRow(int $userId, string $entityType, int $entityId): ?array
	{
		if ($userId <= 0 || $entityId <= 0)
		{
			return null;
		}

		return $this->listService->buildRow(
			$userId,
			CollectionAccessService::buildUserAccessCodes($userId),
			$entityType,
			$entityId,
		);
	}

	/**
	 * Side effect: writes pull watches. Subscribes the user to the knowledge bases behind the given rows
	 * of their list, so a move inside such a base reaches all of their tabs. Rows are the `items` of
	 * `getPage()` or a `getRow()` answer; the rights verdict is the one the list already put into them.
	 *
	 * @param array<int, array<string, mixed>> $items
	 */
	public function registerPullWatches(int $userId, array $items): void
	{
		$this->pullWatchService->register($userId, $items);
	}
}
