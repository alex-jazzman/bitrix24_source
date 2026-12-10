<?php

declare(strict_types=1);

namespace Bitrix\Note\Public\Command;

use Bitrix\Main\Application;
use Bitrix\Main\Command\AbstractCommand;
use Bitrix\Main\Error;
use Bitrix\Main\Result;
use Bitrix\Note\Internal\Access\PortalAdmin;
use Bitrix\Note\Internal\Access\Service\CollectionAccessService;
use Bitrix\Note\Internal\Model\EventTable;
use Bitrix\Note\Internal\Repository\DocumentRepository;
use Bitrix\Note\Internal\Service\Access\SubtreeAclReconciler;
use Bitrix\Note\Internal\Service\Access\UnavailableDocumentAccessRequestCloser;
use Bitrix\Note\Internal\Service\Bulk\BulkOutcome;
use Bitrix\Note\Internal\Service\Collaboration\PushNotificationService;
use Bitrix\Note\Internal\Service\Document\Position\MoveTargetGuard;
use Bitrix\Note\Internal\Service\Document\Position\PositionService;
use Bitrix\Note\Internal\Service\DomainEventPublisher;
use Bitrix\Note\Internal\Service\History\EventLogService;
use Bitrix\Note\Internal\Service\Link\BacklinkLifecycleNotifier;
use Bitrix\Note\Internal\Service\Template\TemplatesCollection;
use Bitrix\Note\Public\Event\OnDocumentLifecycleEvent;

/**
 * "Move the whole knowledge base": every live article of one collection goes to another one under a
 * single parent. Set-oriented on purpose — one write for the whole set instead of the node-by-node
 * loop of {@see BulkMoveDocumentsCommand}. The set is the live articles without a live ancestor, each
 * with its whole subtree: archived and trashed descendants of a live article travel with it, as with
 * a single move, while an archived or trashed document with no live ancestor stays in the source
 * base together with what lies below it. Nothing is orphaned: a document that stays keeps a parent
 * that stays too. The main document stays as well: it carries the collection's description, not a
 * tree node.
 *
 * The escalation guard runs over the whole set before anything is written, with the threshold of
 * the node-by-node path ({@see PositionService}): a target branch that is shared would otherwise
 * hand its audience a whole knowledge base in one operation.
 *
 * The COLLECTION_ID update, the reparent of the roots and the ACL choke-point are one transaction,
 * because {@see SubtreeAclReconciler::syncOnMoveMany()} demands it — a narrowing DELETE that does
 * not commit with the reparent leaves the former recipients holding access to documents that left.
 * Positions are set after it, keeping the order the moved articles had in the source: a lost position
 * is fixed by the next reorder, a lost narrow by nothing.
 *
 * The processed count is the number of live documents that moved - what "select all" counted.
 */
class MoveAllInCollectionCommand extends AbstractCommand
{
	private readonly int $collectionId;
	private readonly int $targetCollectionId;
	private readonly ?int $targetParentId;
	private readonly int $userId;
	private readonly DocumentRepository $repository;
	private readonly SubtreeAclReconciler $aclReconciler;
	private readonly PositionService $positionService;
	private readonly PushNotificationService $pushService;
	private readonly EventLogService $eventLogService;
	private readonly DomainEventPublisher $eventPublisher;
	private readonly BacklinkLifecycleNotifier $backlinkNotifier;
	private readonly UnavailableDocumentAccessRequestCloser $accessRequestCloser;
	private readonly ?string $operationId;

	/**
	 * @param string|null $operationId The client's name for this move: with it the refetch push reaches
	 *                                 the initiator too and carries the name, as for a single move.
	 */
	public function __construct(
		int $collectionId,
		int $targetCollectionId,
		?int $targetParentId,
		int $userId,
		?DocumentRepository $repository = null,
		?SubtreeAclReconciler $aclReconciler = null,
		?PositionService $positionService = null,
		?PushNotificationService $pushService = null,
		?EventLogService $eventLogService = null,
		?DomainEventPublisher $eventPublisher = null,
		?BacklinkLifecycleNotifier $backlinkNotifier = null,
		?UnavailableDocumentAccessRequestCloser $accessRequestCloser = null,
		?string $operationId = null,
	)
	{
		$this->collectionId = $collectionId;
		$this->targetCollectionId = $targetCollectionId;
		$this->targetParentId = $targetParentId !== null && $targetParentId > 0 ? $targetParentId : null;
		$this->userId = $userId;
		$this->repository = $repository ?? new DocumentRepository();
		$this->aclReconciler = $aclReconciler ?? new SubtreeAclReconciler($this->repository);
		$this->positionService = $positionService ?? new PositionService();
		$this->pushService = $pushService ?? new PushNotificationService();
		$this->eventLogService = $eventLogService ?? new EventLogService();
		$this->eventPublisher = $eventPublisher ?? new DomainEventPublisher();
		$this->backlinkNotifier = $backlinkNotifier ?? new BacklinkLifecycleNotifier();
		$this->accessRequestCloser = $accessRequestCloser ?? new UnavailableDocumentAccessRequestCloser();
		$this->operationId = $operationId;
	}

	protected function execute(): Result
	{
		TemplatesCollection::assertNotTemplates($this->collectionId);

		// Carrying the base away is a write into it, so its state decides it: an archived base is
		// read-only, and emptying it wholesale gets no exception to that.
		CollectionAccessService::assertCollectionAcceptsWrites($this->collectionId);
		(new MoveTargetGuard($this->repository))->assertLive($this->targetParentId, $this->targetCollectionId);

		$result = new Result();

		$documentIds = $this->repository->getCollectionDocumentIds($this->collectionId);
		$liveIds = $this->repository->getLiveCollectionDocumentIds($this->collectionId);
		if (empty($documentIds) || empty($liveIds))
		{
			$result->setData(['outcome' => (new BulkOutcome())->toArray()]);

			return $result;
		}

		// The whole tree as it was: the articles to reparent, the subtree of each of them and the old
		// location every `moved` event reports are all read off this one map, before anything is
		// written - afterwards the roots point at the target parent and none of it can be recovered.
		$parentById = $this->repository->getParentMap($this->collectionId, $documentIds);
		$rootIds = $this->liveTopIdsOf($liveIds, $parentById);
		if (empty($rootIds))
		{
			$result->setData(['outcome' => (new BulkOutcome())->toArray()]);

			return $result;
		}

		$subtreeIdsByRootId = $this->subtreesByRoot($rootIds, $documentIds, $parentById);
		$movingIds = array_values(array_unique(array_merge(...array_values($subtreeIdsByRootId))));

		if ($this->escalatesAccess($movingIds))
		{
			$result->addError(new Error(
				'Moving here would open the branch to a subtree share; moderator level is required.',
				PositionService::ERROR_MOVE_ACCESS_ESCALATION,
			));

			return $result;
		}

		$orderedRootIds = $this->inSourceOrder($rootIds);

		$closedAccessRequests = $this->applyMove($movingIds, $rootIds, $subtreeIdsByRootId);
		$this->accessRequestCloser->finish($closedAccessRequests);

		// Outside the transaction: a position is a property of the live tree, and every moved root is live.
		$this->positionService->reorder(
			$this->targetCollectionId,
			$this->targetParentId,
			$orderedRootIds,
			$this->userId,
		);

		$this->eventLogService->recordMany(EventTable::SCOPE_DOCUMENT, $rootIds, 'moved', $this->userId);

		try
		{
			$this->emitRefetch();
		}
		catch (\Throwable)
		{
		}

		$this->emitMoveEvents($rootIds, $parentById, $subtreeIdsByRootId);

		try
		{
			$this->backlinkNotifier->sourcesChanged($movingIds);
		}
		catch (\Throwable)
		{
		}

		$movedLiveCount = count(array_intersect($movingIds, $liveIds));
		$result->setData([
			'outcome' => (new BulkOutcome(processedCount: $movedLiveCount))->toArray(),
		]);

		return $result;
	}

	/**
	 * @param int[] $documentIds
	 * @param int[] $rootIds
	 * @param array<int, int[]> $subtreeIdsByRootId
	 * @return array<int, array{DOCUMENT_ID: int, USER_ID: int, REQUEST_ID: string}> the access requests
	 *         closed with the move, for {@see UnavailableDocumentAccessRequestCloser::finish()}
	 */
	private function applyMove(array $documentIds, array $rootIds, array $subtreeIdsByRootId): array
	{
		$connection = Application::getConnection();
		$connection->startTransaction();
		try
		{
			$this->repository->moveByIdsToCollection($documentIds, $this->targetCollectionId);
			$this->repository->updateMulti($rootIds, ['PARENT_ID' => $this->targetParentId]);
			$this->aclReconciler->syncOnMoveMany($subtreeIdsByRootId, $this->targetParentId, $this->targetCollectionId);

			// The moderators a request went to are those of the base being left: it is closed as
			// obsolete with the move, as on archive.
			$closedAccessRequests = $this->collectionId !== $this->targetCollectionId
				? $this->accessRequestCloser->closeInTransaction($documentIds)
				: []
			;

			$connection->commitTransaction();

			return $closedAccessRequests;
		}
		catch (\Throwable $e)
		{
			try
			{
				$connection->rollbackTransaction();
			}
			catch (\Throwable)
			{
			}

			throw $e;
		}
	}

	/**
	 * The live documents that have no live ancestor. The walk climbs through archived and trashed nodes
	 * too: a live article below an archived one that is itself below a live one travels inside the
	 * latter's subtree, not on its own.
	 *
	 * @param int[] $liveIds
	 * @param array<int, ?int> $parentById the whole base
	 * @return int[]
	 */
	private function liveTopIdsOf(array $liveIds, array $parentById): array
	{
		$isLive = array_fill_keys($liveIds, true);
		/** @var array<int, bool> $hasLiveAncestor memo shared by all the walks */
		$hasLiveAncestor = [];

		$topIds = [];
		foreach ($liveIds as $id)
		{
			$path = [];
			$answer = false;
			$currentId = $parentById[$id] ?? null;
			while ($currentId !== null && !isset($path[$currentId]))
			{
				if (isset($isLive[$currentId]) || isset($hasLiveAncestor[$currentId]))
				{
					$answer = isset($isLive[$currentId]) || $hasLiveAncestor[$currentId];
					break;
				}

				// A parent outside the base can only be the main document, which is nobody's parent.
				if (!array_key_exists($currentId, $parentById))
				{
					break;
				}

				$path[$currentId] = true;
				$currentId = $parentById[$currentId];
			}

			// Every node passed on the way has the same answer: the ancestor found above them all.
			foreach (array_keys($path) as $passedId)
			{
				$hasLiveAncestor[$passedId] = $answer;
			}

			if (!$answer)
			{
				$topIds[] = $id;
			}
		}

		return $topIds;
	}

	/**
	 * The moved articles in the order they had in the source: the base roots first, then by position
	 * and id, as a branch is listed.
	 *
	 * @param int[] $rootIds
	 * @return int[]
	 */
	private function inSourceOrder(array $rootIds): array
	{
		$rows = $this->repository->getMetaByIds($rootIds, ['ID', 'PARENT_ID', 'POSITION']);
		usort($rows, static function ($left, $right): int {
			return [$left->getParentId() !== null, -(int)$left->getPosition(), -(int)$left->getId()]
				<=> [$right->getParentId() !== null, -(int)$right->getPosition(), -(int)$right->getId()];
		});

		return array_map(static fn($document): int => (int)$document->getId(), $rows);
	}

	/**
	 * Splits the set into the subtree of each root, one walk down the children map.
	 *
	 * @param int[] $rootIds
	 * @param int[] $documentIds
	 * @param array<int, ?int> $parentById
	 * @return array<int, int[]> rootId => the root and its descendants
	 */
	private function subtreesByRoot(array $rootIds, array $documentIds, array $parentById): array
	{
		$childrenByParent = [];
		foreach ($documentIds as $id)
		{
			$parentId = $parentById[$id] ?? null;
			if ($parentId !== null)
			{
				$childrenByParent[$parentId][] = $id;
			}
		}

		$subtreeIdsByRootId = [];
		foreach ($rootIds as $rootId)
		{
			$subtreeIds = [];
			$queue = [$rootId];
			$seen = [];
			// The queue is walked by index: array_shift() would reindex it on every step.
			for ($index = 0; isset($queue[$index]); $index++)
			{
				$currentId = $queue[$index];
				if (isset($seen[$currentId]))
				{
					continue;
				}

				$seen[$currentId] = true;
				$subtreeIds[] = $currentId;
				foreach ($childrenByParent[$currentId] ?? [] as $childId)
				{
					$queue[] = $childId;
				}
			}

			$subtreeIdsByRootId[$rootId] = $subtreeIds;
		}

		return $subtreeIdsByRootId;
	}

	/**
	 * @param int[] $documentIds the whole set that moves
	 */
	private function escalatesAccess(array $documentIds): bool
	{
		if (PortalAdmin::isAdmin($this->userId))
		{
			return false;
		}

		if (!$this->aclReconciler->movementEscalatesAccess($this->targetParentId, $documentIds))
		{
			return false;
		}

		$accessCodes = CollectionAccessService::buildUserAccessCodes($this->userId);
		$level = CollectionAccessService::getUserLevel($this->targetCollectionId, $this->userId, $accessCodes);

		return $level < CollectionAccessService::LEVEL_MODERATE;
	}

	/**
	 * @param int[] $rootIds
	 * @param array<int, ?int> $parentById
	 * @param array<int, int[]> $subtreeIdsByRootId
	 */
	private function emitMoveEvents(array $rootIds, array $parentById, array $subtreeIdsByRootId): void
	{
		// EVENT-NOTE-01 `moved`, one event per root carrying its whole subtree — the contract
		// MoveDocumentCommand emits for a single move. Best-effort: the move is already applied.
		foreach ($rootIds as $rootId)
		{
			try
			{
				$this->eventPublisher->emitLifecycle(
					OnDocumentLifecycleEvent::MOVED,
					$this->targetCollectionId,
					$subtreeIdsByRootId[$rootId] ?? [$rootId],
					['collectionId' => $this->collectionId, 'parentId' => $parentById[$rootId] ?? null],
					['collectionId' => $this->targetCollectionId, 'parentId' => $this->targetParentId],
					initiatorId: $this->userId,
				);
			}
			catch (\Throwable)
			{
			}
		}
	}

	/**
	 * Both bases, not only the target: the sidebar and the open lists of the source have just lost
	 * everything they showed, and nothing else tells them so.
	 */
	private function emitRefetch(): void
	{
		$collectionIds = array_unique([$this->collectionId, $this->targetCollectionId]);
		$initiatorUserId = $this->userId;
		$operationId = $this->operationId;
		$pushService = $this->pushService;
		// A named move reaches the initiator's own tabs too: the name lets the tab that asked skip it.
		$skipUserId = $operationId === null ? $initiatorUserId : null;

		$pushService->dispatchAfterCommit(static function () use (
			$pushService, $collectionIds, $initiatorUserId, $operationId, $skipUserId,
		): void {
			foreach ($collectionIds as $collectionId)
			{
				$payload = ['collectionId' => $collectionId, 'requestRefetch' => true];
				if ($operationId !== null)
				{
					$payload['operationId'] = $operationId;
				}
				if ($initiatorUserId > 0)
				{
					$payload['initiatorUserId'] = $initiatorUserId;
				}

				$pushService->sendToCollection($collectionId, 'documentMove', $payload, $skipUserId);
			}
		});
	}
}
