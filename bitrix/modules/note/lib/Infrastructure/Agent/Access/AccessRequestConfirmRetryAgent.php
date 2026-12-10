<?php

declare(strict_types=1);

namespace Bitrix\Note\Infrastructure\Agent\Access;

use Bitrix\Im\Model\MessageTable;
use Bitrix\Main\Loader;
use Bitrix\Note\Internal\Access\Service\CollectionAccessService;
use Bitrix\Note\Internal\Configuration;
use Bitrix\Note\Internal\Integration\Im\ImNotificationGateway;
use Bitrix\Note\Internal\Service\Access\AccessRequestLifecycleCoordinator;
use Bitrix\Note\Internal\Service\Access\AccessRequestRecipientResolver;

final class AccessRequestConfirmRetryAgent
{
	private const REQUEST_ID_PATTERN = '/^[0-9a-f]{32}$/D';
	private const AGENT_INTERVAL = 300;

	/**
	 * Ticks this task is given before it gives up, deferrals included. It is scheduled from
	 * onBeforeConfirmNotify BEFORE the answered notification is deleted, so a request that dies
	 * between those two points leaves both the b_im_message row and this agent behind - and the row
	 * is exactly what the first branch below waits for someone to remove. Nobody will, and without a
	 * budget that wait is one b_agent tick every interval for as long as the portal lives. Same
	 * reasoning and same name as {@see AccessRequestNotificationCleanupAgent::MAX_ATTEMPTS}; the
	 * request itself outlives this task at worst until the TTL sweep takes it.
	 */
	public const MAX_ATTEMPTS = 10;

	private const FAILURE_AUDIT_TYPE_ID = 'NOTE_ACCESS_REQUEST_CONFIRM_RETRY_ERROR';

	public static function schedule(
		int $documentId,
		int $requesterId,
		string $requestId,
		int $recipientId,
		int $confirmedNotificationId,
	): bool
	{
		if (!self::isAddressable($documentId, $requesterId, $requestId, $recipientId, $confirmedNotificationId))
		{
			return false;
		}

		$prefix = self::agentNamePrefix($documentId, $requesterId, $requestId, $recipientId, $confirmedNotificationId);
		if (\CAgent::GetList([], ['MODULE_ID' => 'note', 'NAME' => $prefix . '%'])->Fetch())
		{
			return true;
		}

		return (int)\CAgent::AddAgent(
			self::expression($documentId, $requesterId, $requestId, $recipientId, $confirmedNotificationId),
			'note',
			'N',
			self::AGENT_INTERVAL,
			'',
			'Y',
			'',
			100,
			false,
			false,
		) > 0;
	}

	/**
	 * @param int $attempt ticks spent on this task so far, carried in the agent name.
	 */
	public static function run(
		int $documentId = 0,
		int $requesterId = 0,
		string $requestId = '',
		int $recipientId = 0,
		int $confirmedNotificationId = 0,
		int $attempt = 0,
	): string
	{
		if (!self::isAddressable($documentId, $requesterId, $requestId, $recipientId, $confirmedNotificationId))
		{
			return '';
		}

		if (!Configuration::isAccessRequestEnabled())
		{
			// Switched off: defer until the flag is back. Nothing is sent and the attempt is not spent,
			// so the task resumes its budget where it stood once the scenario is enabled again.
			return self::defer($documentId, $requesterId, $requestId, $recipientId, $confirmedNotificationId, $attempt);
		}

		if (!Loader::includeModule('im'))
		{
			return self::retry($documentId, $requesterId, $requestId, $recipientId, $confirmedNotificationId, $attempt);
		}

		return self::runForTesting(
			$documentId,
			$requesterId,
			$requestId,
			$recipientId,
			$confirmedNotificationId,
			confirmedNotificationExists: static fn(): bool => self::confirmedNotificationExists(
				$documentId,
				$requesterId,
				$requestId,
				$recipientId,
				$confirmedNotificationId,
			),
			isGenerationOpen: static fn(): bool => (new AccessRequestLifecycleCoordinator())
				->isGenerationOpen($documentId, $requesterId, $requestId),
			isDocumentLive: static fn(): bool => self::documentIsLive($documentId),
			canGrant: static fn(): bool => (new AccessRequestRecipientResolver())->canGrant($recipientId, $documentId),
			send: static fn(): bool => self::sendIfOpen($documentId, $requesterId, $requestId, $recipientId),
			attempt: $attempt,
		);
	}

	/**
	 * The order of the questions is the task's whole lifetime.
	 *
	 * The generation comes first: a request that is no longer open has nothing left to redeliver, and
	 * that is the answer the TTL sweep leaves behind when it closes a request whose answer never
	 * completed. Asking it before the notification row is what keeps this task from outliving the
	 * request it belongs to.
	 *
	 * The answered notification comes next: while it is still there, the answer that scheduled this
	 * task has not finished withdrawing it, and sending a second one would put two live buttons in
	 * front of the same moderator. That wait is bounded by {@see MAX_ATTEMPTS} - see there for what
	 * makes it a wait that can never end on its own.
	 *
	 * Document and right are then read once, as eligibility. The read that matters is not this one
	 * but the one {@see sendIfOpen()} does under the requester's lock, immediately before it hands
	 * the notification to im: only that one cannot go stale between the check and the send.
	 */
	public static function runForTesting(
		int $documentId,
		int $requesterId,
		string $requestId,
		int $recipientId,
		int $confirmedNotificationId,
		callable $confirmedNotificationExists,
		callable $isGenerationOpen,
		callable $isDocumentLive,
		callable $canGrant,
		callable $send,
		int $attempt = 0,
	): string
	{
		if (!$isGenerationOpen())
		{
			return '';
		}
		if ($confirmedNotificationExists())
		{
			return self::retry($documentId, $requesterId, $requestId, $recipientId, $confirmedNotificationId, $attempt);
		}
		if (!$isDocumentLive() || !$canGrant())
		{
			return '';
		}

		return $send()
			? ''
			: self::retry($documentId, $requesterId, $requestId, $recipientId, $confirmedNotificationId, $attempt);
	}

	/**
	 * The send step on its own. {@see runForTesting()} takes the send as a callable and therefore
	 * cannot show what {@see sendIfOpen()} does with the requester's lock in hand - and that re-read
	 * is the only one that cannot go stale between the question and the notification.
	 */
	public static function sendForTesting(
		int $documentId,
		int $requesterId,
		string $requestId,
		int $recipientId,
	): bool
	{
		return self::sendIfOpen($documentId, $requesterId, $requestId, $recipientId);
	}

	private static function confirmedNotificationExists(
		int $documentId,
		int $requesterId,
		string $requestId,
		int $recipientId,
		int $confirmedNotificationId,
	): bool
	{
		return MessageTable::query()
			->setSelect(['ID'])
			->where('ID', $confirmedNotificationId)
			->where('NOTIFY_TYPE', IM_NOTIFY_CONFIRM)
			->where('NOTIFY_MODULE', 'note')
			->where('NOTIFY_TAG', ImNotificationGateway::buildAccessRequestSubTag($documentId, $requesterId, $requestId) . '|' . $recipientId)
			->setLimit(1)
			->fetch() !== false
		;
	}

	private static function documentIsLive(int $documentId): bool
	{
		return \Bitrix\Note\Internal\Model\DocumentTable::query()
			->setSelect(['ID'])
			->where('ID', $documentId)
			->where('IS_ARCHIVED', 'N')
			->whereNull('RECYCLE_BIN.ID')
			->setLimit(1)
			->fetch() !== false
		;
	}

	private static function sendIfOpen(int $documentId, int $requesterId, string $requestId, int $recipientId): bool
	{
		$delivered = false;
		$cancelled = false;
		$outcome = (new AccessRequestLifecycleCoordinator())->sendIfOpen(
			$documentId,
			$requesterId,
			$requestId,
			static function () use (
				$recipientId,
				$documentId,
				$requesterId,
				$requestId,
				&$delivered,
				&$cancelled,
			): bool {
				// Recalculating codes takes a named lock of the core's own, which on MySQL 5.6 releases
				// the requester's one: codes still waiting for it send nothing now and leave the task
				// to the next tick, whose eligibility read recalculates them outside the lock.
				if (CollectionAccessService::hasPendingUserAccessCodes($recipientId))
				{
					return false;
				}

				if (
					!self::documentIsLive($documentId)
					|| !(new AccessRequestRecipientResolver())->canGrantFromMaterializedCodes(
						$recipientId,
						$documentId,
					)
				)
				{
					$cancelled = true;

					return true;
				}

				$delivered = (new ImNotificationGateway())->notifyAccessRequest(
					$recipientId,
					$documentId,
					$requesterId,
					$requestId,
				);

				return $delivered;
			},
		);

		return $cancelled
			|| $outcome === AccessRequestLifecycleCoordinator::SEND_REQUEST_CLOSED
			|| $outcome === AccessRequestLifecycleCoordinator::SEND_PERFORMED && $delivered;
	}

	/**
	 * Books the tick that has just been spent and hands back the name the next one starts from - or
	 * gives the task up once the budget is gone, which is what returning '' asks CAgent to do with
	 * the row.
	 */
	private static function retry(
		int $documentId,
		int $requesterId,
		string $requestId,
		int $recipientId,
		int $notificationId,
		int $attempt,
	): string
	{
		$attempt = max(0, $attempt) + 1;
		if ($attempt >= self::MAX_ATTEMPTS)
		{
			self::logFailure(
				$documentId,
				$requesterId,
				$requestId,
				'attempt ' . $attempt . ' - the confirmation notification was never redelivered;'
					. ' giving up, the request waits for the TTL sweep',
			);

			return '';
		}

		global $pPERIOD;
		$pPERIOD = self::AGENT_INTERVAL;

		return self::expression($documentId, $requesterId, $requestId, $recipientId, $notificationId, $attempt);
	}

	/** Hands back the same NAME for the ordinary interval, without booking the tick against the budget. */
	private static function defer(
		int $documentId,
		int $requesterId,
		string $requestId,
		int $recipientId,
		int $notificationId,
		int $attempt,
	): string
	{
		global $pPERIOD;
		$pPERIOD = self::AGENT_INTERVAL;

		return self::expression($documentId, $requesterId, $requestId, $recipientId, $notificationId, $attempt);
	}

	private static function expression(
		int $documentId,
		int $requesterId,
		string $requestId,
		int $recipientId,
		int $notificationId,
		int $attempt = 0,
	): string
	{
		return self::agentNamePrefix($documentId, $requesterId, $requestId, $recipientId, $notificationId)
			. ', ' . max(0, $attempt) . ');'
		;
	}

	private static function logFailure(int $documentId, int $requesterId, string $requestId, string $message): void
	{
		\CEventLog::Add([
			'SEVERITY' => \CEventLog::SEVERITY_ERROR,
			'AUDIT_TYPE_ID' => self::FAILURE_AUDIT_TYPE_ID,
			'MODULE_ID' => 'note',
			'DESCRIPTION' => self::class . ': document ' . $documentId . ', requester ' . $requesterId
				. ', request ' . $requestId . ' - ' . $message,
		]);
	}

	private static function agentNamePrefix(int $documentId, int $requesterId, string $requestId, int $recipientId, int $notificationId): string
	{
		return self::class . '::run(' . $documentId . ', ' . $requesterId . ", '" . $requestId . "', "
			. $recipientId . ', ' . $notificationId;
	}

	private static function isAddressable(int $documentId, int $requesterId, string $requestId, int $recipientId, int $notificationId): bool
	{
		return $documentId > 0 && $requesterId > 0 && $recipientId > 0 && $notificationId > 0
			&& preg_match(self::REQUEST_ID_PATTERN, $requestId) === 1;
	}
}
