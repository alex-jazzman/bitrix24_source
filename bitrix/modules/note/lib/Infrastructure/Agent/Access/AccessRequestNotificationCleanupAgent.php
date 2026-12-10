<?php

declare(strict_types=1);

namespace Bitrix\Note\Infrastructure\Agent\Access;

use Bitrix\Note\Internal\Configuration;
use Bitrix\Note\Internal\Integration\Im\ImNotificationGateway;
use Bitrix\Note\Internal\Service\Access\AccessRequestLifecycleCoordinator;

/**
 * Durable removal of the notifications of ONE closed request generation.
 *
 * Why it outlives the close that registered it: the closer saves this task before deleting the
 * request row, so a process that dies in between still leaves behind the one thing those
 * notifications can be addressed by once the row is gone - the generation's REQUEST_ID.
 *
 * The state the row's NAME carries ({@see AccessRequestGenerationAgent}) is the attempt counter and
 * what went wrong last time, so a failed attempt saves itself by returning itself with the counter
 * raised. Returning '' - which deletes the row - happens after a successful removal, and otherwise
 * only once the attempts run out ({@see MAX_ATTEMPTS}); an interrupted process leaves the obligation
 * standing.
 *
 * The generation is checked under the requester's lock and the removal runs after it is released. Both
 * halves are deliberate:
 * - under the lock, "this generation is no longer open" cannot change underfoot, because creating,
 *   sending and closing all take the same lock;
 * - after it, nothing can add a notification of THIS generation any more (a sender re-reads the
 *   request under the lock and stops), while a new request of the same pair carries a different
 *   REQUEST_ID, hence a different subtag, and is left alone.
 * Keeping the im call outside the lock also keeps the tick clear of the MySQL 5.6 rule that a session
 * holds one named lock at a time. The call itself goes through {@see ImNotificationGateway}, which
 * owns both the subtag format and every \Bitrix\Im\... call the module makes.
 */
final class AccessRequestNotificationCleanupAgent extends AccessRequestGenerationAgent
{
	// What went wrong last time, kept beside the attempt counter so a stuck task says why it is stuck
	// even when the log entries behind it have rotated away. A kind, not a message: the NAME is eval'd,
	// so nothing but numbers and one canonical request id is ever written into it. The message itself
	// goes to the event log, under the same document, requester, request and attempt.
	public const FAILURE_NONE = 0;
	public const FAILURE_REQUEST_READ = 1;
	public const FAILURE_IM_UNAVAILABLE = 2;
	public const FAILURE_REMOVAL = 3;

	private const FAILURE_AUDIT_TYPE_ID = 'NOTE_ACCESS_REQUEST_CLEANUP_ERROR';

	/**
	 * Failed attempts before the task gives up, deferrals not counted. An im that has been refusing
	 * for the hours the backoff below adds up to is not coming back for this generation, and a
	 * notification left behind is answered as an already processed request - while a row that retries
	 * for ever writes one ERROR per interval for as long as the portal lives.
	 */
	public const MAX_ATTEMPTS = 10;

	/** The longest wait between two attempts: past this a retry is a heartbeat, not a retry. */
	private const RETRY_BACKOFF_CAP_SECONDS = 3600;

	/**
	 * @param int $attempt failed attempts so far; a deferral is not one of them.
	 * @param int $lastFailure FAILURE_* of the last failed attempt, carried over unchanged by a deferral.
	 * @param (callable(string): bool)|null $remover injection seam for tests; the live call from
	 *                                      CAgent passes the five scalars only.
	 * @return string '' when this generation is clean (deletes this agent), otherwise the retry
	 *         expression.
	 */
	public static function run(
		int $documentId = 0,
		int $requesterId = 0,
		string $requestId = '',
		int $attempt = 0,
		int $lastFailure = self::FAILURE_NONE,
		?callable $remover = null
	): string
	{
		if ($documentId <= 0 || $requesterId <= 0 || !self::isRequestId($requestId))
		{
			// Nothing addressable: such a row can only come from a hand-edited agent name.
			return '';
		}

		if (!Configuration::isAccessRequestEnabled())
		{
			// Switched off: defer until the flag is back. No lock, no read, no removal - the attempt and
			// the last failure are carried over as they are, so this is not a failed attempt either.
			return self::retryExpression($documentId, $requesterId, $requestId, $attempt, $lastFailure);
		}

		$coordinator = new AccessRequestLifecycleCoordinator();
		if (!$coordinator->lockRequester($requesterId))
		{
			// Someone is creating, sending or closing a request of this person right now. Their
			// outcome decides what this task has to do, so it asks again later instead of guessing.
			return self::retryExpression($documentId, $requesterId, $requestId, $attempt, $lastFailure);
		}

		try
		{
			if ($coordinator->isGenerationOpen($documentId, $requesterId, $requestId))
			{
				// The request this task belongs to is still open: its close has not happened yet, or it
				// rolled back. Those notifications are live and are not ours to remove.
				return self::retryExpression($documentId, $requesterId, $requestId, $attempt, $lastFailure);
			}
		}
		catch (\Throwable $e)
		{
			return self::refuseAttempt(
				$documentId,
				$requesterId,
				$requestId,
				$attempt + 1,
				self::FAILURE_REQUEST_READ,
				'read failed: ' . $e->getMessage(),
			);
		}
		finally
		{
			$coordinator->unlockRequester($requesterId);
		}

		$message = null;

		try
		{
			$removed = self::removeNotifications($documentId, $requesterId, $requestId, $remover);
		}
		catch (\Throwable $e)
		{
			$removed = false;
			$message = $e->getMessage();
		}

		// Removing nothing counts as removed: the process may well have died after a previous attempt
		// had already cleared them.
		if ($removed)
		{
			return '';
		}

		return self::refuseAttempt(
			$documentId,
			$requesterId,
			$requestId,
			$attempt + 1,
			$message === null ? self::FAILURE_IM_UNAVAILABLE : self::FAILURE_REMOVAL,
			'removal failed' . ($message === null ? ' (im unavailable)' : ': ' . $message),
		);
	}

	/**
	 * A cleanup starts with nothing failed yet.
	 *
	 * @return int[]
	 */
	protected static function initialState(): array
	{
		return [0, self::FAILURE_NONE];
	}

	protected static function failureAuditTypeId(): string
	{
		return self::FAILURE_AUDIT_TYPE_ID;
	}

	/**
	 * Every im call of this module goes through {@see ImNotificationGateway}, this one included: the
	 * subtag that finds the messages is the gateway's format, and asking it to withdraw them is what
	 * keeps sender and cleanup on one definition of it.
	 *
	 * The seam is handed that subtag rather than the ids, because what a test of the protocol needs
	 * to see is which generation was withdrawn.
	 */
	private static function removeNotifications(
		int $documentId,
		int $requesterId,
		string $requestId,
		?callable $remover
	): bool
	{
		if ($remover !== null)
		{
			return (bool)$remover(
				ImNotificationGateway::buildAccessRequestSubTag($documentId, $requesterId, $requestId),
			);
		}

		return (new ImNotificationGateway())
			->dropAccessRequestNotifications($documentId, $requesterId, $requestId)
			->isSuccess()
		;
	}

	/**
	 * Writes the failed attempt down and hands back the NAME the next one starts from - or gives the
	 * task up, once the attempts are spent.
	 */
	private static function refuseAttempt(
		int $documentId,
		int $requesterId,
		string $requestId,
		int $attempt,
		int $failure,
		string $message
	): string
	{
		if ($attempt >= self::MAX_ATTEMPTS)
		{
			self::logFailure(
				$documentId,
				$requesterId,
				$requestId,
				'attempt ' . $attempt . ' - ' . $message . '; giving up, the notifications stay',
			);

			return '';
		}

		self::logFailure($documentId, $requesterId, $requestId, 'attempt ' . $attempt . ' - ' . $message);
		self::rescheduleIn(self::backoffSeconds($attempt));

		return self::retryExpression($documentId, $requesterId, $requestId, $attempt, $failure);
	}

	/** Doubling wait: a long im outage costs a handful of log entries instead of one per interval. */
	private static function backoffSeconds(int $attempt): int
	{
		return (int)min(
			self::RETRY_BACKOFF_CAP_SECONDS,
			self::AGENT_INTERVAL * 2 ** max(0, $attempt - 1),
		);
	}

	private static function retryExpression(
		int $documentId,
		int $requesterId,
		string $requestId,
		int $attempt,
		int $lastFailure
	): string
	{
		return self::expression(
			$documentId,
			$requesterId,
			$requestId,
			max(0, $attempt),
			max(self::FAILURE_NONE, $lastFailure),
		);
	}
}
