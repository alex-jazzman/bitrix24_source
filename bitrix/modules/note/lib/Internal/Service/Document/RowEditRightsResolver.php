<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Document;

use Bitrix\Note\Internal\Access\Service\CollectionAccessService;
use Bitrix\Note\Internal\Access\Service\DocumentAccessService;

/**
 * Rows of a tree the reader may rename on a grant of the document itself. MANAGE on the base is told to the
 * client apart and is not repeated here, so a reader managing the bases of a page costs one read of levels.
 */
final class RowEditRightsResolver
{
	/**
	 * @param list<array<string, mixed>> $cards branch cards with `id` and `collectionId`
	 * @return list<array<string, mixed>> the same cards with `canEdit`
	 */
	public function apply(int $userId, array $cards): array
	{
		$editable = $this->resolve($userId, $cards);
		foreach ($cards as $index => $card)
		{
			$cards[$index]['canEdit'] = isset($editable[(int)$card['id']]);
		}

		return $cards;
	}

	/**
	 * @param list<array<string, mixed>> $cards
	 * @return array<int, true>
	 */
	private function resolve(int $userId, array $cards): array
	{
		if ($userId <= 0 || $cards === [])
		{
			return [];
		}

		$bases = array_values(array_unique(
			array_map(static fn(array $card): int => (int)$card['collectionId'], $cards),
		));
		$managed = CollectionAccessService::batchHasLevel($bases, $userId, CollectionAccessService::LEVEL_MANAGE);

		$documents = [];
		foreach ($cards as $card)
		{
			$collectionId = (int)$card['collectionId'];
			if (!($managed[$collectionId] ?? false))
			{
				$documents[] = ['id' => (int)$card['id'], 'collectionId' => $collectionId];
			}
		}
		if ($documents === [])
		{
			return [];
		}

		$accessCodes = CollectionAccessService::buildUserAccessCodes($userId);
		$editable = [];
		foreach (DocumentAccessService::batchGetEffectiveLevels($documents, $accessCodes, $userId) as $id => $level)
		{
			if ((int)$level >= DocumentAccessService::LEVEL_EDIT)
			{
				$editable[(int)$id] = true;
			}
		}

		return $editable;
	}
}
