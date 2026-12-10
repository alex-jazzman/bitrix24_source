<?php

declare(strict_types=1);

namespace Bitrix\Note\Public\Command;

use Bitrix\Main\Command\AbstractCommand;
use Bitrix\Main\Error;
use Bitrix\Main\Result;
use Bitrix\Note\Internal\Access\Service\CollectionAccessService;
use Bitrix\Note\Internal\Model\Document;
use Bitrix\Note\Public\Event\OnDocumentLifecycleEvent;
use Bitrix\Note\Internal\Model\EventTable;
use Bitrix\Note\Internal\Repository\DocumentRepository;
use Bitrix\Note\Internal\Service\Bulk\BoundaryReparenter;
use Bitrix\Note\Internal\Service\Bulk\BulkAccessAggregator;
use Bitrix\Note\Internal\Service\Bulk\BulkOutcome;
use Bitrix\Note\Internal\Service\Bulk\SelectionResolver;
use Bitrix\Note\Internal\Service\Collaboration\PushNotificationService;
use Bitrix\Note\Internal\Service\Document\Position\MoveTargetGuard;
use Bitrix\Note\Internal\Service\Document\Position\PositionService;
use Bitrix\Note\Internal\Service\DomainEventPublisher;
use Bitrix\Note\Internal\Service\History\EventLogService;
use Bitrix\Note\Internal\Service\Link\BacklinkLifecycleNotifier;

/**
 * Bulk move of selected roots (each with its
 * whole subtree) into a target collection/parent. Owner of the API-05 contract.
 *
 * This command does NOT extend AbstractBulkCommand: move has no chunk-level transaction (each
 * root is its own transaction inside PositionService, allowing partial success at a root
 * boundary), it needs the roots ordered deterministically for a consistent lock-acquisition
 * order rather than the chunking seam, and it must surface an out-of-band "invalid target for
 * every root" signal that the fixed AbstractBulkCommand::execute() cannot carry. It reuses the
 * same building blocks by composition (SelectionResolver, BulkAccessAggregator, BulkOutcome),
 * so the DTO-01 outcome shape is identical to the chunked heirs.
 *
 * Roots are selected as-is (no subtree expansion): PositionService cascades COLLECTION_ID onto
 * the whole subtree, so moving the root moves its descendants. A selected node under another selected
 * node rides along inside that node's subtree and is not moved on its own - moving it separately would
 * flatten it into the target. A root whose target falls inside its own subtree is skipped (reported,
 * never rolls the run back); the single-root cycle guard inside PositionService is the ultimate
 * authority - the pre-check here only classifies the skip precisely so the endpoint can tell an
 * all-roots-invalid request from a partial success.
 *
 * Two refusals are for the request as a whole and come before anything is written: a target parent
 * that is not a live node of the target base ({@see MoveTargetGuard}, thrown), and a move that would
 * hand a subtree-share audience access to the set (an error with
 * {@see PositionService::ERROR_MOVE_ACCESS_ESCALATION}) - asked once over everything that travels, as
 * {@see MoveAllInCollectionCommand} does, instead of skipping root by root into "nothing moved".
 */
class BulkMoveDocumentsCommand extends AbstractCommand
{
	/** Top nodes whose subtrees the escalation guard reads at a time. */
	protected const ESCALATION_CHECK_TOP_NODES = 50;

	// protected: an heir substituting a server-resolved set through the seams below reads all of
	// these — the target, the caller, the selection it came with and the three collaborators.
	protected readonly int $userId;
	/** @var int[] */
	protected readonly array $rootIds;
	protected readonly int $targetCollectionId;
	protected readonly ?int $targetParentId;
	protected readonly SelectionResolver $selectionResolver;
	private readonly BulkAccessAggregator $accessAggregator;
	protected readonly PositionService $positionService;
	protected readonly DocumentRepository $repository;
	private readonly PushNotificationService $pushService;
	private readonly EventLogService $eventLogService;
	private readonly DomainEventPublisher $eventPublisher;
	private readonly BacklinkLifecycleNotifier $backlinkNotifier;
	protected readonly ?string $operationId;
	/** @var int[]|null the set {@see $ancestorsById} was read for */
	private ?array $ancestorsReadFor = null;
	/** @var array<int, int[]> */
	private array $ancestorsById = [];

	/**
	 * @param int[] $documentIds selected root ids
	 * @param string|null $operationId The client's name for this move: with it the refetch push reaches
	 *                                 the initiator too and carries the name, as for a single move.
	 */
	public function __construct(
		int $userId,
		array $documentIds,
		int $targetCollectionId,
		?int $targetParentId = null,
		?SelectionResolver $selectionResolver = null,
		?BulkAccessAggregator $accessAggregator = null,
		?PositionService $positionService = null,
		?DocumentRepository $repository = null,
		?PushNotificationService $pushService = null,
		?EventLogService $eventLogService = null,
		?DomainEventPublisher $eventPublisher = null,
		?BacklinkLifecycleNotifier $backlinkNotifier = null,
		?string $operationId = null,
	)
	{
		$this->userId = $userId;
		$this->rootIds = $documentIds;
		$this->targetCollectionId = $targetCollectionId;
		$this->targetParentId = $targetParentId !== null && $targetParentId > 0 ? $targetParentId : null;
		$this->selectionResolver = $selectionResolver ?? new SelectionResolver();
		$this->accessAggregator = $accessAggregator ?? new BulkAccessAggregator();
		$this->positionService = $positionService ?? new PositionService();
		$this->repository = $repository ?? new DocumentRepository();
		$this->pushService = $pushService ?? new PushNotificationService();
		$this->eventLogService = $eventLogService ?? new EventLogService();
		$this->eventPublisher = $eventPublisher ?? new DomainEventPublisher();
		$this->backlinkNotifier = $backlinkNotifier ?? new BacklinkLifecycleNotifier();
		$this->operationId = $operationId;
	}

	protected function execute(): Result
	{
		$result = new Result();

		$resolution = $this->resolveMoveSet();
		if ($resolution['limitExceeded'] === true)
		{
			$result->setData(['outcome' => BulkOutcome::limitExceeded()->toArray(), 'invalidTargetForAll' => false]);

			return $result;
		}

		$accessCodes = CollectionAccessService::buildUserAccessCodes($this->userId);
		$access = $this->accessAggregator->aggregate(
			$resolution['ids'],
			$resolution['byCollection'],
			SelectionResolver::SECTION_ACTIVE,
			CollectionAccessService::LEVEL_MANAGE,
			$this->userId,
			$accessCodes,
		);

		$metaById = [];
		foreach ($resolution['rootsMeta'] as $document)
		{
			$metaById[(int)$document->getId()] = $document;
		}

		// A move is a write into the target base: an archived one takes nothing in, whoever asks.
		CollectionAccessService::assertCollectionAcceptsWrites($this->targetCollectionId);
		(new MoveTargetGuard($this->repository))->assertLive($this->targetParentId, $this->targetCollectionId);

		if ($this->escalatesAccess($access['allowedIds'], $metaById))
		{
			$result->addError(new Error(
				'Moving here would open the branch to a subtree share; moderator level is required.',
				PositionService::ERROR_MOVE_ACCESS_ESCALATION,
			));

			return $result;
		}

		// Narrowing seam: the top nodes of the set by default. The heir that keeps kinship inside the
		// selection assembles and dismantles the tree here and hands back the nodes the loop travels by.
		$moveRootIds = $this->prepareMove($access['allowedIds'], $metaById);
		if ($moveRootIds === null)
		{
			$result->setData([
				'outcome' => (new BulkOutcome())->toArray(),
				'invalidTargetForAll' => true,
			]);

			return $result;
		}

		$processed = 0;
		$cycleSkips = 0;
		$transientSkips = 0;
		$affectedCollectionIds = [];
		$movedIds = [];
		// EVENT-NOTE-01 payloads: from/to are per root, so they are collected here and emitted below.
		$moveEvents = [];

		// Deterministic order (collectionId, parentId, id) = a consistent branch-lock acquisition
		// order across roots from different branches, so a bulk run cannot deadlock against itself.
		foreach ($this->orderRoots($moveRootIds, $metaById) as $rootId)
		{
			$meta = $metaById[$rootId] ?? null;
			if ($meta === null)
			{
				$transientSkips++;

				continue;
			}

			$sourceCollectionId = (int)$meta->getCollectionId();
			if ($this->isTargetInsideSubtree($rootId, $sourceCollectionId))
			{
				$cycleSkips++;

				continue;
			}

			$moveResult = $this->positionService->move(
				$rootId,
				$this->targetCollectionId,
				$this->targetParentId,
				null,
				$this->userId,
			);
			if (!$moveResult->isSuccess())
			{
				// PositionService re-guards the cycle and validates the parent; any failure is a
				// per-root skip that must not roll the whole run back.
				$transientSkips++;

				continue;
			}

			$document = $moveResult->getData()['document'] ?? null;
			if (!$document instanceof Document)
			{
				// Raced out (e.g. deleted between resolve and move) — reported, not fatal.
				$transientSkips++;

				continue;
			}

			$processed++;
			$movedIds[] = $rootId;
			$affectedCollectionIds[$sourceCollectionId] = true;
			$affectedCollectionIds[$this->targetCollectionId] = true;

			$sourceParentId = $meta->getParentId() !== null ? (int)$meta->getParentId() : null;
			$movedCollectionId = (int)$document->getCollectionId();
			$movedParentId = $document->getParentId() !== null ? (int)$document->getParentId() : null;

			// A pure reorder (same collection AND same parent) leaves membership and content intact,
			// so it is a no-op for RAG — same rule as MoveDocumentCommand::emitMoveDomainEvent.
			if ($sourceCollectionId !== $movedCollectionId || $sourceParentId !== $movedParentId)
			{
				$moveEvents[] = [
					'rootId' => $rootId,
					'from' => ['collectionId' => $sourceCollectionId, 'parentId' => $sourceParentId],
					'to' => ['collectionId' => $movedCollectionId, 'parentId' => $movedParentId],
				];
			}
		}

		$outcome = BulkOutcome::fromAccess(count($access['skippedByAccessIds']))
			->withChunk($processed, 0, $cycleSkips + $transientSkips)
		;

		// The whole request is unsatisfiable only when every allowed root was a target-in-subtree
		// cycle — the endpoint turns that into NOTE_INVALID_TARGET instead of a zero-count success.
		$invalidTargetForAll = $processed === 0 && $transientSkips === 0 && $cycleSkips > 0;

		if ($processed > 0)
		{
			// Batch history parity with MoveDocumentCommand; only actually-moved roots, no live-push.
			$this->eventLogService->recordMany(EventTable::SCOPE_DOCUMENT, $movedIds, 'moved', $this->userId);

			try
			{
				$this->emitRefetch(array_keys($affectedCollectionIds));
			}
			catch (\Throwable)
			{
			}

			// EVENT-NOTE-01 `moved`, one event per moved root: from/to describe that root's old and
			// new location while the event carries its whole subtree (already rewritten to the target
			// collection by the move) — the contract MoveDocumentCommand emits for a single move.
			$subtreeIdsByRoot = [];
			foreach ($moveEvents as $moveEvent)
			{
				$subtreeIds = [$moveEvent['rootId']];
				try
				{
					$subtreeIds = $this->repository->getSubtreeIds(
						$moveEvent['rootId'],
						$moveEvent['to']['collectionId'],
					) ?: $subtreeIds;
				}
				catch (\Throwable)
				{
				}
				$subtreeIdsByRoot[$moveEvent['rootId']] = $subtreeIds;
			}

			try
			{
				$this->backlinkNotifier->sourcesChanged(array_values(array_unique(array_merge(
					...array_values($subtreeIdsByRoot),
				))));
			}
			catch (\Throwable)
			{
			}

			foreach ($moveEvents as $moveEvent)
			{
				try
				{
					$subtreeIds = $subtreeIdsByRoot[$moveEvent['rootId']];

					$this->eventPublisher->emitLifecycle(
						OnDocumentLifecycleEvent::MOVED,
						$moveEvent['to']['collectionId'],
						$subtreeIds,
						$moveEvent['from'],
						$moveEvent['to'],
						initiatorId: $this->userId,
					);
				}
				catch (\Throwable)
				{
				}
			}
		}

		$result->setData([
			'outcome' => $outcome->toArray(),
			'invalidTargetForAll' => $invalidTargetForAll,
		]);

		return $result;
	}

	/**
	 * Where the set to move comes from, with the meta of its nodes. The resolver by default, and only
	 * the selected roots (withNested=false): PositionService cascades the subtree, so expanding here
	 * would double-count and break the deterministic root order.
	 *
	 * An heir resolving its set on the server returns the same shape and owes rootsMeta — a node
	 * without meta is counted as a transient skip and moves nowhere.
	 *
	 * @return array{
	 *     ids: int[],
	 *     byCollection: array<int, int[]>,
	 *     limitExceeded: bool,
	 *     hasNested?: bool,
	 *     rootsMeta: Document[]
	 * }
	 */
	protected function resolveMoveSet(): array
	{
		return $this->selectionResolver->resolve($this->rootIds, SelectionResolver::SECTION_ACTIVE, false);
	}

	/**
	 * Last stop before the move loop: it is handed the whole allowed set and returns the nodes the
	 * loop actually travels by — by default the top nodes of the set, each carrying its subtree with
	 * the selected nodes below it. The set cannot be narrowed earlier, in resolveMoveSet():
	 * BulkAccessAggregator would then only see the top nodes and MANAGE would stop being checked on
	 * every document.
	 *
	 * null means the request is unsatisfiable as a whole: nothing moves and the endpoint reads
	 * invalidTargetForAll out of the same data as always.
	 *
	 * @param int[] $allowedIds
	 * @param array<int, Document> $metaById the meta of the set as resolved, the same {@see movingSetPortions()} got
	 * @return int[]|null
	 */
	protected function prepareMove(array $allowedIds, array $metaById): ?array
	{
		if (empty($allowedIds))
		{
			return [];
		}

		return BoundaryReparenter::topNodes($allowedIds, $this->ancestorsOf($allowedIds));
	}

	/**
	 * Every document that will change its place - what the escalation guard is asked about, read before
	 * prepareMove() writes anything. By default the whole subtree of each top node, as PositionService
	 * asks it for a single move, read a bounded number of top nodes at a time: the guard stops at the
	 * first portion that escalates, and a large set is never held in memory as a whole.
	 *
	 * @param int[] $allowedIds
	 * @param array<int, Document> $metaById
	 * @return iterable<int[]>
	 */
	protected function movingSetPortions(array $allowedIds, array $metaById): iterable
	{
		$topIds = BoundaryReparenter::topNodes($allowedIds, $this->ancestorsOf($allowedIds));
		foreach (array_chunk($topIds, static::ESCALATION_CHECK_TOP_NODES) as $portion)
		{
			yield $this->subtreesOf($portion, $metaById);
		}
	}

	/**
	 * The ancestor chains of the allowed set, read once per run: the escalation guard and the narrowing
	 * after it ask about the same set, and a deep tree costs a query per level.
	 *
	 * @param int[] $allowedIds
	 * @return array<int, int[]> documentId => [parent, ..., root]
	 */
	protected function ancestorsOf(array $allowedIds): array
	{
		if ($this->ancestorsReadFor !== $allowedIds)
		{
			$this->ancestorsById = empty($allowedIds) ? [] : $this->repository->getAncestorIdsMap($allowedIds);
			$this->ancestorsReadFor = $allowedIds;
		}

		return $this->ancestorsById;
	}

	/**
	 * @param int[] $topIds
	 * @param array<int, Document> $metaById
	 * @return int[] the nodes and all their descendants, the archive and the recycle bin included
	 */
	protected function subtreesOf(array $topIds, array $metaById): array
	{
		$idsByCollection = [];
		foreach ($topIds as $id)
		{
			$collectionId = (int)(($metaById[$id] ?? null)?->getCollectionId() ?? 0);
			if ($collectionId > 0)
			{
				$idsByCollection[$collectionId][] = (int)$id;
			}
		}

		$subtrees = [];
		foreach ($idsByCollection as $collectionId => $ids)
		{
			foreach ($this->repository->getSubtreeIdsByRoot($ids, $collectionId, true) as $subtree)
			{
				$subtrees[] = $subtree;
			}
		}

		return array_merge(...$subtrees);
	}

	/**
	 * What moves is read only when the target can escalate at all: an admin, a moderator of the target
	 * base or a target outside every subtree share settles it without a look at the set. What the target
	 * gives is read once; each portion is then asked only about its own documents.
	 *
	 * @param int[] $allowedIds
	 * @param array<int, Document> $metaById
	 */
	private function escalatesAccess(array $allowedIds, array $metaById): bool
	{
		if (empty($allowedIds))
		{
			return false;
		}

		$escalatingLevels = $this->positionService->escalatingLevelsUnderTarget(
			$this->targetParentId,
			$this->targetCollectionId,
			$this->userId,
		);
		if (empty($escalatingLevels))
		{
			return false;
		}

		foreach ($this->movingSetPortions($allowedIds, $metaById) as $movingIds)
		{
			if ($this->positionService->movementGainsAccess($movingIds, $escalatingLevels))
			{
				return true;
			}
		}

		return false;
	}

	/**
	 * @param int[] $allowedIds
	 * @param array<int, Document> $metaById
	 * @return int[]
	 */
	private function orderRoots(array $allowedIds, array $metaById): array
	{
		$ordered = array_values(array_map('intval', $allowedIds));
		usort($ordered, function (int $a, int $b) use ($metaById): int {
			$collationA = $this->orderKey($a, $metaById);
			$collationB = $this->orderKey($b, $metaById);

			return $collationA <=> $collationB;
		});

		return $ordered;
	}

	/**
	 * @param array<int, Document> $metaById
	 * @return array{0: int, 1: int, 2: int} [collectionId, parentId, id] order tuple
	 */
	private function orderKey(int $id, array $metaById): array
	{
		$meta = $metaById[$id] ?? null;
		$collectionId = $meta !== null ? (int)$meta->getCollectionId() : 0;
		$parentId = $meta !== null && $meta->getParentId() !== null ? (int)$meta->getParentId() : 0;

		return [$collectionId, $parentId, $id];
	}

	private function isTargetInsideSubtree(int $rootId, int $sourceCollectionId): bool
	{
		if ($this->targetParentId === null)
		{
			// A collection root can never sit inside a moved subtree.
			return false;
		}

		$subtreeIds = $this->repository->getSubtreeIds($rootId, $sourceCollectionId, true);

		return in_array($this->targetParentId, array_map('intval', $subtreeIds), true);
	}

	/**
	 * @param int[] $collectionIds
	 */
	private function emitRefetch(array $collectionIds): void
	{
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
				$collectionId = (int)$collectionId;
				if ($collectionId <= 0)
				{
					continue;
				}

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
