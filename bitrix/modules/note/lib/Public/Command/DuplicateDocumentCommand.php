<?php

declare(strict_types=1);

namespace Bitrix\Note\Public\Command;

use Bitrix\Main\Application;
use Bitrix\Main\Command\AbstractCommand;
use Bitrix\Main\Diag\LoggerFactory;
use Bitrix\Main\Result;
use Bitrix\Note\Internal\Configuration;
use Bitrix\Note\Internal\Exceptions\CollectionNotWritableException;
use Bitrix\Note\Internal\Exceptions\DocumentDuplicateException;
use Bitrix\Note\Internal\Model\Document;
use Bitrix\Note\Internal\Model\EventTable;
use Bitrix\Note\Internal\Repository\DocumentRepository;
use Bitrix\Note\Internal\Service\Collaboration\PushNotificationService;
use Bitrix\Note\Internal\Service\Document\Duplicate\DocumentDuplicateService;
use Bitrix\Note\Internal\Service\DomainEventPublisher;
use Bitrix\Note\Internal\Service\History\EventLogService;
use Bitrix\Note\Internal\Service\Link\DocumentLinkIndexService;
use Bitrix\Note\Internal\Service\Search\SearchIndexService;
use Bitrix\Note\Public\Event\OnDocumentLifecycleEvent;
use Psr\Log\LoggerInterface;
use Psr\Log\NullLogger;

/**
 * Copies a document right under the original from the markdown of a client snapshot.
 *
 * The copy is born in the markdown format with its derived projections stale: the search and link indexes
 * are built after the response, together with the pushes and the lifecycle event, so the branch lock the copy
 * is placed under is held no longer than the write itself. If the request dies before the indexes are built,
 * the derived-projection agent catches up on the copy by its stale flag.
 *
 * A busy branch and a copy that broke midway are written to the `note.document_duplicate` log; the other
 * refusals are answers to the request itself.
 */
class DuplicateDocumentCommand extends AbstractCommand
{
	private const LOGGER_ID = 'note.document_duplicate';

	private readonly DocumentDuplicateService $duplicateService;
	private readonly PushNotificationService $pushService;
	private readonly EventLogService $eventLogService;
	private readonly DomainEventPublisher $eventPublisher;
	private readonly SearchIndexService $searchIndexService;
	private readonly DocumentLinkIndexService $documentLinkIndexService;
	private readonly DocumentRepository $repository;
	private ?LoggerInterface $logger;

	/**
	 * @param int[] $fileIds Note files the client found in $markdown.
	 * @param int[] $diskObjectIds Disk objects the client found in $markdown.
	 * @param string $snapshotMode {@see DocumentDuplicateService::SNAPSHOT_COLLABORATIVE} or
	 *                             {@see DocumentDuplicateService::SNAPSHOT_EDITOR}.
	 */
	public function __construct(
		private readonly int $sourceDocumentId,
		private readonly string $markdown,
		private readonly array $fileIds,
		private readonly array $diskObjectIds,
		private readonly string $snapshotMode,
		private readonly int $userId,
		?DocumentDuplicateService $duplicateService = null,
		?PushNotificationService $pushService = null,
		?EventLogService $eventLogService = null,
		?DomainEventPublisher $eventPublisher = null,
		?SearchIndexService $searchIndexService = null,
		?DocumentLinkIndexService $documentLinkIndexService = null,
		?DocumentRepository $repository = null,
		?LoggerInterface $logger = null,
	)
	{
		$this->duplicateService = $duplicateService ?? new DocumentDuplicateService();
		$this->pushService = $pushService ?? new PushNotificationService();
		$this->eventLogService = $eventLogService ?? new EventLogService();
		$this->eventPublisher = $eventPublisher ?? new DomainEventPublisher();
		$this->searchIndexService = $searchIndexService ?? new SearchIndexService();
		$this->documentLinkIndexService = $documentLinkIndexService ?? new DocumentLinkIndexService();
		$this->repository = $repository ?? new DocumentRepository();
		$this->logger = $logger;
	}

	protected function execute(): Result
	{
		try
		{
			return $this->duplicate();
		}
		catch (\Exception $exception)
		{
			$this->logFailure($exception);

			throw $exception;
		}
	}

	private function duplicate(): Result
	{
		$data = $this->duplicateService->duplicate(
			$this->sourceDocumentId,
			$this->markdown,
			$this->fileIds,
			$this->diskObjectIds,
			$this->snapshotMode,
			$this->userId,
		);
		$document = $data['document'] ?? null;
		if (!$document instanceof Document)
		{
			throw new DocumentDuplicateException(
				DocumentDuplicateException::REASON_FAILED,
				'The copy returned no document.',
			);
		}
		$documentId = (int)$document->getId();

		if (Configuration::isActivityEnabled())
		{
			// Best-effort: a failure to log the event must not undo an already-created document.
			try
			{
				$this->eventLogService->record(EventTable::SCOPE_DOCUMENT, $documentId, 'created', $this->userId);
			}
			catch (\Throwable)
			{
			}
		}

		$this->scheduleDerivedProjections($documentId);

		$affectedPositions = $data['affectedPositions'] ?? [];
		$this->pushService->notifyDocumentCreated(
			$document,
			$this->userId,
			count($affectedPositions) > PushNotificationService::REALTIME_BATCH_THRESHOLD
				? ['requestRefetch' => true]
				: ['affectedPositions' => $affectedPositions],
		);

		$this->eventPublisher->emitLifecycle(
			OnDocumentLifecycleEvent::CREATED,
			(int)$document->getCollectionId(),
			[$documentId],
			initiatorId: $this->userId,
		);

		$result = new Result();
		$result->setData($data);

		return $result;
	}

	/**
	 * The flag is cleared only after the search index is written: cleared first, a failed index would leave
	 * the copy unsearchable with nothing left to notice it. The link index repairs its own failures.
	 */
	private function scheduleDerivedProjections(int $documentId): void
	{
		$searchIndexService = $this->searchIndexService;
		$documentLinkIndexService = $this->documentLinkIndexService;
		$repository = $this->repository;

		Application::getInstance()->addBackgroundJob(static function () use (
			$documentId,
			$searchIndexService,
			$documentLinkIndexService,
			$repository,
		): void {
			try
			{
				$searchIndexService->indexDocument($documentId);
				$repository->clearDerivedStale([$documentId]);
			}
			catch (\Throwable)
			{
			}

			$documentLinkIndexService->rebuild($documentId);
		});
	}

	/**
	 * Only our own message of the refusal goes into the log: the message of any other layer may carry the
	 * text of a query, and with it the markdown of the copy.
	 */
	private function logFailure(\Exception $exception): void
	{
		// The caller tells it as a read-only collection, an answer like any other.
		if ($exception instanceof CollectionNotWritableException)
		{
			return;
		}

		$reason = $exception instanceof DocumentDuplicateException
			? $exception->getReason()
			: DocumentDuplicateException::REASON_FAILED
		;
		if (
			$reason !== DocumentDuplicateException::REASON_BRANCH_BUSY
			&& $reason !== DocumentDuplicateException::REASON_FAILED
		)
		{
			return;
		}

		$message = $exception instanceof DocumentDuplicateException
			? $exception->getMessage()
			: $exception::class . ' at ' . $exception->getFile() . ':' . $exception->getLine()
		;
		$context = [
			'documentId' => $this->sourceDocumentId,
			'reason' => $reason,
			'message' => $message,
		];
		$template = 'Document duplicate refused: documentId={documentId}, reason={reason}: {message}';

		if ($reason === DocumentDuplicateException::REASON_BRANCH_BUSY)
		{
			$this->getLogger()->warning($template, $context);

			return;
		}

		$this->getLogger()->error($template, $context);
	}

	private function getLogger(): LoggerInterface
	{
		$this->logger ??= (new LoggerFactory())->createById(self::LOGGER_ID, [], false) ?? new NullLogger();

		return $this->logger;
	}
}
