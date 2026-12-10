<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Integration\Pull;

use Bitrix\Main\Loader;
use Bitrix\Note\Internal\Access\Service\DocumentAccessService;
use Bitrix\Note\Internal\Configuration;
use Bitrix\Note\Internal\Service\Collaboration\PushNotificationService;

/**
 * A channel of a document carries its content - the patches, the presence, the history - to whoever
 * opened it, and the pull module asks nobody's rights before it sends. So when a reader loses the
 * document, its subscriptions to the content are taken away here, and the open pages are told to read
 * their rights anew; the channel of the rights itself stays, it is how they learn it.
 */
class DocumentWatchRevoker
{
	public function __construct(
		private readonly PushNotificationService $pushService = new PushNotificationService(),
	)
	{
	}

	public function revokeLostReaders(int $documentId, int $collectionId): void
	{
		if ($documentId <= 0 || !Loader::includeModule('pull'))
		{
			return;
		}

		$tags = [
			'NOTE_DOC_' . $documentId,
			'NOTE_DOC_AWARE_' . $documentId,
			HistoryPullGateway::watchTag($documentId),
		];
		$canRead = [];
		foreach ($tags as $tag)
		{
			foreach (\CPullWatch::getUsersByTag($tag) as $userId)
			{
				$userId = (int)$userId;
				$canRead[$userId] ??= DocumentAccessService::canViewDocumentContent($documentId, $collectionId, $userId);
				if (!$canRead[$userId])
				{
					\CPullWatch::Delete($userId, $tag);
				}
			}
		}

		if (Configuration::isAccessCascadeBroadcastEnabled())
		{
			$this->pushService->sendByTag(
				'NOTE_DOC_' . $documentId . '_ACL',
				'documentCapabilities',
				['documentId' => $documentId],
			);
		}
	}
}
