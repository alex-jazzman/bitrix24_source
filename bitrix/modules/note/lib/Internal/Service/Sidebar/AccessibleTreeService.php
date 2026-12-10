<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Sidebar;

use Bitrix\Main\Application;
use Bitrix\Main\Config\Feature;
use Bitrix\Main\ORM\Query\Query;
use Bitrix\Main\Type\DateTime;
use Bitrix\Note\Internal\Access\PortalAdmin;
use Bitrix\Note\Internal\Access\Service\CollectionAccessService;
use Bitrix\Note\Internal\Access\Service\DocumentAccessService;
use Bitrix\Note\Internal\Config\Feature\DocumentNotifications;
use Bitrix\Note\Internal\Model\DocumentTable;
use Bitrix\Note\Internal\Model\FavoriteTable;
use Bitrix\Note\Internal\Repository\DocumentRepository;
use Bitrix\Note\Internal\Repository\FavoriteRepository;
use Bitrix\Note\Internal\Repository\SharedSectionGrantRepository;
use Bitrix\Note\Internal\Service\Document\BranchCardBuilder;
use Bitrix\Note\Internal\Service\Subscription\CoverageResolver;
use Bitrix\Note\Internal\Service\User\AuthorResolver;

/**
 * Documents a user reaches WITHOUT collection VIEW (document-level grants only); the top level is the
 * grants themselves, newest first. Inaccessible ancestor documents are never surfaced.
 *
 * Every read decides rights inside its query ({@see SharedSectionVisibility}), so a page is empty only
 * at the end of the section and a chevron promises exactly what the branch opens.
 */
final class AccessibleTreeService
{
	private const MAX_LIMIT = 200;
	// Parents asked in one statement of the hasChildren probe, a UNION ALL branch each.
	private const PROBE_CHUNK = 100;
	private const BRANCH_PAGE = 50;
	private const COUNT_CHUNK = 1000;
	// Rows one answer of listBranches() carries, as in the collection tree.
	private const BRANCHES_ROW_BUDGET = 2000;
	// Grants the summary of every page load reads at most to tell whether the section is empty; past it the
	// answer is "unknown" and the section tells it when opened. The first portion holds the usual reader.
	private const SUMMARY_READ_LIMIT = 1000;
	private const SUMMARY_FIRST_PORTION = 50;

	public function __construct(
		private readonly SharedSectionGrantService $grantService = new SharedSectionGrantService(),
		private readonly CoverageResolver $coverageResolver = new CoverageResolver(),
		private readonly DocumentRepository $documentRepository = new DocumentRepository(),
		private readonly AuthorResolver $authorResolver = new AuthorResolver(),
		private readonly BranchCardBuilder $cardBuilder = new BranchCardBuilder(),
		private readonly SharedUnreadService $unreadService = new SharedUnreadService(),
		private readonly SharedSectionGrantRepository $grantRepository = new SharedSectionGrantRepository(),
	) {}

	/**
	 * One page of the section's top level: grants handed to this reader, newest first. While notifications
	 * are on, every document also carries `notify`, its bell state ({@see CoverageResolver::resolve()}).
	 * A row says whether it is new to the reader and who shared it ({@see SharedUnreadService}); the first
	 * page also counts the new rows of the whole section.
	 *
	 * @param array<int, string> $accessCodes
	 * @param array{sharedAt: int, id: int}|null $afterCursor
	 * @return array{
	 *   documents: array<int, array{id: int, collectionId: int, parentId: null, title: string, position: int,
	 *     hasChildren: bool, isFavorite: bool, sharedAt: int, isUnread: bool, sharedBy: ?string, canEdit: bool}>,
	 *   nextCursor: array{sharedAt: int, id: int}|null,
	 *   unread?: array{count: int, cap: int},
	 * }
	 */
	public function list(int $userId, array $accessCodes, int $limit, ?array $afterCursor = null): array
	{
		$empty = ['documents' => [], 'nextCursor' => null];
		if (empty($afterCursor))
		{
			$empty['unread'] = ['count' => 0, 'cap' => SharedUnreadService::COUNT_CAP];
		}

		// A portal admin sees every collection in full, so nothing is reachable "without
		// collection access" - mirrors listSharedWithMeIds.
		if ($userId <= 0 || PortalAdmin::isAdmin($userId))
		{
			return $empty;
		}

		$after = null;
		if (!empty($afterCursor))
		{
			$after = self::readSharedCursor($afterCursor);
			if ($after === null)
			{
				// Not a cursor this section hands out; the first page instead would repeat it.
				return $empty;
			}
		}

		$limit = max(1, min(self::MAX_LIMIT, $limit));

		$codesPersonal = DocumentAccessService::personalCodes($accessCodes);
		if (empty($codesPersonal))
		{
			return $empty;
		}

		// Written before the section is first found empty: a later grant that comes without a push (to a
		// department, a group) must find the mark behind it, not one written at the next load after it.
		$seenAt = $this->unreadService->seenAt($userId);
		$accessibleCollectionIds = $this->resolveAccessibleCollectionIds($accessCodes);

		// +1 lookahead tells "there is another page" without a second query.
		$grants = $this->grantService->getPage($codesPersonal, $after, $limit + 1, $accessibleCollectionIds);
		if (empty($grants))
		{
			return $empty;
		}

		$nextCursor = null;
		if (count($grants) > $limit)
		{
			$grants = array_slice($grants, 0, $limit);
			$last = end($grants);
			$nextCursor = ['sharedAt' => $last['sharedAt'], 'id' => $last['documentId']];
		}

		$ids = array_column($grants, 'documentId');
		$byId = [];
		$result = DocumentTable::query()
			->setSelect(['ID', 'COLLECTION_ID', 'TITLE', 'EMOJI', 'POSITION'])
			->whereIn('ID', $ids)
			->exec()
		;
		while ($row = $result->fetch())
		{
			$byId[(int)$row['ID']] = $row;
		}

		$hasChildrenMap = $this->resolveHasChildren($ids, $codesPersonal, $accessibleCollectionIds);
		$favoriteIds = $this->resolveFavoriteIds($userId, $ids);
		$collectionOf = array_map(static fn(array $row): int => (int)$row['COLLECTION_ID'], $byId);
		$notifyStates = $this->resolveNotifyStates($userId, $collectionOf);
		$editable = $this->resolveEditableIds($userId, $accessCodes, $collectionOf);
		$unreadIds = $this->unreadService->unreadAmong($userId, $grants, $seenAt);
		$ownGrants = $this->grantRepository->getLatestOwnGrants($ids, $codesPersonal);
		$sharers = $this->authorResolver->resolve(array_column($ownGrants, 'sharedBy'));

		// Membership and order come from the grants; the read above only adds row data.
		$documents = [];
		foreach ($grants as $grant)
		{
			$id = $grant['documentId'];
			$row = $byId[$id] ?? null;
			if ($row === null)
			{
				continue;
			}

			$documents[] = $this->withRowState([
				'id' => $id,
				'collectionId' => (int)$row['COLLECTION_ID'],
				// Anything above is either out of reach or a grant of its own, so never a parent here.
				'parentId' => null,
				'title' => (string)($row['TITLE'] ?? ''),
				'emoji' => $row['EMOJI'] ?? null,
				// Not used for ordering here; the row is drawn by the same code as a collection tree row.
				'position' => (int)($row['POSITION'] ?? 0),
				'hasChildren' => isset($hasChildrenMap[$id]),
				'isFavorite' => isset($favoriteIds[$id]),
				'sharedAt' => $grant['sharedAt'],
				'isUnread' => isset($unreadIds[$id]),
				'sharedBy' => $sharers[$ownGrants[$id]['sharedBy'] ?? 0]['name'] ?? null,
			], $notifyStates, $editable);
		}

		$page = ['documents' => $documents, 'nextCursor' => $nextCursor];
		if ($after === null)
		{
			$page['unread'] = [
				'count' => $this->unreadService->count($userId, $codesPersonal, $accessibleCollectionIds, $seenAt),
				'cap' => SharedUnreadService::COUNT_CAP,
			];
		}

		return $page;
	}

	/**
	 * What the sidebar draws of the section before it is opened: how many rows are new and whether there is
	 * anything at all. Null when the reader has no such section.
	 *
	 * @param array<int, string> $accessCodes
	 * @return array{unreadCount: int, unreadCountCap: int, sharedCount: ?int, sharedCountCap: int}|null
	 * sharedCount is null when the reading stopped before telling whether the section is empty
	 */
	public function summarize(int $userId, array $accessCodes): ?array
	{
		if ($userId <= 0 || PortalAdmin::isAdmin($userId))
		{
			return null;
		}

		$summary = [
			'unreadCount' => 0,
			'unreadCountCap' => SharedUnreadService::COUNT_CAP,
			'sharedCount' => 0,
			// Only emptiness is told: one row is enough for it.
			'sharedCountCap' => 1,
		];
		$codesPersonal = DocumentAccessService::personalCodes($accessCodes);
		if (empty($codesPersonal))
		{
			return $summary;
		}

		// Before the emptiness check, for the same reason as in list().
		$seenAt = $this->unreadService->seenAt($userId);
		$accessibleCollectionIds = $this->resolveAccessibleCollectionIds($accessCodes);
		// Read once for the emptiness check and every portion of the count.
		$subtreeRoots = $this->grantService->readSubtreeRoots(
			$codesPersonal,
			SharedUnreadService::SCAN_LIMIT,
			$accessibleCollectionIds,
		);
		$first = $this->grantService->getPageWithin(
			$codesPersonal,
			null,
			1,
			$accessibleCollectionIds,
			self::SUMMARY_READ_LIMIT,
			self::SUMMARY_FIRST_PORTION,
			$subtreeRoots,
		);
		if ($first['rows'] === [])
		{
			if ($first['cut'])
			{
				$summary['sharedCount'] = null;
			}

			return $summary;
		}

		$summary['sharedCount'] = 1;
		$summary['unreadCount'] = $this->unreadService->count(
			$userId,
			$codesPersonal,
			$accessibleCollectionIds,
			$seenAt,
			$subtreeRoots,
		);

		return $summary;
	}

	/**
	 * New rows of the section, at most {@see SharedUnreadService::COUNT_CAP}. $firstMark is the mark a user
	 * without one gets instead of now.
	 *
	 * @param array<int, string> $accessCodes
	 */
	public function countUnread(int $userId, array $accessCodes, ?DateTime $firstMark = null): int
	{
		$codesPersonal = DocumentAccessService::personalCodes($accessCodes);
		if ($userId <= 0 || empty($codesPersonal) || PortalAdmin::isAdmin($userId))
		{
			return 0;
		}

		return $this->unreadService->count(
			$userId,
			$codesPersonal,
			$this->resolveAccessibleCollectionIds($accessCodes),
			$this->unreadService->seenAt($userId, $firstMark),
		);
	}

	/**
	 * Whether the document is a new row of the reader's section right now. Asked before an opening is
	 * recorded, so that only an opening which takes a row out of the new ones is announced.
	 *
	 * @param array<int, string> $accessCodes
	 */
	public function isUnreadRow(int $userId, array $accessCodes, int $documentId): bool
	{
		$codesPersonal = DocumentAccessService::personalCodes($accessCodes);
		if ($userId <= 0 || $documentId <= 0 || empty($codesPersonal) || PortalAdmin::isAdmin($userId))
		{
			return false;
		}

		// Most documents a reader opens have no grant of the reader's own, and then nothing else is read.
		$grant = $this->grantRepository->getLatestOwnGrants([$documentId], $codesPersonal)[$documentId] ?? null;
		if ($grant === null)
		{
			return false;
		}

		$seenAt = $this->unreadService->seenAt($userId);
		$grants = [['documentId' => $documentId, 'sharedAt' => $grant['sharedAt']]];
		if ($this->unreadService->unreadAmong($userId, $grants, $seenAt) === [])
		{
			return false;
		}

		$visible = $this->grantRepository->listVisibleDocumentIds(
			[$documentId],
			$codesPersonal,
			$this->resolveAccessibleCollectionIds($accessCodes),
		);

		return isset($visible[$documentId]);
	}

	/**
	 * ACL-aware direct children of one accessible document. The regular listByParent
	 * endpoint cannot serve this section: it requires collection VIEW, which a document-grant
	 * recipient by definition lacks. Ordering and cursor shape match the collection tree
	 * (POSITION DESC, ID DESC / {position, id}) so both trees paginate identically, and access is
	 * decided inside the query, so a page is empty only at the end of the branch. Documents are the
	 * branch cards of the collection tree ({@see BranchCardBuilder}) and carry `notify` as on the top level.
	 *
	 * @param array<int, string> $accessCodes
	 * @param array{position: int, id: int}|null $afterCursor
	 * @return array{
	 *   documents: array<int, array{id: int, collectionId: int, parentId: int, title: string, position: int,
	 *     hasChildren: bool, childCount: int, changedAt: string, excerpt: string, author: ?array,
	 *     isFavorite: bool, isArchived: bool, canEdit: bool}>,
	 *   nextCursor: array{position: int, id: int}|null
	 * }
	 */
	public function listChildren(
		int $userId,
		array $accessCodes,
		int $collectionId,
		int $parentId,
		int $limit,
		?array $afterCursor = null,
	): array
	{
		$empty = ['documents' => [], 'nextCursor' => null];

		if ($userId <= 0 || $collectionId <= 0 || $parentId <= 0)
		{
			return $empty;
		}

		if (PortalAdmin::isAdmin($userId))
		{
			return $empty;
		}

		$limit = max(1, min(self::MAX_LIMIT, $limit));

		$codesPersonal = DocumentAccessService::personalCodes($accessCodes);
		if (empty($codesPersonal))
		{
			return $empty;
		}

		$accessibleCollectionIds = $this->resolveAccessibleCollectionIds($accessCodes);
		if (in_array($collectionId, $accessibleCollectionIds, true))
		{
			// The collection is viewable, so this branch belongs to the regular tree, not here.
			return $empty;
		}

		if (!$this->isNodeAccessible($parentId, $collectionId, $codesPersonal, $accessibleCollectionIds))
		{
			return $empty;
		}

		$afterPosition = isset($afterCursor['position']) ? (int)$afterCursor['position'] : null;
		$afterId = isset($afterCursor['id']) ? (int)$afterCursor['id'] : null;
		if ($afterId === null || $afterId <= 0)
		{
			$afterPosition = null;
			$afterId = null;
		}

		// Not via DocumentRepository::getDocumentMetaByParent(): it is ORM-cached, and a per-user rights
		// condition would make its cache key personal. Its exclusions and order are mirrored here.
		$query = $this->childrenQuery($collectionId, $parentId, $codesPersonal, $accessibleCollectionIds)
			->setSelect([
				'ID', 'COLLECTION_ID', 'PARENT_ID', 'TITLE', 'EMOJI', 'POSITION',
				'CREATED_BY', 'UPDATED_AT', 'CONTENT_UPDATED_AT', 'IS_ARCHIVED',
			])
			->addOrder('POSITION', 'DESC')
			->addOrder('ID', 'DESC')
			// +1 lookahead tells "there is another page" without a second COUNT query.
			->setLimit($limit + 1)
		;

		if ($afterPosition !== null && $afterId !== null)
		{
			$query->where(
				Query::filter()->logic('or')
					->where('POSITION', '<', $afterPosition)
					->where(
						Query::filter()
							->where('POSITION', $afterPosition)
							->where('ID', '<', $afterId)
					)
			);
		}

		$rows = $query->fetchAll();
		$pageRows = array_slice($rows, 0, $limit);

		$nextCursor = null;
		if (count($rows) > $limit)
		{
			$last = end($pageRows);
			$nextCursor = ['position' => (int)$last['POSITION'], 'id' => (int)$last['ID']];
		}

		$kept = [];
		foreach ($pageRows as $row)
		{
			$kept[(int)$row['ID']] = $row;
		}

		if (empty($kept))
		{
			return ['documents' => [], 'nextCursor' => $nextCursor];
		}

		$ids = array_keys($kept);
		// Counted under the same rights the page itself was read with, as the counter of the open
		// document is (NodeContextResolver): a child the reader may not open is not announced.
		$childCountMap = $this->documentRepository->getLiveChildCountMap(
			[$collectionId],
			$ids,
			DocumentAccessService::buildListVisibilityFilter(
				'ID',
				'COLLECTION_ID',
				$codesPersonal,
				$accessibleCollectionIds,
			),
		);
		$authors = $this->authorResolver->resolve(array_column($kept, 'CREATED_BY'));
		$cards = $this->cardBuilder->build(
			array_values($kept),
			$authors,
			$childCountMap,
			array_keys($this->resolveFavoriteIds($userId, $ids)),
		);

		$collectionOf = array_fill_keys($ids, $collectionId);
		$notifyStates = $this->resolveNotifyStates($userId, $collectionOf);
		$editable = $this->resolveEditableIds($userId, $accessCodes, $collectionOf);
		$documents = [];
		foreach ($cards as $card)
		{
			$documents[] = $this->withRowState($card, $notifyStates, $editable);
		}

		return ['documents' => $documents, 'nextCursor' => $nextCursor];
	}

	/**
	 * The remembered open branches of the section restored in one call: the first page of each, read
	 * under the rights of the section ({@see listChildren()}). Whether a branch hangs under a row on screen
	 * is the client's to tell - it holds the rows.
	 *
	 * A document the reader no longer reaches through the section is gone: deleted, archived, in the bin,
	 * no grant left, or a base the reader now holds as a whole. Branches that do not fit into the budget of
	 * the answer are put off in the order asked, to be read by the next call.
	 *
	 * @param array<int, string> $accessCodes
	 * @param int[] $documentIds
	 * @return array{
	 *   branches: array<string, array{documents: array, nextCursor: array{position: int, id: int}|null}>,
	 *   gone: int[],
	 *   deferred: array<int, array{collectionId: int, parentId: int}>,
	 * } branches by the key of the section namespace, "shared:<collectionId>:<parentId>"
	 */
	public function listBranches(int $userId, array $accessCodes, array $documentIds): array
	{
		$empty = ['branches' => [], 'gone' => [], 'deferred' => []];
		$ids = [];
		foreach ($documentIds as $documentId)
		{
			$documentId = (int)$documentId;
			if ($documentId > 0)
			{
				$ids[$documentId] = true;
			}
		}
		if ($userId <= 0 || $ids === [] || PortalAdmin::isAdmin($userId))
		{
			return $empty;
		}
		$ids = array_keys($ids);

		$codesPersonal = DocumentAccessService::personalCodes($accessCodes);
		if (empty($codesPersonal))
		{
			return ['branches' => [], 'gone' => $ids, 'deferred' => []];
		}

		$accessibleCollectionIds = $this->resolveAccessibleCollectionIds($accessCodes);
		$anchorQuery = DocumentTable::query()
			->setSelect(['ID', 'COLLECTION_ID'])
			->whereIn('ID', $ids)
		;
		SharedSectionVisibility::apply(
			$anchorQuery,
			$anchorQuery->getInitAlias(),
			$codesPersonal,
			$accessibleCollectionIds,
		);
		$collectionOf = [];
		foreach ($anchorQuery->fetchAll() as $row)
		{
			$collectionOf[(int)$row['ID']] = (int)$row['COLLECTION_ID'];
		}

		$parents = [];
		$gone = [];
		foreach ($ids as $id)
		{
			if (isset($collectionOf[$id]))
			{
				$parents[] = [$collectionOf[$id], $id];
			}
			else
			{
				$gone[] = $id;
			}
		}
		if ($parents === [])
		{
			return ['branches' => [], 'gone' => $gone, 'deferred' => []];
		}

		// Every base read here is one an anchor above passed the whole predicate in: alive and not held as a
		// whole. Only the rights are left to check row by row.
		$read = $this->documentRepository->getFirstPagesByParents(
			$parents,
			self::BRANCH_PAGE + 1,
			DocumentRepository::BRANCH_SCAN_CAP,
			SharedSectionVisibility::grants(DocumentTable::query()->getInitAlias(), $codesPersonal),
		);

		$pages = [];
		$deferred = [];
		$budget = self::BRANCHES_ROW_BUDGET;
		foreach ($parents as [$collectionId, $parentId])
		{
			$rows = $read['rows'][DocumentRepository::branchKey($collectionId, $parentId)] ?? [];
			$size = min(count($rows), self::BRANCH_PAGE);
			// Once one branch is put off, so is everything after it: the answer keeps the order asked.
			if ($deferred !== [] || ($size > $budget && $pages !== []))
			{
				$deferred[] = ['collectionId' => $collectionId, 'parentId' => $parentId];

				continue;
			}
			$pages[] = [$collectionId, $parentId, $rows];
			$budget -= $size;
		}

		return [
			'branches' => $this->buildBranchPages(
				$userId,
				$accessCodes,
				$codesPersonal,
				$accessibleCollectionIds,
				$pages,
			),
			'gone' => $gone,
			'deferred' => $deferred,
		];
	}

	/**
	 * Cards of several branches at once, as listChildren() draws one: the nested count under the rights the
	 * branch was read with, a count per base, and one read for the authors, the stars, the bells and the
	 * right to edit.
	 *
	 * @param array<int, string> $accessCodes
	 * @param string[] $codesPersonal
	 * @param int[] $accessibleCollectionIds
	 * @param array<int, array{0: int, 1: int, 2: list<array<string, mixed>>}> $pages rows with the lookahead one
	 * @return array<string, array{documents: array, nextCursor: array{position: int, id: int}|null}>
	 */
	private function buildBranchPages(
		int $userId,
		array $accessCodes,
		array $codesPersonal,
		array $accessibleCollectionIds,
		array $pages,
	): array
	{
		$shown = [];
		$idsByBase = [];
		$collectionOf = [];
		foreach ($pages as [$collectionId, $parentId, $rows])
		{
			$pageRows = array_slice($rows, 0, self::BRANCH_PAGE);
			$shown[] = [$collectionId, $parentId, $pageRows, count($rows) > self::BRANCH_PAGE];
			foreach ($pageRows as $row)
			{
				$idsByBase[$collectionId][] = (int)$row['ID'];
				$collectionOf[(int)$row['ID']] = $collectionId;
			}
		}

		$childCountMap = [];
		$visibility = DocumentAccessService::buildListVisibilityFilter(
			'ID',
			'COLLECTION_ID',
			$codesPersonal,
			$accessibleCollectionIds,
		);
		foreach ($idsByBase as $collectionId => $baseIds)
		{
			foreach (array_chunk($baseIds, self::COUNT_CHUNK) as $chunk)
			{
				$childCountMap += $this->documentRepository->getLiveChildCountMap(
					[$collectionId],
					$chunk,
					clone $visibility,
				);
			}
		}

		$allRows = $shown === [] ? [] : array_merge(...array_map(static fn(array $page): array => $page[2], $shown));
		$ids = array_keys($collectionOf);
		$authors = $this->authorResolver->resolve(array_column($allRows, 'CREATED_BY'));
		$favoriteIds = array_keys($this->resolveFavoriteIds($userId, $ids));
		$notifyStates = $this->resolveNotifyStates($userId, $collectionOf);
		$editable = $this->resolveEditableIds($userId, $accessCodes, $collectionOf);

		$branches = [];
		foreach ($shown as [$collectionId, $parentId, $pageRows, $hasNext])
		{
			$documents = [];
			foreach ($this->cardBuilder->build($pageRows, $authors, $childCountMap, $favoriteIds) as $card)
			{
				$documents[] = $this->withRowState($card, $notifyStates, $editable);
			}
			$last = end($pageRows);
			$branches[self::branchKey($collectionId, $parentId)] = [
				'documents' => $documents,
				'nextCursor' => ($hasNext && $last !== false)
					? ['position' => (int)$last['POSITION'], 'id' => (int)$last['ID']]
					: null,
			];
		}

		return $branches;
	}

	/**
	 * The key of a branch in the section namespace of the sidebar store.
	 */
	public static function branchKey(int $collectionId, int $parentId): string
	{
		return 'shared:' . $collectionId . ':' . $parentId;
	}

	/**
	 * Which of these documents own at least one child this user may see. Same question the
	 * listing above answers for its own nodes, asked from outside: a surface that expands a document
	 * through this namespace (the favorites block) must decide its chevron by what the branch will
	 * actually hold, not by whether the document has children at all.
	 *
	 * Only meaningful for documents whose collection is closed to the user — inside a viewable
	 * collection the branch is read through the regular tree, where every live child shows anyway.
	 *
	 * @param int[] $documentIds
	 * @param array<int, string> $accessCodes access codes of $userId (same-user invariant)
	 * @return array<int, true> set of ids owning an accessible child
	 */
	public function hasAccessibleChildren(array $documentIds, array $accessCodes, int $userId): array
	{
		if ($userId <= 0 || empty($documentIds) || PortalAdmin::isAdmin($userId))
		{
			return [];
		}

		$codesPersonal = DocumentAccessService::personalCodes($accessCodes);
		if (empty($codesPersonal))
		{
			return [];
		}

		return $this->resolveHasChildren(
			$documentIds,
			$codesPersonal,
			$this->resolveAccessibleCollectionIds($accessCodes),
		);
	}

	/**
	 * Is this document reachable in the accessible-tree sense: alive, in the given collection and
	 * granted VIEW+ through the shared document-access formula.
	 *
	 * @param string[] $codesPersonal
	 * @param int[] $accessibleCollectionIds
	 */
	private function isNodeAccessible(
		int $documentId,
		int $collectionId,
		array $codesPersonal,
		array $accessibleCollectionIds,
	): bool
	{
		$query = DocumentTable::query()
			->setSelect(['ID'])
			->where('ID', $documentId)
			->where('COLLECTION_ID', $collectionId)
			->setLimit(1)
		;
		SharedSectionVisibility::apply($query, $query->getInitAlias(), $codesPersonal, $accessibleCollectionIds);

		return $query->fetch() !== false;
	}

	/**
	 * @param array<int, string> $accessCodes
	 * @return int[]
	 */
	private function resolveAccessibleCollectionIds(array $accessCodes): array
	{
		$collectionLevels = CollectionAccessService::getAllUserLevels($accessCodes)['effective'] ?? [];
		$ids = [];
		foreach ($collectionLevels as $cid => $level)
		{
			if ((int)$level >= CollectionAccessService::LEVEL_VIEW)
			{
				$ids[] = (int)$cid;
			}
		}

		return $ids;
	}

	/**
	 * Cursor of the section page as it comes back from the client: a date in seconds and a document id.
	 *
	 * @return array{sharedAt: int, id: int}|null null when it is not one
	 */
	public static function readSharedCursor(array $cursor): ?array
	{
		// No grant is dated past what both engines store, so a later date was not handed out here.
		$sharedAt = filter_var($cursor['sharedAt'] ?? null, FILTER_VALIDATE_INT, ['options' => [
			'min_range' => 0,
			'max_range' => SharedSectionGrantRepository::MAX_CURSOR_TIMESTAMP,
		]]);
		$id = filter_var($cursor['id'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
		if ($sharedAt === false || $id === false)
		{
			return null;
		}

		return ['sharedAt' => $sharedAt, 'id' => $id];
	}

	/**
	 * Visible children of one parent: the head of IX_NOTE_DOC_BRANCH (COLLECTION_ID, PARENT_ID,
	 * IS_ARCHIVED, POSITION, ID), rights checked per row inside the query.
	 *
	 * @param string[] $codesPersonal
	 * @param int[] $accessibleCollectionIds
	 */
	private function childrenQuery(
		int $collectionId,
		int $parentId,
		array $codesPersonal,
		array $accessibleCollectionIds,
	): Query
	{
		$query = DocumentTable::query()
			->where('COLLECTION_ID', $collectionId)
			->where('PARENT_ID', $parentId)
		;
		SharedSectionVisibility::apply($query, $query->getInitAlias(), $codesPersonal, $accessibleCollectionIds);

		return $query;
	}

	/**
	 * Marks the nodes that own at least one visible direct child: the children query of each parent
	 * with LIMIT 1, all parents in one UNION ALL. Exact, as the query admits only visible children - the
	 * chevron promises what listChildren() opens, archived and trashed children excluded.
	 *
	 * @param int[] $documentIds
	 * @param string[] $codesPersonal
	 * @param int[] $accessibleCollectionIds
	 * @return array<int, true> set of parent ids that have an accessible child
	 */
	private function resolveHasChildren(
		array $documentIds,
		array $codesPersonal,
		array $accessibleCollectionIds,
	): array
	{
		$documentIds = array_values(array_unique(array_filter(
			array_map('intval', $documentIds),
			static fn(int $id): bool => $id > 0,
		)));
		if (empty($documentIds) || empty($codesPersonal))
		{
			return [];
		}

		// The base of every parent, so each branch runs on the head of the branch index.
		$parents = DocumentTable::query()
			->setSelect(['ID', 'COLLECTION_ID'])
			->whereIn('ID', $documentIds)
			->fetchAll()
		;

		$wholeCollections = array_flip($accessibleCollectionIds);
		$branches = [];
		foreach ($parents as $parent)
		{
			$collectionId = (int)$parent['COLLECTION_ID'];
			if (isset($wholeCollections[$collectionId]))
			{
				continue;
			}

			$branches[] = $this
				->childrenQuery($collectionId, (int)$parent['ID'], $codesPersonal, $accessibleCollectionIds)
				->setSelect(['PARENT_ID'])
				->setLimit(1)
				->getQuery()
			;
		}

		$hasChildren = [];
		$connection = Application::getConnection();
		foreach (array_chunk($branches, self::PROBE_CHUNK) as $chunk)
		{
			$sql = count($chunk) === 1 ? $chunk[0] : '(' . implode(') UNION ALL (', $chunk) . ')';
			$result = $connection->query($sql);
			while ($row = $result->fetch())
			{
				$hasChildren[(int)array_change_key_case($row, CASE_UPPER)['PARENT_ID']] = true;
			}
		}

		return $hasChildren;
	}

	/**
	 * Bell states of the page in one CoverageResolver call, so a row comes with its bell and the client
	 * never asks for it on its own. Nothing while notifications are off on the portal.
	 *
	 * @param array<int, int> $items documentId => collectionId
	 * @return array<int, array<string, mixed>>
	 */
	private function resolveNotifyStates(int $userId, array $items): array
	{
		if (empty($items) || !Feature::isEnabled(DocumentNotifications::class))
		{
			return [];
		}

		return $this->coverageResolver->resolve($userId, $items);
	}

	/**
	 * The bell of a row and whether the reader may edit it - the rename field of the row needs the second.
	 *
	 * @param array<string, mixed> $document
	 * @param array<int, array<string, mixed>> $notifyStates
	 * @param array<int, true> $editable
	 * @return array<string, mixed>
	 */
	private function withRowState(array $document, array $notifyStates, array $editable): array
	{
		if (isset($notifyStates[$document['id']]))
		{
			$document['notify'] = $notifyStates[$document['id']];
		}
		$document['canEdit'] = isset($editable[$document['id']]);

		return $document;
	}

	/**
	 * Rows the reader may edit, in one batch read of the effective levels.
	 *
	 * @param array<int, string> $accessCodes
	 * @param array<int, int> $items documentId => collectionId
	 * @return array<int, true>
	 */
	private function resolveEditableIds(int $userId, array $accessCodes, array $items): array
	{
		if ($items === [])
		{
			return [];
		}

		$documents = [];
		foreach ($items as $id => $collectionId)
		{
			$documents[] = ['id' => (int)$id, 'collectionId' => (int)$collectionId];
		}

		$editable = [];
		foreach (DocumentAccessService::batchGetEffectiveLevels($documents, $accessCodes, $userId) as $id => $level)
		{
			if ((int)$level >= DocumentAccessService::LEVEL_EDIT)
			{
				$editable[(int)$id] = true;
			}
		}

		return $editable;
	}

	/**
	 * Star flag of the page: one batch read for every node, never one read per node.
	 *
	 * @param int[] $documentIds
	 * @return array<int, true>
	 */
	private function resolveFavoriteIds(int $userId, array $documentIds): array
	{
		return array_flip((new FavoriteRepository())->findFavoriteEntityIds(
			$userId,
			FavoriteTable::ENTITY_TYPE_DOCUMENT,
			$documentIds,
		));
	}
}
