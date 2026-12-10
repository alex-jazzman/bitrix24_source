<?php

declare(strict_types=1);

namespace Bitrix\Note\Infrastructure\Agent\Access;

use Bitrix\Note\Internal\Configuration;
use Bitrix\Note\Internal\Integration\Im\AccessRequestNotifier;
use Bitrix\Note\Internal\Integration\Im\ImNotificationGateway;
use Bitrix\Note\Internal\Model\DocumentTable;
use Bitrix\Note\Internal\Service\Access\AccessRequestLifecycleCoordinator;
use Bitrix\Note\Internal\Service\Access\AccessRequestRecipientResolver;

/**
 * Durable, resumable delivery of the notifications of ONE open request generation: it walks the
 * moderators of the article and asks each of them, one message per recipient.
 *
 * The state the row's NAME carries ({@see AccessRequestGenerationAgent}) is a cursor, and returning
 * '' - which deletes the row - is how a finished delivery unregisters.
 *
 * The cursor is the id of the last recipient that was sent to, not a position in a list: every tick
 * asks {@see AccessRequestRecipientResolver} again and takes the ids above the cursor. The resolver
 * answers ascending, so a moderator who appears or leaves between two ticks moves nobody's place -
 * which is the whole reason the delivery does not carry a list of its own.
 *
 * Sending goes through {@see AccessRequestLifecycleCoordinator::sendIfOpen()}, once per recipient, so
 * the lock is held for one message and not for the pass: a moderator answering the first notification
 * does not wait for the last one to go out. What that answer does to this pass is decided by the
 * coordinator's own re-read - the tick stops on `requestClosed` and deletes itself.
 *
 * One recipient's refusal is not the pass's refusal: it is logged and the cursor moves on. Repeating a
 * message to someone is safe (im collapses it into the notification already sitting there under the
 * recipient's own tag), which is what lets a tick that died before its NAME was written simply run
 * again from the cursor it started with.
 */
final class AccessRequestNotifyAgent extends AccessRequestGenerationAgent
{
	private const FAILURE_AUDIT_TYPE_ID = 'NOTE_ACCESS_REQUEST_DELIVERY_ERROR';

	/**
	 * How long one tick may spend sending before it saves its place and lets the hit go: the budget
	 * the module's other background passes keep ({@see SubtreeAclReconcileAgent}). Against an im write
	 * of single-digit milliseconds it covers the moderators of an ordinary knowledge base in one tick,
	 * while the largest audience the resolver may return
	 * ({@see \Bitrix\Note\Internal\Access\Service\DocumentAccessService::MAX_PERSONAL_RECIPIENTS})
	 * takes several of them - which is what the cursor is for.
	 */
	private const WATCHDOG_SECONDS = 10.0;

	/** What a tick with a tail left asks for instead of the full interval. */
	private const IMMEDIATE_RESCHEDULE_SECONDS = 1;

	/**
	 * @param int $cursor id of the last recipient already sent to; 0 starts a fresh pass.
	 * @param \Closure|null $stopwatch injection seam for tests, reading seconds as microtime() does;
	 *                      it drives the watchdog, which a test cannot otherwise reach without
	 *                      spending the real budget.
	 * @param AccessRequestNotifier|null $notifier injection seam for tests; the live call from CAgent
	 *                                   passes the four scalars only and gets the im gateway.
	 * @param AccessRequestRecipientResolver|null $recipientResolver injection seam for lifecycle races.
	 * @return string '' when this generation is delivered or over (deletes this agent), otherwise the
	 *         resume expression carrying the new cursor.
	 */
	public static function run(
		int $documentId = 0,
		int $requesterId = 0,
		string $requestId = '',
		int $cursor = 0,
		?\Closure $stopwatch = null,
		?AccessRequestNotifier $notifier = null,
		?AccessRequestRecipientResolver $recipientResolver = null,
	): string
	{
		if ($documentId <= 0 || $requesterId <= 0 || !self::isRequestId($requestId))
		{
			// Nothing addressable: such a row can only come from a hand-edited agent name.
			return '';
		}

		$cursor = max(0, $cursor);

		if (!Configuration::isAccessRequestEnabled())
		{
			// Switched off: defer until the flag is back. Nobody is asked and nothing is read, so an open
			// and a closed generation alike keep their cursor and the ordinary interval; once enabled the
			// next tick either goes on from there or finds the generation over and drops the row.
			return self::expression($documentId, $requesterId, $requestId, $cursor);
		}

		try
		{
			return self::pass(
				new AccessRequestLifecycleCoordinator(),
				$documentId,
				$requesterId,
				$requestId,
				$cursor,
				$stopwatch ?? static fn(): float => microtime(true),
				$notifier ?? new ImNotificationGateway(),
				$recipientResolver ?? new AccessRequestRecipientResolver(),
			);
		}
		catch (\Throwable $e)
		{
			self::logFailure($documentId, $requesterId, $requestId, 'pass failed: ' . $e->getMessage());

			// Resume from where this tick started rather than from where it got to: whatever it did
			// deliver is repeated harmlessly, while a cursor saved out of a half-failed pass could
			// carry someone who was never reached.
			return self::expression($documentId, $requesterId, $requestId, $cursor);
		}
	}

	/**
	 * A fresh delivery starts before the lowest possible recipient id.
	 *
	 * @return int[]
	 */
	protected static function initialState(): array
	{
		return [0];
	}

	protected static function failureAuditTypeId(): string
	{
		return self::FAILURE_AUDIT_TYPE_ID;
	}

	/**
	 * @return string '' when this generation needs no further tick, otherwise the resume expression
	 */
	private static function pass(
		AccessRequestLifecycleCoordinator $coordinator,
		int $documentId,
		int $requesterId,
		string $requestId,
		int $cursor,
		\Closure $stopwatch,
		AccessRequestNotifier $notifier,
		AccessRequestRecipientResolver $recipientResolver,
	): string
	{
		// A pre-check, not the decision: it spares an answered request a resolver pass, while what
		// actually guards a message is the re-read sendIfOpen() does under the requester's lock.
		if (!$coordinator->isGenerationOpen($documentId, $requesterId, $requestId))
		{
			return '';
		}

		$tail = self::recipientsAfter($documentId, $requesterId, $cursor);
		if ($tail === [])
		{
			return '';
		}

		$startedAt = $stopwatch();
		$tailRemains = false;
		$lastRecipientId = $tail[array_key_last($tail)];
		foreach ($tail as $recipientId)
		{
			// The audience walk has already spent its bounded recalculation budget. A point lookup
			// here would bypass that bound; materialised codes are safe to read before the lock and
			// are repeated inside it without taking a second named lock on MySQL 5.6.
			if (!$recipientResolver->canGrantFromMaterializedCodes($recipientId, $documentId))
			{
				$cursor = $recipientId;

				continue;
			}

			$outcome = $coordinator->sendIfOpen(
				$documentId,
				$requesterId,
				$requestId,
				static function () use (
					$notifier,
					$recipientResolver,
					$recipientId,
					$documentId,
					$requesterId,
					$requestId,
				): bool {
					if (
						!self::documentIsLive($documentId)
						|| !$recipientResolver->canGrantFromMaterializedCodes(
							$recipientId,
							$documentId,
						)
					)
					{
						return true;
					}

					return self::send($notifier, $recipientId, $documentId, $requesterId, $requestId);
				},
			);

			if ($outcome === AccessRequestLifecycleCoordinator::SEND_REQUEST_CLOSED)
			{
				// Answered, withdrawn or superseded while this pass was running. Nobody else is to be
				// asked about it, and the notifications already sent are the cleanup task's business.
				return '';
			}

			if ($outcome === AccessRequestLifecycleCoordinator::SEND_LOCK_BUSY)
			{
				// Whoever holds the lock is answering or closing a request of this person, and their
				// outcome decides whether the rest of this list is still to be asked at all. The
				// cursor stays where it is.
				$tailRemains = true;

				break;
			}

			$cursor = $recipientId;

			// Only while somebody is still to be asked: a budget spent on the last recipient would
			// otherwise buy a tick whose whole work is a resolve() that finds nobody left.
			if ($recipientId !== $lastRecipientId && ($stopwatch() - $startedAt) > self::WATCHDOG_SECONDS)
			{
				$tailRemains = true;

				break;
			}
		}

		if (!$tailRemains)
		{
			return '';
		}

		// The moderators nobody has reached yet are the point of the task, so the tail does not wait
		// out a window that exists for retries.
		self::rescheduleIn(self::IMMEDIATE_RESCHEDULE_SECONDS);

		return self::expression($documentId, $requesterId, $requestId, $cursor);
	}

	private static function documentIsLive(int $documentId): bool
	{
		return DocumentTable::query()
			->setSelect(['ID'])
			->where('ID', $documentId)
			->where('IS_ARCHIVED', 'N')
			->whereNull('RECYCLE_BIN.ID')
			->setLimit(1)
			->fetch() !== false
		;
	}

	/**
	 * The recipients this tick still owes a message to, ascending.
	 *
	 * @return int[]
	 */
	private static function recipientsAfter(int $documentId, int $requesterId, int $cursor): array
	{
		// A truncated audience is the generation's property, not the tick's: only the tick that opens
		// the pass writes it down, or a long delivery would repeat the same notice every interval.
		$recipients = (new AccessRequestRecipientResolver())
			->resolve($documentId, $requesterId, reportTruncation: $cursor === 0)
		;

		return array_values(array_filter(
			$recipients,
			static fn(int $recipientId): bool => $recipientId > $cursor,
		));
	}

	/**
	 * One message, and the pass's own account of how it went: the coordinator treats a refused send as
	 * a send on purpose, so this is where an unreachable recipient is written down. Nothing is
	 * re-raised - the next recipient is still owed a notification.
	 */
	private static function send(
		AccessRequestNotifier $notifier,
		int $recipientId,
		int $documentId,
		int $requesterId,
		string $requestId,
	): bool
	{
		try
		{
			$delivered = $notifier->notifyAccessRequest($recipientId, $documentId, $requesterId, $requestId);
		}
		catch (\Throwable $e)
		{
			self::logFailure(
				$documentId,
				$requesterId,
				$requestId,
				'recipient ' . $recipientId . ' - send failed: ' . $e->getMessage(),
			);

			return false;
		}

		if (!$delivered)
		{
			self::logFailure($documentId, $requesterId, $requestId, 'recipient ' . $recipientId . ' - refused by im');
		}

		return $delivered;
	}
}
