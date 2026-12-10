<?php

declare(strict_types=1);

namespace Bitrix\Note\Infrastructure\Controller;

use Bitrix\Main\Command\Exception\CommandException;
use Bitrix\Main\Engine\Controller;
use Bitrix\Main\Error;
use Bitrix\Main\Localization\Loc;
use Bitrix\Note\Internal\Model\FavoriteTable;
use Bitrix\Note\Internal\Repository\DocumentRepository;
use Bitrix\Note\Internal\Service\Favorite\FavoriteListService;
use Bitrix\Note\Internal\Service\RecycleBin\RecycleBinFilter;
use Bitrix\Note\Public\Command\AddFavoriteCommand;
use Bitrix\Note\Public\Command\MoveFavoriteCommand;
use Bitrix\Note\Public\Command\RemoveFavoriteCommand;
use Bitrix\Note\Public\Provider\FavoriteProvider;

/**
 * Personal favorites: composition and manual order of one user's list.
 *
 * Adding requires LEVEL_VIEW on the target - only something visible can be starred - plus the same
 * exclusions the listing applies: neither a collection's main document, nor a template, nor a trashed
 * document may become a bookmark. Removing and reordering check nothing: cleaning up and reordering one's own list
 * must stay possible after access to the object is gone.
 */
class FavoriteController extends Controller
{
	use TargetViewAccessTrait;

	public const ERROR_MAIN_DOCUMENT_NOT_ALLOWED = 'MAIN_DOCUMENT_NOT_ALLOWED';
	public const ERROR_TEMPLATE_NOT_ALLOWED = 'TEMPLATE_NOT_ALLOWED';
	public const ERROR_DOCUMENT_TRASHED = 'DOCUMENT_TRASHED';

	private const ALLOWED_ENTITY_TYPES = [
		FavoriteTable::ENTITY_TYPE_DOCUMENT,
		FavoriteTable::ENTITY_TYPE_COLLECTION,
	];

	protected function getDefaultPreFilters(): array
	{
		return array_merge(
			parent::getDefaultPreFilters(),
			[
				new ActionFilter\NoteAccess(),
			],
		);
	}

	/**
	 * One page of the caller's own list, ordered (POSITION DESC, ID DESC). The end of the
	 * list is `nextCursor === null` - never the number of returned rows, which a row whose object
	 * vanished between two queries may leave short.
	 *
	 * The list carries no filters: subscribed articles are a list of their own, served by
	 * SubscriptionController::listAction().
	 *
	 * $withCounts adds `counts` with both counters of the personal lists, exactly what the two count
	 * endpoints answer, so a list read needs no count reads after it.
	 *
	 * Side effect: the caller watches the bases behind the rows of the page, so a move inside one of
	 * them reaches every tab of theirs.
	 *
	 * @param array{position: int, id: int}|null $afterCursor
	 */
	public function listAction(
		int $limit = FavoriteListService::DEFAULT_LIMIT,
		?array $afterCursor = null,
		bool $withCounts = false,
	): ?array
	{
		$userId = (int)$this->getCurrentUser()->getId();
		if ($userId <= 0)
		{
			return null;
		}

		$provider = $this->createFavoriteProvider();
		$page = $provider->getPage($userId, $limit, $afterCursor);
		$provider->registerPullWatches($userId, $page['items']);
		if ($withCounts)
		{
			$page['counts'] = [
				'favorites' => self::countFor($userId),
				'subscriptions' => SubscriptionController::countFor($userId),
			];
		}

		return $page;
	}

	/**
	 * Capped row count of the caller's list; the cap is returned so the client can tell "at cap" from "more".
	 */
	public function countAction(): ?array
	{
		$userId = (int)$this->getCurrentUser()->getId();
		if ($userId <= 0)
		{
			return null;
		}

		return self::countFor($userId);
	}

	/**
	 * @return array{count: int, cap: int}
	 */
	public static function countFor(int $userId): array
	{
		$cap = FavoriteListService::COUNT_CAP;

		return [
			'count' => (new FavoriteProvider())->count($userId, $cap),
			'cap' => $cap,
		];
	}

	/**
	 * Adds the target to the caller's favorites. `position` is the ordinal of the insertion
	 * point (1 is the topmost row); without it the row goes on top. Idempotent.
	 *
	 * Side effect: the caller watches the base behind the added row, as if it came with a list page.
	 */
	public function addAction(string $entityType, int $entityId, ?int $position = null): ?array
	{
		$entityType = $this->normalizeEntityType($entityType);
		if ($entityType === null)
		{
			return null;
		}

		if (!$this->assertTargetViewAccess($entityType, $entityId))
		{
			return null;
		}

		if (
			$entityType === FavoriteTable::ENTITY_TYPE_DOCUMENT
			&& !$this->assertDocumentMayBeStarred($entityId)
		)
		{
			return null;
		}

		$userId = (int)$this->getCurrentUser()->getId();
		try
		{
			$result = (new AddFavoriteCommand($userId, $entityType, $entityId, $position))->run();
		}
		catch (CommandException)
		{
			$this->addError(new Error(Loc::getMessage('NOTE_FAVORITE_ADD_ERROR')));

			return null;
		}

		$data = $result->getData();
		if (is_array($data['item'] ?? null))
		{
			$this->createFavoriteProvider()->registerPullWatches($userId, [$data['item']]);
		}

		return $data;
	}

	/**
	 * Removes the target from the caller's favorites and returns what was taken away so a caller
	 * can put it back. The notification subscription on the same object is left untouched.
	 */
	public function removeAction(string $entityType, int $entityId): ?array
	{
		$entityType = $this->normalizeEntityType($entityType);
		if ($entityType === null)
		{
			return null;
		}

		$userId = (int)$this->getCurrentUser()->getId();
		try
		{
			$result = (new RemoveFavoriteCommand($userId, $entityType, $entityId))->run();
		}
		catch (CommandException)
		{
			$this->addError(new Error(Loc::getMessage('NOTE_FAVORITE_REMOVE_ERROR')));

			return null;
		}

		return $result->getData();
	}

	/**
	 * Reorders one row of the caller's list. `position` is the ordinal of the target
	 * insertion point.
	 */
	public function moveAction(string $entityType, int $entityId, ?int $position = null): ?array
	{
		$entityType = $this->normalizeEntityType($entityType);
		if ($entityType === null)
		{
			return null;
		}

		$userId = (int)$this->getCurrentUser()->getId();
		try
		{
			$result = (new MoveFavoriteCommand($userId, $entityType, $entityId, $position))->run();
		}
		catch (CommandException)
		{
			$this->addError(new Error(Loc::getMessage('NOTE_FAVORITE_MOVE_ERROR')));

			return null;
		}

		return $result->getData();
	}

	protected function createFavoriteProvider(): FavoriteProvider
	{
		return new FavoriteProvider();
	}

	private function normalizeEntityType(string $entityType): ?string
	{
		$normalized = mb_strtolower(trim($entityType));
		if (!in_array($normalized, self::ALLOWED_ENTITY_TYPES, true))
		{
			$this->addError(new Error(Loc::getMessage('NOTE_FAVORITE_INVALID_ENTITY_TYPE'), 'INVALID_ENTITY_TYPE'));

			return null;
		}

		return $normalized;
	}

	// The check itself lives in TargetViewAccessTrait - shared with SubscriptionController. Only the
	// favorites vocabulary of the entity type is resolved here.
	private function assertTargetViewAccess(string $entityType, int $entityId): bool
	{
		return $entityType === FavoriteTable::ENTITY_TYPE_DOCUMENT
			? $this->assertTargetDocumentViewAccess($entityId)
			: $this->assertTargetCollectionViewAccess($entityId);
	}

	/**
	 * Only a document a listing can display may be starred: FavoriteListService drops the
	 * collection's main document (the hidden carrier of the knowledge base description, edited in the
	 * "about" tab), templates and everything in the recycle bin, so a row on either would just hold a place in the
	 * personal list and carry a subscription. Refused with its own code - silence would look like
	 * success, and "not found" would be a lie about a document the user can open.
	 *
	 * Runs after the view check, so the state of an invisible document is never disclosed. Adding only:
	 * removing and reordering must stay possible whatever happened to the object.
	 */
	private function assertDocumentMayBeStarred(int $documentId): bool
	{
		$repository = new DocumentRepository();
		if ($repository->isTemplate($documentId))
		{
			$this->addError(new Error(
				Loc::getMessage('NOTE_FAVORITE_TEMPLATE_NOT_ALLOWED'),
				self::ERROR_TEMPLATE_NOT_ALLOWED,
			));

			return false;
		}

		if ($repository->isMainDocument($documentId))
		{
			$this->addError(new Error(
				Loc::getMessage('NOTE_FAVORITE_MAIN_DOCUMENT_NOT_ALLOWED'),
				self::ERROR_MAIN_DOCUMENT_NOT_ALLOWED,
			));

			return false;
		}

		if ((new RecycleBinFilter())->isInRecycleBin($documentId))
		{
			$this->addError(new Error(
				Loc::getMessage('NOTE_FAVORITE_DOCUMENT_TRASHED'),
				self::ERROR_DOCUMENT_TRASHED,
			));

			return false;
		}

		return true;
	}
}
