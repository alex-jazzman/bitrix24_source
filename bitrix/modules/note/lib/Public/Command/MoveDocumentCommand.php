<?php

declare(strict_types=1);

namespace Bitrix\Note\Public\Command;

use Bitrix\Main\Command\AbstractCommand;
use Bitrix\Main\Result;
use Bitrix\Main\SystemException;
use Bitrix\Note\Internal\Access\Service\CollectionAccessService;
use Bitrix\Note\Internal\Configuration;
use Bitrix\Note\Internal\Exceptions\DocumentArchivedException;
use Bitrix\Note\Internal\Exceptions\DocumentInRecycleBinException;
use Bitrix\Note\Public\Event\OnDocumentLifecycleEvent;
use Bitrix\Note\Internal\Exceptions\MainDocumentOperationException;
use Bitrix\Note\Internal\Exceptions\MoveAccessEscalationException;
use Bitrix\Note\Internal\Service\Bulk\BoundaryReparenter;
use Bitrix\Note\Internal\Service\DomainEventPublisher;
use Bitrix\Note\Internal\Model\Document;
use Bitrix\Note\Internal\Model\EventTable;
use Bitrix\Note\Internal\Repository\DocumentRepository;
use Bitrix\Note\Internal\Service\Collaboration\PushNotificationService;
use Bitrix\Note\Internal\Service\Document\ReparentService;
use Bitrix\Note\Internal\Service\Document\Position\MoveTargetGuard;
use Bitrix\Note\Internal\Service\Document\Position\PositionService;
use Bitrix\Note\Internal\Service\History\EventLogService;
use Bitrix\Note\Internal\Service\RecycleBin\RecycleBinFilter;
use Bitrix\Note\Internal\Enum\WriteSource;
use Bitrix\Note\Internal\Service\Link\BacklinkLifecycleNotifier;

class MoveDocumentCommand extends AbstractCommand
{
	private readonly int $id;
	private readonly int $collectionId;
	private readonly ?int $parentId;
	private readonly ?int $position;
	private readonly int $userId;
	private readonly PositionService $positionService;
	private readonly DocumentRepository $repository;
	private readonly RecycleBinFilter $recycleBinFilter;
	private readonly PushNotificationService $pushService;
	private readonly DomainEventPublisher $eventPublisher;
	private readonly EventLogService $eventLogService;
	private readonly WriteSource $writeSource;
	private readonly bool $checkRights;
	private readonly BacklinkLifecycleNotifier $backlinkNotifier;
	private readonly bool $withNested;
	private readonly ?string $operationId;

	/**
	 * @param WriteSource $writeSource Reaches the lifecycle event and nothing else.
	 * @param bool $checkRights Reaches the position service and nothing else; false lifts both
	 *                          barriers of the write path (CMD-02). The flags are independent:
	 *                          a workflow write with rights checked is a valid combination.
	 * @param bool $withNested false moves the document alone: its children, archived and trashed ones
	 *                         included, first take its place in the source branch. A reorder within the
	 *                         same parent lifts nothing, and a target inside the document's own subtree
	 *                         is refused like any other move. Every check of the move runs before they
	 *                         are lifted, so a refused move leaves the tree as it was. Lifting and moving
	 *                         are two transactions: a move that fails after the lift leaves the children
	 *                         lifted, and a repeat is safe - nothing is left to lift.
	 * @param string|null $operationId The client's name for this move. With it the tree push goes to the
	 *                                 initiator as well and carries the name, so the one tab that asked
	 *                                 recognises its own move and every other tab applies it; without it
	 *                                 the push skips the initiator as before.
	 */
	public function __construct(
		int $id,
		int $collectionId,
		?int $parentId,
		?int $position,
		int $userId,
		?PositionService $positionService = null,
		?DocumentRepository $repository = null,
		?RecycleBinFilter $recycleBinFilter = null,
		?PushNotificationService $pushService = null,
		?DomainEventPublisher $eventPublisher = null,
		?EventLogService $eventLogService = null,
		WriteSource $writeSource = WriteSource::User,
		bool $checkRights = true,
		?BacklinkLifecycleNotifier $backlinkNotifier = null,
		bool $withNested = true,
		?string $operationId = null,
	)
	{
		$this->id = $id;
		$this->collectionId = $collectionId;
		$this->parentId = $parentId;
		$this->position = $position;
		$this->userId = $userId;
		$this->positionService = $positionService ?? new PositionService();
		$this->repository = $repository ?? new DocumentRepository();
		$this->recycleBinFilter = $recycleBinFilter ?? new RecycleBinFilter();
		$this->pushService = $pushService ?? new PushNotificationService();
		$this->eventPublisher = $eventPublisher ?? new DomainEventPublisher();
		$this->eventLogService = $eventLogService ?? new EventLogService();
		$this->writeSource = $writeSource;
		$this->checkRights = $checkRights;
		$this->backlinkNotifier = $backlinkNotifier ?? new BacklinkLifecycleNotifier();
		$this->withNested = $withNested;
		$this->operationId = $operationId;
	}

	protected function execute(): Result
	{
		// The main document and a template have no place in the tree (PARENT_ID is always NULL)
		// and must never be moved or re-parented.
		if ($this->repository->isServiceDocument($this->id))
		{
			throw new MainDocumentOperationException();
		}

		if ($this->recycleBinFilter->isInRecycleBin($this->id))
		{
			throw new DocumentInRecycleBinException();
		}

		$document = $this->repository->getById($this->id);
		if ($document !== null && $document->getIsArchived())
		{
			throw new DocumentArchivedException();
		}

		// The state of the receiving knowledge base, not only the archivedness of the document
		// and of the new parent: a move is a write into the base it lands in.
		CollectionAccessService::assertCollectionAcceptsWrites($this->collectionId);

		// Uncached pre-move snapshot of the source location so the domain event's "from" is reliable
		// (the cached getById above may be stale, which could otherwise drop the move event).
		$sourceLocation = $this->repository->getLocationById($this->id);
		$sourceCollectionId = $sourceLocation['collectionId'] ?? null;
		$sourceParentId = $sourceLocation['parentId'] ?? null;

		// A move is a write into the base it leaves as well: an archived source base is read-only
		// too, so taking a document out of it is blocked the same as moving one in.
		if ($sourceCollectionId !== null && (int)$sourceCollectionId !== $this->collectionId)
		{
			CollectionAccessService::assertCollectionAcceptsWrites((int)$sourceCollectionId);
		}

		(new MoveTargetGuard($this->repository, $this->recycleBinFilter))
			->assertLive($this->parentId, $this->collectionId)
		;

		$childrenLifted = !$this->withNested && $this->liftChildren($sourceCollectionId, $sourceParentId);

		$result = $this->positionService->move(
			$this->id,
			$this->collectionId,
			$this->parentId,
			$this->position,
			$this->userId,
			$this->checkRights,
		);
		if (!$result->isSuccess())
		{
			// Preserve the typed escalation code (Result → SystemException would flatten it to
			// text): the controller needs it to tell the frontend "needs moderator" apart.
			if ($this->hasEscalationError($result))
			{
				throw new MoveAccessEscalationException();
			}

			throw new SystemException($this->buildSaveErrorMessage($result, 'Unable to move document.'));
		}

		$data = $result->getData();
		$document = $data['document'] ?? null;
		$affectedPositions = $data['affectedPositions'] ?? [];

		if ($document === null)
		{
			return $this->createResult([
				'document' => null,
				'affectedPositions' => $affectedPositions,
				'childrenLifted' => $childrenLifted,
			]);
		}

		if (!$document instanceof Document)
		{
			throw new SystemException('Unable to move document.');
		}

		// PositionService returns a meta-only Document (ID/COLLECTION_ID/PARENT_ID/POSITION).
		// Reload full record once — reused both for the push payload (title) and the action response.
		$fullDocument = $this->repository->getById((int)$document->getId());

		// PositionService::runMoveWithLocks already committed its own transaction above:
		// the event write happens right after that commit rather than inside it (recording
		// history here is best-effort and must not turn an already-successful move into a
		// command failure).
		if (Configuration::isActivityEnabled())
		{
			try
			{
				$this->eventLogService->record(EventTable::SCOPE_DOCUMENT, (int)$document->getId(), 'moved', $this->userId);
			}
			catch (\Throwable)
			{
			}
		}

		$this->emitDocumentMove(
			$document,
			$fullDocument,
			$affectedPositions,
			$sourceCollectionId,
			$sourceParentId,
			$childrenLifted,
		);
		$targetCollectionId = (int)$document->getCollectionId();
		$targetParentId = $document->getParentId() !== null ? (int)$document->getParentId() : null;
		if ($sourceCollectionId !== $targetCollectionId || $sourceParentId !== $targetParentId)
		{
			$movedIds = [(int)$document->getId()];
			try
			{
				$movedIds = $this->repository->getSubtreeIds((int)$document->getId(), $targetCollectionId) ?: $movedIds;
			}
			catch (\Throwable)
			{
			}

			try
			{
				$this->backlinkNotifier->sourcesChanged($movedIds);
			}
			catch (\Throwable)
			{
			}

			try
			{
				$this->emitMoveDomainEvent($document, $sourceCollectionId, $sourceParentId, $movedIds);
			}
			catch (\Throwable)
			{
			}
		}

		return $this->createResult([
			'document' => $document,
			'fullDocument' => $fullDocument,
			'affectedPositions' => $affectedPositions,
			'childrenLifted' => $childrenLifted,
		]);
	}

	/**
	 * Hangs every child of the document onto the document's own parent, in its slot. The archived and
	 * trashed children are lifted too: left below, they would leave with it. A reorder within the same
	 * parent leaves the children where they are: the document does not leave them.
	 *
	 * Everything PositionService would refuse the move for is asked here first, so that a refused move
	 * never leaves the children lifted. The children are planned from a plain read and re-read under row
	 * locks when written: one that has left the document in the meantime is not touched.
	 *
	 * @return bool whether anything was lifted
	 * @throws MoveAccessEscalationException
	 * @throws SystemException
	 */
	private function liftChildren(?int $sourceCollectionId, ?int $sourceParentId): bool
	{
		if ($sourceCollectionId === null)
		{
			return false;
		}

		$targetParentId = $this->parentId !== null && $this->parentId > 0 ? $this->parentId : null;
		$isReparent = $sourceCollectionId !== $this->collectionId || $sourceParentId !== $targetParentId;
		if (!$isReparent)
		{
			return false;
		}

		$reparenter = new BoundaryReparenter(
			$this->repository,
			new ReparentService($this->repository, $this->positionService),
		);
		$plans = $reparenter->planOutsiders([$this->id], $sourceCollectionId, [$this->id => $sourceParentId]);
		if (empty($plans))
		{
			return false;
		}

		$this->assertMovableAlone($sourceCollectionId, $targetParentId);

		return !empty($reparenter->rehangOutsiders($plans, $this->userId));
	}

	/**
	 * The checks PositionService::move() makes of a reparent, made before the children are lifted.
	 *
	 * @throws MoveAccessEscalationException
	 * @throws SystemException
	 */
	private function assertMovableAlone(int $sourceCollectionId, ?int $targetParentId): void
	{
		if ($this->userId < 0 || ($this->userId === 0 && $this->checkRights))
		{
			throw new SystemException('Invalid move parameters.');
		}

		$subtreeIds = array_map(
			'intval',
			$this->repository->getSubtreeIds($this->id, $sourceCollectionId, true),
		);
		if ($targetParentId !== null && in_array($targetParentId, $subtreeIds, true))
		{
			throw new SystemException('Target parent belongs to moved subtree.');
		}

		// PositionService asks the same about the document alone once the children are gone — but by then
		// they would have been lifted for a move it refuses.
		$escalates = $this->checkRights
			&& $this->positionService->movementEscalatesAccess(
				$targetParentId,
				$this->collectionId,
				[$this->id],
				$this->userId,
			)
		;
		if ($escalates)
		{
			throw new MoveAccessEscalationException();
		}
	}

	private function emitDocumentMove(
		Document $document,
		?Document $fullDocument,
		array $affectedPositions,
		?int $sourceCollectionId,
		?int $sourceParentId,
		bool $childrenLifted = false,
	): void
	{
		$documentId = (int)$document->getId();
		$targetCollectionId = (int)$document->getCollectionId();
		$targetParentId = $document->getParentId();
		$finalPosition = (int)$document->getPosition();
		$title = $fullDocument !== null ? (string)$fullDocument->getTitle() : '';

		$hasChildren = $this->repository->hasChildren($targetCollectionId, $documentId);
		$fromParentHasChildren = ($sourceParentId !== null && $sourceCollectionId !== null)
			? $this->repository->hasChildren($sourceCollectionId, $sourceParentId)
			: null;
		$initiatorUserId = $this->userId;
		$pushService = $this->pushService;
		$threshold = PushNotificationService::REALTIME_BATCH_THRESHOLD;
		// Lifted children changed the source branch as well, and affectedPositions speak for the target only.
		$requestRefetch = $childrenLifted || count($affectedPositions) > $threshold;

		$payload = [
			'documentId' => $documentId,
			'collectionId' => $targetCollectionId,
			'parentId' => $targetParentId,
			'position' => $finalPosition,
			'title' => $title,
			'emoji' => $fullDocument?->getEmoji(),
			'hasChildren' => $hasChildren,
			'fromCollectionId' => $sourceCollectionId,
			'fromParentId' => $sourceParentId,
		];
		if ($fromParentHasChildren !== null)
		{
			$payload['fromParentHasChildren'] = $fromParentHasChildren;
		}
		if ($childrenLifted)
		{
			$payload['childrenLifted'] = true;
		}
		if ($requestRefetch)
		{
			$payload['requestRefetch'] = true;
		}
		else
		{
			$payload['affectedPositions'] = $affectedPositions;
		}
		if ($this->operationId !== null)
		{
			$payload['operationId'] = $this->operationId;
		}
		// Who moved, from the server side: the operation id is the client's word and every watcher of the
		// base sees it, so a tab skips a push as its own only when the initiator is its user as well.
		if ($initiatorUserId > 0)
		{
			$payload['initiatorUserId'] = $initiatorUserId;
		}
		// A named move reaches the initiator's own tabs too: the name lets the tab that asked skip it,
		// while the other tabs of the same user apply it like anybody's.
		$skipUserId = $this->operationId === null ? $initiatorUserId : null;

		// A move is the one tree event a recipient cannot apply in place: it can add or drop derived
		// rows along the way, so which branch roots are accessible is re-derived server-side. Hence
		// the coarse cascade here, unlike create/rename/removal. Both ends matter — the moved
		// document keeps its own audience inside a granted subtree, and the source parent's audience
		// must learn that a child left it.
		$pushService->notifyDocumentGrantees(
			$targetCollectionId,
			[$documentId, $targetParentId, $sourceParentId],
			$initiatorUserId,
		);
		if ($sourceCollectionId !== null && $sourceCollectionId !== $targetCollectionId)
		{
			$pushService->notifyDocumentGrantees($sourceCollectionId, [$documentId, $sourceParentId], $initiatorUserId);
		}

		$collectionsToNotify = [$targetCollectionId];
		if ($sourceCollectionId !== null && $sourceCollectionId !== $targetCollectionId)
		{
			$collectionsToNotify[] = $sourceCollectionId;
		}

		$pushService->dispatchAfterCommit(static function () use (
			$pushService, $payload, $collectionsToNotify, $documentId, $skipUserId,
		): void {
			foreach ($collectionsToNotify as $collectionId)
			{
				$pushService->sendToCollection($collectionId, 'documentMove', $payload, $skipUserId);
			}
			$pushService->sendToDocument($documentId, 'documentMove', $payload, $skipUserId);
		});
	}

	/**
	 * EVENT-NOTE-01 `moved`: the whole subtree moves as one unit — a single event carrying
	 * every subtree id, with from/to describing only the root's old/new location. The subtree
	 * COLLECTION_ID has already been rewritten to the target by BranchManager, so the caller
	 * enumerates the live subtree against the target collection once for all consumers.
	 */
	private function emitMoveDomainEvent(
		Document $document,
		?int $sourceCollectionId,
		?int $sourceParentId,
		array $subtreeIds,
	): void
	{
		if ($sourceCollectionId === null)
		{
			return;
		}

		$targetCollectionId = (int)$document->getCollectionId();
		$targetParentId = $document->getParentId() !== null ? (int)$document->getParentId() : null;

		// Pure reorder (same COLLECTION_ID and same PARENT_ID — only the sibling position changed) is a no-op
		// for RAG: membership and content are unchanged, so a `moved` event would only trigger a redundant
		// subtree walk + drain churn. Skip the enumeration/emission entirely. A real move (collection or parent
		// changed) still emits the full-subtree event below.
		if ($sourceCollectionId === $targetCollectionId && $sourceParentId === $targetParentId)
		{
			return;
		}

		$this->eventPublisher->emitLifecycle(
			OnDocumentLifecycleEvent::MOVED,
			$targetCollectionId,
			$subtreeIds,
			['collectionId' => $sourceCollectionId, 'parentId' => $sourceParentId],
			['collectionId' => $targetCollectionId, 'parentId' => $targetParentId],
			initiatorId: $this->userId,
			writeSource: $this->writeSource,
		);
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

	private function buildSaveErrorMessage(Result $saveResult, string $defaultMessage): string
	{
		$messages = $saveResult->getErrorMessages();

		return empty($messages) ? $defaultMessage : implode(', ', $messages);
	}

	private function hasEscalationError(Result $result): bool
	{
		foreach ($result->getErrors() as $error)
		{
			if ($error->getCode() === PositionService::ERROR_MOVE_ACCESS_ESCALATION)
			{
				return true;
			}
		}

		return false;
	}
}
