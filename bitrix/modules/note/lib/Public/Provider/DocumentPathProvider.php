<?php

declare(strict_types=1);

namespace Bitrix\Note\Public\Provider;

use Bitrix\Note\Internal\Entity\Document\BreadcrumbAncestor;
use Bitrix\Note\Internal\Repository\DocumentRepository;
use Bitrix\Note\Internal\Service\Sidebar\AccessibleAncestorResolver;

/**
 * Where a document sits in its base: the chain of ancestors above it, read from structural
 * metadata only. One source for every answer that carries the path - the document bootstrap,
 * the light path read and the answer of a move - so the chains cannot drift apart.
 *
 * The chain is asked for above a place the caller has already read and decided access on - the base
 * and the parent - and never re-reads the document: a move landing between the two reads would
 * otherwise hand the caller the chain of a base its decision was not about. Every rung is read past the
 * ORM cache and has to stand in that base; the walk ends at the first one that does not.
 */
final class DocumentPathProvider
{
	public function __construct(
		private readonly DocumentRepository $documentRepository = new DocumentRepository(),
	) {}

	/**
	 * The whole chain inside the base, for a reader who sees the base.
	 *
	 * @return BreadcrumbAncestor[] ordered from the base root down to the direct parent
	 */
	public function getAncestorsAbove(int $collectionId, ?int $parentId): array
	{
		if ($collectionId <= 0)
		{
			return [];
		}

		$result = [];
		foreach ($this->documentRepository->getAncestorsInCollection($collectionId, $parentId) as $ancestor)
		{
			$id = (int)$ancestor->getId();
			if ($id <= 0)
			{
				continue;
			}

			$result[] = new BreadcrumbAncestor($id, (string)$ancestor->getTitle(), $ancestor->getEmoji());
		}

		return $result;
	}

	/**
	 * The chain for a reader who reached the document through a grant on it: everything above the
	 * first ancestor they cannot open is cut, so a hidden title never leaks through the path.
	 *
	 * @return BreadcrumbAncestor[] ordered from the topmost visible ancestor down to the direct parent
	 */
	public function getAccessibleAncestorsAbove(int $collectionId, ?int $parentId, int $userId): array
	{
		return (new AccessibleAncestorResolver($this->documentRepository))
			->resolveAbove($collectionId, $parentId, $userId)
		;
	}
}
