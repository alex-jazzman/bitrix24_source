<?php

declare(strict_types=1);

namespace Bitrix\Note\Public\Command;

use Bitrix\Main\Command\AbstractCommand;
use Bitrix\Main\Result;
use Bitrix\Note\Internal\Access\Service\CollectionAccessService;
use Bitrix\Note\Internal\Entity\EmojiValue;
use Bitrix\Note\Internal\Exceptions\CollectionNotFoundException;
use Bitrix\Note\Internal\Repository\CollectionRepository;
use Bitrix\Note\Internal\Service\Collaboration\PushNotificationService;
use Bitrix\Note\Internal\Service\Template\TemplatesCollection;

/**
 * Sets or removes the emoji of a knowledge base. It is a look of the base, not a change of it: no dates,
 * history, notifications or events, only the column and the push to the other viewers of the base.
 */
class SetCollectionEmojiCommand extends AbstractCommand
{
	private readonly CollectionRepository $repository;
	private readonly PushNotificationService $pushService;

	public function __construct(
		private readonly int $collectionId,
		private readonly ?string $emoji,
		private readonly int $userId,
		?CollectionRepository $repository = null,
		?PushNotificationService $pushService = null,
	)
	{
		$this->repository = $repository ?? new CollectionRepository();
		$this->pushService = $pushService ?? new PushNotificationService();
	}

	protected function execute(): Result
	{
		TemplatesCollection::assertNotTemplates($this->collectionId);

		CollectionAccessService::assertCollectionAcceptsWrites($this->collectionId);

		if (!$this->repository->exists($this->collectionId))
		{
			throw new CollectionNotFoundException();
		}

		$emoji = EmojiValue::normalize($this->emoji);
		$changed = $emoji !== $this->repository->getEmojiById($this->collectionId);

		if ($changed)
		{
			$this->repository->updateEmoji($this->collectionId, $emoji);
			$this->emitCollectionUpdate($emoji);
		}

		$result = new Result();
		$result->setData([
			'emoji' => $emoji,
			'changed' => $changed,
		]);

		return $result;
	}

	private function emitCollectionUpdate(?string $emoji): void
	{
		$collectionId = $this->collectionId;
		$initiatorUserId = $this->userId;
		$pushService = $this->pushService;

		// No name in the payload: a late emoji push must not roll back a rename that overtook it.
		$pushService->dispatchAfterCommit(static function () use (
			$pushService,
			$collectionId,
			$emoji,
			$initiatorUserId,
		): void {
			$pushService->sendToCollection(
				$collectionId,
				'collectionUpdate',
				[
					'collectionId' => $collectionId,
					'emoji' => $emoji,
				],
				$initiatorUserId,
			);
		});
	}
}
