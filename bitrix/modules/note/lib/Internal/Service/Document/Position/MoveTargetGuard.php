<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Document\Position;

use Bitrix\Note\Internal\Exceptions\DocumentInRecycleBinException;
use Bitrix\Note\Internal\Exceptions\MainDocumentOperationException;
use Bitrix\Note\Internal\Exceptions\MoveTargetArchivedException;
use Bitrix\Note\Internal\Exceptions\MoveTargetNotFoundException;
use Bitrix\Note\Internal\Repository\DocumentRepository;
use Bitrix\Note\Internal\Service\RecycleBin\RecycleBinFilter;

/**
 * The new parent of any move - of one document or of a set - has to be a live tree node of the base
 * the move lands in. {@see PositionService} only compares the base, so a parent that is archived,
 * lies in the recycle bin or is the main document would otherwise take the moved documents in.
 *
 * The meta is read past the ORM cache: the parent may have been archived, deleted or moved to another
 * base a moment ago, and the refusal is what tells the move dialog to drop the chosen target.
 */
final class MoveTargetGuard
{
	private readonly DocumentRepository $repository;
	private readonly RecycleBinFilter $recycleBinFilter;

	public function __construct(?DocumentRepository $repository = null, ?RecycleBinFilter $recycleBinFilter = null)
	{
		$this->repository = $repository ?? new DocumentRepository();
		$this->recycleBinFilter = $recycleBinFilter ?? new RecycleBinFilter();
	}

	/**
	 * A null or non-positive parent is the base root and is always a valid target.
	 *
	 * @throws MainDocumentOperationException
	 * @throws DocumentInRecycleBinException
	 * @throws MoveTargetNotFoundException
	 * @throws MoveTargetArchivedException
	 */
	public function assertLive(?int $parentId, int $targetCollectionId): void
	{
		if ($parentId === null || $parentId <= 0)
		{
			return;
		}

		// The base comes first: the rights of the caller are checked on the target base only, so a document of
		// another base is "not found" whatever state it is in, and nothing more about it is told.
		$parent = $this->repository->getMetaById($parentId, ['ID', 'COLLECTION_ID', 'IS_ARCHIVED'], false);
		if ($parent === null || (int)$parent->getCollectionId() !== $targetCollectionId)
		{
			throw new MoveTargetNotFoundException();
		}

		// The main document and a template live outside the tree and can never be a parent:
		// re-parenting anything under them would hide it with them.
		if ($this->repository->isServiceDocument($parentId))
		{
			throw new MainDocumentOperationException();
		}

		if ($this->recycleBinFilter->isInRecycleBin($parentId))
		{
			throw new DocumentInRecycleBinException();
		}

		if ($parent->getIsArchived())
		{
			throw new MoveTargetArchivedException();
		}
	}
}
