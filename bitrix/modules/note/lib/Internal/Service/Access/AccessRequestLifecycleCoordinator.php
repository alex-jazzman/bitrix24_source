<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Access;

use Bitrix\Main\Application;
use Bitrix\Main\DB\Connection;
use Bitrix\Main\DB\TransactionException;
use Bitrix\Main\DI\ServiceLocator;
use Bitrix\Main\Error;
use Bitrix\Main\Result;
use Bitrix\Main\Type\DateTime;
use Bitrix\Note\Internal\Access\Service\CollectionAccessService;
use Bitrix\Note\Internal\Access\Service\DocumentAccessService;
use Bitrix\Note\Internal\Configuration;
use Bitrix\Note\Internal\Integration\Im\ImNotificationGateway;
use Bitrix\Note\Internal\Model\DocumentTable;
use Bitrix\Note\Internal\Model\RecycleBinTable;
use Bitrix\Note\Internal\Service\Collaboration\PushNotificationService;

/**
 * The single meeting point of the two processes that share one access request: the background pass
 * that notifies moderators one by one, and whatever closes the request - an answer, a grant from the
 * permissions screen, a deleted document or user.
 *
 * All of them take the same named lock, and the name is the REQUESTER rather than the pair
 * (documentId, requesterId). A pair stays serialized either way, because every operation on a pair
 * names the requester of that pair: a send still either finishes before a close or never starts, and
 * a closer never has to wonder whether a notification is in flight. What a lock named by the pair
 * could not serialize is the one rule counted over a person instead of a pair - the cap on open
 * requests, which two articles asked for at the same moment would both read before the other's insert
 * and both pass. So requests of one person wait for each other, and requests of different people do
 * not. The lock covers ONE send, not a whole delivery pass: a pass over thousands of moderators must
 * not keep an answering moderator waiting.
 *
 * Opening a request belongs here too. {@see createAndSchedule()} writes the request, the registration
 * of its delivery and the new step of the rate limit ladder as one transaction under the same lock, so
 * either all three hold or none does and no caller has to know the order they go in.
 *
 * REQUEST_ID is what keeps generations apart. A pass, a pending answer and a cleanup task each name
 * their own generation in every call, and a call whose generation is gone does nothing - so a new
 * request of the same pair is never delivered, closed or cleaned up by the previous one.
 *
 * The primitive is the connection's named lock for two reasons: it is bound to the connection, so a
 * killed worker releases it instead of leaving the requester stuck for good, and it exists on both
 * engines (GET_LOCK on MySQL, bx_get_lock on PostgreSQL). It takes no part in transactions - a
 * rollback does not release it - which is why every release below sits in finally.
 *
 * Production MySQL 5.6 holds one named lock per session: taking a second one silently releases the
 * first (see DerivedProjectionAgent::claimChunk). That is also why this lock is one lock and not a
 * pair lock with a second one over the requester nested inside it. Nothing here takes another lock
 * while this one is held, and callers must not either - reading access codes counts, because
 * recalculating a user takes a lock of the core's own (\CAccess::UpdateCodes). Were it to happen
 * anyway, the protocol falls back on its storage guarantees rather than breaking: closing registers
 * the cleanup task BEFORE deleting the row and delete() is conditional on REQUEST_ID, so a
 * notification that slips out beside a close is removed by that task, and no generation is closed
 * twice.
 */
final class AccessRequestLifecycleCoordinator
{
	/** The send ran for the named generation. What the callback itself made of it is the caller's business. */
	public const SEND_PERFORMED = 'performed';

	/** The request is gone, or a newer generation took its place: the delivery pass is over. */
	public const SEND_REQUEST_CLOSED = 'requestClosed';

	/** The requester is held elsewhere: the tick stops here and resumes from its saved cursor. */
	public const SEND_LOCK_BUSY = 'lockBusy';

	public const ERROR_LOCK_BUSY = 'NOTE_ACCESS_REQUEST_LOCK_BUSY';
	public const ERROR_DELIVERY_NOT_SCHEDULED = 'NOTE_ACCESS_REQUEST_DELIVERY_NOT_SCHEDULED';
	public const ERROR_TOO_MANY_OPEN_REQUESTS = 'NOTE_ACCESS_REQUEST_TOO_MANY_OPEN';
	public const ERROR_DOCUMENT_UNAVAILABLE = 'NOTE_ACCESS_REQUEST_DOCUMENT_UNAVAILABLE';
	public const ERROR_ALREADY_HAS_ACCESS = 'NOTE_ACCESS_REQUEST_ALREADY_HAS_ACCESS';

	/**
	 * Requests one person may hold open at the same time, over the whole portal.
	 *
	 * The ladder of {@see AccessRequestRateLimitService} belongs to a pair, so it slows down asking
	 * for the SAME article again and nothing else: walking the article ids of a knowledge base meets
	 * an untouched ladder every time, and every accepted request is a notification to every moderator
	 * of that article. This is the bound on that. Ten is well past what asking for the articles one
	 * actually needs looks like, and nothing like a sweep of a base. A place is taken only while the
	 * request is open: an answer, a refusal, a grant from the permissions screen and a deleted article
	 * each give one back, and so does the sweep by age: a request nobody answered is closed by the TTL
	 * agent (AccessRequestCleanupAgent, over {@see AccessRequestService::findOlderThan()}) about a day
	 * later, so a requester whose moderators all stay silent is held at the cap only until then.
	 */
	public const MAX_OPEN_REQUESTS_PER_USER = 10;

	/**
	 * A send is one im write and a close is a handful of addressed statements - milliseconds both.
	 * Waiting a few seconds therefore buys the right answer instead of a retry: whoever waits re-reads
	 * the request afterwards and learns it was closed. A queue longer than this means the holder is
	 * stuck rather than busy. Zero would turn every overlap into a retry; a minute would park an agent
	 * tick, and a moderator's click, behind one slow im write.
	 */
	public const LOCK_TIMEOUT_SECONDS = 5;

	private const LOCK_PREFIX = 'note_access_request_user_';

	/** What a refusal the caller only sees as an error code is written down under. */
	private const AUDIT_TYPE_FAILURE = 'NOTE_ACCESS_REQUEST_LIFECYCLE_ERROR';

	private const AUDIT_TYPE_LOCK_BUSY = 'NOTE_ACCESS_REQUEST_LOCK_BUSY';

	private const AUDIT_TYPE_CLEANUP_FAILURE = 'NOTE_ACCESS_REQUEST_CLEANUP_ERROR';

	private const AUDIT_TYPE_PUBLISH_FAILURE = 'NOTE_ACCESS_REQUEST_CLOSED_PUSH_ERROR';

	/**
	 * ServiceLocator ids of the two passes, registered in the module's .settings.php: which agent
	 * carries each pass is infrastructure, so the coordinator only knows the scheduler by its id.
	 */
	public const NOTIFY_SCHEDULER_SERVICE = 'note.accessRequest.notifyScheduler';
	public const CLEANUP_SCHEDULER_SERVICE = 'note.accessRequest.cleanupScheduler';

	private readonly AccessRequestTaskScheduler $cleanupScheduler;
	private readonly AccessRequestTaskScheduler $notifyScheduler;

	/** @var callable|null */
	private $lockLiveDocument;
	/** @var callable|null */
	private $requesterCanView;

	public function __construct(
		private readonly AccessRequestService $requestService = new AccessRequestService(),
		?AccessRequestTaskScheduler $cleanupScheduler = null,
		private readonly AccessRequestRateLimitService $rateLimitService = new AccessRequestRateLimitService(),
		?AccessRequestTaskScheduler $notifyScheduler = null,
		private readonly ?Connection $connection = null,
		?callable $lockLiveDocument = null,
		?callable $requesterCanView = null,
		private readonly PushNotificationService $pushService = new PushNotificationService(),
	)
	{
		$this->cleanupScheduler = $cleanupScheduler
			?? ServiceLocator::getInstance()->get(self::CLEANUP_SCHEDULER_SERVICE);
		$this->notifyScheduler = $notifyScheduler
			?? ServiceLocator::getInstance()->get(self::NOTIFY_SCHEDULER_SERVICE);
		$this->lockLiveDocument = $lockLiveDocument;
		$this->requesterCanView = $requesterCanView;
	}

	/**
	 * Opens a request for the pair as one transaction carrying three writes: the request row, the
	 * registration of the pass that will act on it, and the step the rate limit ladder moves to. A
	 * success means all three are saved; any failure leaves the pair exactly as it was.
	 *
	 * The open request is re-read under the requester's lock BEFORE the ladder is touched, and the
	 * requester's open requests are counted there too. A second click while a request is open is
	 * answered with that request, not with a new one, and neither it nor a refusal by the cap may
	 * spend a step: were the order reversed, waiting either of them out would cost the requester the
	 * next stage.
	 *
	 * The moment is a parameter, read once here and given to the limit service, so the wait it checks
	 * and the wait it stores are measured against the same one ({@see AccessRequestRateLimitService}).
	 *
	 * @return Result data `requestId` on success; AccessRequestService::ERROR_REQUEST_EXISTS when the
	 *         pair already has an open request, ERROR_TOO_MANY_OPEN_REQUESTS when the requester is at
	 *         {@see MAX_OPEN_REQUESTS_PER_USER}, AccessRequestRateLimitService::ERROR_RATE_LIMITED
	 *         with `retryAfterSeconds` in its data when the wait is not over yet, ERROR_LOCK_BUSY
	 *         when the requester is held elsewhere.
	 */
	public function createAndSchedule(int $documentId, int $requesterId, ?DateTime $now = null): Result
	{
		$result = new Result();

		if ($documentId <= 0 || $requesterId <= 0)
		{
			return $result->addError(new Error('Invalid access request parameters.'));
		}
		$accessCodes = $this->requesterCanView === null
			? CollectionAccessService::buildUserAccessCodes($requesterId, true)
			: [];

		if (!$this->lockRequester($requesterId))
		{
			self::logRefusal(
				self::AUDIT_TYPE_LOCK_BUSY,
				\CEventLog::SEVERITY_WARNING,
				$documentId,
				$requesterId,
				'the requester was held elsewhere, the request was not opened',
			);

			return $result->addError(new Error('Access requests of this user are busy.', self::ERROR_LOCK_BUSY));
		}

		$now ??= new DateTime();
		$connection = $this->connection();
		$transactionStarted = false;

		try
		{
			$connection->startTransaction();
			$transactionStarted = true;

			if (!$this->lockLiveDocument($documentId))
			{
				$transactionStarted = false;
				$connection->commitTransaction();

				return $result->addError(new Error(
					'Document is no longer available.',
					self::ERROR_DOCUMENT_UNAVAILABLE,
				));
			}

			if ($this->requesterCanView($documentId, $requesterId, $accessCodes))
			{
				$transactionStarted = false;
				$connection->commitTransaction();

				return $result->addError(new Error(
					'Requester already has access.',
					self::ERROR_ALREADY_HAS_ACCESS,
				));
			}

			if ($this->requestService->find($documentId, $requesterId) !== null)
			{
				$transactionStarted = false;
				$connection->commitTransaction();

				return $result->addError(
					new Error('Access request already exists.', AccessRequestService::ERROR_REQUEST_EXISTS),
				);
			}

			// After the repeat and before the ladder: a repeat is answered with the request it already
			// has whatever the cap says, and a refusal here is not an accepted request, so spending a
			// step on it would make waiting the cap out cost the pair its next stage.
			if ($this->hasReachedOpenRequestCap($requesterId))
			{
				$transactionStarted = false;
				$connection->commitTransaction();

				return $result->addError(new Error(
					'Too many open access requests.',
					self::ERROR_TOO_MANY_OPEN_REQUESTS,
				));
			}

			$accepted = $this->rateLimitService->registerAccepted($documentId, $requesterId, $now);
			if (!$accepted->isSuccess())
			{
				$transactionStarted = false;
				self::rollbackOwnTransaction($connection);

				self::logStorageRefusal($accepted, $documentId, $requesterId, 'the rate limit step was not written');

				// Passed on unchanged: the refusal carries the seconds the client has to show.
				return $result->addErrors($accepted->getErrors());
			}

			$created = $this->requestService->create($documentId, $requesterId);
			if (!$created->isSuccess())
			{
				$transactionStarted = false;
				self::rollbackOwnTransaction($connection);

				self::logStorageRefusal($created, $documentId, $requesterId, 'the request row was not written');

				return $result->addErrors($created->getErrors());
			}

			$requestId = (string)$created->getData()['requestId'];
			$scheduled = $this->notifyScheduler->schedule($documentId, $requesterId, $requestId);
			if (!$scheduled->isSuccess())
			{
				$transactionStarted = false;
				self::rollbackOwnTransaction($connection);

				self::logRefusal(
					self::AUDIT_TYPE_FAILURE,
					\CEventLog::SEVERITY_ERROR,
					$documentId,
					$requesterId,
					'delivery was not scheduled, the request stays unopened - ' . self::errorSummary($scheduled),
				);

				// Two codes, not one twice: the scheduler's error says why the registration refused,
				// this one what the refusal cost - a request nothing has opened.
				$result->addError(
					new Error('Access request delivery was not scheduled.', self::ERROR_DELIVERY_NOT_SCHEDULED),
				);

				return $result->addErrors($scheduled->getErrors());
			}

			// The core spends the transaction level before it issues COMMIT
			// (Connection::commitTransaction), so ownership ends here rather than after the call: a
			// commit that throws has already given the level back, and rolling it back once more
			// would leave the connection at -1 for the rest of the hit - the next startTransaction()
			// would then open SAVEPOINT TRANS-1.
			$transactionStarted = false;
			$connection->commitTransaction();

			return $result->setData(['requestId' => $requestId]);
		}
		catch (\Throwable $e)
		{
			if ($transactionStarted)
			{
				self::rollbackOwnTransaction($connection);
			}

			self::logRefusal(
				self::AUDIT_TYPE_FAILURE,
				\CEventLog::SEVERITY_ERROR,
				$documentId,
				$requesterId,
				'storage failure while opening the request - ' . $e->getMessage(),
			);

			return $result->addError(new Error($e->getMessage(), AccessRequestService::ERROR_STORAGE_FAILED));
		}
		finally
		{
			$this->unlockRequester($requesterId);
		}
	}

	/**
	 * Locks the document state and its collection for the whole request creation transaction.
	 * Archive, recycle-bin moves and restores take the same document row lock, while collection ACL
	 * writes take the collection row lock. The checks below therefore describe one committed state.
	 */
	private function lockLiveDocument(int $documentId): bool
	{
		if ($this->lockLiveDocument !== null)
		{
			return (bool)($this->lockLiveDocument)($documentId);
		}

		$document = $this->connection()->query(
			'SELECT ID, COLLECTION_ID, IS_ARCHIVED FROM b_note_document'
			. ' WHERE ID = ' . $documentId . ' FOR UPDATE',
		)->fetch();
		if ($document === false || $document['IS_ARCHIVED'] === 'Y')
		{
			return false;
		}

		$collectionId = (int)$document['COLLECTION_ID'];
		$collection = $this->connection()->query(
			'SELECT ID FROM b_note_collection WHERE ID = ' . $collectionId . ' FOR UPDATE',
		)->fetch();
		if ($collection === false)
		{
			return false;
		}

		return RecycleBinTable::query()
			->setSelect(['ID'])
			->where('DOCUMENT_ID', $documentId)
			->setLimit(1)
			->fetch() === false
		;
	}

	/**
	 * Re-checks effective access after the document and collection rows are locked. Access codes are
	 * resolved before the requester's named lock is taken: their recalculation may take a core named
	 * lock of its own on MySQL 5.6, while the ACL rows themselves are read here in the locked state.
	 *
	 * @param string[] $accessCodes
	 */
	private function requesterCanView(int $documentId, int $requesterId, array $accessCodes): bool
	{
		if ($this->requesterCanView !== null)
		{
			return (bool)($this->requesterCanView)($documentId, $requesterId);
		}

		$document = DocumentTable::query()
			->setSelect(['COLLECTION_ID'])
			->where('ID', $documentId)
			->setLimit(1)
			->fetch()
		;
		if ($document === false)
		{
			return false;
		}

		return DocumentAccessService::getEffectiveLevel(
			$documentId,
			(int)$document['COLLECTION_ID'],
			$requesterId,
			$accessCodes,
		) >= DocumentAccessService::LEVEL_VIEW;
	}

	/**
	 * Undoes the three writes {@see createAndSchedule()} opened its transaction for, and only those.
	 *
	 * Inside a caller's own transaction the undo is a rollback to the savepoint of this one, and the
	 * core follows it by refusing to pretend more happened than did ('Nested rollbacks are
	 * unsupported'). By then the three writes are gone and the caller's transaction stands where it
	 * did, so what the caller has to be told is the refusal that sent us here - a wait, or a cap -
	 * and not a storage failure raised by the undo of it.
	 */
	private static function rollbackOwnTransaction(Connection $connection): void
	{
		try
		{
			$connection->rollbackTransaction();
		}
		catch (TransactionException)
		{
		}
	}

	/**
	 * Whether this person already holds as many open requests as they may
	 * ({@see MAX_OPEN_REQUESTS_PER_USER}).
	 *
	 * A read, and an advisory one: the answer that decides is the one {@see createAndSchedule()}
	 * takes under the lock. Asking beforehand is what keeps a refused attempt from paying for the
	 * audience of an article it is not going to ask about.
	 */
	public function hasReachedOpenRequestCap(int $requesterId): bool
	{
		return $requesterId > 0
			&& $this->requestService->countOpenByUser($requesterId) >= self::MAX_OPEN_REQUESTS_PER_USER;
	}

	/**
	 * Drops the pair's wait, so the next request counts as the first one again: granting view answers
	 * the requester, which is what the ladder was holding back. The ladder is part of this protocol,
	 * so callers reach it through here rather than through the limit service.
	 */
	public function resetRateLimit(int $documentId, int $requesterId): void
	{
		$this->rateLimitService->reset($documentId, $requesterId);
	}

	/**
	 * {@see resetRateLimit()} for every requester a single grant answered at once. A permission save
	 * is an HTTP hit and the audience of one grant is counted in thousands, so the waits go in one
	 * statement and never one per user.
	 *
	 * @param int[] $requesterIds
	 */
	public function resetRateLimits(int $documentId, array $requesterIds): void
	{
		$this->rateLimitService->resetForUsers($documentId, $requesterIds);
	}

	/**
	 * The pairs of this document that still wait, with or without an open request: a refusal leaves
	 * the wait standing, and a later grant answers it all the same.
	 *
	 * @return array<int, array{DOCUMENT_ID: int, USER_ID: int, STAGE: int, LAST_ACCEPTED_AT: DateTime}>
	 */
	public function findRateLimitedOnDocument(int $documentId): array
	{
		return $this->rateLimitService->findByDocuments([$documentId]);
	}

	/**
	 * {@see findRateLimitedOnDocument()} for every document of one knowledge base, in one statement.
	 *
	 * @return array<int, array{DOCUMENT_ID: int, USER_ID: int, STAGE: int, LAST_ACCEPTED_AT: DateTime}>
	 */
	public function findRateLimitedOnCollection(int $collectionId): array
	{
		return $this->rateLimitService->findByCollection($collectionId);
	}

	/**
	 * Sends one notification of the named generation, or says why it did not happen.
	 *
	 * @param callable(): bool $send sends to exactly one recipient. It runs with the lock held, so it
	 *        must do that and nothing else. A refused send is still a send for the pass: one
	 *        unreachable recipient does not end the delivery, and it is the caller who logs it. An
	 *        exception thrown here propagates, with the lock released.
	 * @return string SEND_PERFORMED, SEND_REQUEST_CLOSED (stop the pass) or SEND_LOCK_BUSY (stop this
	 *         tick, keep the cursor).
	 */
	public function sendIfOpen(int $documentId, int $requesterId, string $requestId, callable $send): string
	{
		if (!$this->isAddressable($documentId, $requesterId, $requestId))
		{
			return self::SEND_REQUEST_CLOSED;
		}

		if (!$this->lockRequester($requesterId))
		{
			return self::SEND_LOCK_BUSY;
		}

		try
		{
			// Re-read under the lock, not before the batch and not after the send: only here is the
			// answer still true by the time the notification leaves.
			if (!$this->isGenerationOpen($documentId, $requesterId, $requestId))
			{
				return self::SEND_REQUEST_CLOSED;
			}

			$send();

			return self::SEND_PERFORMED;
		}
		finally
		{
			$this->unlockRequester($requesterId);
		}
	}

	/**
	 * Closes the named generation, taking the lock itself - for a caller whose whole close this is,
	 * a one-off close of a single pair.
	 *
	 * NOT for a caller that closes inside a transaction of its own. The lock is released when this
	 * returns, which for such a caller is before its commit, and the next sender would then read a
	 * state nobody has committed yet and conclude the request is alive. Those callers hold the
	 * requester themselves around their transaction and use {@see closeHoldingRequesterLock()}.
	 *
	 * A caller that wants the notifications gone at once withdraws them after this returns with
	 * `closed`, through {@see \Bitrix\Note\Internal\Integration\Im\ImNotificationGateway::dropAccessRequestNotifications()}
	 * - after the lock, never under it. Nothing is lost by skipping it: the registered task does the
	 * same work on its next tick.
	 *
	 * @return Result data `closed`: true when this very call removed the row, false when there was
	 *         nothing of this generation left to remove. On any error the request is left as it was -
	 *         including a cleanup task that could not be saved, because a deleted request whose
	 *         notifications nobody is left to remove is the one outcome this protocol may not produce.
	 */
	public function close(int $documentId, int $requesterId, string $requestId): Result
	{
		$result = new Result();

		if (!$this->isAddressable($documentId, $requesterId, $requestId))
		{
			return $result->addError(new Error('Invalid access request parameters.'));
		}

		if (!$this->lockRequester($requesterId))
		{
			self::logRefusal(
				self::AUDIT_TYPE_LOCK_BUSY,
				\CEventLog::SEVERITY_WARNING,
				$documentId,
				$requesterId,
				'the requester was held elsewhere, request ' . $requestId . ' was not closed',
			);

			return $result->addError(new Error('Access requests of this user are busy.', self::ERROR_LOCK_BUSY));
		}

		try
		{
			return $this->closeHoldingRequesterLock($documentId, $requesterId, $requestId);
		}
		finally
		{
			$this->unlockRequester($requesterId);
		}
	}

	/**
	 * close() for a caller that holds the lock already: a handler that closes the request inside its
	 * own transaction has to keep it held across its commit, which only it can do, and an answer
	 * handler runs several steps of its own under the same lock.
	 *
	 * Notifications are not removed here. That call belongs after the lock is released - and, for a
	 * caller with a transaction, after its commit - so it is left to the caller, which withdraws them
	 * through {@see \Bitrix\Note\Internal\Integration\Im\ImNotificationGateway::dropAccessRequestNotifications()};
	 * the cleanup task registered below is what guarantees it happens at all.
	 */
	public function closeHoldingRequesterLock(int $documentId, int $requesterId, string $requestId): Result
	{
		return $this->closeOpenGeneration($documentId, $requesterId, $requestId);
	}

	/**
	 * Closes a generation inside a transaction that holds the document row lock. Answer handlers use
	 * this variant so document state, current moderator rights, an optional grant and the close commit
	 * together. Concurrent answers and lifecycle transitions take the same document lock first.
	 */
	public function closeHoldingDocumentLock(int $documentId, int $requesterId, string $requestId): Result
	{
		return $this->closeOpenGeneration($documentId, $requesterId, $requestId);
	}

	private function closeOpenGeneration(int $documentId, int $requesterId, string $requestId): Result
	{
		$result = new Result();

		if (!$this->isAddressable($documentId, $requesterId, $requestId))
		{
			return $result->addError(new Error('Invalid access request parameters.'));
		}

		try
		{
			if (!$this->isGenerationOpen($documentId, $requesterId, $requestId))
			{
				return $result->setData(['closed' => false]);
			}

			// Before the row goes, never after: a crash in between would otherwise leave the
			// moderators' notifications with nobody left who knows which generation to remove.
			$scheduled = $this->cleanupScheduler->schedule($documentId, $requesterId, $requestId);
			if (!$scheduled->isSuccess())
			{
				self::logRefusal(
					self::AUDIT_TYPE_CLEANUP_FAILURE,
					\CEventLog::SEVERITY_ERROR,
					$documentId,
					$requesterId,
					'notification cleanup was not registered, request ' . $requestId
						. ' stays open - ' . self::errorSummary($scheduled),
				);

				return $result->addErrors($scheduled->getErrors());
			}

			return $result->setData([
				'closed' => $this->requestService->delete($documentId, $requesterId, $requestId),
			]);
		}
		catch (\Throwable $e)
		{
			self::logRefusal(
				self::AUDIT_TYPE_FAILURE,
				\CEventLog::SEVERITY_ERROR,
				$documentId,
				$requesterId,
				'storage failure while closing request ' . $requestId . ' - ' . $e->getMessage(),
			);

			return $result->addError(new Error($e->getMessage(), AccessRequestService::ERROR_STORAGE_FAILED));
		}
	}

	/**
	 * Closes every open request of the documents being physically removed, and drops the ladders
	 * those pairs climbed. Called from the delete cascade
	 * ({@see \Bitrix\Note\Internal\Service\RecycleBin\HardDeleteService}) and inside its
	 * transaction: a request for an article that no longer exists can never be answered, and
	 * nothing else would ever free the place it holds under {@see MAX_OPEN_REQUESTS_PER_USER}.
	 *
	 * The one close that takes no lock. What the lock decides elsewhere is the fate of a live
	 * article; here the article is being destroyed, and locking every requester of a batch inside
	 * the delete transaction would queue the deletion behind them.
	 *
	 * A cleanup task that cannot be saved does not stop the deletion - the article goes either way,
	 * and a notification left behind is answered as an already processed request.
	 *
	 * @param int[] $documentIds
	 */
	public function closeByDeletedDocuments(array $documentIds): void
	{
		if (!Configuration::isAccessRequestEnabled())
		{
			// Switched off, nothing is closed: the rows of the deleted articles are left for the TTL
			// sweep, which takes them once the flag is back.
			return;
		}

		foreach ($this->requestService->findOpenByDocuments($documentIds) as $request)
		{
			$scheduled = $this->cleanupScheduler->schedule(
				$request['DOCUMENT_ID'],
				$request['USER_ID'],
				$request['REQUEST_ID'],
			);
			if (!$scheduled->isSuccess())
			{
				self::logRefusal(
					self::AUDIT_TYPE_CLEANUP_FAILURE,
					\CEventLog::SEVERITY_ERROR,
					$request['DOCUMENT_ID'],
					$request['USER_ID'],
					'the article was deleted and the cleanup of request ' . $request['REQUEST_ID']
						. ' was not registered',
				);
			}
		}

		$this->requestService->deleteByDocuments($documentIds);
		$this->rateLimitService->deleteByDocuments($documentIds);
	}

	/**
	 * Closes requests for documents that became unavailable to the moderators the request went to:
	 * archived, moved to the recycle bin, or moved to another knowledge base.
	 * The caller owns the transaction that changes the document state, so request rows and cleanup
	 * obligations are committed or rolled back together with that state transition.
	 *
	 * @param int[] $documentIds
	 * @return Result data `closedRequests`
	 */
	public function closeByUnavailableDocuments(array $documentIds): Result
	{
		$result = new Result();
		if (!Configuration::isAccessRequestEnabled())
		{
			// Switched off, there is nothing to close, and finishUnavailableDocuments() gets nothing to do.
			return $result->setData(['closedRequests' => []]);
		}

		$requests = $this->requestService->findOpenByDocuments($documentIds);

		foreach ($requests as $request)
		{
			$scheduled = $this->cleanupScheduler->schedule(
				$request['DOCUMENT_ID'],
				$request['USER_ID'],
				$request['REQUEST_ID'],
			);
			if (!$scheduled->isSuccess())
			{
				self::logRefusal(
					self::AUDIT_TYPE_CLEANUP_FAILURE,
					\CEventLog::SEVERITY_ERROR,
					$request['DOCUMENT_ID'],
					$request['USER_ID'],
					'document state changed but notification cleanup was not registered for request '
						. $request['REQUEST_ID'] . ' - ' . self::errorSummary($scheduled),
				);

				return $result->addErrors($scheduled->getErrors());
			}
		}

		$this->requestService->deleteByDocuments($documentIds);

		return $result->setData(['closedRequests' => $requests]);
	}

	/**
	 * Performs the non-transactional notification side effects of closeByUnavailableDocuments().
	 *
	 * @param array<int, array{DOCUMENT_ID: int, USER_ID: int, REQUEST_ID: string}> $requests
	 */
	public function finishUnavailableDocuments(array $requests): void
	{
		$gateway = new ImNotificationGateway();
		foreach ($requests as $request)
		{
			try
			{
				$gateway->dropAccessRequestNotifications(
					$request['DOCUMENT_ID'],
					$request['USER_ID'],
					$request['REQUEST_ID'],
				);
				$gateway->notifyRequester(
					$request['USER_ID'],
					$request['DOCUMENT_ID'],
					$request['REQUEST_ID'],
					'obsolete',
				);
			}
			catch (\Throwable $e)
			{
				self::logRefusal(
					self::AUDIT_TYPE_CLEANUP_FAILURE,
					\CEventLog::SEVERITY_ERROR,
					$request['DOCUMENT_ID'],
					$request['USER_ID'],
					'post-commit obsolete notification failed for request ' . $request['REQUEST_ID']
						. ' - ' . $e->getMessage(),
				);
			}

			$this->announceClosedWithoutGrant($request['DOCUMENT_ID'], $request['USER_ID']);
		}
	}

	/**
	 * AC-019: tells the requester's open "not enough rights" screen that the request is gone and
	 * nothing was granted, so it re-reads its access snapshot - the countdown, the button or the
	 * refusal all come from there. Every close that grants nothing calls this once the close is
	 * committed: an answer that declined, failed or found the article gone, the TTL sweep, an article
	 * archived, trashed or deleted. A grant does not - the access cascade announces it - and neither
	 * does the deletion of the requester, who has no screen left to refresh.
	 *
	 * Never under the requester's lock and never inside the closing transaction. A refused publication
	 * is written down and changes nothing else: the close stands, and a lost event costs the requester
	 * a page reload.
	 *
	 * With the access request scenario off nothing is published: the close is silent, and a client
	 * that shows no refusal screen has nothing to refresh.
	 */
	public function announceClosedWithoutGrant(int $documentId, int $requesterId): void
	{
		if (!Configuration::isAccessRequestEnabled())
		{
			return;
		}

		try
		{
			$this->pushService->sendAccessRequestClosed($requesterId, $documentId);
		}
		catch (\Throwable $e)
		{
			self::logRefusal(
				self::AUDIT_TYPE_PUBLISH_FAILURE,
				\CEventLog::SEVERITY_WARNING,
				$documentId,
				$requesterId,
				PushNotificationService::COMMAND_ACCESS_REQUEST_CLOSED . ' was not published - ' . $e->getMessage(),
			);
		}
	}

	/**
	 * Takes the requester for a caller that needs several steps under one lock. Release it in
	 * finally: the lock survives a rollback, and an unreleased one blocks every request of that
	 * person until the connection closes.
	 */
	public function lockRequester(int $requesterId, int $timeoutSeconds = self::LOCK_TIMEOUT_SECONDS): bool
	{
		return $this->connection()->lock(self::requesterLockName($requesterId), $timeoutSeconds);
	}

	public function unlockRequester(int $requesterId): void
	{
		$this->connection()->unlock(self::requesterLockName($requesterId));
	}

	/**
	 * Whether the pair still holds this very generation. Meaningful only while the lock is held:
	 * outside it the answer can change between the read and whatever the caller does with it.
	 */
	public function isGenerationOpen(int $documentId, int $requesterId, string $requestId): bool
	{
		$request = $this->requestService->find($documentId, $requesterId);

		return $request !== null && $request['REQUEST_ID'] === $requestId;
	}

	/**
	 * The name of the requester's lock. Public because the lock is the protocol, not an
	 * implementation detail: a second executor - another worker, or a test holding it from its own
	 * connection - has to name the same lock to collide with this one. The document is not part of
	 * the name, and that is the point: every request of one person meets the same lock.
	 */
	public static function requesterLockName(int $requesterId): string
	{
		return self::LOCK_PREFIX . $requesterId;
	}

	private function isAddressable(int $documentId, int $requesterId, string $requestId): bool
	{
		return $documentId > 0 && $requesterId > 0 && $requestId !== '';
	}

	/** The lock, the transaction and every read of this protocol run on one connection. */
	private function connection(): Connection
	{
		return $this->connection ?? Application::getConnection();
	}

	/**
	 * Writes down a refusal the caller is only told as an error code, so that a portal where requests
	 * silently fail has something to read. Ids, codes and exception texts only - an article's name or
	 * body never reaches the event log (AC-010).
	 */
	private static function logRefusal(
		string $auditTypeId,
		string $severity,
		int $documentId,
		int $requesterId,
		string $message,
	): void
	{
		\CEventLog::Add([
			'SEVERITY' => $severity,
			'AUDIT_TYPE_ID' => $auditTypeId,
			'MODULE_ID' => 'note',
			'DESCRIPTION' => self::class . ': document ' . $documentId
				. ', requester ' . $requesterId
				. ' - ' . $message,
		]);
	}

	/**
	 * Writes a refusal down when storage is what refused. A wait and a request the pair already has
	 * are answers rather than incidents and travel to the requester as themselves; a failed write
	 * reaches them as one unavailable scenario, so the log is the only place it is ever named.
	 */
	private static function logStorageRefusal(
		Result $result,
		int $documentId,
		int $requesterId,
		string $message,
	): void
	{
		$errors = $result->getErrorCollection();
		if (
			$errors->getErrorByCode(AccessRequestService::ERROR_STORAGE_FAILED) === null
			&& $errors->getErrorByCode(AccessRequestRateLimitService::ERROR_STORAGE_FAILED) === null
		)
		{
			return;
		}

		self::logRefusal(
			self::AUDIT_TYPE_FAILURE,
			\CEventLog::SEVERITY_ERROR,
			$documentId,
			$requesterId,
			$message . ' - ' . self::errorSummary($result),
		);
	}

	private static function errorSummary(Result $result): string
	{
		return implode('; ', array_map(
			static fn(Error $error): string => (string)$error->getCode() . ' ' . $error->getMessage(),
			$result->getErrors(),
		));
	}
}
