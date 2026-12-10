<?php

declare(strict_types=1);

namespace Bitrix\Note\Public\Command;

use Bitrix\Main\Application;
use Bitrix\Main\Command\AbstractCommand;
use Bitrix\Main\Result;
use Bitrix\Note\Internal\Service\Collaboration\PushNotificationService;
use Bitrix\Note\Internal\Service\Collection\CollectionService;
use Bitrix\Note\Internal\Service\PersonalList\PersonalListAudienceResolver;

/**
 * The create_collection analytics event is deliberately NOT sent from here. Every caller knows the
 * composition of the fresh collection better than the command does: the web permission dialog counts
 * the members the user picked before the collection existed, the importer names the source tool. A
 * send from here would either double-count the web path or replace those numbers with a guess.
 */
class CreateCollectionCommand extends AbstractCommand
{
	private readonly string $name;
	private readonly int $createdBy;
	private readonly int $position;
	private readonly string|int|null $policyLevel;
	private readonly ?array $permissions;
	private readonly CollectionService $collectionService;
	private readonly PushNotificationService $pushService;
	private readonly PersonalListAudienceResolver $audienceResolver;

	public function __construct(
		string $name,
		int $createdBy,
		int $position = 0,
		string|int|null $policyLevel = null,
		?array $permissions = null,
		?CollectionService $collectionService = null,
		?PushNotificationService $pushService = null,
		?PersonalListAudienceResolver $audienceResolver = null,
	)
	{
		$this->name = $name;
		$this->createdBy = $createdBy;
		$this->position = $position;
		$this->policyLevel = $policyLevel;
		$this->permissions = $permissions;
		$this->collectionService = $collectionService ?? new CollectionService();
		$this->pushService = $pushService ?? new PushNotificationService();
		$this->audienceResolver = $audienceResolver ?? new PersonalListAudienceResolver();
	}

	protected function execute(): Result
	{
		$collection = $this->collectionService->create(
			$this->name,
			$this->createdBy,
			$this->position,
			$this->policyLevel,
			$this->permissions,
		);

		$this->emitCollectionCreate((int)$collection->getId());

		$result = new Result();
		$result->setData(['collection' => $collection]);

		return $result;
	}

	/**
	 * New clients learn about the base from the addressed copy and skip the global one once it says every
	 * grantee was reached; old clients keep reading the global copy as before.
	 */
	private function emitCollectionCreate(int $collectionId): void
	{
		$pushService = $this->pushService;
		$audienceResolver = $this->audienceResolver;
		$creatorId = $this->createdBy;
		$permissions = $this->permissions;

		$pushService->dispatchAfterCommit(static function () use (
			$pushService, $audienceResolver, $collectionId, $creatorId, $permissions,
		): void {
			// The global copy below is what every client relies on; a failed audience read only costs the skip.
			try
			{
				$audience = $audienceResolver->forCollectionCreate($collectionId, $creatorId, $permissions);
				$granteesNotified = $audience['complete'] && $pushService->queueToUserChannels(
					$audience['userIds'],
					'personalCollectionCreate',
					['collectionId' => $collectionId],
				);
			}
			catch (\Throwable $error)
			{
				Application::getInstance()->getExceptionHandler()->writeToLog($error);
				$granteesNotified = false;
			}

			$pushService->sendGlobal(
				'collectionCreate',
				['collectionId' => $collectionId] + ($granteesNotified ? ['granteesNotified' => true] : []),
			);
		});
	}
}
