<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\ExternalAccess;

use Bitrix\Note\Internal\Model\Document;
use Bitrix\Note\Internal\Repository\DocumentRepository;
use Bitrix\Note\Internal\Service\Document\BranchCardBuilder;

/**
 * Reads the lists of articles of the one knowledge base of a public link, and of no other: the flat
 * list of the whole base behind the link, and a page of the children of one of its documents.
 *
 * What a visitor gets is the ordinary list of the module and not a shape of its own: the same
 * predicate of a live document, the same order and the same paging. Only the author is dropped -
 * employees of the portal are not shown outside it - and with it the favourite star, which marks a
 * personal list a visitor does not have. The excerpt is empty, as on every card of the module.
 *
 * Built only from the link context, with no method taking a knowledge base: an action added later
 * cannot ask for someone else's list. The readability check of the ordinary path is not repeated
 * and not relaxed - the link has already been checked by the filter of the namespace.
 */
final class ScopedListReader
{
	private const MAX_LIMIT = 200;
	private const DEFAULT_LIMIT = 50;

	public function __construct(
		private readonly PublicScope $scope,
		private readonly DocumentRepository $repository = new DocumentRepository(),
		private readonly BranchCardBuilder $cardBuilder = new BranchCardBuilder(),
	) {}

	/**
	 * @param array{position?: mixed, id?: mixed}|null $afterCursor keyset cursor of a previous answer,
	 *   handed back verbatim
	 * @return array{items: array<int, array{id: int, title: string, emoji: string|null, position: int,
	 *   updatedAt: string, excerpt: string}>, nextCursor: array{position: int, id: int}|null}
	 */
	public function getList(int $limit = self::DEFAULT_LIMIT, ?array $afterCursor = null): array
	{
		$normalizedLimit = max(1, min(self::MAX_LIMIT, $limit));
		[$afterPosition, $afterId] = $this->readCursor($afterCursor);

		$rawDocuments = $this->repository->listByCollectionFlat(
			$this->scope->getCollectionId(),
			null,
			$normalizedLimit + 1,
			$afterPosition,
			$afterId,
		);

		$hasNextPage = count($rawDocuments) > $normalizedLimit;
		$documents = $hasNextPage ? array_slice($rawDocuments, 0, $normalizedLimit) : $rawDocuments;

		$items = [];
		$lastPosition = null;
		$lastId = null;
		foreach ($documents as $document)
		{
			$id = (int)$document->getId();
			$lastPosition = (int)$document->getPosition();
			$lastId = $id;

			$items[] = [
				'id' => $id,
				'title' => (string)$document->getTitle(),
				'emoji' => $document->getEmoji(),
				'position' => $lastPosition,
				'updatedAt' => $this->observedUpdatedAt($document)->format('c'),
				'excerpt' => '',
			];
		}

		return [
			'items' => $items,
			'nextCursor' => ($hasNextPage && $lastId !== null)
				? ['position' => $lastPosition, 'id' => $lastId]
				: null
			,
		];
	}

	/**
	 * A page of the children of one document of the base behind the link - the block of child
	 * articles inside an article and the branch the panel opens.
	 *
	 * The row is the ordinary card of a branch ({@see BranchCardBuilder}) minus the two halves a
	 * visitor has no business with: the author, whom the portal never shows outside itself, and the
	 * favourite star, which marks a personal list he does not have. Everything else - the date, the
	 * nested count and the paging - is the same, so a card of a child article reads the same on both
	 * sides of the link. The date also travels as `updatedAt`, the key the row has always had.
	 *
	 * The parent comes from the client and is therefore not trusted, and is not checked either: the
	 * listing is bounded by the knowledge base of the link, so a parent from another base answers with
	 * an empty page - the same answer a parent that does not exist gets. The parent of the rows is the
	 * one that was asked for and not the one stored on them: a child of the hidden main document must
	 * not name it.
	 *
	 * @param array{position?: mixed, id?: mixed}|null $afterCursor keyset cursor of a previous answer,
	 *   handed back verbatim
	 * @return array{documents: array<int, array{id: int, collectionId: int, parentId: int|null,
	 *   title: string, emoji: string|null, position: int, hasChildren: bool, childCount: int,
	 *   changedAt: string, updatedAt: string, excerpt: string}>,
	 *   nextCursor: array{position: int, id: int}|null}
	 */
	public function getListByParent(
		?int $parentId = null,
		int $limit = self::DEFAULT_LIMIT,
		?array $afterCursor = null,
	): array
	{
		$collectionId = $this->scope->getCollectionId();
		$normalizedParentId = ($parentId !== null && $parentId > 0) ? $parentId : null;
		$normalizedLimit = max(1, min(self::MAX_LIMIT, $limit));
		[$afterPosition, $afterId] = $this->readCursor($afterCursor);

		$rawDocuments = $this->repository->getDocumentMetaByParent(
			$collectionId,
			$normalizedParentId,
			$normalizedLimit + 1,
			$afterPosition,
			$afterId,
		);

		$hasNextPage = count($rawDocuments) > $normalizedLimit;
		$documents = $hasNextPage ? array_slice($rawDocuments, 0, $normalizedLimit) : $rawDocuments;

		$documentIds = array_map(static fn(Document $document): int => (int)$document->getId(), $documents);
		$childrenCountMap = $this->repository->getChildrenCountMapByParentIds($collectionId, $documentIds);

		$rows = [];
		$lastPosition = null;
		$lastId = null;
		foreach ($documents as $document)
		{
			$lastPosition = (int)$document->getPosition();
			$lastId = (int)$document->getId();

			$rows[] = [
				'COLLECTION_ID' => $collectionId,
				'PARENT_ID' => $normalizedParentId,
			] + $document->collectValues();
		}
		$rows = $this->cardBuilder->build($rows, [], $childrenCountMap, [], public: true);

		return [
			'documents' => $rows,
			'nextCursor' => ($hasNextPage && $lastId !== null)
				? ['position' => $lastPosition, 'id' => $lastId]
				: null
			,
		];
	}

	/**
	 * The change moment a list shows is the content date, exactly as the ordinary list decides it
	 * (DocumentProvider::observedUpdatedAt): a move, a rename or an archiving must not push the date
	 * a reader sees forward. Legacy rows carry NULL there and fall back to the structural date.
	 */
	private function observedUpdatedAt(Document $document): \Bitrix\Main\Type\DateTime
	{
		return $document->getContentUpdatedAt() ?? $document->getUpdatedAt();
	}

	/**
	 * @return array{0: ?int, 1: ?int}
	 */
	private function readCursor(?array $afterCursor): array
	{
		if (
			!is_array($afterCursor)
			|| !isset($afterCursor['position'], $afterCursor['id'])
			|| (int)$afterCursor['id'] <= 0
		)
		{
			return [null, null];
		}

		return [(int)$afterCursor['position'], (int)$afterCursor['id']];
	}
}
