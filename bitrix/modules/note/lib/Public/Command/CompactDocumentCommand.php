<?php

declare(strict_types=1);

namespace Bitrix\Note\Public\Command;

use Bitrix\Main\Application;
use Bitrix\Main\Command\AbstractCommand;
use Bitrix\Main\Result;
use Bitrix\Main\SystemException;
use Bitrix\Note\Internal\Exceptions\DocumentArchivedException;
use Bitrix\Note\Internal\Exceptions\DocumentInRecycleBinException;
use Bitrix\Note\Public\Event\OnDocumentContentSettledEvent;
use Bitrix\Note\Internal\Model\DocumentTable;
use Bitrix\Note\Internal\Service\DomainEventPublisher;
use Bitrix\Note\Internal\Repository\DocumentRepository;
use Bitrix\Note\Internal\Service\Collaboration\DocumentCompactor;
use Bitrix\Note\Internal\Service\Collaboration\DocumentLockService;
use Bitrix\Note\Internal\Service\Collaboration\PushNotificationService;
use Bitrix\Note\Internal\Service\File\DiskAttachmentSyncService;
use Bitrix\Note\Internal\Service\RecycleBin\RecycleBinFilter;

class CompactDocumentCommand extends AbstractCommand
{
	public function __construct(
		private readonly int $documentId,
		private readonly int $userId,
		private readonly string $markdown,
		private readonly int $processedUpToId,
		private readonly ?string $yjsState = null,
		private readonly DocumentRepository $documentRepository = new DocumentRepository(),
		private readonly DocumentLockService $lockService = new DocumentLockService(),
		private readonly RecycleBinFilter $recycleBinFilter = new RecycleBinFilter(),
		private readonly DomainEventPublisher $eventPublisher = new DomainEventPublisher(),
		private readonly DiskAttachmentSyncService $diskAttachmentSyncService = new DiskAttachmentSyncService(),
		private readonly DocumentCompactor $documentCompactor = new DocumentCompactor(),
		private readonly ?PushNotificationService $pushService = null,
	) {}

	protected function execute(): Result
	{
		if (!$this->lockService->acquireLock($this->documentId))
		{
			// Concurrent compaction: MARKDOWN is not updated, so no content-settled event (Errata E1).
			$result = new Result();
			$result->setData(['locked' => true]);

			return $result;
		}

		try
		{
			$collectionId = $this->performCompaction();
		}
		finally
		{
			$this->lockService->releaseLock($this->documentId);
		}

		// Nothing was settled: the document is no longer collaborative (see performCompaction).
		if ($collectionId === null)
		{
			return new Result();
		}

		// The content is exactly what the last compaction settled, so there is nothing to reconcile on Disk
		// and nothing new to announce.
		if ($collectionId === false)
		{
			$result = new Result();
			$result->setData(['noop' => true]);

			return $result;
		}

		// The document has no explicit save, so settled content is the moment its Disk attachments are
		// made to match the text it ended up with.
		$this->diskAttachmentSyncService->syncBestEffort($this->documentId, $this->userId);

		// Derived projections (search + links) are no longer rebuilt inline here - compaction
		// raised IS_DERIVED_STALE='Y' via materializeProjection, and the freshness agent recomputes both
		// on its next tick. The content-settled event stays: RAG consumes it.
		$this->eventPublisher->emitContentSettled(
			OnDocumentContentSettledEvent::COMPACTED,
			$collectionId,
			$this->documentId,
		);

		return new Result();
	}

	/**
	 * Collection id for the lifecycle event, NULL when the document is not collaborative any more, or
	 * FALSE when the window was empty and the document was left untouched.
	 */
	private function performCompaction(): int|false|null
	{
		$document = $this->documentRepository->getMetaById(
			$this->documentId,
			// COLLECTION_ID is selected for the lifecycle event emitted after the compaction.
			['ID', 'COLLECTION_ID', 'TITLE', 'IS_ARCHIVED', 'CONTENT_FORMAT'],
			useCache: false,
		);
		if ($document === null)
		{
			throw new SystemException('Document not found');
		}

		if ($this->recycleBinFilter->isInRecycleBin($this->documentId))
		{
			throw new DocumentInRecycleBinException();
		}

		if ($document->getIsArchived())
		{
			throw new DocumentArchivedException();
		}

		// Same reason as in MaterializeDocumentCommand: the document is plain markdown, so there is no
		// collaborative state to settle - either an overwrite demoted it and the client asking to compact
		// has not learned of it, or it was never converted (the editor turns md into yjs on open, before
		// anything here is called). Here the stakes are higher than a stale projection - the snapshot
		// would put a CRDT state into YJS_STATE that nothing agreed on, where it would come alive the
		// moment anything returned the format to yjs.
		$format = (string)$document->getContentFormat();
		if ($format !== DocumentTable::CONTENT_FORMAT_YJS && $format !== DocumentTable::CONTENT_FORMAT_JSON)
		{
			return null;
		}

		$connection = Application::getConnection();
		$connection->startTransaction();

		try
		{
			$compaction = $this->documentCompactor->compactFromEditor(
				$this->documentId,
				$document->getTitle(),
				$this->markdown,
				$this->processedUpToId,
				$this->yjsState,
			);

			$connection->commitTransaction();
		}
		catch (\Throwable $e)
		{
			$connection->rollbackTransaction();

			throw $e;
		}

		if ($compaction === false)
		{
			return false;
		}

		if ($compaction !== null)
		{
			$this->emitDocumentCompacted($compaction);
		}

		return (int)$document->getCollectionId();
	}

	/**
	 * Tells the other editors of the document that the journal up to $uptoId is gone, so they stop
	 * compacting the same window. The initiator is not skipped: its other tabs hold the same window.
	 */
	private function emitDocumentCompacted(int $uptoId): void
	{
		$pushService = $this->pushService ?? new PushNotificationService();
		$documentId = $this->documentId;

		$pushService->dispatchAfterCommit(static function () use ($pushService, $documentId, $uptoId): void {
			$pushService->sendToDocument(
				$documentId,
				'documentCompacted',
				['documentId' => $documentId, 'uptoId' => $uptoId],
			);
		});
	}
}
