<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\PersonalList;

use Bitrix\Main\Application;
use Bitrix\Note\Internal\Service\Collaboration\PushNotificationService;

/**
 * Sends `personalListsChanged {collectionId}` to the owners of personal-list rows, so their tabs re-read
 * the lists an event could have changed without every other tab doing the same.
 *
 * The answer says whether the whole audience was queued. Only then may the broadcast copies of the
 * event tell new clients to skip their own re-read; with any doubt they keep it.
 *
 * Called from a job that runs after the commit: an addressed command for a rolled-back change would
 * send its owners to re-read rows that never changed.
 */
class PersonalListsNotifier
{
	/** @var array<string, bool> */
	private array $outcomeByReason = [];

	public function __construct(
		private readonly PushNotificationService $pushService = new PushNotificationService(),
	)
	{
	}

	/**
	 * @param array{userIds: int[], complete: bool} $audience
	 */
	public function notifyOwners(array $audience, int $collectionId): bool
	{
		if (!($audience['complete'] ?? false))
		{
			return false;
		}

		$userIds = $audience['userIds'] ?? [];
		if ($userIds === [])
		{
			return true;
		}

		return $this->pushService->queueToUserChannels(
			$userIds,
			PushNotificationService::COMMAND_PERSONAL_LISTS_CHANGED,
			['collectionId' => $collectionId],
		);
	}

	/**
	 * For an audience read before the job, after the change has landed: a failure there must not take the
	 * base event down with it, so it reads as an incomplete audience and the event goes without the flag.
	 *
	 * @param \Closure(): array{userIds: int[], complete: bool} $audience
	 * @return array{userIds: int[], complete: bool}
	 */
	public static function resolveAudience(\Closure $audience): array
	{
		try
		{
			return $audience();
		}
		catch (\Throwable $error)
		{
			Application::getInstance()->getExceptionHandler()->writeToLog($error);

			return ['userIds' => [], 'complete' => false];
		}
	}

	/**
	 * One send per reason for the lifetime of this instance: an operation announced in several jobs
	 * (one per chunk) shares one notifier, the first job resolves the audience and sends, the rest repeat
	 * its outcome.
	 *
	 * @param \Closure(): array{userIds: int[], complete: bool} $audience
	 */
	public function notifyOwnersOnce(string $reasonKey, \Closure $audience, int $collectionId): bool
	{
		if (!array_key_exists($reasonKey, $this->outcomeByReason))
		{
			// The job also carries the base event that every client relies on; a failed audience read must
			// not take it down, it only costs the skip.
			try
			{
				$this->outcomeByReason[$reasonKey] = $this->notifyOwners($audience(), $collectionId);
			}
			catch (\Throwable $error)
			{
				Application::getInstance()->getExceptionHandler()->writeToLog($error);
				$this->outcomeByReason[$reasonKey] = false;
			}
		}

		return $this->outcomeByReason[$reasonKey];
	}
}
