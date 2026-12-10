<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Sidebar;

use Bitrix\Main\Application;
use Bitrix\Main\DB\SqlExpression;
use Bitrix\Main\ORM\Query\Filter\ConditionTree;
use Bitrix\Main\ORM\Query\Query;
use Bitrix\Note\Internal\Access\Service\DocumentAccessService;
use Bitrix\Note\Internal\Model\CollectionTable;
use Bitrix\Note\Internal\Model\DocumentAccessTable;
use Bitrix\Note\Internal\Model\RecycleBinTable;
use Bitrix\Note\Internal\Service\Document\ArticleFilter;

/**
 * Whether a document belongs to the "shared with me" section, as a condition inside the query that
 * reads the section. A page limit then counts only rows the reader sees, so a page is never cut short
 * by rows dropped after the read.
 *
 * Rights follow {@see DocumentAccessService::reduceDocumentLevel()}: an inherited row (or a subtree
 * marker) of VIEW+ opens the document, an explicit grant of VIEW+ opens it unless an explicit deny of
 * the same reader cancels it. Every check is a correlated EXISTS on a prefix of a unique key
 * (IX_NOTE_DOC_ACCESS_SRC_UNIQ, UX_NOTE_RECYCLEBIN_DOC, the base primary key), never a scan.
 */
final class SharedSectionVisibility
{
	/**
	 * @param Query $query a query on DocumentTable
	 * @param string $documentAlias SQL alias of the document table in that query
	 * @param string[] $codes access codes without '*'
	 * @param int[] $wholeCollectionIds bases the reader holds as a whole: they belong to the regular tree
	 */
	public static function apply(Query $query, string $documentAlias, array $codes, array $wholeCollectionIds): void
	{
		$query->where('IS_ARCHIVED', 'N');
		(new ArticleFilter())->applyExclusion($query);

		if (!empty($wholeCollectionIds))
		{
			$query->whereNotIn('COLLECTION_ID', $wholeCollectionIds);
		}

		if (empty($codes))
		{
			// Unsatisfiable: ids are positive. An empty predicate would mean "no conditions".
			$query->where('ID', '<', 0);

			return;
		}

		$query
			->where(self::grants($documentAlias, $codes))
			->whereNotExists(self::recycleBinRow($documentAlias))
			->whereExists(self::liveCollection($documentAlias))
		;
	}

	/**
	 * The rights half of {@see apply()} alone, for a read that excludes archived, trashed, main and
	 * template documents by itself and has checked the base of every row already. A second check of
	 * the bin there is not only spare: over a list of parents PostgreSQL takes it for a join to scan
	 * the bin on every row.
	 *
	 * @param string[] $codes access codes without '*', not empty
	 */
	public static function grants(string $documentAlias, array $codes): ConditionTree
	{
		return Query::filter()->logic('or')
			->whereExists(self::inheritedGrant($documentAlias, $codes))
			->where(
				Query::filter()
					->whereExists(self::explicitGrant($documentAlias, $codes))
					->whereNotExists(self::explicitDeny($documentAlias, $codes)),
			)
		;
	}

	/**
	 * The same condition as {@see apply()}, for a query written in SQL. Written out rather than compiled
	 * from the ORM queries of apply(): compiling five subqueries cost more than the queries it serves.
	 *
	 * @param string[] $codes
	 * @param int[] $wholeCollectionIds
	 */
	public static function sql(string $documentAlias, array $codes, array $wholeCollectionIds): string
	{
		if (empty($codes))
		{
			return '1 = 0';
		}

		$helper = Application::getConnection()->getSqlHelper();
		$alias = $helper->quote($documentAlias);
		$codesSql = implode(', ', array_map(
			static fn($code): string => "'" . $helper->forSql((string)$code) . "'",
			$codes,
		));

		$conditions = [
			(new ArticleFilter())->sql($alias),
			$alias . ".IS_ARCHIVED = 'N'",
		];

		$wholeCollectionIds = array_map('intval', $wholeCollectionIds);
		if (!empty($wholeCollectionIds))
		{
			$conditions[] = $alias . '.COLLECTION_ID NOT IN (' . implode(', ', $wholeCollectionIds) . ')';
		}

		$table = $helper->quote(DocumentAccessTable::getTableName());
		$grantRows = static fn(string $row, string $source, string $level): string => 'SELECT 1'
			. ' FROM ' . $table . ' ' . $row
			. ' WHERE ' . $row . '.DOCUMENT_ID = ' . $alias . '.ID'
			. ' AND ' . $row . '.SUBJECT_CODE IN (' . $codesSql . ')'
			. ' AND ' . $row . '.SOURCE_DOCUMENT_ID ' . $source . ' ' . DocumentAccessService::SOURCE_NONE
			. ' AND ' . $row . '.LEVEL ' . $level
		;

		$view = '>= ' . DocumentAccessService::LEVEL_VIEW;
		$conditions[] = '(EXISTS (' . $grantRows('ssv_i', '<>', $view) . ')'
			. ' OR (EXISTS (' . $grantRows('ssv_g', '=', $view) . ')'
			. ' AND NOT EXISTS (' . $grantRows('ssv_n', '=', '= ' . DocumentAccessService::LEVEL_NONE) . ')))'
		;
		$conditions[] = 'NOT EXISTS (SELECT 1 FROM ' . $helper->quote(RecycleBinTable::getTableName()) . ' ssv_r'
			. ' WHERE ssv_r.DOCUMENT_ID = ' . $alias . '.ID)'
		;
		$conditions[] = 'EXISTS (SELECT 1 FROM ' . $helper->quote(CollectionTable::getTableName()) . ' ssv_c'
			. ' WHERE ssv_c.ID = ' . $alias . '.COLLECTION_ID'
			. " AND ssv_c.TRASHED_AT IS NULL AND ssv_c.IS_ARCHIVED = 'N')"
		;

		return implode(' AND ', $conditions);
	}

	/**
	 * @param string[] $codes
	 */
	private static function inheritedGrant(string $documentAlias, array $codes): Query
	{
		return self::grantRows($documentAlias, $codes)
			->where('SOURCE_DOCUMENT_ID', '!=', DocumentAccessService::SOURCE_NONE)
			->where('LEVEL', '>=', DocumentAccessService::LEVEL_VIEW)
		;
	}

	/**
	 * @param string[] $codes
	 */
	private static function explicitGrant(string $documentAlias, array $codes): Query
	{
		return self::grantRows($documentAlias, $codes)
			->where('SOURCE_DOCUMENT_ID', DocumentAccessService::SOURCE_NONE)
			->where('LEVEL', '>=', DocumentAccessService::LEVEL_VIEW)
		;
	}

	/**
	 * @param string[] $codes
	 */
	private static function explicitDeny(string $documentAlias, array $codes): Query
	{
		return self::grantRows($documentAlias, $codes)
			->where('SOURCE_DOCUMENT_ID', DocumentAccessService::SOURCE_NONE)
			->where('LEVEL', DocumentAccessService::LEVEL_NONE)
		;
	}

	/**
	 * @param string[] $codes
	 */
	private static function grantRows(string $documentAlias, array $codes): Query
	{
		return DocumentAccessTable::query()
			->setSelect(['ID'])
			->where('DOCUMENT_ID', new SqlExpression('?#.?#', $documentAlias, 'ID'))
			->whereIn('SUBJECT_CODE', $codes)
		;
	}

	private static function recycleBinRow(string $documentAlias): Query
	{
		return RecycleBinTable::query()
			->setSelect(['ID'])
			->where('DOCUMENT_ID', new SqlExpression('?#.?#', $documentAlias, 'ID'))
		;
	}

	/**
	 * The base is there to be read: neither in the recycle bin of bases nor archived.
	 */
	private static function liveCollection(string $documentAlias): Query
	{
		return CollectionTable::query()
			->setSelect(['ID'])
			->where('ID', new SqlExpression('?#.?#', $documentAlias, 'COLLECTION_ID'))
			->whereNull('TRASHED_AT')
			->where('IS_ARCHIVED', 'N')
		;
	}
}
