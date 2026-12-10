<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Document\Position;

use Bitrix\Main\Application;
use Bitrix\Main\Error;
use Bitrix\Main\Result;
use Bitrix\Main\SystemException;
use Bitrix\Note\Internal\Access\PortalAdmin;
use Bitrix\Note\Internal\Access\Service\CollectionAccessService;
use Bitrix\Note\Internal\Model\Document;
use Bitrix\Note\Infrastructure\Agent\Access\SubtreeAclReconcileScheduler;
use Bitrix\Note\Internal\Repository\DocumentRepository;
use Bitrix\Note\Internal\Service\Access\SubtreeAclReconciler;
use Bitrix\Note\Internal\Service\Access\UnavailableDocumentAccessRequestCloser;

final class PositionService
{
	private const LOCK_TIMEOUT = 5;

	// Distinct from a generic access-denied so the client can explain that the move would open
	// the branch to a subtree-share audience and needs moderator level.
	public const ERROR_MOVE_ACCESS_ESCALATION = 'NOTE_MOVE_ACCESS_ESCALATION';
	// Another write held the branch past LOCK_TIMEOUT: nothing was changed, and a retry may pass.
	public const ERROR_LOCK_NOT_ACQUIRED = 'NOTE_DOCUMENT_POSITION_LOCK_NOT_ACQUIRED';

	private readonly DocumentRepository $repository;
	private readonly BranchManager $branchManager;
	private readonly SubtreeAclReconciler $subtreeAclReconciler;
	private readonly UnavailableDocumentAccessRequestCloser $accessRequestCloser;

	public function __construct(
		?DocumentRepository $repository = null,
		?BranchManager $branchManager = null,
		?SubtreeAclReconciler $subtreeAclReconciler = null,
		?UnavailableDocumentAccessRequestCloser $accessRequestCloser = null,
	)
	{
		$this->repository = $repository ?? new DocumentRepository();
		$this->branchManager = $branchManager ?? new BranchManager($this->repository);
		// Reparenting a wide subtree under a covering source can push the widen past the sync threshold;
		// the queue sink hands that widen to the durable agent (P4.T6), matching the save-path. Narrowing
		// stays synchronous and atomic inside the move transaction.
		$this->subtreeAclReconciler = $subtreeAclReconciler
			?? new SubtreeAclReconciler($this->repository, new SubtreeAclReconcileScheduler());
		$this->accessRequestCloser = $accessRequestCloser ?? new UnavailableDocumentAccessRequestCloser();
	}

	/**
	 * @param bool $checkRights False lifts both barriers of the write path at once: the system user
	 *                          becomes an acceptable actor and the escalation check is not asked.
	 *                          The two are tied to one flag on purpose — "rights are not checked" is
	 *                          the only state in which a system actor makes sense.
	 */
	public function move(
		int $documentId,
		int $targetCollectionId,
		?int $targetParentId,
		?int $targetPosition,
		int $userId,
		bool $checkRights = true
	): Result
	{
		if ($documentId <= 0 || $targetCollectionId <= 0)
		{
			return $this->createErrorResult('Invalid move parameters.');
		}

		// A caller that lost its user must be refused rather than silently moving the document:
		// escalation is only asked on reparent, so a plain reorder would pass unnoticed.
		if ($userId < 0 || ($userId === 0 && $checkRights))
		{
			return $this->createErrorResult('Invalid move parameters.');
		}

		$document = $this->repository->getMetaById($documentId, ['ID', 'COLLECTION_ID', 'PARENT_ID']);
		if ($document === null)
		{
			return $this->createDocumentResult(null);
		}

		if (!$this->isValidParent($targetParentId, $targetCollectionId))
		{
			return $this->createErrorResult('Parent document does not belong to the target collection.');
		}

		$sourceCollectionId = $document->getCollectionId();
		$isReparent = !$this->isSameParent($document->getParentId(), $targetParentId)
			|| $sourceCollectionId !== $targetCollectionId;

		$subtreeIds = null;
		if ($isReparent)
		{
			$subtreeIds = $this->repository->getSubtreeIds($documentId, $sourceCollectionId, true);
			if ($targetParentId !== null && in_array($targetParentId, $subtreeIds, true))
			{
				return $this->createErrorResult('Target parent belongs to moved subtree.');
			}

			// Block a silent escalation: a reparent into a subtree-shared branch that would
			// hand new positive access to a share audience needs moderator level, not just manage.
			$escalates = $checkRights
				&& $this->movementEscalatesAccess($targetParentId, $targetCollectionId, $subtreeIds, $userId)
			;
			if ($escalates)
			{
				return $this->createEscalationErrorResult();
			}
		}

		$lockKeys = $this->buildOrderedLockKeys([
			['collectionId' => $sourceCollectionId, 'parentId' => $document->getParentId()],
			['collectionId' => $targetCollectionId, 'parentId' => $targetParentId],
		]);

		return $this->runMoveWithLocks(
			$lockKeys,
			$document,
			$targetCollectionId,
			$targetParentId,
			$targetPosition,
			$userId,
			$subtreeIds,
		);
	}

	public function reorder(int $collectionId, ?int $parentId, array $orderedIds, int $userId): Result
	{
		if ($collectionId <= 0 || $userId <= 0)
		{
			return $this->createErrorResult('Invalid reorder parameters.');
		}

		$lockKeys = $this->buildOrderedLockKeys([
			['collectionId' => $collectionId, 'parentId' => $parentId],
		]);

		return $this->runReorderWithLocks($lockKeys, $collectionId, $parentId, $orderedIds, $userId);
	}

	/**
	 * Runs $work in one transaction under the locks of $branches, taken the way a move takes them: the same
	 * keys, sorted, before the transaction starts. Whatever $work throws rolls the transaction back and reaches
	 * the caller as it was thrown.
	 *
	 * The named locks keep the write in step with the moves and reorders of the same branches only where one
	 * session holds several of them at once; MySQL 5.6 keeps the last one alone. $work cannot rest on them:
	 * whatever it is about to change, it locks and re-checks itself.
	 *
	 * @template T
	 * @param list<array{collectionId: int, parentId: ?int}> $branches
	 * @param callable(): T $work
	 * @return T
	 * @throws SystemException when a branch lock is not taken in time; nothing has run then
	 */
	public function runInBranches(array $branches, callable $work): mixed
	{
		$acquiredLocks = $this->acquireLocks($this->buildOrderedLockKeys($branches));
		if ($acquiredLocks === null)
		{
			throw new SystemException('Unable to acquire document position lock.');
		}

		$connection = Application::getConnection();
		try
		{
			$connection->startTransaction();
			try
			{
				$result = $work();
				$connection->commitTransaction();
			}
			catch (\Throwable $exception)
			{
				// A nested rollback throws on its own; the cause the caller needs is the original exception.
				try
				{
					$connection->rollbackTransaction();
				}
				catch (\Throwable)
				{
				}

				throw $exception;
			}
		}
		finally
		{
			$this->releaseLocks($acquiredLocks);
		}

		return $result;
	}

	/**
	 * The rebuild of {@see reorder()} for a caller that already holds the branch lock and a transaction
	 * ({@see runInBranches()}): no lock and no transaction of its own, so the new order commits or rolls back
	 * together with the rest of the caller's write. A failure comes back in the result, for the caller to undo.
	 */
	public function reorderInTransaction(int $collectionId, ?int $parentId, array $orderedIds, int $userId): Result
	{
		if ($collectionId <= 0 || $userId < 0)
		{
			return $this->createErrorResult('Invalid reorder parameters.');
		}

		return $this->branchManager->reorderBranch($collectionId, $parentId, $orderedIds, $userId);
	}

	/**
	 * Writes a new document right under $afterDocumentId under the lock of its branch.
	 *
	 * $guard runs under the lock but before the transaction, so it can re-read what it needs without the
	 * transaction's snapshot and refuse by throwing; $write receives the slot and inserts the row inside the
	 * transaction. Unlike move, every exception - of the guard, of the write, of the slot itself - reaches
	 * the caller as it was thrown: the caller tells its own refusals apart by type.
	 *
	 * @param callable(): void $guard
	 * @param callable(int): Document $write
	 * @return Result Fails only when the branch lock is not taken ({@see ERROR_LOCK_NOT_ACQUIRED}); the data is
	 *                {document: Document, affectedPositions: list<array{id:int, position:int}>}.
	 * @throws \Throwable
	 */
	public function runInBranchAfter(
		int $collectionId,
		?int $parentId,
		int $afterDocumentId,
		int $userId,
		callable $guard,
		callable $write
	): Result
	{
		return $this->runInBranchSlot(
			$collectionId,
			$parentId,
			$guard,
			$write,
			fn(array &$renumbered): int => $this->branchManager->resolveSlotAfter(
				$collectionId,
				$parentId,
				$afterDocumentId,
				$userId,
				$renumbered,
			),
		);
	}

	/**
	 * Writes a new document at the end of its branch, below every row, the way {@see runInBranchAfter()} does.
	 *
	 * @param callable(): void $guard
	 * @param callable(int): Document $write
	 * @return Result as of {@see runInBranchAfter()}
	 * @throws \Throwable
	 */
	public function runInBranchAtEnd(
		int $collectionId,
		?int $parentId,
		int $userId,
		callable $guard,
		callable $write
	): Result
	{
		return $this->runInBranchSlot(
			$collectionId,
			$parentId,
			$guard,
			$write,
			fn(array &$renumbered): int => $this->branchManager->resolveSlotAtEnd(
				$collectionId,
				$parentId,
				$userId,
				$renumbered,
			),
		);
	}

	/**
	 * @param callable(array<int, int>&): int $resolveSlot
	 */
	private function runInBranchSlot(
		int $collectionId,
		?int $parentId,
		callable $guard,
		callable $write,
		callable $resolveSlot
	): Result
	{
		$lockKeys = $this->buildOrderedLockKeys([
			['collectionId' => $collectionId, 'parentId' => $parentId],
		]);

		$acquiredLocks = $this->acquireLocks($lockKeys);
		if ($acquiredLocks === null)
		{
			return $this->createErrorResult('Unable to acquire document position lock.', self::ERROR_LOCK_NOT_ACQUIRED);
		}

		$committed = false;
		try
		{
			$guard();

			$connection = Application::getConnection();
			$connection->startTransaction();

			try
			{
				$renumbered = [];
				$position = $resolveSlot($renumbered);
				$document = $write($position);

				$connection->commitTransaction();
				$committed = true;
			}
			catch (\Throwable $exception)
			{
				// A nested rollback throws on its own; the cause the caller needs is the original exception.
				try
				{
					$connection->rollbackTransaction();
				}
				catch (\Throwable)
				{
				}

				throw $exception;
			}
		}
		finally
		{
			try
			{
				$this->releaseLocks($acquiredLocks);
			}
			catch (\Throwable $exception)
			{
				// After the commit the row stays whatever happens to the lock: a failure here would make the caller
				// undo a write that is already saved. GET_LOCK is session-scoped and goes away with the connection.
				if (!$committed)
				{
					throw $exception;
				}

				Application::getInstance()->getExceptionHandler()->writeToLog($exception);
			}
		}

		$renumbered[(int)$document->getId()] = $position;
		$affectedPositions = [];
		foreach ($renumbered as $id => $affectedPosition)
		{
			$affectedPositions[] = ['id' => (int)$id, 'position' => (int)$affectedPosition];
		}

		$result = new Result();
		$result->setData(['document' => $document, 'affectedPositions' => $affectedPositions]);

		return $result;
	}

	private function runMoveWithLocks(
		array $lockKeys,
		Document $document,
		int $targetCollectionId,
		?int $targetParentId,
		?int $targetPosition,
		int $userId,
		?array $precomputedSubtreeIds = null
	): Result
	{
		$acquiredLocks = $this->acquireLocks($lockKeys);
		if ($acquiredLocks === null)
		{
			return $this->createErrorResult('Unable to acquire document position lock.', self::ERROR_LOCK_NOT_ACQUIRED);
		}

		$connection = Application::getConnection();
		$connection->startTransaction();

		$closedAccessRequests = [];
		try
		{
			$result = $this->moveDocument(
				$document,
				$targetCollectionId,
				$targetParentId,
				$targetPosition,
				$userId,
				$precomputedSubtreeIds,
				$closedAccessRequests,
			);
			if (!$result->isSuccess())
			{
				$connection->rollbackTransaction();

				return $result;
			}

			$connection->commitTransaction();
		}
		catch (\Throwable)
		{
			try
			{
				$connection->rollbackTransaction();
			}
			catch (\Throwable)
			{
			}

			return $this->createErrorResult('Document position operation failed.');
		}
		finally
		{
			$this->releaseLocks($acquiredLocks);
		}

		// The im calls of a closed request go after the commit and after the branch locks are
		// released: nothing may take another named lock while one is held (MySQL 5.6 keeps one).
		$this->accessRequestCloser->finish($closedAccessRequests);

		return $result;
	}

	private function runReorderWithLocks(
		array $lockKeys,
		int $collectionId,
		?int $parentId,
		array $orderedIds,
		int $userId
	): Result
	{
		$acquiredLocks = $this->acquireLocks($lockKeys);
		if ($acquiredLocks === null)
		{
			return $this->createErrorResult('Unable to acquire document position lock.', self::ERROR_LOCK_NOT_ACQUIRED);
		}

		$connection = Application::getConnection();
		$connection->startTransaction();

		try
		{
			$result = $this->branchManager->reorderBranch($collectionId, $parentId, $orderedIds, $userId);
			if (!$result->isSuccess())
			{
				$connection->rollbackTransaction();

				return $result;
			}

			$connection->commitTransaction();

			return $result;
		}
		catch (\Throwable)
		{
			try
			{
				$connection->rollbackTransaction();
			}
			catch (\Throwable)
			{
			}

			return $this->createErrorResult('Document position operation failed.');
		}
		finally
		{
			$this->releaseLocks($acquiredLocks);
		}
	}

	private function moveDocument(
		Document $document,
		int $targetCollectionId,
		?int $targetParentId,
		?int $targetPosition,
		int $userId,
		?array $precomputedSubtreeIds,
		array &$closedAccessRequests,
	): Result
	{
		$sourceCollectionId = $document->getCollectionId();
		$sourceParentId = $document->getParentId();

		if ($sourceCollectionId === $targetCollectionId && $this->isSameParent($sourceParentId, $targetParentId))
		{
			return $this->branchManager->moveInsideBranch(
				$document,
				$targetCollectionId,
				$targetParentId,
				$targetPosition,
				$userId,
			);
		}

		$result = $this->branchManager->moveBetweenBranches(
			$document,
			$sourceCollectionId,
			$sourceParentId,
			$targetCollectionId,
			$targetParentId,
			$targetPosition,
			$userId,
			$precomputedSubtreeIds,
		);
		if (!$result->isSuccess())
		{
			return $result;
		}

		// Re-align derived rows of the moved subtree inside the move transaction so the
		// narrowing DELETE is atomic with the reparent. Uses the source-collection subtree ids
		// (stable across the reparent) computed in move().
		$subtreeIds = $precomputedSubtreeIds
			?? $this->repository->getSubtreeIds((int)$document->getId(), $sourceCollectionId, true);
		$this->subtreeAclReconciler->syncOnMove(
			(int)$document->getId(),
			$targetParentId,
			$targetCollectionId,
			$subtreeIds,
		);

		// A request is answered by the moderators of the base the article is in now, so the ones it
		// was sent to can no longer act on it: it is closed as obsolete, as on archive, together with
		// the move. A cleanup that cannot be registered throws and takes the move back.
		if ($sourceCollectionId !== $targetCollectionId)
		{
			$closedAccessRequests = $this->accessRequestCloser->closeInTransaction($subtreeIds);
		}

		return $result;
	}

	private function acquireLocks(array $lockKeys): ?array
	{
		$connection = Application::getConnection();
		$acquiredLocks = [];

		foreach ($lockKeys as $lockKey)
		{
			if (!$connection->lock($lockKey, self::LOCK_TIMEOUT))
			{
				$this->releaseLocks($acquiredLocks);

				return null;
			}

			$acquiredLocks[] = $lockKey;
		}

		return $acquiredLocks;
	}

	private function buildOrderedLockKeys(array $branches): array
	{
		$keys = [];
		foreach ($branches as $branch)
		{
			$collectionId = (int)($branch['collectionId'] ?? 0);
			$parentId = $branch['parentId'] ?? null;
			$parentKey = $parentId === null ? 'null' : (string)(int)$parentId;
			$keys[] = 'note_document_branch_' . $collectionId . '_' . $parentKey;
		}

		$keys = array_values(array_unique($keys));
		sort($keys, SORT_STRING);

		return $keys;
	}

	private function createDocumentResult(?Document $document): Result
	{
		$result = new Result();
		$result->setData(['document' => $document]);

		return $result;
	}

	private function createErrorResult(string $message, string $code = ''): Result
	{
		$result = new Result();
		$result->addError(new Error($message, $code !== '' ? $code : 0));

		return $result;
	}

	private function createEscalationErrorResult(): Result
	{
		$result = new Result();
		$result->addError(new Error(
			'Moving here would open the branch to a subtree share; moderator level is required.',
			self::ERROR_MOVE_ACCESS_ESCALATION,
		));

		return $result;
	}

	/**
	 * The part of {@see movementEscalatesAccess()} that does not depend on what moves, read once for a set
	 * move: the levels the target would push down, or none when no set moved there escalates - an admin, a
	 * moderator of the target base or a target outside every subtree share. The set itself is then asked in
	 * portions by {@see movementGainsAccess()}.
	 *
	 * @return array<string, int> subject code => level
	 */
	public function escalatingLevelsUnderTarget(?int $targetParentId, int $targetCollectionId, int $userId): array
	{
		if (PortalAdmin::isAdmin($userId))
		{
			return [];
		}

		$coveringLevels = $this->subtreeAclReconciler->coveringLevelsUnderParent($targetParentId);
		if (empty($coveringLevels))
		{
			return [];
		}

		$accessCodes = CollectionAccessService::buildUserAccessCodes($userId);
		$level = CollectionAccessService::getUserLevel($targetCollectionId, $userId, $accessCodes);

		return $level < CollectionAccessService::LEVEL_MODERATE ? $coveringLevels : [];
	}

	/**
	 * @param int[] $subtreeIds
	 * @param array<string, int> $escalatingLevels from {@see escalatingLevelsUnderTarget()}
	 */
	public function movementGainsAccess(array $subtreeIds, array $escalatingLevels): bool
	{
		return $this->subtreeAclReconciler->gainsAccess($subtreeIds, $escalatingLevels);
	}

	/**
	 * True when the reparent would grant new positive access AND the actor lacks moderator
	 * level on the target collection. Admins bypass; a target branch with no covering source never
	 * escalates, so ordinary moves stay at manage-level authorisation.
	 *
	 * Public for the set moves, which ask it once over everything that travels before writing anything.
	 *
	 * @param int[] $subtreeIds
	 */
	public function movementEscalatesAccess(
		?int $targetParentId,
		int $targetCollectionId,
		array $subtreeIds,
		int $userId
	): bool
	{
		if (PortalAdmin::isAdmin($userId))
		{
			return false;
		}

		if (!$this->subtreeAclReconciler->movementEscalatesAccess($targetParentId, $subtreeIds))
		{
			return false;
		}

		$accessCodes = CollectionAccessService::buildUserAccessCodes($userId);
		$level = CollectionAccessService::getUserLevel($targetCollectionId, $userId, $accessCodes);

		return $level < CollectionAccessService::LEVEL_MODERATE;
	}

	private function isSameParent(?int $leftParentId, ?int $rightParentId): bool
	{
		return ($leftParentId === null && $rightParentId === null)
			|| ($leftParentId !== null && $rightParentId !== null && $leftParentId === $rightParentId)
		;
	}

	private function isValidParent(?int $parentId, int $collectionId): bool
	{
		if ($parentId === null || $parentId <= 0)
		{
			return true;
		}

		$parent = $this->repository->getMetaById($parentId, ['ID', 'COLLECTION_ID']);

		return $parent !== null && (int)$parent->getCollectionId() === $collectionId;
	}

	private function releaseLocks(array $lockKeys): void
	{
		if (empty($lockKeys))
		{
			return;
		}

		$connection = Application::getConnection();
		foreach (array_reverse($lockKeys) as $lockKey)
		{
			$connection->unlock($lockKey);
		}
	}
}
