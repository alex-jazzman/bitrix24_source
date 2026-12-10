<?php

declare(strict_types=1);

namespace Bitrix\Note\Public\Command;

use Bitrix\Main\Application;
use Bitrix\Main\Command\AbstractCommand;
use Bitrix\Main\DB\Connection;
use Bitrix\Main\DB\TransactionException;
use Bitrix\Main\Result;
use Bitrix\Note\Internal\Service\Collaboration\DocumentLockService;
use Bitrix\Note\Internal\Service\Collaboration\ServerCompactionChunk;
use Bitrix\Note\Internal\Service\Collaboration\ServerCompactionOutcome;
use Bitrix\Note\Internal\Service\Collaboration\ServerCompactionPass;
use Bitrix\Note\Internal\Service\Collaboration\ServerCompactor;
use Bitrix\Note\Internal\Service\DomainEventPublisher;
use Bitrix\Note\Internal\Service\File\DiskAttachmentSyncService;
use Bitrix\Note\Public\Event\OnDocumentContentSettledEvent;

/**
 * One pass of the server over the journal of a document that has gone quiet, or of any document when the pass is
 * asked for even if fresh: the rows up to the head are folded into the snapshot chunk by chunk, each chunk in a
 * transaction of its own, under the 'compact' lock taken without waiting. The version and the content_changed event
 * come once per pass. A pass folds at most a few chunks: the lock is given back to the editors and to the edits of
 * REST, and the rest of a long journal waits for the next pass.
 *
 * Never throws: a failure rolls back the chunk it hit and goes to the log, the chunks written before it stay.
 * The result data holds `outcome`: a {@see ServerCompactionOutcome}.
 */
class CompactDocumentJournalCommand extends AbstractCommand
{
	public const MAX_CHUNKS = 4;

	public function __construct(
		private readonly int $documentId,
		private readonly ServerCompactor $compactor = new ServerCompactor(),
		private readonly DocumentLockService $lockService = new DocumentLockService(),
		private readonly DomainEventPublisher $eventPublisher = new DomainEventPublisher(),
		private readonly DiskAttachmentSyncService $diskAttachmentSyncService = new DiskAttachmentSyncService(),
		private readonly bool $evenIfFresh = false,
		private readonly int $maxChunks = self::MAX_CHUNKS,
	) {}

	protected function execute(): Result
	{
		$pass = null;
		try
		{
			// No wait: whoever holds the lock is an editor compacting or writing the document right now.
			if (!$this->lockService->acquireLock($this->documentId))
			{
				return self::result(ServerCompactionOutcome::SKIPPED_BUSY);
			}
		}
		catch (\Throwable $exception)
		{
			$this->compactor->logFailure($this->documentId, $exception);

			return self::result(ServerCompactionOutcome::FAILED);
		}

		try
		{
			$opened = $this->compactor->open($this->documentId, $this->evenIfFresh);
			if ($opened instanceof ServerCompactionOutcome)
			{
				return self::result($opened);
			}

			$pass = $opened;
			$outcome = $this->runPass($pass);
		}
		catch (\Throwable $exception)
		{
			$this->compactor->logFailure($this->documentId, $exception);
			$outcome = ServerCompactionOutcome::FAILED;
		}
		finally
		{
			$this->releaseLock();
		}

		if ($pass?->hasWritten())
		{
			$this->settle($pass, $outcome);
		}

		return self::result($outcome);
	}

	private function runPass(ServerCompactionPass $pass): ServerCompactionOutcome
	{
		$connection = Application::getConnection();
		$chunks = 0;
		while (true)
		{
			try
			{
				$chunk = $this->compactor->nextChunk($pass);
			}
			catch (\Throwable $exception)
			{
				$this->compactor->logFailure($pass->documentId, $exception);
				$this->closePass($pass, $connection);

				return ServerCompactionOutcome::FAILED;
			}

			if (!$chunk instanceof ServerCompactionChunk)
			{
				$this->closePass($pass, $connection);

				if ($chunk !== null)
				{
					return $chunk;
				}

				// Nothing up to the head is left: what was there has been folded.
				return $pass->hasWritten()
					? ServerCompactionOutcome::COMPACTED
					: ServerCompactionOutcome::SKIPPED_FRESH
				;
			}

			$closesPass = $chunk->getLastId() >= $pass->headId;
			$connection->startTransaction();
			try
			{
				$authorIds = $this->compactor->writeChunk($pass, $chunk, $closesPass);
				$connection->commitTransaction();
			}
			catch (\Throwable $exception)
			{
				self::rollback($connection);
				$this->compactor->logFailure($pass->documentId, $exception);
				$this->closePass($pass, $connection);

				return ServerCompactionOutcome::FAILED;
			}

			$pass->accept($chunk, $authorIds);
			if ($closesPass)
			{
				return ServerCompactionOutcome::COMPACTED;
			}

			if (++$chunks >= $this->maxChunks)
			{
				$this->closePass($pass, $connection);

				return ServerCompactionOutcome::PARTIAL;
			}
		}
	}

	/**
	 * The version of what a pass stopped before its head has written, in a transaction of its own.
	 */
	private function closePass(ServerCompactionPass $pass, Connection $connection): void
	{
		if (!$pass->hasWritten())
		{
			return;
		}

		$connection->startTransaction();
		try
		{
			$this->compactor->recordVersion($pass);
			$connection->commitTransaction();
		}
		catch (\Throwable $exception)
		{
			self::rollback($connection);
			$this->compactor->logFailure($pass->documentId, $exception);
		}
	}

	/**
	 * The follow-ups of a compaction in the browser, after the lock is given back. The open editors get nothing:
	 * the rows they hold are the ones folded.
	 */
	private function settle(ServerCompactionPass $pass, ServerCompactionOutcome $outcome): void
	{
		// A background write: without an actor the sync only detaches, and a file detached here is not attached
		// back until a write with an actor. A pass that stopped before its head leaves rows that may still name it.
		if ($outcome === ServerCompactionOutcome::COMPACTED)
		{
			$this->diskAttachmentSyncService->syncBestEffort($pass->documentId, 0);
		}

		try
		{
			$this->eventPublisher->emitContentSettled(
				OnDocumentContentSettledEvent::COMPACTED,
				$pass->collectionId,
				$pass->documentId,
			);
		}
		catch (\Throwable $exception)
		{
			$this->compactor->logFailure($pass->documentId, $exception);
		}
	}

	private function releaseLock(): void
	{
		try
		{
			$this->lockService->releaseLock($this->documentId);
		}
		catch (\Throwable $exception)
		{
			$this->compactor->logFailure($this->documentId, $exception);
		}
	}

	private static function result(ServerCompactionOutcome $outcome): Result
	{
		return (new Result())->setData(['outcome' => $outcome]);
	}

	/**
	 * A rollback below the outermost transaction goes back to the savepoint and then throws on MySQL; that must
	 * not replace the failure that caused it.
	 */
	private static function rollback(Connection $connection): void
	{
		try
		{
			$connection->rollbackTransaction();
		}
		catch (TransactionException)
		{
		}
	}
}
