<?php

declare(strict_types=1);

namespace Bitrix\Note\Public\Command;

use Bitrix\Main\Application;
use Bitrix\Main\Command\AbstractCommand;
use Bitrix\Main\Result;
use Bitrix\Note\Internal\Service\Template\TemplatesCollection;
use Bitrix\Note\Public\Event\OnDocumentLifecycleEvent;
use Bitrix\Note\Internal\Service\DomainEventPublisher;
use Bitrix\Note\Internal\Service\ExternalAccess\ExternalAccessLifecycleService;
use Bitrix\Note\Internal\Service\ExternalAccess\RevokePullService;
use Bitrix\Note\Internal\Service\Link\BacklinkLifecycleNotifier;
use Bitrix\Note\Internal\Repository\CollectionRepository;
use Bitrix\Note\Internal\Repository\DocumentRepository;
use Bitrix\Note\Internal\Repository\RecycleBinRepository;
use Bitrix\Note\Internal\Service\Access\UnavailableDocumentAccessRequestCloser;
use Bitrix\Note\Internal\Service\Analytics\AnalyticsDictionary;
use Bitrix\Note\Internal\Service\Analytics\AnalyticsService;
use Bitrix\Note\Internal\Service\Collaboration\PushNotificationService;
use Bitrix\Note\Internal\Service\Import\CollectionImportLockService;
use Bitrix\Note\Internal\Service\RecycleBin\MoveToRecycleBinService;

class DeleteCollectionCommand extends AbstractCommand
{
	private readonly int $id;
	private readonly int $userId;
	private readonly CollectionRepository $collectionRepository;
	private readonly MoveToRecycleBinService $moveService;
	private readonly CollectionImportLockService $importLockService;
	private readonly PushNotificationService $pushService;
	private readonly RecycleBinRepository $recycleBinRepository;
	private readonly DomainEventPublisher $eventPublisher;
	private readonly BacklinkLifecycleNotifier $backlinkNotifier;
	private readonly ExternalAccessLifecycleService $externalAccess;
	private readonly RevokePullService $revokePullService;
	private readonly UnavailableDocumentAccessRequestCloser $accessRequestCloser;
	private readonly DocumentRepository $documentRepository;
	private readonly string $analyticsType;
	// Failure is signalled via data['success']=false, so $result->isSuccess() is unreliable here.
	private bool $succeeded = false;

	public function __construct(
		int $id,
		int $userId = 0,
		?CollectionRepository $collectionRepository = null,
		?MoveToRecycleBinService $moveService = null,
		?CollectionImportLockService $importLockService = null,
		?PushNotificationService $pushService = null,
		?RecycleBinRepository $recycleBinRepository = null,
		?DomainEventPublisher $eventPublisher = null,
		string $analyticsType = AnalyticsDictionary::TYPE_BK,
		?BacklinkLifecycleNotifier $backlinkNotifier = null,
		?ExternalAccessLifecycleService $externalAccess = null,
		?RevokePullService $revokePullService = null,
		?UnavailableDocumentAccessRequestCloser $accessRequestCloser = null,
		?DocumentRepository $documentRepository = null,
	)
	{
		$this->analyticsType = $analyticsType;
		$this->id = $id;
		$this->userId = $userId;
		$this->collectionRepository = $collectionRepository ?? new CollectionRepository();
		$this->moveService = $moveService ?? new MoveToRecycleBinService();
		$this->importLockService = $importLockService ?? new CollectionImportLockService();
		$this->pushService = $pushService ?? new PushNotificationService();
		$this->recycleBinRepository = $recycleBinRepository ?? new RecycleBinRepository();
		$this->eventPublisher = $eventPublisher ?? new DomainEventPublisher();
		$this->backlinkNotifier = $backlinkNotifier ?? new BacklinkLifecycleNotifier();
		$this->externalAccess = $externalAccess ?? new ExternalAccessLifecycleService();
		$this->revokePullService = $revokePullService ?? new RevokePullService();
		$this->accessRequestCloser = $accessRequestCloser ?? new UnavailableDocumentAccessRequestCloser();
		$this->documentRepository = $documentRepository ?? new DocumentRepository();
	}

	protected function execute(): Result
	{
		TemplatesCollection::assertNotTemplates($this->id);

		$collection = $this->collectionRepository->getById($this->id);
		if ($collection === null)
		{
			return $this->createResult(['success' => false]);
		}

		// Already in the bin: answered before the move rather than after it, so a repeat does not walk
		// the tree again and does not re-announce a deletion that has already happened.
		if ($collection->getTrashedAt() !== null)
		{
			$this->succeeded = true;

			return $this->createResult(['success' => true, 'trashedIds' => []]);
		}

		$activeSessionId = $this->importLockService->findActiveSessionForCollection($this->id);
		if ($activeSessionId !== null)
		{
			return $this->createResult([
				'success' => false,
				'errorCode' => 'COLLECTION_UNDER_IMPORT',
				'sessionId' => $activeSessionId,
			]);
		}

		// The revoke command is addressed by the link record id, and the scope row that ties the
		// record to this knowledge base dies below: read the id while it is still readable.
		$linkRecordId = $this->externalAccess->findLinkId($this->id);

		$connection = Application::getConnection();
		$connection->startTransaction();
		$closedAccessRequests = [];
		try
		{
			if ($linkRecordId !== null)
			{
				$this->externalAccess->disableLink($linkRecordId);
				$this->externalAccess->deleteScopeRows($this->id);
			}

			// The main document rides along with the rest: nothing is destroyed here any more, so
			// the collection description has somewhere to come back to.
			$trashedIds = $this->moveService->moveCollection($this->id, $this->userId);
			// The whole collection goes out of reach, so nobody can be answered about any of its
			// articles any more. With access_request_enabled on, moveCollection has already taken every
			// row it moved FOR UPDATE inside this transaction, which is the lock a concurrent grant would
			// have to meet. With it off, no rows are locked and no requests are closed here.
			$closedAccessRequests = $this->accessRequestCloser->closeInTransaction($trashedIds);

			// Favorite rows and collection-scope subscriptions stay. While the base is restorable,
			// so is the surroundings a person built around it; both are cleared for good by
			// HardDeleteCollectionService, when the bin is emptied or the TTL agent purges it.
			$trashed = $this->collectionRepository->trashById($this->id, $this->userId);
			$connection->commitTransaction();
		}
		catch (\Throwable $e)
		{
			$connection->rollbackTransaction();
			throw $e;
		}

		// Notifications are non-transactional: only touch them once the commit stands.
		$this->accessRequestCloser->finish($closedAccessRequests);

		// Deleting a base that is already in the recycle bin is an ordinary race between two tabs,
		// not a failure: the state the caller asked for is the state it gets.
		if (!$trashed)
		{
			$this->succeeded = true;

			return $this->createResult([
				'success' => true,
				'trashedIds' => $trashedIds,
			]);
		}

		// The search index is left alone: nothing about the documents changed, only the state of the
		// base, and every ranked read already gates its query by that state (see
		// \Bitrix\Note\Internal\Access\Service\DocumentAccessService::buildCollectionStateFilter()).
		// That is what keeps the restore a state flip instead of a reindex of the whole base; the
		// rows go with the documents when the base is purged for good.
		$this->emitCollectionDelete($this->id, $trashedIds);
		$this->eventPublisher->emitLifecycle(
			OnDocumentLifecycleEvent::COLLECTION_DELETED,
			$this->id,
			$trashedIds,
		);
		// [D1] trashing the collection changes its documents' visibility; refresh their targets.
		$this->backlinkNotifier->sourcesChanged($trashedIds);

		if ($linkRecordId !== null)
		{
			$this->publishRevoke($linkRecordId);
		}

		$this->succeeded = true;

		return $this->createResult([
			'success' => true,
			'trashedIds' => $trashedIds,
		]);
	}

	protected function afterRun(): void
	{
		AnalyticsService::collectionDeleted($this->succeeded, $this->analyticsType);
	}

	private function emitCollectionDelete(int $collectionId, array $trashedDocumentIds): void
	{
		// The templates go to the bin with the base, but they are in no tree and no list: the base
		// channel and the grantees hear of the articles only.
		$templateIds = $this->documentRepository->findTemplateIds($trashedDocumentIds);
		$articleIds = array_values(array_diff(array_map('intval', $trashedDocumentIds), $templateIds));

		// restorable says the base went to the bin instead of dying, so an open editor tells the
		// difference without asking the server (AC-016). Every recipient of the cascade gets it.
		$extra = ['restorable' => true];

		// Skip the map when the cascade falls back to requestRefetch — editors will
		// pick up recycleBinId/trashedAt via the getMyAccess refetch path instead.
		if (count($articleIds) <= PushNotificationService::REALTIME_BATCH_THRESHOLD)
		{
			$map = $this->recycleBinRepository->getIdsByDocumentIds($articleIds);
			if (!empty($map))
			{
				$extra['recycleBinMap'] = $map;
			}
		}

		// Queued ahead of the cascade: the editor keeps the first delete it hears, and this one carries
		// the bin entry of the template it has open.
		$this->emitTemplatesCollectionDelete($collectionId, $templateIds);

		$this->pushService->emitDocumentCascade(
			collectionId: $collectionId,
			documentIds: $articleIds,
			collectionCommand: 'collectionDelete',
			collectionPayloadExtra: $extra,
			globalCommand: 'collectionDelete',
			globalPayload: ['collectionId' => $collectionId, 'restorable' => true],
			granteePayloadExtra: ['restorable' => true],
		);
	}

	/**
	 * Only those who have a template open hear of it, each in the channel of that template.
	 *
	 * @param int[] $templateIds
	 */
	private function emitTemplatesCollectionDelete(int $collectionId, array $templateIds): void
	{
		if ($templateIds === [] || count($templateIds) > PushNotificationService::REALTIME_BATCH_THRESHOLD)
		{
			return;
		}

		$map = $this->recycleBinRepository->getIdsByDocumentIds($templateIds);
		$pushService = $this->pushService;
		$pushService->dispatchAfterCommit(static function () use (
			$pushService, $collectionId, $templateIds, $map,
		): void {
			foreach ($templateIds as $templateId)
			{
				$payload = [
					'collectionId' => $collectionId,
					'restorable' => true,
					'documentIds' => [$templateId],
				];
				if (isset($map[$templateId]))
				{
					$payload['recycleBinMap'] = [$templateId => $map[$templateId]];
				}
				$pushService->sendToDocument($templateId, 'collectionDelete', $payload);
			}
		});
	}

	/**
	 * The revoke command is irreversible: sent from an unfinished transaction it would declare the
	 * access closed while a rollback keeps the link working. A background job runs at the very end
	 * of the request, when the transaction of a caller wrapping this command is closed too.
	 */
	private function publishRevoke(int $linkRecordId): void
	{
		$service = $this->revokePullService;
		Application::getInstance()->addBackgroundJob(static function () use ($service, $linkRecordId): void {
			$service->publishRevoke($linkRecordId);
		});
	}

	private function createResult(array $data = []): Result
	{
		$result = new Result();
		if (!empty($data))
		{
			$result->setData($data);
		}

		return $result;
	}
}
