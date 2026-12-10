<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Document\Duplicate;

use Bitrix\Note\Internal\Access\Service\CollectionAccessService;
use Bitrix\Note\Internal\Access\Service\DocumentAccessService;
use Bitrix\Note\Internal\Exceptions\CollectionNotWritableException;
use Bitrix\Note\Internal\Exceptions\DocumentDuplicateException;
use Bitrix\Note\Internal\Integration\Disk\DiskGateway;
use Bitrix\Note\Internal\Model\Document;
use Bitrix\Note\Internal\Model\DocumentTable;
use Bitrix\Note\Internal\Repository\DocumentFileLinkRepository;
use Bitrix\Note\Internal\Repository\DocumentRepository;
use Bitrix\Note\Internal\Repository\RecycleBinRepository;
use Bitrix\Note\Internal\Service\Document\Copy\DocumentContentCopier;
use Bitrix\Note\Internal\Service\Document\DocumentRowSeed;
use Bitrix\Note\Internal\Service\Document\DocumentService;
use Bitrix\Note\Internal\Service\Document\Position\PositionService;
use Bitrix\Note\Internal\Service\DocumentFileService;
use Bitrix\Note\Internal\Service\Template\TemplatesCollection;
use Bitrix\Note\Public\Provider\Param\Document\DocumentLimits;

/**
 * A copy of a document, made from the markdown the client built out of its snapshot, put right under the
 * original.
 *
 * The content - the markdown, its note files and Disk objects - is carried over by {@see DocumentContentCopier}.
 * The original is checked twice: before anything is copied, and again under the lock of its branch, where it is
 * re-read past every cache - in between it may have moved, gone to the archive or become collaborative.
 *
 * Copies of files made for a copy that never committed are deleted in the same call. After the commit they
 * belong to the copy and nothing here touches them again.
 */
class DocumentDuplicateService
{
	public const SNAPSHOT_COLLABORATIVE = 'collaborative';
	public const SNAPSHOT_EDITOR = 'editor';

	private const SOURCE_SELECT = [
		'ID', 'COLLECTION_ID', 'PARENT_ID', 'TITLE', 'IS_MAIN', 'IS_ARCHIVED', 'CONTENT_FORMAT',
	];

	public function __construct(
		private readonly DocumentRepository $repository = new DocumentRepository(),
		private readonly DocumentService $documentService = new DocumentService(),
		private readonly DocumentFileService $fileService = new DocumentFileService(),
		private readonly DocumentFileLinkRepository $fileLinkRepository = new DocumentFileLinkRepository(),
		private readonly ?PositionService $positionService = null,
		private readonly DiskGateway $diskGateway = new DiskGateway(),
		private readonly RecycleBinRepository $recycleBinRepository = new RecycleBinRepository(),
		private readonly int $maxMarkdownBytes = DocumentLimits::MAX_MARKDOWN_BYTES,
		private readonly ?DocumentContentCopier $contentCopier = null,
	)
	{
	}

	/**
	 * @param int[] $fileIds Note files the client found in $markdown.
	 * @param int[] $diskObjectIds Disk objects the client found in $markdown.
	 * @return array{
	 *     document: Document,
	 *     files: list<array{originalFileId: int, fileId: int}>,
	 *     skipped: int[],
	 *     markdownChecksum: string,
	 *     affectedPositions: list<array{id: int, position: int}>,
	 * }
	 * @throws DocumentDuplicateException
	 * @throws CollectionNotWritableException
	 */
	public function duplicate(
		int $sourceDocumentId,
		string $markdown,
		array $fileIds,
		array $diskObjectIds,
		string $snapshotMode,
		int $userId,
	): array
	{
		if (!in_array($snapshotMode, [self::SNAPSHOT_COLLABORATIVE, self::SNAPSHOT_EDITOR], true))
		{
			throw new \InvalidArgumentException('Unknown snapshot mode: ' . $snapshotMode);
		}

		$source = $this->readSource($sourceDocumentId);
		$this->assertSourceAllowsCopy($source, $userId, $snapshotMode);

		$collectionId = (int)$source->getCollectionId();
		$parentId = $source->getParentId() !== null ? (int)$source->getParentId() : null;

		$copier = $this->getContentCopier();
		$content = $copier->prepare(
			$markdown,
			$fileIds,
			$diskObjectIds,
			$sourceDocumentId,
			$userId,
			failOnSkipped: false,
		);

		try
		{
			$title = (string)$source->getTitle();
			$emoji = null;
			$markdownChecksum = '';

			$result = $this->getPositionService()->runInBranchAfter(
				$collectionId,
				$parentId,
				$sourceDocumentId,
				$userId,
				function () use (
					$sourceDocumentId,
					$collectionId,
					$parentId,
					$userId,
					$snapshotMode,
					&$title,
					&$emoji,
				): void {
					[$title, $emoji] = $this->guardUnderLock(
						$sourceDocumentId,
						$collectionId,
						$parentId,
						$userId,
						$snapshotMode,
					);
				},
				function (int $position) use (
					$copier,
					$content,
					$collectionId,
					$parentId,
					$userId,
					&$title,
					&$emoji,
					&$markdownChecksum,
				): Document {
					$copy = $this->documentService->insertRow(new DocumentRowSeed(
						collectionId: $collectionId,
						parentId: $parentId,
						title: DuplicateTitleBuilder::build($title),
						markdown: $content->markdown,
						contentFormat: DocumentTable::CONTENT_FORMAT_MD,
						position: $position,
						// Indexes are built after the response; until then the agent is the one to catch up.
						derivedStale: true,
						userId: $userId,
						emoji: $emoji,
					), strictMaterialisation: true);
					$copyId = (int)$copy->getId();

					$copier->attach($copyId, $content, $userId, isNewTarget: true);

					// Read back inside the transaction: the string actually stored is what genesis compares
					// against later, by the same method.
					$markdownChecksum = (string)crc32((string)$this->repository->getRawMarkdown($copyId));

					return $copy;
				},
			);

			if (!$result->isSuccess())
			{
				$isBranchBusy = $result->getErrorCollection()
					->getErrorByCode(PositionService::ERROR_LOCK_NOT_ACQUIRED) !== null
				;
				throw new DocumentDuplicateException(
					$isBranchBusy
						? DocumentDuplicateException::REASON_BRANCH_BUSY
						: DocumentDuplicateException::REASON_FAILED,
					implode('; ', $result->getErrorMessages()),
				);
			}
		}
		catch (\Throwable $exception)
		{
			$copier->discard($content);

			throw $exception;
		}

		$data = $result->getData();

		return $this->buildResult(
			$data['document'],
			$content->map,
			$content->skipped,
			$markdownChecksum,
			$data['affectedPositions'] ?? [],
		);
	}

	/**
	 * @param array<int, int> $map
	 * @param int[] $skipped
	 * @param list<array{id: int, position: int}> $affectedPositions
	 */
	protected function buildResult(
		Document $document,
		array $map,
		array $skipped,
		string $markdownChecksum,
		array $affectedPositions,
	): array
	{
		$files = [];
		foreach ($map as $originalFileId => $fileId)
		{
			$files[] = ['originalFileId' => (int)$originalFileId, 'fileId' => (int)$fileId];
		}

		return [
			'document' => $document,
			'files' => $files,
			'skipped' => array_values(array_map('intval', $skipped)),
			'markdownChecksum' => $markdownChecksum,
			'affectedPositions' => $affectedPositions,
		];
	}

	private function getPositionService(): PositionService
	{
		return $this->positionService ?? new PositionService($this->repository);
	}

	private function readSource(int $sourceDocumentId): Document
	{
		$source = $sourceDocumentId > 0
			? $this->repository->getMetaById($sourceDocumentId, self::SOURCE_SELECT, useCache: false)
			: null
		;
		if ($source === null)
		{
			throw new DocumentDuplicateException(DocumentDuplicateException::REASON_NOT_ALLOWED);
		}

		return $source;
	}

	/**
	 * The original as it is now: not the main document or a template, not in the archive or the recycle bin, in
	 * a base that takes writes, copied by someone who manages that base, and - for a snapshot taken from the
	 * editor - not collaborative: the editor of a collaborative document is not the document.
	 *
	 * @throws DocumentDuplicateException
	 * @throws CollectionNotWritableException
	 */
	private function assertSourceAllowsCopy(Document $source, int $userId, string $snapshotMode): void
	{
		$sourceId = (int)$source->getId();
		$collectionId = (int)$source->getCollectionId();

		if (
			$source->getIsMain()
			|| TemplatesCollection::isTemplates((int)$source->getCollectionId())
			|| $source->getIsArchived()
			|| $this->recycleBinRepository->isInRecycleBin($sourceId)
			|| !CollectionAccessService::userHasLevel($collectionId, $userId, CollectionAccessService::LEVEL_MANAGE)
		)
		{
			throw new DocumentDuplicateException(DocumentDuplicateException::REASON_NOT_ALLOWED);
		}

		CollectionAccessService::assertCollectionAcceptsWrites($collectionId);

		if (
			$snapshotMode === self::SNAPSHOT_EDITOR
			&& $source->getContentFormat() === DocumentTable::CONTENT_FORMAT_YJS
		)
		{
			throw new DocumentDuplicateException(DocumentDuplicateException::REASON_NOT_ALLOWED);
		}
	}

	/**
	 * Runs under the branch lock and before the transaction, so the read sees everything committed before the
	 * lock was taken. Returns the title and the emoji the copy is born with.
	 *
	 * @return array{string, ?string}
	 */
	private function guardUnderLock(
		int $sourceDocumentId,
		int $collectionId,
		?int $parentId,
		int $userId,
		string $snapshotMode,
	): array
	{
		$source = $this->readSource($sourceDocumentId);
		$sourceParentId = $source->getParentId() !== null ? (int)$source->getParentId() : null;
		// The lock is the one of the branch the original was in; moved out of it, it is not protected here.
		if ((int)$source->getCollectionId() !== $collectionId || $sourceParentId !== $parentId)
		{
			throw new DocumentDuplicateException(DocumentDuplicateException::REASON_NOT_ALLOWED);
		}

		DocumentAccessService::forgetCollectionState($collectionId);
		$this->assertSourceAllowsCopy($source, $userId, $snapshotMode);

		return [(string)$source->getTitle(), $this->repository->getEmojiById($sourceDocumentId)];
	}

	private function getContentCopier(): DocumentContentCopier
	{
		return $this->contentCopier ?? new DocumentContentCopier(
			$this->fileService,
			$this->fileLinkRepository,
			$this->diskGateway,
			$this->maxMarkdownBytes,
		);
	}
}
