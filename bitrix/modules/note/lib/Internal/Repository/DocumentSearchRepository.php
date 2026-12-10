<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Repository;

use Bitrix\Main\Application;
use Bitrix\Main\ArgumentException;
use Bitrix\Main\DB\Ddl\DbType;
use Bitrix\Main\DB\SqlExpression;
use Bitrix\Main\Entity\EntityInterface;
use Bitrix\Main\ObjectPropertyException;
use Bitrix\Main\ORM\Entity;
use Bitrix\Main\ORM\Fields\ExpressionField;
use Bitrix\Main\ORM\Fields\FloatField;
use Bitrix\Main\ORM\Fields\IntegerField;
use Bitrix\Main\ORM\Fields\Relations\Reference;
use Bitrix\Main\ORM\Query\Join;
use Bitrix\Main\ORM\Query\Query;
use Bitrix\Main\Repository\Exception\PersistenceException;
use Bitrix\Main\Repository\RepositoryInterface;
use Bitrix\Main\SystemException;
use Bitrix\Main\Text\Emoji;
use Bitrix\Main\Type\DateTime;
use Bitrix\Note\Internal\Access\Service\DocumentAccessService;
use Bitrix\Note\Internal\Entity\Search\SearchIndexEntry;
use Bitrix\Note\Internal\Model\Document;
use Bitrix\Note\Internal\Model\DocumentAccessTable;
use Bitrix\Note\Internal\Model\DocumentTable;
use Bitrix\Note\Internal\Model\EventAuthorTable;
use Bitrix\Note\Internal\Model\EventTable;
use Bitrix\Note\Internal\Model\NoteDocumentSearchTable;
use Bitrix\Note\Internal\Repository\Mapper\SearchIndexEntryMapper;
use Bitrix\Note\Internal\Service\Document\ArticleFilter;
use Bitrix\Note\Internal\Service\RecycleBin\RecycleBinFilter;
use Bitrix\Note\Internal\Service\Search\DocumentModifiedAt;
use Bitrix\Note\Internal\Service\Search\SearchCache;
use Bitrix\Note\Internal\Service\Search\SearchFilter;
use Bitrix\Note\Internal\Service\Search\SearchIndexBody;
use Bitrix\Note\Internal\Service\Search\SearchScope;

class DocumentSearchRepository implements RepositoryInterface
{
	private const CANDIDATE_COLUMNS = ['BODY', 'TITLE'];
	private const SCOPE_ENTITY_PREFIX = 'NoteSearchScope';
	/** Characters of a text read for ranking and fragments: more than the ranker reads (SearchRanker::MAX_TEXT_WORDS). */
	public const TEXT_LENGTH = 300000;

	public function getById(mixed $id): ?EntityInterface
	{
		$documentId = (int)$id;
		if ($documentId <= 0)
		{
			return null;
		}

		$row = NoteDocumentSearchTable::query()
			->setSelect(['DOCUMENT_ID', 'BODY', 'TITLE'])
			->where('DOCUMENT_ID', $documentId)
			->fetch()
		;

		if ($row === false)
		{
			return null;
		}

		return SearchIndexEntryMapper::convertFromOrm($row);
	}

	/**
	 * @throws PersistenceException
	 */
	public function save(EntityInterface $entity): void
	{
		if (!$entity instanceof SearchIndexEntry)
		{
			throw new PersistenceException(
				'DocumentSearchRepository::save() accepts only ' . SearchIndexEntry::class,
			);
		}
		if ($entity->getDocumentId() <= 0)
		{
			throw new PersistenceException('SearchIndexEntry has invalid documentId');
		}

		$fields = SearchIndexEntryMapper::convertToOrm($entity);
		$fields['UPDATED_AT'] = new DateTime();

		try
		{
			NoteDocumentSearchTable::merge(
				$fields,
				[
					'BODY' => $fields['BODY'],
					'TITLE' => $fields['TITLE'],
					'UPDATED_AT' => $fields['UPDATED_AT'],
				],
				['DOCUMENT_ID'],
			);
		}
		catch (\Exception $e)
		{
			throw new PersistenceException($e->getMessage(), $e);
		}

		SearchCache::invalidateWindows();
	}

	/**
	 * @throws PersistenceException
	 */
	public function delete(mixed $id): void
	{
		$documentId = (int)$id;
		if ($documentId <= 0)
		{
			return;
		}

		try
		{
			NoteDocumentSearchTable::deleteByFilter(['=DOCUMENT_ID' => $documentId]);
		}
		catch (\Exception $e)
		{
			throw new PersistenceException($e->getMessage(), $e);
		}

		SearchCache::invalidateWindows();
	}

	/**
	 * @param int[] $documentIds
	 * @throws PersistenceException
	 */
	public function deleteByIds(array $documentIds): void
	{
		$normalized = array_values(array_unique(array_filter(
			array_map(static fn($id): int => (int)$id, $documentIds),
			static fn(int $id): bool => $id > 0,
		)));
		if (empty($normalized))
		{
			return;
		}

		try
		{
			NoteDocumentSearchTable::deleteByFilter(['=DOCUMENT_ID' => $normalized]);
		}
		catch (\Exception $e)
		{
			throw new PersistenceException($e->getMessage(), $e);
		}

		SearchCache::invalidateWindows();
	}

	/**
	 * Live documents of every live knowledge base, read off the covering state index in one pass. A base whose
	 * documents are all main or archived is still a live base and keeps its key with 0.
	 *
	 * @return array<int, int> collectionId => documents neither main nor archived
	 *
	 * @throws ArgumentException
	 * @throws ObjectPropertyException
	 * @throws SystemException
	 */
	public function countLiveDocumentsByCollection(): array
	{
		$query = DocumentTable::query()
			->setSelect(['COLLECTION_ID', 'IS_MAIN', 'IS_ARCHIVED'])
			->registerRuntimeField(new ExpressionField('DOCUMENTS', 'COUNT(*)'))
			->addSelect('DOCUMENTS')
			->setGroup(['COLLECTION_ID', 'IS_MAIN', 'IS_ARCHIVED'])
		;

		$stateGate = DocumentAccessService::buildCollectionStateFilter('COLLECTION_ID', []);
		if ($stateGate !== null)
		{
			$query->where($stateGate);
		}

		$counts = [];
		foreach ($query->fetchAll() as $row)
		{
			$collectionId = (int)$row['COLLECTION_ID'];
			$counts[$collectionId] ??= 0;
			if ($row['IS_MAIN'] === DocumentTable::IS_MAIN_NO && $row['IS_ARCHIVED'] === 'N')
			{
				$counts[$collectionId] += (int)$row['DOCUMENTS'];
			}
		}

		return $counts;
	}

	/**
	 * Documents with a grant row of at least view level for one of $codes - the rows
	 * {@see DocumentAccessService::userHasAnyGrant()} looks for, so the count is above zero exactly when it says yes.
	 * An upper bound of what the grants open: a denial elsewhere is not subtracted.
	 *
	 * @param string[] $codes
	 *
	 * @throws ArgumentException
	 * @throws ObjectPropertyException
	 * @throws SystemException
	 */
	public function countGrantedDocuments(array $codes): int
	{
		$codes = array_values(array_unique(DocumentAccessService::personalCodes($codes)));
		if ($codes === [])
		{
			return 0;
		}

		$row = DocumentAccessTable::query()
			->registerRuntimeField(new ExpressionField('DOCUMENTS', 'COUNT(DISTINCT %s)', ['DOCUMENT_ID']))
			->setSelect(['DOCUMENTS'])
			->whereIn('SUBJECT_CODE', $codes)
			->where('LEVEL', '>=', DocumentAccessService::LEVEL_VIEW)
			->fetch()
		;

		return (int)($row['DOCUMENTS'] ?? 0);
	}

	/**
	 * Visible documents whose $column matches $against, best first by the relevance of the database. Both forms
	 * on MySQL give the same $limit best; they differ only in what the query starts from.
	 *
	 * From the full-text matches, the default. MySQL is not asked to sort: InnoDB returns FULLTEXT matches by
	 * relevance and stops at the $limit-th visible one. Joined with the rights, the query has no hint to stop at
	 * the $limit-th match, so it reads a row for every match until $limit of them are visible: cheap when the
	 * scope sees much of the portal, a read of nearly every match when it sees little.
	 *
	 * From the documents of the scope ($driveByVisibility, for a scope with a list of bases): the live documents
	 * of its bases and the documents its grants open, each matched by its row of the index and sorted by
	 * relevance. Its cost is the number of documents in the scope. PostgreSQL has one form and ignores the flag.
	 *
	 * @return list<int>
	 *
	 * @throws ArgumentException
	 * @throws ObjectPropertyException
	 * @throws SystemException
	 */
	public function selectCandidates(
		string $column,
		string $against,
		SearchScope $scope,
		int $limit,
		bool $driveByVisibility = false,
	): array
	{
		if (!in_array($column, self::CANDIDATE_COLUMNS, true))
		{
			throw new ArgumentException('Unsupported search column', 'column');
		}
		if ($against === '' || $limit <= 0 || $scope->isEmpty())
		{
			return [];
		}
		if ($driveByVisibility && $scope->getCollectionIds() !== null && !$this->isPostgreSql())
		{
			return $this->selectCandidatesOfScope($column, $against, $scope, $limit);
		}

		$query = NoteDocumentSearchTable::query()
			->setSelect(['DOCUMENT_ID'])
			->whereMatch($column, $against)
			->where('DOCUMENT.IS_ARCHIVED', 'N')
			->setLimit($limit)
		;
		(new ArticleFilter())->applyExclusion($query, 'DOCUMENT.');
		$this->applyFilter($query, $scope->getFilter(), 'DOCUMENT.');
		$this->applyCandidateScope($query, $scope);

		if ($this->isPostgreSql())
		{
			$query
				->registerRuntimeField(
					'SCORE',
					(new ExpressionField('SCORE', $this->buildCandidateRankExpression($against), [$column]))
						->configureValueType(FloatField::class),
				)
				->addSelect('SCORE')
				->setOrder(['SCORE' => 'DESC', 'DOCUMENT_ID' => 'DESC'])
			;
		}

		$ids = [];
		foreach ($query->fetchAll() as $row)
		{
			$id = (int)$row['DOCUMENT_ID'];
			$ids[$id] = $id;
		}

		return array_values($ids);
	}

	/**
	 * A page of the documents of the scope whose body matches $against, in the order REST has always listed them:
	 * a word of the query in the title first, then by the relevance of the full-text index, then the newest.
	 *
	 * @param list<string> $titleWords words looked for in the title as they are
	 * @return list<array{documentId: int, collectionId: int, title: string, score: float}>
	 *
	 * @throws ArgumentException
	 * @throws ObjectPropertyException
	 * @throws SystemException
	 */
	public function listMatching(string $against, array $titleWords, SearchScope $scope, int $limit, int $offset): array
	{
		if ($against === '' || $limit <= 0 || $scope->isEmpty())
		{
			return [];
		}

		$sqlHelper = Application::getConnection()->getSqlHelper();
		$score = $this->isPostgreSql()
			? $this->buildCandidateRankExpression($against)
			: $sqlHelper->getMatchFunction('%s', "'" . $this->escapeForExpression($against) . "'")
		;

		$query = NoteDocumentSearchTable::query()
			->setSelect([
				'DOCUMENT_ID',
				'DOC_TITLE' => 'DOCUMENT.TITLE',
				'DOC_COLLECTION_ID' => 'DOCUMENT.COLLECTION_ID',
			])
			->registerRuntimeField(
				'SCORE',
				(new ExpressionField('SCORE', $score, ['BODY']))->configureValueType(FloatField::class),
			)
			->addSelect('SCORE')
			->whereMatch('BODY', $against)
			->where('DOCUMENT.IS_ARCHIVED', 'N')
			->setLimit($limit)
			->setOffset(max(0, $offset))
		;
		(new ArticleFilter())->applyExclusion($query, 'DOCUMENT.');
		$this->applyCandidateScope($query, $scope);

		$order = ['SCORE' => 'DESC', 'DOCUMENT_ID' => 'DESC'];
		$likes = [];
		foreach (array_values(array_unique($titleWords)) as $word)
		{
			if ($word !== '')
			{
				$likes[] = $sqlHelper->getIlikeOperator('%s', "'%%" . $this->escapeForExpression($word) . "%%'");
			}
		}
		if ($likes !== [])
		{
			$query->registerRuntimeField(
				'TITLE_MATCH',
				(new ExpressionField(
					'TITLE_MATCH',
					'CASE WHEN (' . implode(' OR ', $likes) . ') THEN 1 ELSE 0 END',
					array_fill(0, count($likes), 'DOCUMENT.TITLE'),
				))->configureValueType(IntegerField::class),
			);
			$order = ['TITLE_MATCH' => 'DESC'] + $order;
		}

		$rows = [];
		foreach ($query->setOrder($order)->fetchAll() as $row)
		{
			$rows[] = [
				'documentId' => (int)$row['DOCUMENT_ID'],
				'collectionId' => (int)($row['DOC_COLLECTION_ID'] ?? 0),
				'title' => (string)($row['DOC_TITLE'] ?? ''),
				'score' => (float)$row['SCORE'],
			];
		}

		return $rows;
	}

	/**
	 * Title, base and whether each expression matches BODY. Rights are not checked: the ids come from
	 * selectCandidates(), which reads only the scope.
	 *
	 * @param int[] $documentIds
	 * @param array<string, string> $againstByKey an empty expression is a miss without a column of its own
	 * @param array<string, list<int>> $knownMatches expression => every document of the scope its BODY matches, as
	 *     read by selectCandidates(): such an expression is answered from the list, without a MATCH of its own
	 * @return array<int, array{title: string, collectionId: int, hits: array<string, bool>}>
	 *
	 * @throws ArgumentException
	 * @throws ObjectPropertyException
	 * @throws SystemException
	 */
	public function fetchWordHits(array $documentIds, array $againstByKey, array $knownMatches = []): array
	{
		$ids = $this->normalizeDocumentIds($documentIds);
		if ($ids === [])
		{
			return [];
		}

		$query = NoteDocumentSearchTable::query()
			->setSelect([
				'DOCUMENT_ID',
				'DOC_TITLE' => 'DOCUMENT.TITLE',
				'DOC_COLLECTION_ID' => 'DOCUMENT.COLLECTION_ID',
			])
			->whereIn('DOCUMENT_ID', $ids)
		;

		$sqlHelper = Application::getConnection()->getSqlHelper();
		$aliasByKey = [];
		$knownByKey = [];
		foreach ($againstByKey as $key => $against)
		{
			$against = (string)$against;
			if ($against === '')
			{
				continue;
			}
			if (isset($knownMatches[$against]))
			{
				$knownByKey[$key] = array_flip($knownMatches[$against]);
				continue;
			}

			$alias = 'HIT_' . count($aliasByKey);
			$aliasByKey[$key] = $alias;
			$match = $sqlHelper->getMatchFunction('%s', "'" . $this->escapeForExpression($against) . "'");
			$query
				->registerRuntimeField(
					$alias,
					(new ExpressionField($alias, "CASE WHEN ({$match}) THEN 1 ELSE 0 END", ['BODY']))
						->configureValueType(IntegerField::class),
				)
				->addSelect($alias)
			;
		}

		$out = [];
		foreach ($query->fetchAll() as $row)
		{
			$documentId = (int)$row['DOCUMENT_ID'];
			$hits = [];
			foreach (array_keys($againstByKey) as $key)
			{
				if (isset($knownByKey[$key]))
				{
					$hits[$key] = isset($knownByKey[$key][$documentId]);
				}
				else
				{
					$hits[$key] = isset($aliasByKey[$key]) && (int)$row[$aliasByKey[$key]] === 1;
				}
			}

			$out[$documentId] = [
				'title' => (string)($row['DOC_TITLE'] ?? ''),
				'collectionId' => (int)($row['DOC_COLLECTION_ID'] ?? 0),
				'hits' => $hits,
			];
		}

		return $out;
	}

	/**
	 * Texts of the index without the tail of forms, each cut to $length characters of the stored body. Rights are
	 * not checked, as in fetchWordHits().
	 *
	 * @param int[] $documentIds
	 * @param list<int>|null $cutIds documents whose text was cut: the stored body is longer than the decoded text
	 * @return array<int, string>
	 *
	 * @throws ArgumentException
	 * @throws ObjectPropertyException
	 * @throws SystemException
	 */
	public function fetchTexts(array $documentIds, ?array &$cutIds = null, int $length = self::TEXT_LENGTH): array
	{
		$cutIds = [];
		$ids = $this->normalizeDocumentIds($documentIds);
		if ($ids === [])
		{
			return [];
		}

		$rows = NoteDocumentSearchTable::query()
			->setSelect(['DOCUMENT_ID', 'BODY_TEXT'])
			->registerRuntimeField(
				new ExpressionField('BODY_TEXT', 'SUBSTRING(%s, 1, ' . max(1, $length) . ')', ['BODY'])
			)
			->whereIn('DOCUMENT_ID', $ids)
			->fetchAll()
		;

		$out = [];
		foreach ($rows as $row)
		{
			$body = (string)($row['BODY_TEXT'] ?? '');
			if (mb_strlen($body) >= $length)
			{
				$cutIds[] = (int)$row['DOCUMENT_ID'];
			}
			$out[(int)$row['DOCUMENT_ID']] = SearchIndexBody::withoutTail(Emoji::decode($body));
		}

		return $out;
	}

	/**
	 * The form of {@see selectCandidates()} that starts from the documents of the scope. The same MATCH in the
	 * select and in the condition is one full-text search; "+ 0" keeps the index from being the way in.
	 *
	 * @return list<int>
	 *
	 * @throws ArgumentException
	 * @throws ObjectPropertyException
	 * @throws SystemException
	 */
	private function selectCandidatesOfScope(string $column, string $against, SearchScope $scope, int $limit): array
	{
		$scopeEntity = $this->getScopeEntity($scope);
		if ($scopeEntity === null)
		{
			return [];
		}

		$match = Application::getConnection()->getSqlHelper()->getMatchFunction(
			'%s',
			"'" . $this->escapeForExpression($against) . "'",
		);
		$rows = NoteDocumentSearchTable::query()
			->registerRuntimeField(new Reference(
				'SCOPE',
				$scopeEntity,
				Join::on('this.DOCUMENT_ID', 'ref.ID'),
				['join_type' => Join::TYPE_INNER],
			))
			->registerRuntimeField(
				'SCORE',
				(new ExpressionField('SCORE', $match, [$column]))->configureValueType(FloatField::class),
			)
			->registerRuntimeField(
				'MATCHED',
				(new ExpressionField('MATCHED', '(%s + 0)', ['SCORE']))->configureValueType(FloatField::class),
			)
			->setSelect(['DOCUMENT_ID', 'SCORE'])
			->whereNotNull('SCOPE.ID')
			->where('MATCHED', '>', 0)
			->setOrder(['SCORE' => 'DESC', 'DOCUMENT_ID' => 'DESC'])
			->setLimit($limit)
			->fetchAll()
		;

		$ids = [];
		foreach ($rows as $row)
		{
			$id = (int)$row['DOCUMENT_ID'];
			$ids[$id] = $id;
		}

		return array_values($ids);
	}

	/**
	 * The documents of the scope as an entity over a derived table: live documents of its bases, united with the
	 * documents its grants open. The entity is a class declared at run time and named after its SQL, so a scope
	 * declares it once per process and every next search of the same scope reuses it.
	 *
	 * @throws ArgumentException
	 * @throws SystemException
	 */
	private function getScopeEntity(SearchScope $scope): ?Entity
	{
		$branches = [];

		$collectionIds = $scope->getCollectionIds() ?? [];
		if ($collectionIds !== [])
		{
			$branches[] = $this->queryLiveDocuments($scope->getFilter())->whereIn('COLLECTION_ID', $collectionIds);
		}

		$codes = $scope->getPersonalCodes();
		if ($codes !== [])
		{
			$branches[] = $this->queryLiveDocuments($scope->getFilter())
				->whereIn(
					'ID',
					DocumentAccessTable::query()
						->setSelect(['DOCUMENT_ID'])
						->whereIn('SUBJECT_CODE', $codes)
						->where('LEVEL', '>=', DocumentAccessService::LEVEL_VIEW),
				)
				->where(DocumentAccessService::buildDocumentGrantFilter('ID', $codes))
			;
		}

		$query = array_shift($branches);
		if ($query === null)
		{
			return null;
		}
		foreach ($branches as $branch)
		{
			$query->union($branch);
		}

		$name = self::SCOPE_ENTITY_PREFIX . md5($query->getQuery());
		if (class_exists($name . 'Table', false))
		{
			return Entity::getInstance($name);
		}

		return Entity::getInstanceByQuery($query, $name);
	}

	private function queryLiveDocuments(?SearchFilter $filter = null): Query
	{
		$query = DocumentTable::query()
			->setSelect(['ID'])
			->where('IS_ARCHIVED', 'N')
		;
		(new ArticleFilter())->applyExclusion($query);

		$stateGate = DocumentAccessService::buildCollectionStateFilter('COLLECTION_ID', []);
		if ($stateGate !== null)
		{
			$query->where($stateGate);
		}

		$this->applyFilter($query, $filter ?? SearchFilter::none(), '');

		return $query;
	}

	private function applyCandidateScope(Query $query, SearchScope $scope): void
	{
		$collectionIds = $scope->getCollectionIds();
		if ($collectionIds !== null)
		{
			$query->where(DocumentAccessService::buildListVisibilityFilter(
				'DOCUMENT_ID',
				'DOCUMENT.COLLECTION_ID',
				$scope->getPersonalCodes(),
				$collectionIds,
			));

			return;
		}

		$stateGate = DocumentAccessService::buildCollectionStateFilter('DOCUMENT.COLLECTION_ID', []);
		if ($stateGate !== null)
		{
			$query->where($stateGate);
		}
	}

	/**
	 * The documents of the ids the scope may see and that are not in the recycle bin, read with the given fields
	 * in one query: the check of the right and the read of the page are the same request.
	 *
	 * @param int[] $documentIds
	 * @param string[] $select
	 * @return array<int, Document> by id, in the order of the ids
	 */
	public function readVisible(array $documentIds, SearchScope $scope, array $select): array
	{
		$ids = $this->normalizeDocumentIds($documentIds);
		if ($ids === [] || $scope->isEmpty())
		{
			return [];
		}

		$query = $this->queryLiveDocuments($scope->getFilter())->setSelect($select)->whereIn('ID', $ids);
		// The bin keeps the rights and the flags of a document as they were: only its own table tells.
		(new RecycleBinFilter())->applyExclusion($query);
		if ($scope->getCollectionIds() !== null)
		{
			$query->where(DocumentAccessService::buildListVisibilityFilter(
				'ID', 'COLLECTION_ID', $scope->getPersonalCodes(), $scope->getCollectionIds(),
			));
		}
		$byId = [];
		foreach ($query->fetchCollection() as $document)
		{
			$byId[(int)$document->getId()] = $document;
		}

		$out = [];
		foreach ($ids as $id)
		{
			if (isset($byId[$id]))
			{
				$out[$id] = $byId[$id];
			}
		}

		return $out;
	}

	private function applyFilter(Query $query, SearchFilter $filter, string $documentPrefix): void
	{
		if ($filter->createdBy !== null)
		{
			$query->where($documentPrefix . 'CREATED_BY', $filter->createdBy);
		}
		if ($filter->createdFrom !== null)
		{
			$query->where($documentPrefix . 'CREATED_AT', '>=', $filter->createdFrom);
		}
		if ($filter->updatedFrom !== null)
		{
			$query->registerRuntimeField(DocumentModifiedAt::expression($documentPrefix));
			$query->where('MODIFIED_AT', '>=', $filter->updatedFrom);
		}
		if ($filter->updatedBy !== null)
		{
			$query->registerRuntimeField($this->editedByField($documentPrefix, $filter->updatedBy));
			$query->where(Query::filter()->logic('or')
				->where($documentPrefix . 'UPDATED_BY', $filter->updatedBy)
				->where('FILTER_EDITED', 1)
			);
		}
	}

	/**
	 * Whether the user is among the authors of an edit of the document. The subquery goes into the template of an
	 * expression field: its own percent signs are escaped there, and the id of the document takes the place of the
	 * marker.
	 */
	private function editedByField(string $documentPrefix, int $userId): ExpressionField
	{
		$marker = '__NOTE_EDITED_DOCUMENT_ID__';
		$events = EventTable::query()
			->setSelect(['ID'])
			->registerRuntimeField(new Reference(
				'FILTER_AUTHOR', EventAuthorTable::class, Join::on('this.ID', 'ref.EVENT_ID'),
			))
			->where('SCOPE', EventTable::SCOPE_DOCUMENT)
			->where('EVENT_TYPE', 'content_changed')
			->where('FILTER_AUTHOR.USER_ID', $userId)
			->where('ENTITY_ID', new SqlExpression($marker))
		;
		$subquery = str_replace(['%', $marker], ['%%', '%s'], $events->getQuery());

		return new ExpressionField(
			'FILTER_EDITED',
			'CASE WHEN EXISTS (' . $subquery . ') THEN 1 ELSE 0 END',
			[$documentPrefix . 'ID'],
		);
	}

	private function buildCandidateRankExpression(string $against): string
	{
		$escaped = $this->escapeForExpression($against);

		return "ts_rank(to_tsvector('english', %s), to_tsquery('english', '{$escaped}'))";
	}

	/**
	 * forSql() for the template of an ExpressionField: the template goes through sprintf, so % is doubled.
	 */
	private function escapeForExpression(string $against): string
	{
		$sqlHelper = Application::getConnection()->getSqlHelper();

		return str_replace('%', '%%', $sqlHelper->forSql($against));
	}

	/**
	 * @param int[] $documentIds
	 * @return list<int>
	 */
	private function normalizeDocumentIds(array $documentIds): array
	{
		return array_values(array_unique(array_filter(
			array_map(static fn($id): int => (int)$id, $documentIds),
			static fn(int $id): bool => $id > 0,
		)));
	}

	private function isPostgreSql(): bool
	{
		$connection = Application::getConnection();

		return DbType::getByConnectionType($connection->getType()) === DbType::PostgreSql;
	}
}
