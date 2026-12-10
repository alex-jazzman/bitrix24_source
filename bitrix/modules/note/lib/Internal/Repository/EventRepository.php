<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Repository;

use Bitrix\Main\Application;
use Bitrix\Main\ORM\Fields\ExpressionField;
use Bitrix\Main\ORM\Query\Query;
use Bitrix\Main\Repository\Exception\PersistenceException;
use Bitrix\Main\Type\DateTime;
use Bitrix\Note\Internal\Entity\History\Event;
use Bitrix\Note\Internal\Entity\History\Source;
use Bitrix\Note\Internal\Entity\History\SourceType;
use Bitrix\Note\Internal\Model\EventTable;
use UnexpectedValueException;

class EventRepository
{
	/**
	 * Every column hydrate() reads: a select missing one of them would silently
	 * produce an entity with that field emptied.
	 */
	private const FEED_ROW_SELECT = [
		'ID',
		'SCOPE',
		'ENTITY_ID',
		'EVENT_TYPE',
		'USER_ID',
		'VERSION_ID',
		'SOURCE_TYPE',
		'SOURCE_ID',
		'RESTORED_FROM_VERSION_ID',
		'RESTORED_FROM_CREATED_AT',
		'CREATED_AT',
	];

	/**
	 * The newest event of one type of each entity, as listByEntity() with a limit of one reads it for a single
	 * entity: events of a type written with the current time grow by date and by id together, so the newest
	 * is the one with the largest id. MAX(ID) per ENTITY_ID is read from IX_NOTE_EVENT_TYPE
	 * (SCOPE, ENTITY_ID, EVENT_TYPE, ID) alone, then the rows by the primary key. Two queries on purpose:
	 * MySQL does not turn `ID IN (SELECT MAX(ID) ... GROUP BY)` into a semi-join and scans the whole index
	 * of the outer table for it (54 ms on 325k events against 0.5 ms for the pair).
	 *
	 * @param int[] $entityIds
	 * @return array<int, array{id: int, createdAt: DateTime}> keyed by entity id
	 */
	public function getLatestOfTypeByEntities(string $scope, string $type, array $entityIds): array
	{
		$result = [];
		foreach (array_chunk(self::normalizeIds($entityIds), 300) as $ids)
		{
			$latestIds = array_map('intval', array_column(EventTable::query()
				->registerRuntimeField(new ExpressionField('LAST_EVENT_ID', 'MAX(%s)', ['ID']))
				->setSelect(['LAST_EVENT_ID'])
				->where('SCOPE', $scope)
				->where('EVENT_TYPE', $type)
				->whereIn('ENTITY_ID', $ids)
				->setGroup(['ENTITY_ID'])
				->fetchAll(), 'LAST_EVENT_ID'));
			if ($latestIds === [])
			{
				continue;
			}

			$rows = EventTable::query()
				->setSelect(['ID', 'ENTITY_ID', 'CREATED_AT'])
				->whereIn('ID', $latestIds)
				->fetchAll()
			;
			foreach ($rows as $row)
			{
				$result[(int)$row['ENTITY_ID']] = ['id' => (int)$row['ID'], 'createdAt' => $row['CREATED_AT']];
			}
		}

		return $result;
	}

	/**
	 * @throws PersistenceException
	 */
	public function save(Event $event): int
	{
		$source = $event->getSource();
		$result = EventTable::add([
			'SCOPE' => $event->getScope(),
			'ENTITY_ID' => $event->getEntityId(),
			'EVENT_TYPE' => $event->getEventType(),
			'USER_ID' => $event->getUserId(),
			'VERSION_ID' => $event->getVersionId(),
			'SOURCE_TYPE' => $source?->type->value,
			'SOURCE_ID' => $source?->id,
			'RESTORED_FROM_VERSION_ID' => $event->getRestoredFromVersionId(),
			'RESTORED_FROM_CREATED_AT' => $event->getRestoredFromCreatedAt(),
			'CREATED_AT' => $event->getCreatedAt(),
		]);

		if (!$result->isSuccess())
		{
			throw new PersistenceException(
				'Unable to save event: ' . implode(', ', $result->getErrorMessages()),
			);
		}

		return (int)$result->getId();
	}

	/**
	 * @param int[] $documentIds
	 * @return int[] ids of SCOPE=document events for the given document ids
	 */
	public function getIdsByDocumentIds(array $documentIds): array
	{
		$normalized = self::normalizeIds($documentIds);
		if (empty($normalized))
		{
			return [];
		}

		$rows = EventTable::query()
			->setSelect(['ID'])
			->where('SCOPE', EventTable::SCOPE_DOCUMENT)
			->whereIn('ENTITY_ID', $normalized)
			->fetchAll()
		;

		return array_map(static fn(array $row): int => (int)$row['ID'], $rows);
	}

	/**
	 * Keyset page of events for one entity, newest first - ordered by
	 * (CREATED_AT DESC, ID DESC) via IX_NOTE_EVENT_FEED_TS so a backfilled event
	 * (old CREATED_AT, new ID) lands at its historical position, not on top.
	 * $eventTypes is the already role+type-filtered allowlist (see FeedProvider);
	 * an empty list means "nothing is visible", not "no filter".
	 *
	 * Cursor: the (CREATED_AT, ID) pair of the last row of the previous page. A
	 * legacy id-only cursor (no createdAt) degrades to a plain ID keyset — still
	 * makes forward progress, only its ordering against backfilled rows is loose.
	 *
	 * @param string[] $eventTypes
	 * @return Event[]
	 */
	public function listByEntity(
		string $scope,
		int $entityId,
		array $eventTypes,
		?DateTime $afterCreatedAt,
		?int $afterId,
		int $limit,
	): array
	{
		if ($entityId <= 0 || $limit <= 0 || empty($eventTypes))
		{
			return [];
		}

		$query = EventTable::query()
			->setSelect(self::FEED_ROW_SELECT)
			->where('SCOPE', $scope)
			->where('ENTITY_ID', $entityId)
			->whereIn('EVENT_TYPE', array_values(array_unique($eventTypes)))
			->addOrder('CREATED_AT', 'DESC')
			->addOrder('ID', 'DESC')
			->setLimit($limit)
		;

		if ($afterId !== null && $afterId > 0)
		{
			if ($afterCreatedAt !== null)
			{
				$query->where(Query::filter()->logic('or')
					->where('CREATED_AT', '<', $afterCreatedAt)
					->where(Query::filter()
						->where('CREATED_AT', $afterCreatedAt)
						->where('ID', '<', $afterId),
					),
				);
			}
			else
			{
				$query->where('ID', '<', $afterId);
			}
		}

		$rows = $query->fetchAll();

		return array_map(self::hydrate(...), $rows);
	}

	/**
	 * Point exists-check for the lazy 'created' backfill (FeedProvider): does this
	 * entity already have an event of the given type? Reads via IX_NOTE_EVENT_TYPE.
	 */
	public function hasEventOfType(string $scope, int $entityId, string $type): bool
	{
		if ($entityId <= 0 || $type === '')
		{
			return false;
		}

		$row = EventTable::query()
			->setSelect(['ID'])
			->where('SCOPE', $scope)
			->where('ENTITY_ID', $entityId)
			->where('EVENT_TYPE', $type)
			->setLimit(1)
			->fetch()
		;

		return $row !== false;
	}

	/**
	 * Version id of the newest event of the given type, wrapped so a missing event ("no such
	 * event") is distinguishable from an event that carries no version (VERSION_ID is NULL). Used by
	 * compaction to reconstruct the last settled state: clearing a document records an event without a
	 * version, and the version table alone would still show the text from before the clearing.
	 *
	 * [M4] Served by IX_NOTE_EVENT_TYPE (SCOPE, ENTITY_ID, EVENT_TYPE, ID): the three equality columns
	 * leave the scan ordered by ID, so the newest row of the type is the first one read. Without
	 * EVENT_TYPE in the index this walked the document's whole feed backwards on every compaction.
	 *
	 * @return array{found: bool, versionId: int|null}
	 */
	public function getLatestVersionIdOfType(string $scope, int $entityId, string $type): array
	{
		if ($entityId <= 0 || $type === '')
		{
			return ['found' => false, 'versionId' => null];
		}

		$row = EventTable::query()
			->setSelect(['VERSION_ID'])
			->where('SCOPE', $scope)
			->where('ENTITY_ID', $entityId)
			->where('EVENT_TYPE', $type)
			->addOrder('ID', 'DESC')
			->setLimit(1)
			->fetch()
		;
		if ($row === false)
		{
			return ['found' => false, 'versionId' => null];
		}

		return [
			'found' => true,
			'versionId' => $row['VERSION_ID'] === null ? null : (int)$row['VERSION_ID'],
		];
	}

	/**
	 * For each of the given events, the newest event of $type logged before it: its snapshot (null for a
	 * content change without one, that is a clearing) and its date. An event with nothing of $type logged
	 * before it is absent from the result.
	 *
	 * One read of the newest $batchSize events of $type before the newest given event answers every given
	 * event it reaches: on a feed page that is usually all of them, because the changes between the
	 * page's own events are on the page too. Events the batch does not reach (a page narrowed to other
	 * types, with long runs of changes between its events) are answered all together: one read of their
	 * predecessors' ids, each a seek on IX_NOTE_EVENT_TYPE, and one read of those rows. However many gaps
	 * the page holds, it costs at most three queries.
	 *
	 * "Before" is by ID, not by date: an event backfilled with a past date may get an answer newer than
	 * itself, so the caller has to compare the dates.
	 *
	 * @param int[] $eventIds
	 * @return array<int, array{versionId: ?int, createdAt: DateTime}> keyed by the given event id
	 */
	public function getLatestOfTypeBefore(
		string $scope,
		int $entityId,
		string $type,
		array $eventIds,
		int $batchSize,
	): array
	{
		$normalized = self::normalizeIds($eventIds);
		if ($entityId <= 0 || $type === '' || $normalized === [])
		{
			return [];
		}

		rsort($normalized);
		$batchSize = max(1, $batchSize);
		$batch = $this->readLatestOfTypeBefore($scope, $entityId, $type, $normalized[0], $batchSize);
		$batchReachesFirst = count($batch) < $batchSize;

		$result = [];
		$unreached = [];
		$position = 0;
		foreach ($normalized as $eventId)
		{
			while (isset($batch[$position]) && $batch[$position]['id'] >= $eventId)
			{
				$position++;
			}

			if (isset($batch[$position]))
			{
				$found = $batch[$position];
				$result[$eventId] = ['versionId' => $found['versionId'], 'createdAt' => $found['createdAt']];
			}
			elseif ($batchReachesFirst)
			{
				// The batch holds everything of $type before the newest event: nothing is older than it.
				break;
			}
			else
			{
				$unreached[] = $eventId;
			}
		}

		if ($unreached !== [])
		{
			$result += $this->readLatestOfTypeBeforeEach($scope, $entityId, $type, $unreached);
		}

		return $result;
	}

	/**
	 * Events missing from the table get no answer: the predecessor is looked up from the event's own row.
	 *
	 * @param int[] $eventIds
	 * @return array<int, array{versionId: ?int, createdAt: DateTime}> keyed by the given event id
	 */
	private function readLatestOfTypeBeforeEach(string $scope, int $entityId, string $type, array $eventIds): array
	{
		$sqlHelper = Application::getConnection()->getSqlHelper();
		// The values are inlined into an ExpressionField template, which goes through sprintf.
		$literal = static fn(string $value): string => str_replace('%', '%%', $sqlHelper->forSql($value));
		$predecessorSql = '(SELECT MAX(p.ID) FROM ' . EventTable::getTableName() . ' p'
			. " WHERE p.SCOPE = '" . $literal($scope) . "'"
			. ' AND p.ENTITY_ID = ' . $entityId
			. " AND p.EVENT_TYPE = '" . $literal($type) . "'"
			. ' AND p.ID < %s)'
		;

		$predecessorIds = [];
		$rows = EventTable::query()
			->registerRuntimeField(new ExpressionField('PREDECESSOR_ID', $predecessorSql, ['ID']))
			->setSelect(['ID', 'PREDECESSOR_ID'])
			->whereIn('ID', $eventIds)
			->fetchAll()
		;
		foreach ($rows as $row)
		{
			if ($row['PREDECESSOR_ID'] !== null)
			{
				$predecessorIds[(int)$row['ID']] = (int)$row['PREDECESSOR_ID'];
			}
		}

		if ($predecessorIds === [])
		{
			return [];
		}

		$predecessors = [];
		foreach ($this->readVersionsOfEvents(array_values(array_unique($predecessorIds))) as $predecessor)
		{
			$predecessors[$predecessor['id']] = $predecessor;
		}

		$result = [];
		foreach ($predecessorIds as $eventId => $predecessorId)
		{
			if (isset($predecessors[$predecessorId]))
			{
				$result[$eventId] = [
					'versionId' => $predecessors[$predecessorId]['versionId'],
					'createdAt' => $predecessors[$predecessorId]['createdAt'],
				];
			}
		}

		return $result;
	}

	/**
	 * @return list<array{id: int, versionId: ?int, createdAt: DateTime}> newest first
	 */
	private function readLatestOfTypeBefore(
		string $scope,
		int $entityId,
		string $type,
		int $beforeId,
		int $limit,
	): array
	{
		$rows = EventTable::query()
			->setSelect(['ID', 'VERSION_ID', 'CREATED_AT'])
			->where('SCOPE', $scope)
			->where('ENTITY_ID', $entityId)
			->where('EVENT_TYPE', $type)
			->where('ID', '<', $beforeId)
			->addOrder('ID', 'DESC')
			->setLimit($limit)
			->fetchAll()
		;

		return array_map(self::hydrateVersionOfEvent(...), $rows);
	}

	/**
	 * @param int[] $ids
	 * @return list<array{id: int, versionId: ?int, createdAt: DateTime}>
	 */
	private function readVersionsOfEvents(array $ids): array
	{
		$rows = EventTable::query()
			->setSelect(['ID', 'VERSION_ID', 'CREATED_AT'])
			->whereIn('ID', $ids)
			->fetchAll()
		;

		return array_map(self::hydrateVersionOfEvent(...), $rows);
	}

	/**
	 * @return array{id: int, versionId: ?int, createdAt: DateTime}
	 */
	private static function hydrateVersionOfEvent(array $row): array
	{
		return [
			'id' => (int)$row['ID'],
			'versionId' => $row['VERSION_ID'] === null ? null : (int)$row['VERSION_ID'],
			'createdAt' => $row['CREATED_AT'] instanceof DateTime
				? $row['CREATED_AT']
				: DateTime::createFromUserTime((string)$row['CREATED_AT']),
		];
	}

	/**
	 * Keyset batch for the notification drainer: strictly ID > $lastId, ordered ID ASC, by primary
	 * key alone. No type or freshness filter on purpose: LIMIT then bounds the rows the database
	 * reads, and the drainer decides in memory what to deliver, so old and foreign rows are walked
	 * over once instead of being re-read by every pass (see NotificationDrainAgent::foldUntilBarrier()).
	 *
	 * @return Event[]
	 */
	public function listAfterIdByPk(int $lastId, int $limit): array
	{
		if ($limit <= 0)
		{
			return [];
		}

		$rows = EventTable::query()
			->setSelect(self::FEED_ROW_SELECT)
			->where('ID', '>', max(0, $lastId))
			->addOrder('ID', 'ASC')
			->setLimit($limit)
			->fetchAll()
		;

		return array_map(self::hydrate(...), $rows);
	}

	/**
	 * Largest journal ID, 0 on an empty journal. The table-existence probe is what makes this
	 * usable as a cursor baseline on an install where the migration has not created
	 * b_note_event yet.
	 *
	 * $createdBefore bounds the answer to rows old enough to be certainly committed, because a
	 * baseline placed on a row that is still in flight would step over everything committing
	 * behind it. It is a bound on the newest row taken, not a promise about smaller IDs: a row
	 * with an older date and a larger ID (the 'created' backfill writes exactly that) can still
	 * carry the baseline past a younger one. That is harmless HERE and nowhere else — the
	 * baseline is a deliberate cut-off, and everything before it is meant to be skipped. Where
	 * the same inversion is not harmless, the drainer walks to a safe prefix instead
	 * (NotificationDrainAgent::foldUntilBarrier()).
	 */
	public function getMaxId(?DateTime $createdBefore = null): int
	{
		if (!Application::getConnection()->isTableExists(EventTable::getTableName()))
		{
			return 0;
		}

		$query = EventTable::query()
			->setSelect(['ID'])
			->addOrder('ID', 'DESC')
			->setLimit(1)
		;

		if ($createdBefore !== null)
		{
			$query->where('CREATED_AT', '<=', $createdBefore);
		}

		$row = $query->fetch();

		return $row === false ? 0 : (int)$row['ID'];
	}

	private static function hydrate(array $row): Event
	{
		$createdAt = $row['CREATED_AT'] ?? null;
		if (!$createdAt instanceof DateTime)
		{
			$createdAt = $createdAt ? DateTime::createFromUserTime((string)$createdAt) : new DateTime();
		}

		return new Event(
			(int)$row['ID'],
			(string)$row['SCOPE'],
			(int)$row['ENTITY_ID'],
			(string)$row['EVENT_TYPE'],
			isset($row['USER_ID']) ? (int)$row['USER_ID'] : null,
			isset($row['VERSION_ID']) ? (int)$row['VERSION_ID'] : null,
			$createdAt,
			self::hydrateSource($row),
			isset($row['RESTORED_FROM_VERSION_ID']) ? (int)$row['RESTORED_FROM_VERSION_ID'] : null,
			($row['RESTORED_FROM_CREATED_AT'] ?? null) instanceof DateTime ? $row['RESTORED_FROM_CREATED_AT'] : null,
		);
	}

	private static function hydrateSource(array $row): ?Source
	{
		$type = $row['SOURCE_TYPE'] ?? null;
		$id = isset($row['SOURCE_ID']) ? (int)$row['SOURCE_ID'] : null;
		if ($type === null && $id === null)
		{
			return null;
		}

		if ($type === null)
		{
			throw new UnexpectedValueException('History source identifier is stored without a source type.');
		}

		return new Source(SourceType::from((string)$type), $id);
	}

	/**
	 * @param int[] $documentIds
	 */
	public function deleteByDocumentIds(array $documentIds): void
	{
		$normalized = self::normalizeIds($documentIds);
		if (empty($normalized))
		{
			return;
		}

		EventTable::deleteByFilter([
			'=SCOPE' => EventTable::SCOPE_DOCUMENT,
			'=ENTITY_ID' => $normalized,
		]);
	}

	/**
	 * @return int[]
	 */
	private static function normalizeIds(array $ids): array
	{
		return array_values(array_unique(array_filter(
			array_map(static fn($id): int => (int)$id, $ids),
			static fn(int $id): bool => $id > 0,
		)));
	}
}
