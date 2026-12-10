<?php

declare(strict_types=1);

namespace Bitrix\Note\Public\Command;

use Bitrix\Main\Application;
use Bitrix\Main\Command\AbstractCommand;
use Bitrix\Main\Result;
use Bitrix\Main\SystemException;
use Bitrix\Note\Internal\Access\Service\CollectionAccessService;
use Bitrix\Note\Internal\Exceptions\DocumentArchivedException;
use Bitrix\Note\Internal\Exceptions\DocumentInRecycleBinException;
use Bitrix\Note\Internal\Exceptions\DocumentNotFoundException;
use Bitrix\Note\Internal\Model\DocumentTable;
use Bitrix\Note\Internal\Repository\DocumentRepository;
use Bitrix\Note\Internal\Repository\DocumentUpdateRepository;
use Bitrix\Note\Internal\Service\Collaboration\CollaborationEligibility;
use Bitrix\Note\Internal\Service\Collaboration\DocumentLockService;
use Bitrix\Note\Internal\Service\Collaboration\PushNotificationService;
use Bitrix\Note\Internal\Service\RecycleBin\RecycleBinFilter;

/**
 * Demotes a collaborative document whose snapshot or journal the editor could not read back to the markdown
 * format, the way an overwrite does, but leaves MARKDOWN and every side effect of an overwrite alone: the
 * text does not change, so there is no version, event, reindexing or Disk sync. The editor then rebuilds
 * the collaborative state from the markdown through the ordinary rebuild claim of SaveYjsStateCommand.
 */
final class ResetBrokenCollaborationStateCommand extends AbstractCommand
{
	public const OUTCOME_RESET = 'reset';
	public const OUTCOME_ALREADY_MARKDOWN = 'alreadyMarkdown';
	public const OUTCOME_STATE_CHANGED = 'stateChanged';

	private const LOCK_TIMEOUT_SECONDS = 10;

	/**
	 * $yjsStateChecksum names the snapshot the client failed on: CRC-32 of the UTF-8 bytes of YJS_STATE as
	 * an unsigned decimal, which is what crc32() returns; '0' for a missing snapshot. A request about a
	 * snapshot that is no longer there is answered without writing anything.
	 */
	public function __construct(
		private readonly int $documentId,
		private readonly int $userId,
		private readonly string $yjsStateChecksum,
		private readonly ?string $operationId = null,
		private readonly DocumentRepository $documentRepository = new DocumentRepository(),
		private readonly DocumentUpdateRepository $updateRepository = new DocumentUpdateRepository(),
		private readonly PushNotificationService $pushService = new PushNotificationService(),
		private readonly RecycleBinFilter $recycleBinFilter = new RecycleBinFilter(),
		private readonly DocumentLockService $lockService = new DocumentLockService(),
	)
	{
	}

	protected function execute(): Result
	{
		// The same 'compact' lock overwrite, genesis, compaction and materialization take.
		if (!$this->lockService->acquireLock($this->documentId, self::LOCK_TIMEOUT_SECONDS))
		{
			throw new SystemException('Could not acquire the document lock for a reset');
		}

		try
		{
			$outcome = $this->reset();
		}
		finally
		{
			$this->lockService->releaseLock($this->documentId);
		}

		$result = new Result();
		$result->setData(['outcome' => $outcome]);

		return $result;
	}

	private function reset(): string
	{
		$document = $this->documentRepository->getMetaById(
			$this->documentId,
			['ID', 'COLLECTION_ID', 'IS_ARCHIVED', 'CONTENT_FORMAT'],
			useCache: false,
		);
		if ($document === null)
		{
			throw new DocumentNotFoundException();
		}

		if ($this->recycleBinFilter->isInRecycleBin($this->documentId))
		{
			throw new DocumentInRecycleBinException();
		}

		if ($document->getIsArchived())
		{
			throw new DocumentArchivedException();
		}

		CollectionAccessService::assertCollectionAcceptsWrites((int)$document->getCollectionId());

		if ((string)$document->getContentFormat() !== DocumentTable::CONTENT_FORMAT_YJS)
		{
			return self::OUTCOME_ALREADY_MARKDOWN;
		}

		$currentChecksum = (string)crc32((string)($this->documentRepository->getYjsState($this->documentId) ?? ''));
		if ($currentChecksum !== $this->yjsStateChecksum)
		{
			return self::OUTCOME_STATE_CHANGED;
		}

		$connection = Application::getConnection();
		$connection->startTransaction();

		try
		{
			// Read right before the drain, which removes the journal whole: see OverwriteDocumentContentCommand.
			// A document that broke before it ever had text has nothing a rebuild claim could name, and a
			// pinned cursor would leave it refused for good (CollaborationEligibility). Unpinned, it is a new
			// markdown document: the editor writes an empty baseline without a claim. The journal goes
			// either way, and a lagging patch is held off by the format until that baseline is written.
			$cursor = CollaborationEligibility::hasRebuildSource(
				$this->documentRepository->getRawMarkdown($this->documentId),
			)
				? DocumentRepository::pinMaterializationCursor(
					$this->updateRepository->getLastId($this->documentId),
					$this->documentRepository->getMaterializedUptoId($this->documentId),
				)
				: null;
			$this->updateRepository->deleteByDocumentId($this->documentId);
			// The delete is the last statement on this connection, so its row count is the journal size.
			$deletedPatchCount = $connection->getAffectedRowsCount();

			// A partial update rather than save(): the text is unchanged, so UPDATED_AT must not move.
			$this->documentRepository->updatePartial($this->documentId, [
				'YJS_STATE' => null,
				'CONTENT_FORMAT' => DocumentTable::CONTENT_FORMAT_MD,
				'MATERIALIZED_UPTO_ID' => $cursor,
			]);

			$connection->commitTransaction();
		}
		catch (\Throwable $e)
		{
			$connection->rollbackTransaction();

			throw $e;
		}

		$documentId = $this->documentId;
		$userId = $this->userId;
		$operationId = $this->operationId ?? bin2hex(random_bytes(16));
		$this->logReset($deletedPatchCount, $operationId);
		$pushService = $this->pushService;

		$this->pushService->dispatchAfterCommit(static function () use (
			$documentId,
			$userId,
			$operationId,
			$pushService,
		): void {
			$pushService->sendDocumentContentOverwritten($documentId, $userId, true, $operationId);
		});

		return self::OUTCOME_RESET;
	}

	private function logReset(int $deletedPatchCount, string $operationId): void
	{
		// The reset is already committed: a failed log write must not turn it into an error.
		try
		{
			\CEventLog::Add([
				'SEVERITY' => \CEventLog::SEVERITY_WARNING,
				'AUDIT_TYPE_ID' => 'NOTE_COLLABORATION_STATE_RESET',
				'MODULE_ID' => 'note',
				'ITEM_ID' => (string)$this->documentId,
				'DESCRIPTION' => sprintf(
					'documentId=%d; userId=%d; yjsStateChecksum=%s; deletedPatches=%d; operationId=%s',
					$this->documentId,
					$this->userId,
					$this->yjsStateChecksum,
					$deletedPatchCount,
					$operationId,
				),
			]);
		}
		catch (\Throwable)
		{
		}
	}
}
