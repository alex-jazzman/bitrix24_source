<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Document;

use Bitrix\Main\Type\DateTime;

/**
 * The card of a tree branch, one shape for every entry that draws it: the direct entry, the branch of a
 * base, the branch of "Shared with me" and the branch behind a public link. A card that differed by the
 * way the reader came to it changed under the eyes of a reader walking the tree.
 *
 * Reads nothing: the rows come already filtered by the rights of the caller, and the authors, the
 * counts of nested documents and the stars are read by the caller in batches of its own, because only
 * the caller knows which rights and which state the counts are taken under.
 */
final class BranchCardBuilder
{
	/**
	 * @param array<int, array<string, mixed>> $documents rows of the document table, as the ORM fetches
	 *   them: ID, COLLECTION_ID, PARENT_ID, TITLE, EMOJI, POSITION, IS_ARCHIVED, CREATED_BY, UPDATED_AT,
	 *   CONTENT_UPDATED_AT
	 * @param array<int, array> $authorsById author meta by user id; user 0 is the system, not nobody
	 * @param array<int, int> $childCountById nested documents the reader may open, by document id
	 * @param int[] $favoriteIds documents the reader has starred
	 * @param bool $public a card behind a public link: it names nobody and carries no personal star
	 * @return list<array<string, mixed>>
	 */
	public function build(
		array $documents,
		array $authorsById,
		array $childCountById,
		array $favoriteIds,
		bool $public = false,
	): array
	{
		$favorites = array_flip(array_map('intval', $favoriteIds));

		$cards = [];
		foreach ($documents as $row)
		{
			$id = (int)$row['ID'];
			$parentId = $row['PARENT_ID'] ?? null;
			$childCount = (int)($childCountById[$id] ?? 0);
			$changedAt = $this->changedAt($row);

			$card = [
				'id' => $id,
				'collectionId' => (int)$row['COLLECTION_ID'],
				'parentId' => $parentId !== null ? (int)$parentId : null,
				'title' => (string)($row['TITLE'] ?? ''),
				'emoji' => $row['EMOJI'] ?? null,
				'position' => (int)($row['POSITION'] ?? 0),
				'hasChildren' => $childCount > 0,
				'childCount' => $childCount,
				'changedAt' => $changedAt,
			];

			if ($public)
			{
				// The key the public row has always had, kept for the clients that read it.
				$card['updatedAt'] = $changedAt;
			}
			$card['excerpt'] = '';

			if (!$public)
			{
				$authorId = isset($row['CREATED_BY']) ? (int)$row['CREATED_BY'] : null;
				$card['author'] = $authorId !== null ? ($authorsById[$authorId] ?? null) : null;
				// The bare id beside the resolved author, which may be null: the move window of
				// "My articles" leaves out the rows of the current user by it.
				$card['createdBy'] = (int)($authorId ?? 0);
				$card['isFavorite'] = isset($favorites[$id]);
				$card['isArchived'] = in_array($row['IS_ARCHIVED'] ?? false, [true, 'Y'], true);
			}

			$cards[] = $card;
		}

		return $cards;
	}

	/**
	 * The date of the text, and the date of the record only for a document whose text never had one: a
	 * move or a rename must not push the date of a card forward (DocumentProvider::observedUpdatedAt).
	 */
	private function changedAt(array $row): string
	{
		$date = $row['CONTENT_UPDATED_AT'] ?? null;
		if (!$date instanceof DateTime)
		{
			$date = $row['UPDATED_AT'] ?? null;
		}

		return $date instanceof DateTime ? $date->format('c') : '';
	}
}
