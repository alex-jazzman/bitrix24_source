<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Integration\Main;

use Bitrix\Main\Result;
use Bitrix\Note\Internal\Configuration;
use Bitrix\Note\Internal\Model\DocumentAccessRequestTable;
use Bitrix\Note\Internal\Service\Access\AccessRequestLifecycleCoordinator;
use Bitrix\Note\Internal\Service\Access\AccessRequestRateLimitService;

final class UserDeleteHandler
{
	private const FAILURE_AUDIT_TYPE_ID = 'NOTE_ACCESS_REQUEST_USER_DELETE_ERROR';

	/**
	 * main:OnUserDelete is not an after-the-fact notification: CUser::Delete collects
	 * OnBeforeUserDelete and OnUserDelete into one list and runs it BEFORE the user is removed, so a
	 * throw from here is a veto - the person stays on the portal because note could not tidy up after
	 * them. Nothing may leave this method, and nothing that happens inside it may stop the rest: a
	 * request that refuses to close is logged and the sweep goes on to the next one, so the rate
	 * limits are always reached.
	 *
	 * What a refusal leaves behind (the request row, its confirm notifications) is not lost either -
	 * the TTL sweep of {@see \Bitrix\Note\Infrastructure\Agent\Access\AccessRequestCleanupAgent}
	 * takes both. The log entry is what says it happened here rather than a day later.
	 */
	public static function onUserDelete(int $userId): void
	{
		if ($userId <= 0)
		{
			return;
		}

		if (!Configuration::isAccessRequestEnabled())
		{
			// Switched off, nothing is closed: the user's requests and waits are left for the TTL sweep,
			// which takes them once the flag is back.
			return;
		}

		try
		{
			$coordinator = new AccessRequestLifecycleCoordinator();
			$rateLimitService = new AccessRequestRateLimitService();

			self::runForTesting(
				$userId,
				findRequests: static fn(): array => DocumentAccessRequestTable::query()
					->setSelect(['DOCUMENT_ID', 'USER_ID', 'REQUEST_ID'])
					->where('USER_ID', $userId)
					->fetchAll(),
				close: static function (int $documentId, int $requesterId, string $requestId) use ($coordinator): void {
					try
					{
						$result = $coordinator->close($documentId, $requesterId, $requestId);
					}
					catch (\Throwable $exception)
					{
						self::logFailure($documentId, $requesterId, $requestId, $exception->getMessage());

						return;
					}

					if (!$result->isSuccess())
					{
						self::logFailure(
							$documentId,
							$requesterId,
							$requestId,
							'the request of a deleted user was left open: ' . self::errorSummary($result),
						);
					}
				},
				deleteRateLimit: static function () use ($rateLimitService, $userId): void {
					$rateLimitService->deleteByUser($userId);
				},
			);
		}
		catch (\Throwable $exception)
		{
			self::logFailure(0, $userId, '', 'access request cleanup failed: ' . $exception->getMessage());
		}
	}

	public static function runForTesting(
		int $userId,
		callable $findRequests,
		callable $close,
		callable $deleteRateLimit,
	): void
	{
		if ($userId <= 0)
		{
			return;
		}

		foreach ($findRequests($userId) as $request)
		{
			$close(
				(int)$request['DOCUMENT_ID'],
				(int)$request['USER_ID'],
				(string)$request['REQUEST_ID'],
			);
		}

		$deleteRateLimit($userId);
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

	private static function errorSummary(Result $result): string
	{
		return implode('; ', array_map(static fn($error): string => $error->getMessage(), $result->getErrors()));
	}
}
