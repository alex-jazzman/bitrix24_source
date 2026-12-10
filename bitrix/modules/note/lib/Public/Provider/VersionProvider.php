<?php

declare(strict_types=1);

namespace Bitrix\Note\Public\Provider;

use Bitrix\Note\Internal\Access\Service\DocumentAccessService;
use Bitrix\Note\Internal\Entity\History\DocumentVersion;
use Bitrix\Note\Internal\Exceptions\AccessDeniedException;
use Bitrix\Note\Internal\Exceptions\DocumentNotFoundException;
use Bitrix\Note\Internal\Repository\DocumentRepository;
use Bitrix\Note\Internal\Repository\DocumentVersionRepository;

/**
 * Lazy body reader for version snapshots: one snapshot for the preview-on-click and a pair for the
 * comparison of two versions the reader picked.
 * There is no listVersions endpoint — the timeline feed (Block 2) already carries
 * versionId/versionAvailable per content_changed event.
 */
final class VersionProvider
{
	public function __construct(
		private readonly DocumentVersionRepository $versionRepository = new DocumentVersionRepository(),
		private readonly DocumentRepository $documentRepository = new DocumentRepository(),
	) {}

	/**
	 * IDOR-safe by construction: ownership and view rights are always resolved from
	 * the version row's own DOCUMENT_ID, never from a caller-supplied documentId.
	 * Callers (controller) must additionally compare the returned 'documentId' against
	 * the documentId the request was made for, and treat a mismatch as 404 — this
	 * method itself does not know what documentId the caller asked for.
	 *
	 * `previousMarkdown`/`previousTitle` carry the immediately preceding snapshot (N-1) for the
	 * version-preview diff; both are '' when this is the document's first version (nothing to
	 * diff against — the whole body reads as added). The preceding version is resolved from the
	 * same DOCUMENT_ID, so it inherits the same access check as the requested version.
	 *
	 * @return array{
	 *     id: int,
	 *     documentId: int,
	 *     markdown: string,
	 *     title: string,
	 *     createdAt: string,
	 *     previousMarkdown: string,
	 *     previousTitle: string,
	 * }
	 * @throws DocumentNotFoundException version does not exist (deleted by TTL, or bad id)
	 * @throws AccessDeniedException current user lacks LEVEL_VIEW on the owning document
	 */
	public function getVersionBody(int $versionId): array
	{
		$version = $this->versionRepository->getById($versionId);
		if ($version === null)
		{
			throw new DocumentNotFoundException();
		}

		$documentId = $version->getDocumentId();
		$this->assertCanReadVersionsOf($documentId);

		$previous = $this->versionRepository->getPreviousByDocumentAndId($documentId, $versionId);

		return [
			'id' => (int)$version->getId(),
			'documentId' => $documentId,
			'markdown' => $version->getMarkdown(),
			'title' => $version->getTitle(),
			'createdAt' => $version->getCreatedAt()->format('c'),
			'previousMarkdown' => $previous?->getMarkdown() ?? '',
			'previousTitle' => $previous?->getTitle() ?? '',
		];
	}

	/**
	 * Two snapshots of the requested document for a side-by-side comparison. Same IDOR discipline as
	 * getVersionBody(): the owner of each version comes from its own row, and both rows must name the
	 * requested document - a version of another document, readable or not, is indistinguishable from one
	 * that does not exist. Either both snapshots are read, or nothing is.
	 *
	 * The owners are checked first, the right to read the document second, the bodies are read last:
	 * a refused request never loads them, and a foreign version never reaches the rights check.
	 *
	 * No N-1 predecessor here: the comparison base is the version the reader picked. Equal ids are legal -
	 * comparing a version with itself yields no difference, which is an answer, not an error.
	 *
	 * @return array{
	 *   documentId: int,
	 *   left: array{id: int, markdown: string, title: string, createdAt: string},
	 *   right: array{id: int, markdown: string, title: string, createdAt: string}
	 * }
	 * @throws DocumentNotFoundException a snapshot is gone, or it belongs to another document
	 * @throws AccessDeniedException current user may not read the content of the document
	 */
	public function getVersionPair(int $documentId, int $leftVersionId, int $rightVersionId): array
	{
		if ($this->versionRepository->getDocumentIdById($leftVersionId) !== $documentId
			|| $this->versionRepository->getDocumentIdById($rightVersionId) !== $documentId
		)
		{
			throw new DocumentNotFoundException();
		}

		$this->assertCanReadVersionsOf($documentId);

		$left = $this->versionRepository->getById($leftVersionId);
		$right = $rightVersionId === $leftVersionId ? $left : $this->versionRepository->getById($rightVersionId);
		if ($left === null || $right === null)
		{
			throw new DocumentNotFoundException();
		}

		return [
			'documentId' => $documentId,
			'left' => $this->describe($left),
			'right' => $this->describe($right),
		];
	}

	/**
	 * The one rule for every snapshot of a document: reading a version is reading the document's content,
	 * so a VIEW left in the ACL of a base lying in the recycle bin opens none of them.
	 *
	 * @throws DocumentNotFoundException the document is gone
	 * @throws AccessDeniedException current user may not read its content
	 */
	private function assertCanReadVersionsOf(int $documentId): void
	{
		$document = $this->documentRepository->getMetaById($documentId, ['ID', 'COLLECTION_ID']);
		if ($document === null)
		{
			throw new DocumentNotFoundException();
		}

		if (!DocumentAccessService::currentUserCanViewDocumentContent($documentId, (int)$document->getCollectionId()))
		{
			throw new AccessDeniedException();
		}
	}

	/**
	 * @return array{id: int, markdown: string, title: string, createdAt: string}
	 */
	private function describe(DocumentVersion $version): array
	{
		return [
			'id' => (int)$version->getId(),
			'markdown' => $version->getMarkdown(),
			'title' => $version->getTitle(),
			'createdAt' => $version->getCreatedAt()->format('c'),
		];
	}
}
