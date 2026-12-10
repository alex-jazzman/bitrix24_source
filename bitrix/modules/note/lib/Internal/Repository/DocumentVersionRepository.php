<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Repository;

use Bitrix\Main\ORM\Fields\DatetimeField;
use Bitrix\Main\ORM\Fields\ExpressionField;
use Bitrix\Main\Repository\Exception\PersistenceException;
use Bitrix\Main\Type\DateTime;
use Bitrix\Note\Internal\Entity\History\DocumentVersion;
use Bitrix\Note\Internal\Model\DocumentVersionTable;

class DocumentVersionRepository
{
	/**
	 * Rows read by the first step of a walk in versionStateAtMoments(): the start and the version after it
	 * usually settle the moment, the third saves a step when two versions share a second. A walk that has
	 * to go further (it started far below the moment) doubles the step, up to the cap.
	 */
	private const STATE_WALK_FIRST_STEP = 3;
	private const STATE_WALK_MAX_STEP = 200;

	/**
	 * @throws PersistenceException
	 */
	public function save(DocumentVersion $version): DocumentVersion
	{
		$result = DocumentVersionTable::add([
			'DOCUMENT_ID' => $version->getDocumentId(),
			'MARKDOWN' => $version->getMarkdown(),
			'TITLE' => $version->getTitle(),
			'CREATED_AT' => $version->getCreatedAt(),
		]);

		if (!$result->isSuccess())
		{
			throw new PersistenceException(
				'Unable to save document version: ' . implode(', ', $result->getErrorMessages()),
			);
		}

		return $version->withId((int)$result->getId());
	}

	/**
	 * Full-row read by primary key, including the MARKDOWN/TITLE body. Used only by
	 * the lazy preview (VersionProvider) and restore (RestoreDocumentVersionCommand) —
	 * never for listing, so no caching/select-narrowing concerns apply here.
	 */
	public function getById(int $id): ?DocumentVersion
	{
		$row = DocumentVersionTable::query()
			->setSelect(['ID', 'DOCUMENT_ID', 'MARKDOWN', 'TITLE', 'CREATED_AT'])
			->where('ID', $id)
			->fetch()
		;

		if ($row === false)
		{
			return null;
		}

		return new DocumentVersion(
			(int)$row['ID'],
			(int)$row['DOCUMENT_ID'],
			(string)$row['MARKDOWN'],
			(string)$row['TITLE'],
			$this->toDateTime($row['CREATED_AT'] ?? null),
		);
	}

	/**
	 * The document a snapshot belongs to, without its body: lets a caller check the owner and the rights
	 * before it loads the MEDIUMTEXT.
	 */
	public function getDocumentIdById(int $id): ?int
	{
		$row = DocumentVersionTable::query()
			->setSelect(['DOCUMENT_ID'])
			->where('ID', $id)
			->fetch()
		;

		return $row === false ? null : (int)$row['DOCUMENT_ID'];
	}

	/**
	 * Identity probe of the most recent version snapshot (highest ID = latest by CREATED_AT), or
	 * null when the document has no versions yet. Compaction compares the freshly materialized text
	 * against that snapshot to suppress a no-op version (the pre-compact MARKDOWN can no longer serve as
	 * the baseline, since materialization keeps it equal to the incoming text), and it asks on every
	 * compaction. Bodies are MEDIUMTEXT, so the answer is reduced to a byte length and an MD5 computed by
	 * the database: the body itself is read back only when both already match, see
	 * CompactDocumentCommand::differsFromLatestVersion.
	 *
	 * Both numbers describe the STORED value, so a caller comparing them against a PHP string must first
	 * put that string through the same save modifier the field uses (Emoji::encode).
	 *
	 * @return array{id: int, length: int, hash: string}|null
	 */
	public function getLatestFingerprint(int $documentId): ?array
	{
		$row = DocumentVersionTable::getList([
			'select' => ['ID', 'MARKDOWN_LENGTH', 'MARKDOWN_HASH'],
			'filter' => ['=DOCUMENT_ID' => $documentId],
			'order' => ['ID' => 'DESC'],
			'limit' => 1,
			'runtime' => [
				new ExpressionField('MARKDOWN_LENGTH', 'OCTET_LENGTH(%s)', ['MARKDOWN']),
				new ExpressionField('MARKDOWN_HASH', 'MD5(%s)', ['MARKDOWN']),
			],
		])->fetch();

		if ($row === false)
		{
			return null;
		}

		return [
			'id' => (int)$row['ID'],
			'length' => (int)$row['MARKDOWN_LENGTH'],
			'hash' => (string)$row['MARKDOWN_HASH'],
		];
	}

	/**
	 * The snapshot immediately preceding $versionId within the same document — the N-1 the
	 * version-preview diff compares against. Ordered by ID (monotonic with CREATED_AT), so
	 * "previous" is the highest ID below $versionId for that document. Returns null when
	 * $versionId is the document's first snapshot (nothing to diff against — the whole version
	 * reads as added).
	 */
	public function getPreviousByDocumentAndId(int $documentId, int $versionId): ?DocumentVersion
	{
		$row = DocumentVersionTable::query()
			->setSelect(['ID', 'DOCUMENT_ID', 'MARKDOWN', 'TITLE', 'CREATED_AT'])
			->where('DOCUMENT_ID', $documentId)
			->where('ID', '<', $versionId)
			->addOrder('ID', 'DESC')
			->setLimit(1)
			->fetch()
		;

		if ($row === false)
		{
			return null;
		}

		return new DocumentVersion(
			(int)$row['ID'],
			(int)$row['DOCUMENT_ID'],
			(string)$row['MARKDOWN'],
			(string)$row['TITLE'],
			$this->toDateTime($row['CREATED_AT'] ?? null),
		);
	}

	/**
	 * Oldest-first batch of {id, documentId} pairs older than $cutoff, for TTL cleanup
	 * (VersionCleanupAgent). No cursor param is needed: the agent deletes each batch before
	 * requesting the next one, so the same query naturally surfaces the next-oldest rows
	 * (mirrors RecycleBinRepository::listExpiredAt). DOCUMENT_ID rides along so the agent can
	 * scope the post-commit file-reachability sweep to exactly the documents touched
	 * by this batch, without a second query.
	 *
	 * @return array<int, array{id: int, documentId: int}>
	 */
	public function listExpiredAt(DateTime $cutoff, int $limit): array
	{
		if ($limit <= 0)
		{
			return [];
		}

		$rows = DocumentVersionTable::query()
			->setSelect(['ID', 'DOCUMENT_ID'])
			->where('CREATED_AT', '<', $cutoff)
			->addOrder('CREATED_AT', 'ASC')
			->addOrder('ID', 'ASC')
			->setLimit($limit)
			->fetchAll()
		;

		return array_map(
			static fn(array $row): array => [
				'id' => (int)$row['ID'],
				'documentId' => (int)$row['DOCUMENT_ID'],
			],
			$rows,
		);
	}

	/**
	 * Streams MARKDOWN bodies of every live (non-expired) version of one document, chunked by an
	 * ID cursor so the caller ({@see \Bitrix\Note\Internal\Service\File\FileReachabilityService})
	 * never holds more than one chunk of version bodies in memory at a time — it accumulates only
	 * the fileIds extracted from each body, not the bodies themselves.
	 *
	 * @return iterable<string>
	 */
	public function getMarkdownsByDocument(int $documentId, int $chunkSize = 100): iterable
	{
		if ($documentId <= 0 || $chunkSize <= 0)
		{
			return;
		}

		$afterId = 0;
		while (true)
		{
			$rows = DocumentVersionTable::query()
				->setSelect(['ID', 'MARKDOWN'])
				->where('DOCUMENT_ID', $documentId)
				->where('ID', '>', $afterId)
				->addOrder('ID', 'ASC')
				->setLimit($chunkSize)
				->fetchAll()
			;

			if (empty($rows))
			{
				break;
			}

			foreach ($rows as $row)
			{
				yield (string)($row['MARKDOWN'] ?? '');
			}

			$afterId = (int)$rows[count($rows) - 1]['ID'];

			if (count($rows) < $chunkSize)
			{
				break;
			}
		}
	}

	/**
	 * Batch read of version dates for feed enrichment, one query per feed page. Answers two
	 * questions at once, because both are the same row: whether the snapshot is still there at all
	 * (a content_changed event's VERSION_ID may have been TTL-cleaned by VersionCleanupAgent — the
	 * feed then marks the event versionAvailable=false instead of erroring out on click), and when
	 * the snapshot a restore took its content from was made (the feed signs such an event with that
	 * date). A missing id is simply absent from the result, and so is an id of another document's
	 * snapshot: the restore source is a stored reference, and the feed of one document must not date
	 * a version of another.
	 *
	 * @param int[] $ids
	 * @return array<int, DateTime> version id => its CREATED_AT, for the ids that still exist
	 */
	public function createdAtByIds(int $documentId, array $ids): array
	{
		$normalized = array_values(array_unique(array_filter(
			array_map(static fn($id): int => (int)$id, $ids),
			static fn(int $id): bool => $id > 0,
		)));
		if (empty($normalized))
		{
			return [];
		}

		$rows = DocumentVersionTable::query()
			->setSelect(['ID', 'CREATED_AT'])
			->where('DOCUMENT_ID', $documentId)
			->whereIn('ID', $normalized)
			->fetchAll()
		;

		$result = [];
		foreach ($rows as $row)
		{
			$result[(int)$row['ID']] = $this->toDateTime($row['CREATED_AT'] ?? null);
		}

		return $result;
	}

	/**
	 * The snapshot the document stood on at each of the given moments: for every moment, the newest
	 * version created no later than it. It answers "what was on screen then" for a history event
	 * that carries no snapshot of its own — a rename, an archiving, a permission change — so such
	 * an event can still be opened (FeedProvider::resolveOpenVersion()).
	 *
	 * Versions of a document are numbered in the order they are made, so the answer is the last version
	 * before the first one made after the moment. The search goes up IX_NOTE_DOC_VERSION from versions the
	 * caller expects to be close below the moments, which keeps the cost off the number of versions in the
	 * document. One read from the oldest of them answers every moment it covers: on a feed page the
	 * versions between the page's own events are few. The moments it does not cover (a page narrowed to
	 * some types, its events far apart) are mostly settled by their start and the version after it, read
	 * for all of them at once. Only the rest gets a short walk of its own; moments that fall between the same
	 * two versions share it. A start is only a hint: one made after the moment (an event backfilled with a
	 * past date) costs a walk from the first version instead.
	 *
	 * A moment earlier than the document's first snapshot resolves to nothing and is simply absent
	 * from the result: there is no state to show for it.
	 *
	 * @param array<int, DateTime> $moments
	 * @param array<int, int> $startVersionIds under the moments' keys: a version to walk from
	 * @return array<int, array{id: int, createdAt: DateTime}> keyed by the moment's own key
	 */
	public function versionStateAtMoments(int $documentId, array $moments, array $startVersionIds = []): array
	{
		if ($documentId <= 0 || $moments === [])
		{
			return [];
		}

		$read = $this->readFromOldestStart($documentId, $startVersionIds);
		$result = [];
		$uncovered = [];
		foreach ($moments as $key => $moment)
		{
			$stamp = $moment->getTimestamp();
			$found = $this->findInRead($read, $stamp);
			if ($found !== null)
			{
				$result[$key] = $found;
			}
			else
			{
				$uncovered[$key] = $stamp;
			}
		}

		if ($uncovered === [])
		{
			return $result;
		}

		$starts = $this->readStartsWithNext(
			$documentId,
			array_map(static fn($key): int => (int)($startVersionIds[$key] ?? 0), array_keys($uncovered)),
		);
		$walks = [];
		foreach ($uncovered as $key => $stamp)
		{
			$found = $this->findAtStart($starts[(int)($startVersionIds[$key] ?? 0)] ?? null, $stamp);
			if ($found !== null)
			{
				$result[$key] = $found;

				continue;
			}

			$walk = $this->findCoveringWalk($walks, $stamp);
			if ($walk === null)
			{
				$walk = $this->walkUpTo($documentId, $stamp, (int)($startVersionIds[$key] ?? 0));
				$walks[] = $walk;
			}

			if ($walk['found'] !== null)
			{
				$result[$key] = $walk['found'];
			}
		}

		// In the order of the moments, whichever way each was answered.
		return array_replace(array_intersect_key($moments, $result), $result);
	}

	/**
	 * The versions from the oldest start up, enough rows for the versions between the starts and one past
	 * the newest of them.
	 *
	 * @param array<int, int> $startVersionIds
	 * @return array{rows: list<array{id: int, createdAt: DateTime}>, reachesLast: bool}
	 */
	private function readFromOldestStart(int $documentId, array $startVersionIds): array
	{
		$starts = array_values(array_unique(array_filter(
			array_map(static fn($id): int => (int)$id, $startVersionIds),
			static fn(int $id): bool => $id > 0,
		)));
		if ($starts === [])
		{
			return ['rows' => [], 'reachesLast' => false];
		}

		$limit = min(2 * count($starts) + 2, self::STATE_WALK_MAX_STEP);
		$rows = DocumentVersionTable::query()
			->setSelect(['ID', 'CREATED_AT'])
			->where('DOCUMENT_ID', $documentId)
			->where('ID', '>=', min($starts))
			->addOrder('ID', 'ASC')
			->setLimit($limit)
			->fetchAll()
		;

		return [
			'rows' => array_map(
				fn(array $row): array => [
					'id' => (int)$row['ID'],
					'createdAt' => $this->toDateTime($row['CREATED_AT'] ?? null),
				],
				$rows,
			),
			'reachesLast' => count($rows) < $limit,
		];
	}

	/**
	 * Each start with the date of the version made right after it (null when it is the last one).
	 *
	 * @param int[] $startVersionIds
	 * @return array<int, array{id: int, createdAt: DateTime, nextCreatedAt: ?DateTime}> keyed by version id
	 */
	private function readStartsWithNext(int $documentId, array $startVersionIds): array
	{
		$starts = array_values(array_unique(array_filter(
			array_map(static fn($id): int => (int)$id, $startVersionIds),
			static fn(int $id): bool => $id > 0,
		)));
		if ($starts === [])
		{
			return [];
		}

		$rows = DocumentVersionTable::query()
			->registerRuntimeField(
				(new ExpressionField(
					'NEXT_CREATED_AT',
					'(SELECT n.CREATED_AT FROM ' . DocumentVersionTable::getTableName() . ' n'
						. ' WHERE n.DOCUMENT_ID = %s AND n.ID > %s ORDER BY n.ID ASC LIMIT 1)',
					['DOCUMENT_ID', 'ID'],
				))->configureValueType(DatetimeField::class),
			)
			->setSelect(['ID', 'CREATED_AT', 'NEXT_CREATED_AT'])
			->where('DOCUMENT_ID', $documentId)
			->whereIn('ID', $starts)
			->fetchAll()
		;

		$result = [];
		foreach ($rows as $row)
		{
			$result[(int)$row['ID']] = [
				'id' => (int)$row['ID'],
				'createdAt' => $this->toDateTime($row['CREATED_AT'] ?? null),
				'nextCreatedAt' => $row['NEXT_CREATED_AT'] === null ? null : $this->toDateTime($row['NEXT_CREATED_AT']),
			];
		}

		return $result;
	}

	/**
	 * The start itself, when it is the last version made no later than the moment. Null when the answer
	 * lies elsewhere: the start is gone, made after the moment, or followed by another version made by then.
	 *
	 * @param array{id: int, createdAt: DateTime, nextCreatedAt: ?DateTime}|null $start
	 * @return array{id: int, createdAt: DateTime}|null
	 */
	private function findAtStart(?array $start, int $stamp): ?array
	{
		if (
			$start === null
			|| $start['createdAt']->getTimestamp() > $stamp
			|| ($start['nextCreatedAt'] !== null && $start['nextCreatedAt']->getTimestamp() <= $stamp)
		)
		{
			return null;
		}

		return ['id' => $start['id'], 'createdAt' => $start['createdAt']];
	}

	/**
	 * The last version of the read made no later than the moment, when the read settles it: a later
	 * version of the read stops it, or the read ends at the document's last version. Null when the
	 * answer lies outside the read.
	 *
	 * @param array{rows: list<array{id: int, createdAt: DateTime}>, reachesLast: bool} $read
	 * @return array{id: int, createdAt: DateTime}|null
	 */
	private function findInRead(array $read, int $stamp): ?array
	{
		$found = null;
		foreach ($read['rows'] as $row)
		{
			if ($row['createdAt']->getTimestamp() > $stamp)
			{
				return $found;
			}

			$found = $row;
		}

		return $read['reachesLast'] ? $found : null;
	}

	/**
	 * A walk already made that answers the moment as well: the moment lies between the version it found
	 * and the version that stopped it.
	 *
	 * @param array<int, array{found: ?array{id: int, createdAt: DateTime}, fromFirst: bool, stopStamp: ?int}> $walks
	 * @return array{found: ?array{id: int, createdAt: DateTime}, fromFirst: bool, stopStamp: ?int}|null
	 */
	private function findCoveringWalk(array $walks, int $stamp): ?array
	{
		foreach ($walks as $walk)
		{
			if ($walk['stopStamp'] !== null && $stamp >= $walk['stopStamp'])
			{
				continue;
			}

			if ($walk['found'] === null
				? $walk['fromFirst']
				: $stamp >= $walk['found']['createdAt']->getTimestamp()
			)
			{
				return $walk;
			}
		}

		return null;
	}

	/**
	 * The last version made no later than the moment, walking up from $startVersionId, and the date of the
	 * version that stopped the walk (null when the walk ran out of versions).
	 *
	 * @return array{found: ?array{id: int, createdAt: DateTime}, fromFirst: bool, stopStamp: ?int}
	 */
	private function walkUpTo(int $documentId, int $stamp, int $startVersionId): array
	{
		$found = null;
		$stopStamp = null;
		$afterId = $startVersionId - 1;
		$step = self::STATE_WALK_FIRST_STEP;
		do
		{
			$rows = DocumentVersionTable::query()
				->setSelect(['ID', 'CREATED_AT'])
				->where('DOCUMENT_ID', $documentId)
				->where('ID', '>', $afterId)
				->addOrder('ID', 'ASC')
				->setLimit($step)
				->fetchAll()
			;

			foreach ($rows as $row)
			{
				$createdAt = $this->toDateTime($row['CREATED_AT'] ?? null);
				if ($createdAt->getTimestamp() > $stamp)
				{
					$stopStamp = $createdAt->getTimestamp();

					break 2;
				}

				$found = ['id' => (int)$row['ID'], 'createdAt' => $createdAt];
				$afterId = (int)$row['ID'];
			}
			$isFullStep = count($rows) === $step;
			$step = min($step * 2, self::STATE_WALK_MAX_STEP);
		}
		while ($isFullStep);

		if ($found === null && $startVersionId > 0)
		{
			// The start was already past the moment, or it is gone: only a walk from the first version knows.
			return $this->walkUpTo($documentId, $stamp, 0);
		}

		return ['found' => $found, 'fromFirst' => $startVersionId <= 0, 'stopStamp' => $stopStamp];
	}

	/**
	 * CREATED_AT comes back as a DateTime from the ORM; the coercion is here for a raw row that
	 * carries it as a string, so no caller ever gets a version without a date.
	 */
	private function toDateTime(mixed $value): DateTime
	{
		if ($value instanceof DateTime)
		{
			return $value;
		}

		return $value ? DateTime::createFromUserTime((string)$value) : new DateTime();
	}

	/**
	 * @param int[] $ids
	 */
	public function deleteByIds(array $ids): void
	{
		$normalized = array_values(array_unique(array_filter(
			array_map(static fn($id): int => (int)$id, $ids),
			static fn(int $id): bool => $id > 0,
		)));
		if (empty($normalized))
		{
			return;
		}

		DocumentVersionTable::deleteByFilter(['=ID' => $normalized]);
	}

	/**
	 * @param int[] $documentIds
	 */
	public function deleteByDocumentIds(array $documentIds): void
	{
		$normalized = array_values(array_unique(array_filter(
			array_map(static fn($id): int => (int)$id, $documentIds),
			static fn(int $id): bool => $id > 0,
		)));
		if (empty($normalized))
		{
			return;
		}

		DocumentVersionTable::deleteByFilter(['=DOCUMENT_ID' => $normalized]);
	}
}
