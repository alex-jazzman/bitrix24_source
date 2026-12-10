<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Sidebar;

use Bitrix\Main\Context;
use Bitrix\Main\Type\DateTime;
use Bitrix\Note\Internal\Access\Service\CollectionAccessService;
use Bitrix\Note\Internal\Service\Collaboration\PushNotificationService;
use Bitrix\Note\Internal\Service\History\ViewTrackingService;

/**
 * What takes rows of the "shared with me" section out of the new ones, and the personal push that tells
 * every tab of the reader: {count, cap, read?: id[]}. The count is the whole of the section's new rows, so
 * a tab that missed a push is put right by the next one.
 */
final class SharedSectionReadService
{
	public const COMMAND_UNREAD_CHANGED = 'sharedUnreadChanged';
	// Readers recounted after one change of access; past it their count comes with the next page load.
	private const NOTIFY_LIMIT = 20;

	public function __construct(
		private readonly AccessibleTreeService $treeService = new AccessibleTreeService(),
		private readonly SharedUnreadService $unreadService = new SharedUnreadService(),
		private readonly ViewTrackingService $viewTracking = new ViewTrackingService(),
		private readonly PushNotificationService $pushService = new PushNotificationService(),
	) {}

	/**
	 * The reader opened the document from the interface. The view is recorded here and not only on joining
	 * the co-editing: a reader of a markdown document never joins it.
	 */
	public function markOpened(int $userId, int $documentId): void
	{
		if ($userId <= 0 || $documentId <= 0)
		{
			return;
		}

		try
		{
			$accessCodes = CollectionAccessService::buildUserAccessCodes($userId);
			$wasUnread = $this->treeService->isUnreadRow($userId, $accessCodes, $documentId);
			$this->viewTracking->track($documentId, $userId);
			if ($wasUnread)
			{
				$this->send($userId, $this->treeService->countUnread($userId, $accessCodes), [$documentId]);
			}
		}
		catch (\Throwable)
		{
			// Best-effort, as the view itself: the opening of the document must not fail on it.
		}
	}

	public function markAllSeen(int $userId): void
	{
		if ($userId <= 0)
		{
			return;
		}

		$this->unreadService->markAllSeen($userId);
		// Other pages of the reader hold rows flagged new; the count alone does not tell them which to clear.
		$this->send($userId, 0, allRead: true);
	}

	/**
	 * Access of these readers changed: their count is taken anew once the change is committed. The rows
	 * themselves come with the re-read of the section the access cascade already asks for.
	 *
	 * @param int[] $userIds
	 */
	public function notifyAccessChanged(array $userIds): void
	{
		$userIds = array_slice(array_values(array_unique(array_filter(
			array_map('intval', $userIds),
			static fn(int $id): bool => $id > 0,
		))), 0, self::NOTIFY_LIMIT);
		if ($userIds === [])
		{
			return;
		}

		// A reader who has never read the section gets the mark here, and a mark written now would fall in
		// the same second as the grant and hide it: everything before this request is what is seen.
		$requestTime = (int)(Context::getCurrent()?->getServer()->get('REQUEST_TIME') ?: time());
		$firstMark = DateTime::createFromTimestamp($requestTime - 1);

		$treeService = $this->treeService;
		$this->pushService->dispatchAfterCommit(function () use ($treeService, $userIds, $firstMark): void {
			foreach ($userIds as $userId)
			{
				try
				{
					$accessCodes = CollectionAccessService::buildUserAccessCodes($userId);
					$this->send($userId, $treeService->countUnread($userId, $accessCodes, $firstMark));
				}
				catch (\Throwable)
				{
					// One reader's count must not keep it from the others; theirs comes with the next load.
				}
			}
		});
	}

	/**
	 * @param int[] $read
	 */
	private function send(int $userId, int $count, array $read = [], bool $allRead = false): void
	{
		$params = ['count' => $count, 'cap' => SharedUnreadService::COUNT_CAP];
		if ($read !== [])
		{
			$params['read'] = $read;
		}
		if ($allRead)
		{
			$params['allRead'] = true;
		}

		$this->pushService->sendToUserChannel($userId, self::COMMAND_UNREAD_CHANGED, $params);
	}
}
