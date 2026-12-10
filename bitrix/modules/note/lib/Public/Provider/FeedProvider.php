<?php

declare(strict_types=1);

namespace Bitrix\Note\Public\Provider;

use Bitrix\Main\Type\DateTime;
use Bitrix\Note\Internal\Access\Service\DocumentAccessService;
use Bitrix\Note\Internal\Configuration;
use Bitrix\Note\Internal\Entity\History\Event;
use Bitrix\Note\Internal\Exceptions\AccessDeniedException;
use Bitrix\Note\Internal\Exceptions\DocumentNotFoundException;
use Bitrix\Note\Internal\Model\EventTable;
use Bitrix\Note\Internal\Repository\DocumentVersionRepository;
use Bitrix\Note\Internal\Repository\EventAuthorRepository;
use Bitrix\Note\Internal\Repository\EventRepository;
use Bitrix\Note\Internal\Service\History\AuthorResolver;
use Bitrix\Note\Internal\Service\History\EventLogService;
use Bitrix\Note\Internal\Service\History\EventVisibilityPolicy;
use Bitrix\Note\Internal\Service\User\IdentityColor;
use Bitrix\Note\Internal\Util\CursorDate;

/**
 * Reads the activity feed of one document. Role visibility
 * (MTX-01, EventVisibilityPolicy) is applied BEFORE the caller-supplied type
 * filter — the filter can only narrow what the role already sees, it never
 * widens it. Keyset pagination on the (CREATED_AT, ID) pair via
 * IX_NOTE_EVENT_FEED_TS, `limit+1` for hasNextPage (same shape as
 * DocumentProvider's other listings).
 */
final class FeedProvider
{
	private const EVENT_TYPE_CONTENT_CHANGED = 'content_changed';
	private const EVENT_TYPE_CREATED = 'created';

	// Lazily resolved (not a constructor default) to break the construction cycle
	// FeedProvider -> EventLogService -> HistoryPullGateway -> FeedProvider.
	private ?EventLogService $eventLogService;

	public function __construct(
		private readonly DocumentProvider $documentProvider = new DocumentProvider(),
		private readonly EventRepository $eventRepository = new EventRepository(),
		private readonly EventAuthorRepository $eventAuthorRepository = new EventAuthorRepository(),
		private readonly DocumentVersionRepository $versionRepository = new DocumentVersionRepository(),
		private readonly AuthorResolver $authorResolver = new AuthorResolver(),
		?EventLogService $eventLogService = null,
	)
	{
		$this->eventLogService = $eventLogService;
	}

	/**
	 * Enriches a single already-persisted event to the same actor/authors/versionAvailable
	 * tile shape used by listByDocument's items. Used by HistoryPullGateway to build the
	 * live-push payload for the history sidebar: no role/type filtering here (that only
	 * applies to a paginated read) — the tile is broadcast as-is to every tag watcher.
	 *
	 * @return array{
	 *   id: int, type: string, actor: ?array{id:int,name:string,avatar:?string,color:string},
	 *   createdAt: string, versionId: ?int, versionAvailable: bool,
	 *   restoredFrom: ?array{versionId:int, createdAt:string},
	 *   authors?: array<int, array{id:int,name:string,avatar:?string,color:string}>,
	 *   source?: array{type: string, id?: int}
	 * }
	 */
	public function enrichOne(Event $event): array
	{
		return $this->enrich([$event])[0];
	}

	/**
	 * @param string[] $types empty = "select all" (every role-allowed type); otherwise the
	 *                         intersection with the role's allowlist (a filter never widens
	 *                         visibility)
	 * @param array{createdAt?: string, id: int}|null $afterCursor opaque cursor echoed back
	 *                         from a previous nextCursor
	 * @return array{
	 *   events: array<int, array{
	 *     id: int, type: string, actor: ?array{id:int,name:string,avatar:?string,color:string},
	 *     createdAt: string, versionId: ?int, versionAvailable: bool,
	 *     restoredFrom: ?array{versionId:int, createdAt:string},
	 *     authors?: array<int, array{id:int,name:string,avatar:?string,color:string}>,
	 *     source?: array{type: string, id?: int}
	 *   }>,
	 *   nextCursor: ?array{createdAt: string, id: int},
	 *   allowedTypes: string[]
	 * }
	 * @throws DocumentNotFoundException
	 * @throws AccessDeniedException current user lacks LEVEL_VIEW on the document
	 */
	public function listByDocument(int $documentId, array $types, ?array $afterCursor, int $limit): array
	{
		$ownership = $this->documentProvider->getOwnershipInfo($documentId);
		if ($ownership === null)
		{
			throw new DocumentNotFoundException();
		}

		$snapshot = DocumentAccessService::getCurrentUserSnapshot(
			$documentId,
			$ownership['collectionId'],
			allowStates: [DocumentAccessService::STATE_ARCHIVED],
		);
		if (!$snapshot['canView'])
		{
			throw new AccessDeniedException();
		}

		$limit = max(1, min(200, $limit));
		$allowedTypes = EventVisibilityPolicy::allowedTypes($snapshot);
		$allowedTypesOut = array_values($allowedTypes);

		// First page only: lazily register the historical 'created' event for documents
		// that predate the history feature. Best-effort — a failure must not break reads.
		if ($afterCursor === null)
		{
			$this->backfillCreatedEvent($documentId, $ownership);
		}

		$typesFilter = $this->resolveTypesFilter($types, $allowedTypes);
		if (empty($typesFilter))
		{
			return ['events' => [], 'nextCursor' => null, 'allowedTypes' => $allowedTypesOut];
		}

		[$afterCreatedAt, $afterId] = $this->parseCursor($afterCursor);

		$rows = $this->eventRepository->listByEntity(
			EventTable::SCOPE_DOCUMENT,
			$documentId,
			$typesFilter,
			$afterCreatedAt,
			$afterId,
			$limit + 1,
		);

		$hasNextPage = count($rows) > $limit;
		$page = $hasNextPage ? array_slice($rows, 0, $limit) : $rows;

		$nextCursor = null;
		if ($hasNextPage && !empty($page))
		{
			/** @var Event $last */
			$last = end($page);
			$nextCursor = [
				'createdAt' => $last->getCreatedAt()->format('c'),
				'id' => (int)$last->getId(),
			];
		}

		return [
			'events' => $this->enrich($page),
			'nextCursor' => $nextCursor,
			'allowedTypes' => $allowedTypesOut,
		];
	}

	/**
	 * @param string[] $types
	 * @param string[] $allowedTypes
	 * @return string[]
	 */
	private function resolveTypesFilter(array $types, array $allowedTypes): array
	{
		$types = array_values(array_filter($types, 'is_string'));
		if (empty($types))
		{
			// Empty filter = "Select all" in the UI = the role's own allowlist, unfiltered.
			return $allowedTypes;
		}

		// Intersecting with the role allowlist both sanitizes unknown strings and enforces
		// that an explicit filter can only narrow visibility, never widen it.
		return array_values(array_intersect($allowedTypes, $types));
	}

	/**
	 * @param array{createdAt?: string, id?: int}|null $afterCursor
	 * @return array{0: ?DateTime, 1: ?int} [afterCreatedAt, afterId]
	 */
	private function parseCursor(?array $afterCursor): array
	{
		$id = isset($afterCursor['id']) ? (int)$afterCursor['id'] : 0;
		if ($id <= 0)
		{
			return [null, null];
		}

		return [CursorDate::parse($afterCursor['createdAt'] ?? null), $id];
	}

	private function backfillCreatedEvent(int $documentId, array $ownership): void
	{
		try
		{
			if (
				!Configuration::isActivityEnabled()
				|| $this->eventRepository->hasEventOfType(EventTable::SCOPE_DOCUMENT, $documentId, self::EVENT_TYPE_CREATED)
			)
			{
				return;
			}

			$createdBy = (int)($ownership['createdBy'] ?? 0);
			$createdAt = $ownership['createdAt'] ?? null;
			if ($createdBy <= 0 || !($createdAt instanceof DateTime))
			{
				return;
			}

			($this->eventLogService ??= new EventLogService())->recordHistorical(
				EventTable::SCOPE_DOCUMENT,
				$documentId,
				self::EVENT_TYPE_CREATED,
				$createdBy,
				$createdAt,
			);
		}
		catch (\Throwable)
		{
			// Best-effort backfill: never let a history-registration failure break the read.
		}
	}

	/**
	 * actor + co-authors resolved batched for the whole page (one query
	 * for users, one for co-author rows), plus a batched read of version dates that serves both
	 * versionAvailable and the restore signature.
	 *
	 * @param Event[] $events
	 * @return array<int, array>
	 */
	private function enrich(array $events): array
	{
		if (empty($events))
		{
			return [];
		}

		$eventIds = array_map(static fn(Event $event): int => (int)$event->getId(), $events);
		$authorIdsByEvent = $this->eventAuthorRepository->getAuthorIdsByEventIds($eventIds);

		$userIds = [];
		foreach ($events as $event)
		{
			if ($event->getEventType() !== self::EVENT_TYPE_CONTENT_CHANGED)
			{
				$userIds[] = (int)$event->getUserId();
			}
		}
		foreach ($authorIdsByEvent as $ids)
		{
			array_push($userIds, ...$ids);
		}
		$resolvedUsers = $this->authorResolver->resolve($userIds);

		$versionIds = [];
		foreach ($events as $event)
		{
			if ($event->getEventType() !== self::EVENT_TYPE_CONTENT_CHANGED)
			{
				continue;
			}

			if ($event->getVersionId() !== null)
			{
				$versionIds[] = $event->getVersionId();
			}

			if ($event->getRestoredFromVersionId() !== null)
			{
				$versionIds[] = $event->getRestoredFromVersionId();
			}
		}
		// enrich() always gets events of one document: a page of its feed or a single pushed event.
		$documentId = (int)$events[array_key_first($events)]->getEntityId();
		$versionDates = $this->versionRepository->createdAtByIds($documentId, $versionIds);

		$serviceMoments = [];
		foreach ($events as $event)
		{
			if ($event->getEventType() !== self::EVENT_TYPE_CONTENT_CHANGED)
			{
				$serviceMoments[(int)$event->getId()] = $event->getCreatedAt();
			}
		}
		$serviceStates = [];
		if ($serviceMoments !== [])
		{
			$serviceStates = $this->resolveServiceStates($documentId, $serviceMoments, count($events));
		}

		$result = [];
		foreach ($events as $event)
		{
			$eventId = (int)$event->getId();
			$versionId = $event->getVersionId();
			$openVersion = $this->resolveOpenVersion($event, $versionId, $versionDates, $serviceStates);

			$item = [
				'id' => $eventId,
				'type' => $event->getEventType(),
				'actor' => $this->resolveActor($event, $resolvedUsers),
				'createdAt' => $event->getCreatedAt()->format('c'),
				'versionId' => $versionId,
				'versionAvailable' => $versionId !== null && isset($versionDates[$versionId]),
				'openVersionId' => $openVersion['id'],
				'openVersionCreatedAt' => $openVersion['createdAt'],
				'restoredFrom' => $this->resolveRestoredFrom($event, $versionDates),
			];

			if ($event->getEventType() === self::EVENT_TYPE_CONTENT_CHANGED)
			{
				$authorIds = $authorIdsByEvent[$eventId] ?? [];
				$item['authors'] = array_values(array_map(
					fn(int $id): array => $resolvedUsers[$id] ?? $this->fallbackActor($id),
					$authorIds,
				));
			}

			if ($event->getSource() !== null)
			{
				$item['source'] = $event->getSource()->toArray();
			}

			$result[] = $item;
		}

		return $result;
	}

	/**
	 * The snapshot each service event opens: the state of the document at the moment of the event.
	 *
	 * The content change logged last before the event says where to look. A clearing there means the
	 * document was empty then, and an empty state has no snapshot to open; otherwise its snapshot is the
	 * start of the search, which keeps it off the number of versions the document has. A change dated
	 * after the event (the event was backfilled with a past date) says nothing about it.
	 *
	 * @param array<int, DateTime> $serviceMoments event id => its date
	 * @return array<int, array{id: int, createdAt: DateTime}>
	 */
	private function resolveServiceStates(int $documentId, array $serviceMoments, int $pageSize): array
	{
		// The changes between the page's events are on the page too: one read of as many reaches them all.
		$latestChanges = $this->eventRepository->getLatestOfTypeBefore(
			EventTable::SCOPE_DOCUMENT,
			$documentId,
			self::EVENT_TYPE_CONTENT_CHANGED,
			array_keys($serviceMoments),
			$pageSize + 1,
		);

		$moments = [];
		$startVersionIds = [];
		foreach ($serviceMoments as $eventId => $moment)
		{
			$change = $latestChanges[$eventId] ?? null;
			if ($change !== null && $change['createdAt']->getTimestamp() <= $moment->getTimestamp())
			{
				if ($change['versionId'] === null)
				{
					continue;
				}

				$startVersionIds[$eventId] = $change['versionId'];
			}

			$moments[$eventId] = $moment;
		}

		return $this->versionRepository->versionStateAtMoments($documentId, $moments, $startVersionIds);
	}

	/**
	 * The snapshot a row opens, and its date — the one the plate above the document names, so the
	 * caption never announces a time other than the one on screen.
	 *
	 * A content change opens the snapshot it wrote itself, and only while that snapshot is still
	 * there: once the TTL agent has cleaned it the row carries an error and must stay shut rather
	 * than quietly show the neighbouring version instead. Any other event opens the state the
	 * document stood on when it happened, which is a snapshot written by some earlier change.
	 *
	 * Both come back null when there is nothing to open — an event older than the document's first
	 * snapshot, or a content change whose own snapshot is gone.
	 *
	 * @param array<int, DateTime> $versionDates
	 * @param array<int, array{id: int, createdAt: DateTime}> $serviceStates
	 * @return array{id: ?int, createdAt: ?string}
	 */
	private function resolveOpenVersion(
		Event $event,
		?int $versionId,
		array $versionDates,
		array $serviceStates,
	): array
	{
		if ($event->getEventType() === self::EVENT_TYPE_CONTENT_CHANGED)
		{
			if ($versionId === null || !isset($versionDates[$versionId]))
			{
				return ['id' => null, 'createdAt' => null];
			}

			return [
				'id' => $versionId,
				'createdAt' => $versionDates[$versionId]->format('c'),
			];
		}

		$state = $serviceStates[(int)$event->getId()] ?? null;
		if ($state === null)
		{
			return ['id' => null, 'createdAt' => null];
		}

		return [
			'id' => $state['id'],
			'createdAt' => $state['createdAt']->format('c'),
		];
	}

	/**
	 * The source version of a restore, for the "restored the version of {date}" signature. Only an
	 * event of a content change can carry it, and only the restore path ever writes it.
	 *
	 * The date comes from the source version's own row while it lives, and from the event once the
	 * TTL agent has cleaned that row: a restore stays a restore for as long as its event does. Events
	 * written before the date was kept with them lose the signature together with the version.
	 *
	 * @param array<int, DateTime> $versionDates
	 * @return array{versionId: int, createdAt: string}|null
	 */
	private function resolveRestoredFrom(Event $event, array $versionDates): ?array
	{
		if ($event->getEventType() !== self::EVENT_TYPE_CONTENT_CHANGED)
		{
			return null;
		}

		$sourceVersionId = $event->getRestoredFromVersionId();
		if ($sourceVersionId === null)
		{
			return null;
		}

		$sourceCreatedAt = $versionDates[$sourceVersionId] ?? $event->getRestoredFromCreatedAt();
		if ($sourceCreatedAt === null)
		{
			return null;
		}

		return [
			'versionId' => $sourceVersionId,
			'createdAt' => $sourceCreatedAt->format('c'),
		];
	}

	/**
	 * A content change is described by its authors alone, events written before that rule included:
	 * their USER_ID is whoever compacted or saved, who may have edited nothing.
	 *
	 * @param array<int, array{id:int,name:string,avatar:?string,color:string}> $resolvedUsers
	 * @return array{id:int,name:string,avatar:?string,color:string}|null
	 */
	private function resolveActor(Event $event, array $resolvedUsers): ?array
	{
		if ($event->getEventType() === self::EVENT_TYPE_CONTENT_CHANGED)
		{
			return null;
		}

		$userId = (int)$event->getUserId();

		return $resolvedUsers[$userId] ?? $this->fallbackActor($userId);
	}

	/**
	 * Defensive fallback only — AuthorResolver::resolve() is expected to return an
	 * entry for every id it is given, so this branch should not normally trigger.
	 *
	 * @return array{id: int, name: string, avatar: null, color: string}
	 */
	private function fallbackActor(int $id): array
	{
		return ['id' => $id, 'name' => '', 'avatar' => null, 'color' => IdentityColor::forAuthor($id)];
	}
}
