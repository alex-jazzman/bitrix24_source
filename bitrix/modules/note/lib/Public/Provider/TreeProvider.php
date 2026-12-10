<?php

declare(strict_types=1);

namespace Bitrix\Note\Public\Provider;

use Bitrix\Main\Engine\CurrentUser;
use Bitrix\Note\Internal\Access\Service\CollectionAccessService;
use Bitrix\Note\Internal\Access\Service\DocumentAccessService;
use Bitrix\Note\Internal\Model\FavoriteTable;
use Bitrix\Note\Internal\Repository\CollectionRepository;
use Bitrix\Note\Internal\Repository\FavoriteRepository;
use Bitrix\Note\Internal\Repository\DocumentRepository;
use Bitrix\Note\Internal\Exceptions\AccessDeniedException;
use Bitrix\Note\Internal\Exceptions\CollectionNotFoundException;
use Bitrix\Note\Internal\Exceptions\CollectionTreeTooLargeException;
use Bitrix\Note\Internal\Model\Document;
use Bitrix\Note\Internal\Service\Document\BranchCardBuilder;
use Bitrix\Note\Internal\Service\Document\RowEditRightsResolver;
use Bitrix\Note\Internal\Service\Document\TreeNestingBuilder;
use Bitrix\Note\Internal\Service\Document\TreeSizeLimit;
use Bitrix\Note\Internal\Service\User\AuthorResolver;
use Bitrix\Note\Public\Service\AccessService;

class TreeProvider
{
	// Published for the clients of the provider; the value itself belongs to the domain, where the
	// public circuit reads it too.
	public const TREE_MAX_NODES = TreeSizeLimit::MAX_NODES;

	// Remembered branches one restoring call may name: the limit of the browser storage itself.
	public const BRANCHES_MAX = 200;
	// Rows one restoring call answers with; the branches that do not fit go to the next call.
	public const BRANCHES_ROW_BUDGET = 2000;
	public const SUBTREE_MAX_DOCUMENTS = 200;
	private const BRANCH_PAGE = 50;
	private const COUNT_CHUNK = 1000;

	private DocumentRepository $repository;
	private CollectionRepository $collectionRepository;
	private AuthorResolver $authorResolver;
	private TreeNestingBuilder $nestingBuilder;
	private BranchCardBuilder $cardBuilder;
	private RowEditRightsResolver $editRights;

	public function __construct(
		?DocumentRepository $repository = null,
		?CollectionRepository $collectionRepository = null,
		?AuthorResolver $authorResolver = null,
		?TreeNestingBuilder $nestingBuilder = null,
	)
	{
		$this->repository = $repository ?? new DocumentRepository();
		$this->collectionRepository = $collectionRepository ?? new CollectionRepository();
		$this->authorResolver = $authorResolver ?? new AuthorResolver();
		$this->nestingBuilder = $nestingBuilder ?? new TreeNestingBuilder();
		$this->cardBuilder = new BranchCardBuilder();
		$this->editRights = new RowEditRightsResolver();
	}

	public function getTree(int $collectionId): array
	{
		// Same rule as everywhere: a deleted base is read whole, a live one hides what lies in the
		// bin. Without it this method answers with an empty tree for a base whose documents all went
		// to the bin with it.
		$insideDeleted = !DocumentAccessService::isCollectionAlive($collectionId);
		$documents = $this->repository->getCollectionDocuments($collectionId, $insideDeleted);
		$nodes = [];
		$tree = [];

		foreach ($documents as $document)
		{
			$nodes[$document->getId()] = [
				'id' => $document->getId(),
				'collectionId' => $document->getCollectionId(),
				'parentId' => $document->getParentId(),
				'title' => $document->getTitle(),
				'position' => $document->getPosition(),
				'isArchived' => $document->getIsArchived(),
				'emoji' => $document->getEmoji(),
				'children' => [],
			];
		}

		foreach ($nodes as $id => &$node)
		{
			$parentId = $node['parentId'];
			if ($parentId !== null && isset($nodes[$parentId]))
			{
				$nodes[$parentId]['children'][] = &$node;
			}
			else
			{
				$tree[] = &$node;
			}
		}
		unset($node);

		return $tree;
	}

	public function getAccessibleTree(int $collectionId): array
	{
		$insideDeleted = $this->assertCollectionReadable($collectionId);

		[$nodes, $rootIds] = $this->readTreeNodes($collectionId, $insideDeleted);

		$truncated = false;
		if (count($nodes) > self::TREE_MAX_NODES)
		{
			[$nodes, $rootIds, $truncated] = $this->nestingBuilder->truncateByRoots(
				$nodes,
				$rootIds,
				self::TREE_MAX_NODES,
			);
		}

		return [
			'items' => $this->nestingBuilder->nestNodes($nodes, $rootIds),
			'truncated' => $truncated,
		];
	}

	/**
	 * Says whether the tree is being read from inside a deleted base, which is read whole. The right
	 * that governs such a base is not the right to read it: a reader without it is answered as for a
	 * base that is not there, so the deletion does not leak through a 403.
	 */
	private function assertCollectionReadable(int $collectionId): bool
	{
		$collection = $this->collectionRepository->getById($collectionId);
		if ($collection === null)
		{
			throw new CollectionNotFoundException();
		}

		if ($collection->getTrashedAt() !== null)
		{
			$userId = (int)CurrentUser::get()->getId();
			if (!DocumentAccessService::canManageCollectionInRecycleBin($userId, $collectionId))
			{
				throw new CollectionNotFoundException();
			}

			return true;
		}

		if (!AccessService::canViewCollection($collectionId))
		{
			throw new AccessDeniedException();
		}

		return false;
	}

	/**
	 * @return array{0: array<int, array>, 1: int[]} flat nodes keyed by id, and the ids of the roots
	 */
	private function readTreeNodes(int $collectionId, bool $insideDeleted = false): array
	{
		$nodes = [];
		foreach ($this->repository->getCollectionDocuments($collectionId, $insideDeleted) as $document)
		{
			$nodes[(int)$document->getId()] = [
				'id' => (int)$document->getId(),
				'collectionId' => (int)$document->getCollectionId(),
				'parentId' => $document->getParentId() !== null ? (int)$document->getParentId() : null,
				'title' => (string)$document->getTitle(),
				'position' => (int)$document->getPosition(),
				'emoji' => $document->getEmoji(),
				'children' => [],
			];
		}

		$rootIds = [];
		foreach ($nodes as $id => $node)
		{
			// A node whose parent is out of reach is a root of what the caller can see, not a lost node.
			if ($node['parentId'] === null || !isset($nodes[$node['parentId']]))
			{
				$rootIds[] = $id;
			}
		}

		return [$nodes, $rootIds];
	}

	/**
	 * The tree of a collection whole, or a refusal - never a piece of it.
	 *
	 * The web path answers with a `truncated` flag and shows what it managed to read; a program cannot
	 * work with that. Half a collection looks exactly like the whole one, so a client that got it would
	 * draw a tree with branches silently missing and never learn which. The budget is therefore a wall
	 * here rather than a pair of scissors: over it the answer is a refusal.
	 *
	 * There is nothing to send the refused caller to yet: REST V3 has no listing of documents, so a
	 * collection over the budget cannot be walked branch by branch either. The web path walks it that
	 * way through note.document.listByParent, which is an Engine action and not part of REST.
	 *
	 * @return array[] roots with their children nested inside
	 * @throws CollectionTreeTooLargeException when the collection holds more nodes than the budget
	 */
	public function getWholeAccessibleTree(int $collectionId): array
	{
		$this->assertCollectionReadable($collectionId);
		// The REST path, and there the recycle bin does not exist: a deleted collection answers as a
		// missing one everywhere in REST, and an empty tree would say something different. The web path
		// above keeps its own answer, because the bin is a screen it has and REST has not.
		if (!DocumentAccessService::isCollectionAlive($collectionId))
		{
			throw new CollectionNotFoundException();
		}

		[$nodes, $rootIds] = $this->readTreeNodes($collectionId);
		if (count($nodes) > self::TREE_MAX_NODES)
		{
			throw new CollectionTreeTooLargeException(self::TREE_MAX_NODES);
		}

		return $this->nestingBuilder->nestNodes($nodes, $rootIds);
	}

	/**
	 * Returns paged children as branch cards (author, date of the last change, nested count, star).
	 * Used by both the in-document children block and any cards grid.
	 */
	public function getListByParent(
		int $collectionId,
		?int $parentId = null,
		int $limit = 50,
		?int $afterPosition = null,
		?int $afterId = null,
	): array
	{
		// The branch of a deleted base is read whole, like its tree: the caller has already been
		// checked against the bin, here only the shape of the read follows from it.
		$insideDeleted = !DocumentAccessService::isCollectionAlive($collectionId);
		$normalizedLimit = $limit > 0 ? min($limit, 200) : 50;
		$rawDocuments = $this->repository->getDocumentMetaByParent(
			$collectionId,
			$parentId,
			$normalizedLimit + 1,
			$afterPosition,
			$afterId,
			$insideDeleted,
		);

		$hasNextPage = count($rawDocuments) > $normalizedLimit;
		$documents = $hasNextPage
			? array_slice($rawDocuments, 0, $normalizedLimit)
			: $rawDocuments
		;

		$documentIds = array_map(static fn(Document $document): int => (int)$document->getId(), $documents);
		$childrenCountMap = $this->repository->getChildrenCountMapByParentIds(
			$collectionId,
			$documentIds,
			$insideDeleted,
		);
		// Star flag of the branch: one batch read per page. The branch is always read for the
		// current user, so the favorites owner comes from the ambient user, as elsewhere in the tree.
		$favoriteIds = (new FavoriteRepository())->findFavoriteEntityIds(
			(int)CurrentUser::get()->getId(),
			FavoriteTable::ENTITY_TYPE_DOCUMENT,
			$documentIds,
		);

		$rows = array_map(static fn(Document $document): array => $document->collectValues(), $documents);
		$authors = $this->authorResolver->resolve(array_column($rows, 'CREATED_BY'));
		$result = $this->cardBuilder->build($rows, $authors, $childrenCountMap, $favoriteIds);
		if (!$insideDeleted)
		{
			$result = $this->editRights->apply((int)CurrentUser::get()->getId(), $result);
		}

		$last = end($documents);

		return [
			'documents' => $result,
			'nextCursor' => ($hasNextPage && $last !== false)
				? ['position' => $last->getPosition(), 'id' => (int)$last->getId()]
				: null
			,
		];
	}

	/**
	 * The first pages of every remembered branch the reader can still see, for the sidebar to restore in
	 * one go. The client does not know the parents of what it has not loaded, so visibility is decided
	 * here: a base counts when it is remembered open, alive, not archived and readable; a document - when
	 * it is live in the base it was remembered in and the branch it lies in is open itself. A live document
	 * under a collapsed parent is neither read nor forgotten.
	 *
	 * Branches are taken by depth and, within a depth, in the order given, up to the row budget; the rest
	 * is named in `deferred` for the next call. Rows are the cards of listByParent.
	 *
	 * @param int[] $collectionIds bases remembered open
	 * @param array<int, array{id: int, collectionId: int}> $documents documents remembered open
	 * @param string[] $loaded keys of the branches the client already holds
	 *   ({@see DocumentRepository::branchKey()}): open, so their children count as visible, but not read again
	 * @return array{
	 *   branches: array<string, array{documents: array, nextCursor: array{position: int, id: int}|null}>,
	 *   gone: int[],
	 *   goneCollections: int[],
	 *   deferred: list<array{collectionId: int, parentId: int|null}>,
	 * }
	 */
	public function getBranches(array $collectionIds, array $documents, array $loaded = []): array
	{
		$expandedBases = $this->normalizeIds($collectionIds);
		$recorded = [];
		foreach ($documents as $document)
		{
			$id = (int)($document['id'] ?? 0);
			$collectionId = (int)($document['collectionId'] ?? 0);
			if ($id > 0 && $collectionId > 0)
			{
				$recorded[$id] = $collectionId;
			}
		}

		$visibleBases = $this->resolveVisibleBases(array_merge($expandedBases, array_values($recorded)));
		$anchors = $this->repository->getBranchAnchors(array_keys($recorded));

		$gone = [];
		$childrenOf = [];
		foreach ($recorded as $id => $collectionId)
		{
			$anchor = $anchors[$id] ?? null;
			if ($anchor === null || $anchor['collectionId'] !== $collectionId || !isset($visibleBases[$collectionId]))
			{
				$gone[] = $id;

				continue;
			}
			$childrenOf[DocumentRepository::branchKey($collectionId, $anchor['parentId'])][] = $id;
		}

		$queue = [];
		foreach ($expandedBases as $collectionId)
		{
			if (isset($visibleBases[$collectionId]))
			{
				$queue[] = [$collectionId, null];
			}
		}
		$loadedKeys = [];
		foreach ($loaded as $key)
		{
			$parsed = $this->parseBranchKey((string)$key);
			if ($parsed !== null && isset($visibleBases[$parsed[0]]))
			{
				$loadedKeys[DocumentRepository::branchKey($parsed[0], $parsed[1])] = true;
				$queue[] = $parsed;
			}
		}

		// Breadth first: a branch is reached only through the branch it lies in, so the order of the
		// queue is the order of depth.
		$toRead = [];
		$open = [];
		for ($i = 0; $i < count($queue); $i++)
		{
			[$collectionId, $parentId] = $queue[$i];
			$key = DocumentRepository::branchKey($collectionId, $parentId);
			if (isset($open[$key]))
			{
				continue;
			}
			$open[$key] = true;
			if (!isset($loadedKeys[$key]))
			{
				$toRead[$key] = [$collectionId, $parentId];
			}
			foreach ($childrenOf[$key] ?? [] as $documentId)
			{
				$queue[] = [$collectionId, $documentId];
			}
		}

		$read = $this->repository->getFirstPagesByParents(array_values($toRead), self::BRANCH_PAGE + 1);
		$pages = [];
		$deferred = [];
		$budget = self::BRANCHES_ROW_BUDGET;
		foreach ($toRead as $key => [$collectionId, $parentId])
		{
			$rows = $read['rows'][$key] ?? [];
			$size = min(count($rows), self::BRANCH_PAGE);
			// Once one branch is put off, everything after it is too: what follows is as deep or deeper,
			// and a branch must not arrive before the branch it hangs in.
			if ($deferred !== [] || ($size > $budget && $pages !== []))
			{
				$deferred[] = ['collectionId' => $collectionId, 'parentId' => $parentId];

				continue;
			}
			$pages[$key] = $rows;
			$budget -= $size;
		}

		return [
			'branches' => $this->buildBranchCards($pages, $read['totals']),
			'gone' => $gone,
			'goneCollections' => array_values(array_filter(
				$expandedBases,
				static fn(int $id): bool => !isset($visibleBases[$id]),
			)),
			'deferred' => $deferred,
		];
	}

	/**
	 * A branch with everything inside it opened at once (Alt and a click on the arrow), within a cap on
	 * the documents the press puts on the screen. Levels are walked from the node down; a branch opens only
	 * when its first page fits into what is left of the cap, otherwise it stays closed with its arrow and
	 * nothing under it is walked. Branches the client has already loaded count against the cap like any
	 * other: the cap is about rows on the screen, not about requests.
	 *
	 * The caller has checked VIEW on the base.
	 *
	 * @return array{
	 *   branches: array<string, array{documents: array, nextCursor: array{position: int, id: int}|null}>,
	 *   expanded: int[],
	 * } expanded - documents whose branches opened; the root of a base is not among them
	 */
	public function getSubtree(int $collectionId, ?int $documentId, int $cap = self::SUBTREE_MAX_DOCUMENTS): array
	{
		$empty = ['branches' => [], 'expanded' => []];
		$cap = max(1, min($cap, self::SUBTREE_MAX_DOCUMENTS));
		if (!isset($this->resolveVisibleBases([$collectionId])[$collectionId]))
		{
			return $empty;
		}
		if ($documentId !== null)
		{
			$anchor = $this->repository->getBranchAnchors([$documentId])[$documentId] ?? null;
			if ($anchor === null || $anchor['collectionId'] !== $collectionId)
			{
				return $empty;
			}
		}

		$pages = [];
		$totals = [];
		$expanded = [];
		$remaining = $cap;
		$level = [[$collectionId, $documentId]];
		while ($level !== [] && $remaining > 0)
		{
			$read = $this->repository->getFirstPagesByParents($level, self::BRANCH_PAGE + 1);
			$totals += $read['totals'];
			$next = [];
			foreach ($level as [$branchCollectionId, $parentId])
			{
				$key = DocumentRepository::branchKey($branchCollectionId, $parentId);
				$rows = $read['rows'][$key] ?? [];
				$page = array_slice($rows, 0, self::BRANCH_PAGE);
				if ($page === [] || count($page) > $remaining)
				{
					continue;
				}
				$pages[$key] = $rows;
				$remaining -= count($page);
				if ($parentId !== null)
				{
					$expanded[] = $parentId;
				}
				foreach ($page as $row)
				{
					$next[] = [$branchCollectionId, (int)$row['ID']];
				}
			}
			$level = $next;
		}

		return [
			'branches' => $this->buildBranchCards($pages, $totals),
			'expanded' => $expanded,
		];
	}

	/**
	 * Bases the current user may read in the tree: present, not in the bin, not archived, VIEW at least.
	 * The sidebar tree shows none of the others.
	 *
	 * @param int[] $collectionIds
	 * @return array<int, true>
	 */
	private function resolveVisibleBases(array $collectionIds): array
	{
		$ids = $this->normalizeIds($collectionIds);
		if ($ids === [])
		{
			return [];
		}

		DocumentAccessService::primeCollectionStates($ids);
		$canView = CollectionAccessService::batchHasLevel(
			$ids,
			(int)CurrentUser::get()->getId(),
			CollectionAccessService::LEVEL_VIEW,
		);

		$visible = [];
		foreach ($ids as $id)
		{
			$state = DocumentAccessService::collectionState($id);
			if ($state !== null && !$state['trashed'] && !$state['archived'] && ($canView[$id] ?? false))
			{
				$visible[$id] = true;
			}
		}

		return $visible;
	}

	/**
	 * @param array<string, list<array<string, mixed>>> $pages rows of each branch, the lookahead row included
	 * @param array<string, int> $totals live children of the branches read whole
	 * @return array<string, array{documents: array, nextCursor: array{position: int, id: int}|null}>
	 */
	private function buildBranchCards(array $pages, array $totals): array
	{
		$shown = [];
		foreach ($pages as $key => $rows)
		{
			$shown[$key] = array_slice($rows, 0, self::BRANCH_PAGE);
		}
		$allRows = $shown === [] ? [] : array_merge(...array_values($shown));
		if ($allRows === [])
		{
			return array_map(static fn(): array => ['documents' => [], 'nextCursor' => null], $pages);
		}

		// A branch read whole in this same answer already says how many children its document has.
		$childCount = [];
		$unknown = [];
		foreach ($allRows as $row)
		{
			$id = (int)$row['ID'];
			$collectionId = (int)$row['COLLECTION_ID'];
			$own = $totals[DocumentRepository::branchKey($collectionId, $id)] ?? null;
			if ($own !== null)
			{
				$childCount[$id] = $own;
			}
			else
			{
				$unknown[$collectionId][] = $id;
			}
		}
		// A count per base: both lists of several bases at once make the optimizer guess, and it may take
		// the portal-wide index of the state.
		foreach ($unknown as $collectionId => $ids)
		{
			foreach (array_chunk($ids, self::COUNT_CHUNK) as $chunk)
			{
				$childCount += $this->repository->getLiveChildCountMap([$collectionId], $chunk);
			}
		}

		$favoriteIds = (new FavoriteRepository())->findFavoriteEntityIds(
			(int)CurrentUser::get()->getId(),
			FavoriteTable::ENTITY_TYPE_DOCUMENT,
			array_map(static fn(array $row): int => (int)$row['ID'], $allRows),
		);
		$authors = $this->authorResolver->resolve(array_column($allRows, 'CREATED_BY'));

		$cards = $this->editRights->apply(
			(int)CurrentUser::get()->getId(),
			$this->cardBuilder->build($allRows, $authors, $childCount, $favoriteIds),
		);
		$cardById = array_column($cards, null, 'id');

		$branches = [];
		foreach ($pages as $key => $rows)
		{
			$page = $shown[$key];
			$last = end($page);
			$branches[$key] = [
				'documents' => array_map(static fn(array $row): array => $cardById[(int)$row['ID']], $page),
				'nextCursor' => (count($rows) > self::BRANCH_PAGE && $last !== false)
					? ['position' => (int)$last['POSITION'], 'id' => (int)$last['ID']]
					: null
				,
			];
		}

		return $branches;
	}

	/**
	 * @return array{0: int, 1: int|null}|null
	 */
	private function parseBranchKey(string $key): ?array
	{
		if (!preg_match('/^([1-9]\d*):(root|[1-9]\d*)$/', $key, $matches))
		{
			return null;
		}

		return [(int)$matches[1], $matches[2] === 'root' ? null : (int)$matches[2]];
	}

	/**
	 * @return int[]
	 */
	private function normalizeIds(array $ids): array
	{
		return array_values(array_unique(array_filter(
			array_map(static fn($id): int => (int)$id, $ids),
			static fn(int $id): bool => $id > 0,
		)));
	}
}
