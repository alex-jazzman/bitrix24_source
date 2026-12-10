<?php

declare(strict_types=1);

namespace Bitrix\Note\Public\Command;

use Bitrix\Main\Command\AbstractCommand;
use Bitrix\Main\Result;
use Bitrix\Note\Internal\Access\Service\DocumentAccessService;
use Bitrix\Note\Internal\Access\Service\CollectionAccessService;
use Bitrix\Note\Internal\Entity\EmojiValue;
use Bitrix\Note\Internal\Exceptions\DocumentArchivedException;
use Bitrix\Note\Internal\Exceptions\DocumentInRecycleBinException;
use Bitrix\Note\Internal\Exceptions\DocumentNotFoundException;
use Bitrix\Note\Internal\Repository\DocumentRepository;
use Bitrix\Note\Internal\Service\Collaboration\PushNotificationService;
use Bitrix\Note\Internal\Service\RecycleBin\RecycleBinFilter;

/**
 * Sets or removes the emoji of a document. It is a look of the document, not an edit of it: no version,
 * dates, history, notifications, domain events, links or search index, only the column and the push to
 * those who see the document in a tree.
 */
class SetDocumentEmojiCommand extends AbstractCommand
{
	private readonly DocumentRepository $repository;
	private readonly RecycleBinFilter $recycleBinFilter;
	private readonly PushNotificationService $pushService;

	public function __construct(
		private readonly int $documentId,
		private readonly ?string $emoji,
		private readonly int $userId,
		?DocumentRepository $repository = null,
		?RecycleBinFilter $recycleBinFilter = null,
		?PushNotificationService $pushService = null,
	)
	{
		$this->repository = $repository ?? new DocumentRepository();
		$this->recycleBinFilter = $recycleBinFilter ?? new RecycleBinFilter();
		$this->pushService = $pushService ?? new PushNotificationService();
	}

	protected function execute(): Result
	{
		if ($this->recycleBinFilter->isInRecycleBin($this->documentId))
		{
			throw new DocumentInRecycleBinException();
		}

		$existing = $this->repository->getMetaById($this->documentId, useCache: false);
		if ($existing === null)
		{
			throw new DocumentNotFoundException();
		}

		if ($existing->getIsArchived())
		{
			throw new DocumentArchivedException();
		}

		$collectionId = (int)$existing->getCollectionId();
		CollectionAccessService::assertCollectionAcceptsWrites($collectionId);

		$emoji = EmojiValue::normalize($this->emoji);
		$changed = $emoji !== $this->repository->getEmojiById($this->documentId);

		if ($changed)
		{
			$this->repository->updatePartial($this->documentId, ['EMOJI' => $emoji]);
			$this->emitDocumentUpdate(
				$collectionId,
				$emoji,
				DocumentAccessService::resolveKind($this->documentId) === DocumentAccessService::KIND_TEMPLATE,
			);
		}

		$result = new Result();
		$result->setData([
			'emoji' => $emoji,
			'changed' => $changed,
			'collectionId' => $collectionId,
		]);

		return $result;
	}

	/**
	 * The audience of a rename. No title in the payload: a late emoji push must not roll back a rename
	 * that overtook it.
	 *
	 * A template is in no tree and has no grantees: only those who have it open hear of its new emoji.
	 */
	private function emitDocumentUpdate(int $collectionId, ?string $emoji, bool $isTemplate): void
	{
		$documentId = $this->documentId;
		$initiatorUserId = $this->userId;
		$pushService = $this->pushService;

		if ($isTemplate)
		{
			$pushService->dispatchAfterCommit(static function () use (
				$pushService,
				$documentId,
				$collectionId,
				$emoji,
				$initiatorUserId,
			): void {
				$pushService->sendToDocument(
					$documentId,
					'documentUpdate',
					['documentId' => $documentId, 'collectionId' => $collectionId, 'emoji' => $emoji],
					$initiatorUserId,
				);
			});

			return;
		}

		$pushService->notifyDocumentGrantees(
			$collectionId,
			[$documentId],
			$initiatorUserId,
			'documentUpdate',
			['documentId' => $documentId, 'emoji' => $emoji],
		);

		$pushService->dispatchAfterCommit(static function () use (
			$pushService,
			$documentId,
			$collectionId,
			$emoji,
			$initiatorUserId,
		): void {
			$payload = [
				'documentId' => $documentId,
				'collectionId' => $collectionId,
				'emoji' => $emoji,
			];
			$pushService->sendToCollection($collectionId, 'documentUpdate', $payload, $initiatorUserId);
			$pushService->sendToDocument($documentId, 'documentUpdate', $payload, $initiatorUserId);
		});
	}
}
