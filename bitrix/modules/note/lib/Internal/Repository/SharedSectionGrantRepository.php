<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Repository;

use Bitrix\Main\Application;
use Bitrix\Main\DB\Ddl\DbType;
use Bitrix\Main\ORM\Query\Query;
use Bitrix\Main\Type\DateTime;
use Bitrix\Note\Internal\Access\Service\DocumentAccessService;
use Bitrix\Note\Internal\Model\DocumentAccessTable;
use Bitrix\Note\Internal\Service\Sidebar\SharedSectionVisibility;

/**
 * Reads of the "shared with me" section's top level, through IX_NOTE_DOCUMENT_ACCESS_OWN
 * (SUBJECT_CODE, SOURCE_DOCUMENT_ID, CREATED_AT, DOCUMENT_ID, LEVEL). The page itself is put together by
 * {@see \Bitrix\Note\Internal\Service\Sidebar\SharedSectionGrantService}.
 *
 * A row of the section is a document granted to the reader itself: an explicit grant
 * (SOURCE_DOCUMENT_ID = 0) or the marker of a subtree grant (SOURCE_DOCUMENT_ID = DOCUMENT_ID). The rows
 * inherited below a subtree are never read here, so the cost follows the number of grants and subtree
 * roots of the reader, not the size of what they open.
 *
 * A document granted several times is read once, at its latest own grant: every other grant of it is
 * skipped by the query itself, so the same document cannot come back on a later page.
 */
final class SharedSectionGrantRepository
{
	// Upper bound of a date a cursor may name: the last second both MySQL and PostgreSQL store.
	public const MAX_CURSOR_TIMESTAMP = 253402300799;
	private const ROOT_CHUNK = 500;
	// Codes asked in one statement, a UNION ALL branch each.
	private const STREAM_CHUNK = 100;
	// Document ids checked for rights in one statement.
	private const VISIBILITY_CHUNK = 500;

	/**
	 * The next portion of each code's explicit grants, newest first: one ordered range of the index per
	 * code, nothing joined to it. A query that joined the documents into the grant range would let the
	 * optimizer lead from the documents, and with many grants of one code it does - a pass over every
	 * live document.
	 *
	 * @param array<string, array{sharedAt: int, id: int}|null> $afterByCode where each code's range
	 * starts, exclusive; null for its newest grant
	 * @param string[] $codes all codes of the reader: a grant is skipped when its document has a later
	 * own grant under any of them
	 * @return array<string, list<array{documentId: int, sharedAt: int}>> by code; a code without rows is absent
	 */
	public function readExplicitGrantPortions(array $afterByCode, int $take, array $codes): array
	{
		$codes = $this->normalizeCodes($codes);
		$streamCodes = $this->normalizeCodes(array_map('strval', array_keys($afterByCode)));
		if (empty($codes) || empty($streamCodes) || $take <= 0)
		{
			return [];
		}

		$condition = ' AND ' . $this->latestOwnGrantSql($codes);
		$portions = [];
		foreach (array_chunk($streamCodes, self::STREAM_CHUNK) as $chunk)
		{
			$branches = [];
			foreach ($chunk as $code)
			{
				$branches[] = $this->streamSql($code, $afterByCode[$code] ?? null, $take, $condition);
			}

			$result = Application::getConnection()->query($this->unionAll($branches));
			while ($row = $result->fetchRaw())
			{
				$row = array_change_key_case($row, CASE_UPPER);
				$portions[(string)$row['SUBJECT_CODE']][] = [
					'documentId' => (int)$row['DOCUMENT_ID'],
					'sharedAt' => $this->grantTimestamp($row['CREATED_AT'] ?? null),
				];
			}
		}

		return $portions;
	}

	/**
	 * Which of these documents the reader sees in the section, read by primary key.
	 *
	 * @param int[] $documentIds
	 * @param string[] $codes
	 * @param int[] $wholeCollectionIds
	 * @return array<int, true>
	 */
	public function listVisibleDocumentIds(array $documentIds, array $codes, array $wholeCollectionIds): array
	{
		$codes = $this->normalizeCodes($codes);
		$documentIds = array_values(array_unique(array_map('intval', $documentIds)));
		if (empty($codes) || empty($documentIds))
		{
			return [];
		}

		$visible = [];
		$connection = Application::getConnection();
		$condition = SharedSectionVisibility::sql('d', $codes, $wholeCollectionIds);
		foreach (array_chunk($documentIds, self::VISIBILITY_CHUNK) as $chunk)
		{
			$result = $connection->query(
				'SELECT d.ID FROM b_note_document d'
				. ' WHERE d.ID IN (' . implode(', ', $chunk) . ')'
				. ' AND ' . $condition
			);
			while ($row = $result->fetchRaw())
			{
				$visible[(int)array_change_key_case($row, CASE_UPPER)['ID']] = true;
			}
		}

		return $visible;
	}

	/**
	 * The latest own grant of each document under these codes - the one its row in the section is dated by -
	 * and who handed it out. Point lookups on IX_NOTE_DOC_ACCESS_SRC_UNIQ, rights are not checked here.
	 *
	 * @param int[] $documentIds
	 * @param string[] $codes
	 * @return array<int, array{sharedAt: int, sharedBy: int}> a document without an own grant is absent
	 */
	public function getLatestOwnGrants(array $documentIds, array $codes): array
	{
		$codes = $this->normalizeCodes($codes);
		$documentIds = array_values(array_unique(array_filter(
			array_map('intval', $documentIds),
			static fn(int $id): bool => $id > 0,
		)));
		if (empty($codes) || empty($documentIds))
		{
			return [];
		}

		$rows = DocumentAccessTable::query()
			->setSelect(['DOCUMENT_ID', 'CREATED_BY', 'CREATED_AT'])
			->whereIn('DOCUMENT_ID', $documentIds)
			->whereIn('SUBJECT_CODE', $codes)
			->where(
				Query::filter()->logic('or')
					->where('SOURCE_DOCUMENT_ID', DocumentAccessService::SOURCE_NONE)
					->whereColumn('SOURCE_DOCUMENT_ID', 'DOCUMENT_ID')
			)
			->where('LEVEL', '>=', DocumentAccessService::LEVEL_VIEW)
			->fetchAll()
		;

		$latest = [];
		foreach ($rows as $row)
		{
			$documentId = (int)$row['DOCUMENT_ID'];
			$sharedAt = $this->grantTimestamp($row['CREATED_AT'] ?? null);
			if (!isset($latest[$documentId]) || $sharedAt > $latest[$documentId]['sharedAt'])
			{
				$latest[$documentId] = ['sharedAt' => $sharedAt, 'sharedBy' => (int)$row['CREATED_BY']];
			}
		}

		return $latest;
	}

	/**
	 * Roots of the subtrees granted to the codes: the distinct inheritance sources. MySQL reads them by a
	 * loose index scan (Using index for group-by). PostgreSQL has none and emulates it: a recursive query
	 * asks the index for the next source after the last one, every code in the same statement - one
	 * statement however many roots there are, a short index descent per root.
	 *
	 * @param string[] $codes access codes without '*'
	 * @return int[]
	 */
	public function listSubtreeSources(array $codes): array
	{
		$codes = $this->normalizeCodes($codes);
		if (empty($codes))
		{
			return [];
		}

		$connection = Application::getConnection();
		$helper = $connection->getSqlHelper();

		if (DbType::getByConnectionType($connection->getType()) === DbType::PostgreSql)
		{
			$values = implode(', ', array_map(
				static fn(string $code): string => "('" . $helper->forSql($code) . "')",
				$codes,
			));
			$nextSource = static fn(string $codeColumn, string $afterSql): string =>
				'(SELECT a.SOURCE_DOCUMENT_ID FROM b_note_document_access a'
				. ' WHERE a.SUBJECT_CODE = ' . $codeColumn
				. ' AND a.SOURCE_DOCUMENT_ID > ' . $afterSql
				. ' ORDER BY a.SOURCE_DOCUMENT_ID'
				. ' LIMIT 1)'
			;
			$result = $connection->query(
				'WITH RECURSIVE s (CODE, SOURCE_ID) AS ('
				. ' SELECT c.CODE, ' . $nextSource('c.CODE', (string)DocumentAccessService::SOURCE_NONE)
				. ' FROM (VALUES ' . $values . ') c (CODE)'
				. ' UNION ALL'
				. ' SELECT s.CODE, ' . $nextSource('s.CODE', 's.SOURCE_ID')
				. ' FROM s WHERE s.SOURCE_ID IS NOT NULL'
				. ')'
				. ' SELECT SOURCE_ID FROM s WHERE SOURCE_ID IS NOT NULL'
			);
			$sourceColumn = 'SOURCE_ID';
		}
		else
		{
			// Both index columns are named, so the pair is a leftmost prefix the loose scan can jump along.
			$result = $connection->query(
				'SELECT DISTINCT SUBJECT_CODE, SOURCE_DOCUMENT_ID FROM b_note_document_access'
				. ' WHERE SUBJECT_CODE IN (' . $this->codesSql($codes) . ')'
				. ' AND SOURCE_DOCUMENT_ID > ' . DocumentAccessService::SOURCE_NONE
			);
			$sourceColumn = 'SOURCE_DOCUMENT_ID';
		}

		$sources = [];
		while ($row = $result->fetchRaw())
		{
			$sources[(int)array_change_key_case($row, CASE_UPPER)[$sourceColumn]] = true;
		}

		return array_keys($sources);
	}

	/**
	 * Subtree grants on the given roots, dated by their markers (R, code, R), read by point lookups on
	 * IX_NOTE_DOC_ACCESS_SRC_UNIQ with the rights inside the query: roots are few, unlike explicit grants.
	 * At most $limit rows per chunk of roots, newest first within it; a document granted under several
	 * codes at the same second comes once per code, for the caller to fold.
	 *
	 * @param int[] $sourceIds roots from {@see listSubtreeSources()}
	 * @param string[] $codes access codes without '*'
	 * @param array{sharedAt: int, id: int}|null $after last row of the previous page, exclusive
	 * @param int[] $wholeCollectionIds
	 * @return list<array{documentId: int, sharedAt: int}>
	 */
	public function listSubtreeRoots(
		array $sourceIds,
		array $codes,
		?array $after,
		int $limit,
		array $wholeCollectionIds,
	): array
	{
		$codes = $this->normalizeCodes($codes);
		$sourceIds = array_values(array_unique(array_filter(
			array_map('intval', $sourceIds),
			static fn(int $id): bool => $id > 0,
		)));
		if (empty($codes) || empty($sourceIds) || $limit <= 0)
		{
			return [];
		}

		$condition = ' AND a.SUBJECT_CODE IN (' . $this->codesSql($codes) . ')'
			. ' AND a.SOURCE_DOCUMENT_ID = a.DOCUMENT_ID'
			. ' AND a.LEVEL >= ' . DocumentAccessService::LEVEL_VIEW
			. $this->keysetSql($after)
			. ' AND ' . $this->latestOwnGrantSql($codes)
			. ' AND ' . SharedSectionVisibility::sql('d', $codes, $wholeCollectionIds)
		;

		$branches = [];
		foreach (array_chunk($sourceIds, self::ROOT_CHUNK) as $chunk)
		{
			$branches[] = 'SELECT a.DOCUMENT_ID, a.CREATED_AT'
				. ' FROM b_note_document_access a'
				. ' INNER JOIN b_note_document d ON d.ID = a.DOCUMENT_ID'
				. ' WHERE a.DOCUMENT_ID IN (' . implode(', ', $chunk) . ')'
				. $condition
				. ' ORDER BY a.CREATED_AT DESC, a.DOCUMENT_ID DESC'
				. ' LIMIT ' . $limit
			;
		}

		return $this->fetchGrants($this->unionAll($branches));
	}

	/**
	 * One portion of a code's explicit grants: a range of the index in its own order.
	 *
	 * @param array{sharedAt: int, id: int}|null $after
	 */
	private function streamSql(string $code, ?array $after, int $take, string $condition): string
	{
		$helper = Application::getConnection()->getSqlHelper();

		return 'SELECT a.SUBJECT_CODE, a.DOCUMENT_ID, a.CREATED_AT'
			. ' FROM b_note_document_access a'
			. " WHERE a.SUBJECT_CODE = '" . $helper->forSql($code) . "'"
			. ' AND a.SOURCE_DOCUMENT_ID = ' . DocumentAccessService::SOURCE_NONE
			. ' AND a.LEVEL >= ' . DocumentAccessService::LEVEL_VIEW
			. $this->keysetSql($after)
			. $condition
			. ' ORDER BY a.CREATED_AT DESC, a.DOCUMENT_ID DESC'
			. ' LIMIT ' . $take
		;
	}

	/**
	 * Keyset over (CREATED_AT, DOCUMENT_ID) DESC. The bound on the date alone comes first so that both
	 * engines read it as a range of the index.
	 *
	 * @param array{sharedAt: int, id: int}|null $after
	 */
	private function keysetSql(?array $after): string
	{
		if ($after === null)
		{
			return '';
		}

		$at = Application::getConnection()->getSqlHelper()->convertToDbDateTime(
			DateTime::createFromTimestamp(min((int)$after['sharedAt'], self::MAX_CURSOR_TIMESTAMP)),
		);
		$id = (int)$after['id'];

		return ' AND a.CREATED_AT <= ' . $at
			. ' AND (a.CREATED_AT < ' . $at . ' OR a.DOCUMENT_ID < ' . $id . ')'
		;
	}

	/**
	 * The row of alias `a` is the latest own grant of its document for these codes. Ties survive and
	 * are folded by the caller; across pages the keyset already tells them apart.
	 *
	 * @param string[] $codes
	 */
	private function latestOwnGrantSql(array $codes): string
	{
		return 'NOT EXISTS (SELECT 1 FROM b_note_document_access l'
			. ' WHERE l.DOCUMENT_ID = a.DOCUMENT_ID'
			. ' AND l.SUBJECT_CODE IN (' . $this->codesSql($codes) . ')'
			. ' AND l.SOURCE_DOCUMENT_ID IN (' . DocumentAccessService::SOURCE_NONE . ', a.DOCUMENT_ID)'
			. ' AND l.LEVEL >= ' . DocumentAccessService::LEVEL_VIEW
			. ' AND l.CREATED_AT > a.CREATED_AT)'
		;
	}

	/**
	 * @param string[] $branches
	 */
	private function unionAll(array $branches): string
	{
		if (count($branches) === 1)
		{
			return $branches[0];
		}

		return '(' . implode(') UNION ALL (', $branches) . ')';
	}

	/**
	 * @return list<array{documentId: int, sharedAt: int}>
	 */
	private function fetchGrants(string $sql): array
	{
		$rows = [];
		$result = Application::getConnection()->query($sql);
		while ($row = $result->fetch())
		{
			$row = array_change_key_case($row, CASE_UPPER);
			$rows[] = [
				'documentId' => (int)$row['DOCUMENT_ID'],
				'sharedAt' => $this->grantTimestamp($row['CREATED_AT'] ?? null),
			];
		}

		return $rows;
	}

	/**
	 * Seconds, so a cursor built from it does not depend on the reader's timezone.
	 */
	private function grantTimestamp(mixed $value): int
	{
		if ($value instanceof DateTime)
		{
			return $value->getTimestamp();
		}

		return is_string($value) && $value !== '' ? (int)strtotime($value) : 0;
	}

	/**
	 * @param string[] $codes
	 */
	private function codesSql(array $codes): string
	{
		$helper = Application::getConnection()->getSqlHelper();

		return implode(', ', array_map(
			static fn(string $code): string => "'" . $helper->forSql($code) . "'",
			$codes,
		));
	}

	/**
	 * @param array<int, mixed> $codes
	 * @return string[]
	 */
	private function normalizeCodes(array $codes): array
	{
		return array_values(array_unique(array_filter(
			$codes,
			static fn($code): bool => is_string($code) && $code !== '' && $code !== '*',
		)));
	}
}
