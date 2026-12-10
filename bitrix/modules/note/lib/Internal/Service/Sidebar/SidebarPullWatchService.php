<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Sidebar;

use Bitrix\Note\Internal\Integration\Pull\PullWatchWriter;
use Bitrix\Note\Internal\Model\FavoriteTable;
use Bitrix\Note\Internal\Service\Favorite\FavoriteListService;

/**
 * Watches the knowledge bases behind the rows of the favorites and notifications lists, so a move inside
 * such a base reaches every tab of the user even when the base itself is not among the loaded ones.
 *
 * Both lists build their rows in one shape (`entityType`, `entityId`, `collectionId`, `expandVia`), and
 * `expandVia` already carries their rights verdict: `tree` means VIEW+ on the base or a portal admin, the
 * same rule the list of bases watches by. A row that expands through the accessible tree is visible by a
 * personal grant only and watches nothing. NOTE_GLOBAL is not added here: the list of bases owns it.
 */
final class SidebarPullWatchService
{
	public function __construct(
		private readonly PullWatchWriter $writer = new PullWatchWriter(),
	) {}

	/**
	 * Unique bases of the rows, in order of first appearance.
	 *
	 * @return int[]
	 */
	public function collectionIdsOf(array $items): array
	{
		$collectionIds = [];
		foreach ($items as $item)
		{
			$collectionId = is_array($item) ? $this->collectionIdOf($item) : 0;
			if ($collectionId > 0)
			{
				$collectionIds[$collectionId] = $collectionId;
			}
		}

		return array_values($collectionIds);
	}

	public function register(int $userId, array $items): void
	{
		if ($userId <= 0)
		{
			return;
		}

		$tags = [];
		foreach ($this->collectionIdsOf($items) as $collectionId)
		{
			$tags[] = 'NOTE_COLLECTION_' . $collectionId;
			$tags[] = 'NOTE_COLLECTION_' . $collectionId . '_ACL';
		}

		if ($tags === [])
		{
			return;
		}

		$this->writer->write($userId, $tags);
	}

	private function collectionIdOf(array $item): int
	{
		$entityType = $item['entityType'] ?? null;
		if ($entityType === FavoriteTable::ENTITY_TYPE_COLLECTION)
		{
			return (int)($item['entityId'] ?? 0);
		}

		// The notifications list spells its rows with the same literals.
		if (
			$entityType === FavoriteTable::ENTITY_TYPE_DOCUMENT
			&& ($item['expandVia'] ?? null) === FavoriteListService::EXPAND_VIA_TREE
		)
		{
			return (int)($item['collectionId'] ?? 0);
		}

		return 0;
	}
}
