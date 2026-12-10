<?php

declare(strict_types=1);

namespace Bitrix\Note\Infrastructure\Agent\Access;

use Bitrix\Main\Config\Option;
use Bitrix\Main\Type\DateTime;
use Bitrix\Note\Internal\Configuration;
use Bitrix\Note\Internal\Integration\Im\ImNotificationGateway;
use Bitrix\Note\Internal\Model\DocumentAccessRequestLimitTable;
use Bitrix\Note\Internal\Service\Access\AccessRequestLifecycleCoordinator;
use Bitrix\Note\Internal\Service\Access\AccessRequestRateLimitService;
use Bitrix\Note\Internal\Service\Access\AccessRequestService;
use Bitrix\Note\Internal\Service\Collaboration\PushNotificationService;

/**
 * The portal-wide TTL sweep over access requests: one permanent b_agent row, registered by the
 * migrations under the name they will look it up by again.
 *
 * Which is why the unfinished pass is not carried in that name. CAgent::ExecuteAgents writes the
 * string a tick returns into b_agent.NAME, while CAgent::AddAgent and CAgent::RemoveAgent find a row
 * by comparing NAME exactly - so a name moved on by a tick is a row the updater no longer sees, and
 * the next update registers a second one beside it. Both would then sweep, and neither could be
 * removed. The generation agents ({@see AccessRequestGenerationAgent}) may write their state into the
 * name precisely because nothing looks them up by it: their rows appear per request and are never
 * registered by a migration.
 *
 * So the name stays what the migrations wrote, exactly as in {@see \Bitrix\Note\Infrastructure\Agent\RecycleBin\RecycleBinCleanupAgent}
 * and {@see \Bitrix\Note\Infrastructure\Agent\Version\VersionCleanupAgent}, and the place a
 * bounded pass stopped lives in a module option next to the other agent cursors
 * ({@see \Bitrix\Note\Infrastructure\Agent\File\OrphanFileCleanupAgent}). The option also carries
 * the threshold of the pass, so the second half of a resumed sweep keeps judging by the same
 * "older than" moment the first half did.
 */
final class AccessRequestCleanupAgent
{
	private const TTL_SECONDS = 86400;
	private const BATCH_SIZE = 100;
	private const MAX_RUNTIME_SECONDS = 20.0;
	private const PHASE_REQUESTS = 0;
	private const PHASE_RATE_LIMITS = 1;
	private const RESCHEDULE_EXPRESSION = self::class . '::run();';

	/** Where a pass that ran out of its runtime saved its place: "phase:documentId:userId:threshold". */
	private const CURSOR_OPTION = 'access_request_cleanup_cursor';

	/**
	 * How soon a bounded pass asks to be continued, instead of the 7200 s the row is registered with:
	 * a portal with a backlog would otherwise clear 100 rows every two hours.
	 */
	private const RESUME_INTERVAL_SECONDS = 60;

	/**
	 * @param PushNotificationService|null $pushService the pull transport of the close event; the agent
	 *        framework calls this without arguments, tests hand in a recording double.
	 * @return string always the registered name - the row is permanent and its name never moves.
	 */
	public static function run(?PushNotificationService $pushService = null): string
	{
		if (!Configuration::isAccessRequestEnabled())
		{
			// Switched off: defer until the flag is back. The row is the migrations' and must outlive the
			// switch, and the resume cursor is left as it is, so the sweep goes on from there once enabled.
			return self::RESCHEDULE_EXPRESSION;
		}

		[$phase, $cursorDocumentId, $cursorUserId, $thresholdTimestamp] = self::readResumeState();
		if ($thresholdTimestamp <= 0)
		{
			$thresholdTimestamp = time() - self::TTL_SECONDS;
		}
		$threshold = DateTime::createFromTimestamp($thresholdTimestamp);
		$requestService = new AccessRequestService();
		$rateLimitService = new AccessRequestRateLimitService();
		$coordinator = new AccessRequestLifecycleCoordinator(
			pushService: $pushService ?? new PushNotificationService(),
		);
		$gateway = new ImNotificationGateway();
		$deadline = microtime(true) + self::MAX_RUNTIME_SECONDS;

		$state = self::runForTesting(
			$phase,
			$cursorDocumentId,
			$cursorUserId,
			findRequests: static fn(int $afterDocumentId, int $afterUserId, int $limit): array
				=> $requestService->findOlderThan($threshold, $afterDocumentId, $afterUserId, $limit),
			findRateLimits: static fn(int $afterDocumentId, int $afterUserId, int $limit): array
				=> $rateLimitService->findOlderThan($threshold, $afterDocumentId, $afterUserId, $limit),
			close: static function (int $documentId, int $requesterId, string $requestId) use ($coordinator): bool {
				$result = $coordinator->close($documentId, $requesterId, $requestId);
				$closed = $result->isSuccess() && (bool)($result->getData()['closed'] ?? false);
				if ($closed)
				{
					// The request expired unanswered: an open "not enough rights" screen of it asks the
					// server once more (AC-019). close() has released the lock and nothing here holds a
					// transaction, so the close is committed by now.
					$coordinator->announceClosedWithoutGrant($documentId, $requesterId);
				}

				return $closed;
			},
			drop: static fn(int $documentId, int $requesterId, string $requestId): bool
				=> $gateway->dropAccessRequestNotifications($documentId, $requesterId, $requestId)->isSuccess(),
			cleanRateLimit: static function (int $documentId, int $requesterId) use ($threshold, $coordinator): void {
				self::cleanRateLimitOlderThan($documentId, $requesterId, $threshold, $coordinator);
			},
			isTimeLimitReached: static fn(): bool => microtime(true) >= $deadline,
			batchSize: self::BATCH_SIZE,
		);

		if ($state['completed'])
		{
			self::clearResumeState();

			return self::RESCHEDULE_EXPRESSION;
		}

		self::saveResumeState(
			$state['phase'],
			$state['cursorDocumentId'],
			$state['cursorUserId'],
			$thresholdTimestamp,
		);
		self::rescheduleIn(self::RESUME_INTERVAL_SECONDS);

		return self::RESCHEDULE_EXPRESSION;
	}

	/**
	 * Drops the ladder of one pair, but only while it is still as old as the pass that picked it up
	 * found it.
	 *
	 * The moment is read twice on purpose. The batch is read outside the lock, and between that read
	 * and this delete the pair may open a new request - which writes LAST_ACCEPTED_AT afresh
	 * ({@see AccessRequestRateLimitService::registerAccepted()}) and arms a wait the requester is
	 * meant to serve. Deleting the row by pair alone would hand that wait back, so the "older than"
	 * of the pass is repeated in the delete itself, under the lock the write also takes.
	 *
	 * A lock held elsewhere is not an error: the row stays, the next pass takes it.
	 */
	public static function cleanRateLimitOlderThan(
		int $documentId,
		int $requesterId,
		DateTime $threshold,
		?AccessRequestLifecycleCoordinator $coordinator = null,
	): void
	{
		$coordinator ??= new AccessRequestLifecycleCoordinator();
		if (!$coordinator->lockRequester($requesterId))
		{
			return;
		}

		try
		{
			DocumentAccessRequestLimitTable::deleteByFilter([
				'=DOCUMENT_ID' => $documentId,
				'=USER_ID' => $requesterId,
				'<LAST_ACCEPTED_AT' => $threshold,
			]);
		}
		finally
		{
			$coordinator->unlockRequester($requesterId);
		}
	}

	/**
	 * @param callable(int, int, int): array<int, array{DOCUMENT_ID: int, USER_ID: int, REQUEST_ID: string}> $findRequests
	 * @param callable(int, int, int): array<int, array{DOCUMENT_ID: int, USER_ID: int}> $findRateLimits
	 * @return array{phase: int, cursorDocumentId: int, cursorUserId: int, completed: bool}
	 */
	public static function runForTesting(
		int $phase,
		int $cursorDocumentId,
		int $cursorUserId,
		callable $findRequests,
		callable $findRateLimits,
		callable $close,
		callable $drop,
		callable $cleanRateLimit,
		callable $isTimeLimitReached,
		int $batchSize,
	): array
	{
		$phase = $phase === self::PHASE_RATE_LIMITS ? self::PHASE_RATE_LIMITS : self::PHASE_REQUESTS;
		$batchSize = max(1, $batchSize);

		while (!$isTimeLimitReached())
		{
			if ($phase === self::PHASE_REQUESTS)
			{
				$requests = $findRequests($cursorDocumentId, $cursorUserId, $batchSize);
				foreach ($requests as $request)
				{
					$documentId = (int)$request['DOCUMENT_ID'];
					$requesterId = (int)$request['USER_ID'];
					$requestId = (string)$request['REQUEST_ID'];
					try
					{
						if ($close($documentId, $requesterId, $requestId)
							&& !$drop($documentId, $requesterId, $requestId))
						{
							self::logFailure($documentId, $requesterId, $requestId, 'notification removal failed');
						}
					}
					catch (\Throwable $e)
					{
						self::logFailure($documentId, $requesterId, $requestId, $e->getMessage());
					}

					$cursorDocumentId = $documentId;
					$cursorUserId = $requesterId;
					if ($isTimeLimitReached())
					{
						return self::state($phase, $cursorDocumentId, $cursorUserId, false);
					}
				}
				if (count($requests) === $batchSize)
				{
					continue;
				}

				$phase = self::PHASE_RATE_LIMITS;
				$cursorDocumentId = 0;
				$cursorUserId = 0;

				continue;
			}

			$rateLimits = $findRateLimits($cursorDocumentId, $cursorUserId, $batchSize);
			foreach ($rateLimits as $state)
			{
				$documentId = (int)$state['DOCUMENT_ID'];
				$requesterId = (int)$state['USER_ID'];
				try
				{
					$cleanRateLimit($documentId, $requesterId);
				}
				catch (\Throwable $e)
				{
					self::logFailure($documentId, $requesterId, '', $e->getMessage());
				}

				$cursorDocumentId = $documentId;
				$cursorUserId = $requesterId;
				if ($isTimeLimitReached())
				{
					return self::state($phase, $cursorDocumentId, $cursorUserId, false);
				}
			}
			if (count($rateLimits) === $batchSize)
			{
				continue;
			}

			return self::state($phase, $cursorDocumentId, $cursorUserId, true);
		}

		return self::state($phase, $cursorDocumentId, $cursorUserId, false);
	}

	/**
	 * @return array{int, int, int, int} phase, document cursor, user cursor, threshold timestamp - all
	 *         zeroes when no pass is outstanding or the stored value is not one this code wrote.
	 */
	private static function readResumeState(): array
	{
		$parts = explode(':', (string)Option::get('note', self::CURSOR_OPTION, ''));
		if (count($parts) !== 4)
		{
			return [self::PHASE_REQUESTS, 0, 0, 0];
		}

		foreach ($parts as $part)
		{
			if (preg_match('/^[0-9]+$/D', $part) !== 1)
			{
				return [self::PHASE_REQUESTS, 0, 0, 0];
			}
		}

		[$phase, $cursorDocumentId, $cursorUserId, $thresholdTimestamp] = array_map('intval', $parts);

		return [
			$phase === self::PHASE_RATE_LIMITS ? self::PHASE_RATE_LIMITS : self::PHASE_REQUESTS,
			max(0, $cursorDocumentId),
			max(0, $cursorUserId),
			max(0, $thresholdTimestamp),
		];
	}

	private static function saveResumeState(
		int $phase,
		int $cursorDocumentId,
		int $cursorUserId,
		int $thresholdTimestamp,
	): void
	{
		Option::set(
			'note',
			self::CURSOR_OPTION,
			max(0, $phase) . ':' . max(0, $cursorDocumentId) . ':' . max(0, $cursorUserId)
				. ':' . max(0, $thresholdTimestamp),
		);
	}

	private static function clearResumeState(): void
	{
		Option::delete('note', ['name' => self::CURSOR_OPTION]);
	}

	/**
	 * Asks the agent framework for the next tick after $seconds instead of the registered interval.
	 * CAgent::ExecuteAgents reads this global back once the tick returns, so it moves one NEXT_EXEC
	 * and leaves the row's own interval alone.
	 */
	private static function rescheduleIn(int $seconds): void
	{
		global $pPERIOD;

		$pPERIOD = max(1, $seconds);
	}

	/**
	 * @return array{phase: int, cursorDocumentId: int, cursorUserId: int, completed: bool}
	 */
	private static function state(
		int $phase,
		int $cursorDocumentId,
		int $cursorUserId,
		bool $completed,
	): array
	{
		return [
			'phase' => $phase,
			'cursorDocumentId' => $cursorDocumentId,
			'cursorUserId' => $cursorUserId,
			'completed' => $completed,
		];
	}

	private static function logFailure(int $documentId, int $requesterId, string $requestId, string $message): void
	{
		\CEventLog::Add([
			'SEVERITY' => \CEventLog::SEVERITY_ERROR,
			'AUDIT_TYPE_ID' => 'NOTE_ACCESS_REQUEST_TTL_CLEANUP_ERROR',
			'MODULE_ID' => 'note',
			'DESCRIPTION' => self::class . ': document ' . $documentId . ', requester ' . $requesterId
				. ', request ' . $requestId . ' - ' . $message,
		]);
	}
}
