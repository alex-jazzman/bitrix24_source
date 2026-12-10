<?php

declare(strict_types=1);

namespace Bitrix\Note\Public\Command;

use Bitrix\Main\Command\AbstractCommand;
use Bitrix\Main\Result;
use Bitrix\Note\Internal\Service\Template\TemplatesCollection;
use Bitrix\Note\Public\Event\OnDocumentLifecycleEvent;
use Bitrix\Note\Internal\Configuration;
use Bitrix\Note\Internal\Exceptions\MainDocumentOperationException;
use Bitrix\Note\Internal\Service\DomainEventPublisher;
use Bitrix\Note\Internal\Model\DocumentTable;
use Bitrix\Note\Internal\Model\EventTable;
use Bitrix\Note\Internal\Repository\DocumentRepository;
use Bitrix\Note\Internal\Service\Analytics\AnalyticsDictionary;
use Bitrix\Note\Internal\Service\Analytics\AnalyticsService;
use Bitrix\Note\Internal\Service\Collaboration\PushNotificationService;
use Bitrix\Note\Internal\Service\Document\DocumentService;
use Bitrix\Note\Internal\Service\History\EventLogService;

class CreateDocumentCommand extends AbstractCommand
{
	private readonly int $collectionId;
	private readonly ?int $parentId;
	private readonly string $title;
	private readonly string $markdown;
	private readonly int $userId;
	private readonly string $contentFormat;
	private readonly DocumentService $documentService;
	private readonly PushNotificationService $pushService;
	private readonly DocumentRepository $repository;
	private readonly EventLogService $eventLogService;
	private readonly bool $notifyInitiator;
	private readonly DomainEventPublisher $eventPublisher;
	private readonly string $analyticsType;
	private readonly bool $titleDefault;
	private bool $succeeded = false;

	public function __construct(
		int $collectionId,
		?int $parentId,
		string $title,
		string $markdown,
		int $userId,
		string $contentFormat = DocumentTable::CONTENT_FORMAT_YJS,
		?DocumentService $documentService = null,
		?PushNotificationService $pushService = null,
		?DocumentRepository $repository = null,
		// REST writes are out-of-band: notify the initiator's own sessions instead of skipping them.
		bool $notifyInitiator = false,
		?DomainEventPublisher $eventPublisher = null,
		?EventLogService $eventLogService = null,
		string $analyticsType = AnalyticsDictionary::TYPE_BK,
		// The title is the server default given to an untitled article from the UI.
		bool $titleDefault = false,
	)
	{
		$this->analyticsType = $analyticsType;
		$this->titleDefault = $titleDefault;
		$this->collectionId = $collectionId;
		$this->parentId = $parentId;
		$this->title = $title;
		$this->markdown = $markdown;
		$this->userId = $userId;
		$this->contentFormat = $contentFormat;
		$this->documentService = $documentService ?? new DocumentService();
		$this->pushService = $pushService ?? new PushNotificationService();
		$this->repository = $repository ?? new DocumentRepository();
		$this->notifyInitiator = $notifyInitiator;
		$this->eventPublisher = $eventPublisher ?? new DomainEventPublisher();
		$this->eventLogService = $eventLogService ?? new EventLogService();
	}

	protected function execute(): Result
	{
		TemplatesCollection::assertNotTemplates($this->collectionId);

		// The main document and a template live outside the tree (PARENT_ID is always NULL) and can
		// never be a parent: anything nested under them would be hidden with them.
		if ($this->parentId !== null && $this->repository->isServiceDocument($this->parentId))
		{
			throw new MainDocumentOperationException();
		}

		// documentService->create() is a single atomic ORM save; validation exceptions
		// (invalid collection/parent) are thrown before any write, so no wrapping
		// transaction is needed here — and one would only introduce a nested-rollback
		// hazard when this command runs inside an already-open transaction (e.g. tests).
		$document = $this->documentService->create(
			$this->collectionId,
			$this->parentId,
			$this->title,
			$this->markdown,
			$this->userId,
			$this->contentFormat,
			$this->titleDefault,
		);

		if ($document !== null && Configuration::isActivityEnabled())
		{
			// Best-effort: a failure to log the event must not undo an already-created document.
			try
			{
				$this->eventLogService->record(
					EventTable::SCOPE_DOCUMENT,
					(int)$document->getId(),
					'created',
					$this->userId,
				);
			}
			catch (\Throwable)
			{
			}
		}

		if ($document !== null)
		{
			$this->pushService->notifyDocumentCreated($document, $this->notifyInitiator ? null : $this->userId);
			$this->eventPublisher->emitLifecycle(
				OnDocumentLifecycleEvent::CREATED,
				(int)$document->getCollectionId(),
				[(int)$document->getId()],
				initiatorId: $this->userId,
			);
		}

		$this->succeeded = $document !== null;

		$result = new Result();
		$result->setData(['document' => $document]);

		return $result;
	}

	protected function afterRun(): void
	{
		// Plain (non-import) create carries no p1; importType is sent only on the import path.
		AnalyticsService::documentCreated($this->succeeded, null, $this->analyticsType);
	}
}
