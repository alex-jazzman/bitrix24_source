<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Import\Source\Landing;

/**
 * Tree of documents of a landing knowledge base: by its folders, or by its main menu when it has one
 * ({@see MenuTreeBuilder}). Reads nothing itself - the rows come from {@see SiteCatalog} and the caller.
 *
 * The titles of unnamed rows and sections of the menu are asked of the source: Loc reads a phrase from the
 * lang file of the file that asks for it, and these are phrases of
 * {@see \Bitrix\Note\Internal\Service\Import\Source\LandingSource}.
 */
final class DocumentTree
{
	// Root of the folder hierarchy, in the two forms it is addressed by: the id space of folders,
	// where real ids are positive, and the key space of tree nodes, where every key is an anchor
	// and an anchor is never empty.
	private const TREE_ROOT_ID = 0;
	private const TREE_ROOT_KEY = '';

	/**
	 * @param \Closure(array, string): string $untitledRowTitle title of a row the author left unnamed, by the
	 *     code of its phrase - {@see \Bitrix\Note\Internal\Service\Import\Source\LandingSource::untitledRowTitle}
	 * @param \Closure(string): string $menuSectionTitle title of a section of the menu by the text of its item -
	 *     {@see \Bitrix\Note\Internal\Service\Import\Source\LandingSource::menuSectionTitle}
	 */
	public function __construct(
		private readonly SiteCatalog $siteCatalog,
		private readonly \Closure $untitledRowTitle,
		private readonly \Closure $menuSectionTitle,
	)
	{
	}

	/**
	 * Builds the document tree (ALG-01): every folder is a node of the same shape as a page
	 * node, pages hang off their FOLDER_ID and everything without a folder lands in the root.
	 * Folder nodes are built before pages are distributed, because a page can only find its
	 * parent once the folder nodes exist. Matches CreateStructureStep's expected shape.
	 *
	 * Nodes are assembled by key, not by reference, so no `null` node can enter the tree. The key
	 * is the anchor of the element: sections are numbered independently of pages (their ids come
	 * from landing's own folder table), so a bare id would let one overwrite the other, while the
	 * anchor already separates the two spaces.
	 *
	 * The home page ($indexPageId) is not part of the tree: its content becomes the description
	 * of the knowledge base, so a document of its own would duplicate it. The index page of a
	 * section is out for the same reason - it is the body of that section - and the position the
	 * menu gives it belongs to the section node, because a menu item can only name a page.
	 *
	 * @param array<int, array{ID:int, CODE:?string, TITLE:string, FOLDER_ID:?int, INDEX_ID:?int}> $folders
	 * @param array<int, array{ID:int, CODE:?string, TITLE:string, FOLDER_ID:?int}> $pages
	 * @param array<int, array{title:string, pageId:int, href:string, depth:int}> $menu
	 * @return array<int, array{id:string, urlId:string, title:string, children:array}>
	 */
	public function buildTree(
		string $siteCode,
		array $folders,
		array $pages,
		array $menu,
		?int $indexPageId = null,
	): array
	{
		$folderCodes = $this->siteCatalog->folderCodesById($folders);
		$sectionIdsByIndexPage = $this->siteCatalog->sectionIdsByIndexPage($folders, $indexPageId);
		$nodes = [];
		$childKeys = [];

		foreach ($folders as $folder)
		{
			$sectionAnchor = LandingId::sectionAnchor((int)$folder['ID']);
			$nodes[$sectionAnchor] = [
				'id' => $this->siteCatalog->folderExternalId($siteCode, $folder),
				'urlId' => $sectionAnchor,
				'title' => $folder['TITLE'] !== ''
					? $folder['TITLE']
					: ($this->untitledRowTitle)($folder, 'NOTE_IMPORT_LANDING_UNTITLED_FOLDER'),
				'children' => [],
			];
		}

		foreach ($this->resolveFolderParents($folders, $folderCodes) as $folderId => $parentId)
		{
			$childKeys[$this->sectionNodeKey($parentId)][] = LandingId::sectionAnchor($folderId);
		}

		foreach ($pages as $page)
		{
			$pageId = (int)$page['ID'];
			if ($pageId === $indexPageId || isset($sectionIdsByIndexPage[$pageId]))
			{
				continue;
			}

			$pageAnchor = LandingId::pageAnchor($pageId);
			$nodes[$pageAnchor] = $this->pageNode($siteCode, $page, $folderCodes);

			$folderId = (int)($page['FOLDER_ID'] ?? 0);
			$childKeys[isset($folderCodes[$folderId]) ? $this->sectionNodeKey($folderId) : self::TREE_ROOT_KEY][]
				= $pageAnchor
			;
		}

		return $this->assembleTree(
			self::TREE_ROOT_KEY,
			$childKeys,
			$nodes,
			$this->menuPositions($menu, $sectionIdsByIndexPage),
		);
	}

	/**
	 * Tree key of a section, and the root key for the root ({@see TREE_ROOT_ID}).
	 */
	private function sectionNodeKey(int $folderId): string
	{
		return $folderId !== self::TREE_ROOT_ID ? LandingId::sectionAnchor($folderId) : self::TREE_ROOT_KEY;
	}

	/**
	 * Parent folder of every folder, with the root as `TREE_ROOT_ID`. A folder pointing at
	 * itself, at a folder outside this site, or at a parent whose own chain leads back to it
	 * is lifted to the root: otherwise a loop in b_landing.FOLDER_ID would either recurse
	 * forever during assembly or leave the whole loop out of the tree.
	 *
	 * @param array<int, array{ID:int, FOLDER_ID:?int}> $folders
	 * @param array<int, string> $folderCodes
	 * @return array<int, int> folder id => parent folder id
	 */
	private function resolveFolderParents(array $folders, array $folderCodes): array
	{
		$parents = [];
		foreach ($folders as $folder)
		{
			$folderId = (int)$folder['ID'];
			$parentId = (int)($folder['FOLDER_ID'] ?? 0);
			$parents[$folderId] = ($parentId !== $folderId && isset($folderCodes[$parentId]))
				? $parentId
				: self::TREE_ROOT_ID;
		}

		foreach (array_keys($parents) as $folderId)
		{
			if ($this->hasParentLoop($folderId, $parents))
			{
				$parents[$folderId] = self::TREE_ROOT_ID;
			}
		}

		return $parents;
	}

	/**
	 * @param array<int, int> $parents folder id => parent folder id
	 */
	private function hasParentLoop(int $folderId, array $parents): bool
	{
		$seen = [$folderId => true];
		$parentId = $parents[$folderId] ?? self::TREE_ROOT_ID;

		while ($parentId !== self::TREE_ROOT_ID)
		{
			if (isset($seen[$parentId]))
			{
				return true;
			}

			$seen[$parentId] = true;
			$parentId = $parents[$parentId] ?? self::TREE_ROOT_ID;
		}

		return false;
	}

	/**
	 * @param array<string, array<int, string>> $childKeys parent node key => child node keys
	 * @param array<string, array{id:string, urlId:string, title:string, children:array}> $nodes
	 * @param array<string, int> $menuPositions
	 * @return array<int, array{id:string, urlId:string, title:string, children:array}>
	 */
	private function assembleTree(string $parentKey, array $childKeys, array $nodes, array $menuPositions): array
	{
		$level = [];
		foreach ($this->orderLevel($childKeys[$parentKey] ?? [], $menuPositions) as $nodeKey)
		{
			$node = $nodes[$nodeKey];
			$node['children'] = $this->assembleTree($nodeKey, $childKeys, $nodes, $menuPositions);
			$level[] = $node;
		}

		return $level;
	}

	/**
	 * Position of every element the site menu lists, in the author's order.
	 *
	 * A menu item can only bind to a page (`#landing<id>`), so a section is represented in the menu
	 * by its index page - and the position of that item is the position of the SECTION node, or the
	 * sections of a level would all fall behind the pages, in an order the author never chose.
	 *
	 * @param array<int, array{title:string, pageId:int, href:string, depth:int}> $menu
	 * @param array<int, int> $sectionIdsByIndexPage {@see SiteCatalog::sectionIdsByIndexPage}
	 * @return array<string, int> node key => position
	 */
	private function menuPositions(array $menu, array $sectionIdsByIndexPage): array
	{
		$positions = [];
		foreach ($menu as $position => $item)
		{
			$pageId = (int)($item['pageId'] ?? 0);
			$nodeKey = isset($sectionIdsByIndexPage[$pageId])
				? LandingId::sectionAnchor($sectionIdsByIndexPage[$pageId])
				: LandingId::pageAnchor($pageId)
			;
			if ($nodeKey !== '' && !isset($positions[$nodeKey]))
			{
				$positions[$nodeKey] = $position;
			}
		}

		return $positions;
	}

	/**
	 * Orders one tree level by the menu: listed nodes first in the author's order, the rest
	 * after them in reading order (folders by id, then pages by id), so a base without a
	 * menu keeps a stable order between runs.
	 *
	 * @param array<int, string> $nodeKeys
	 * @param array<string, int> $menuPositions
	 * @return array<int, string>
	 */
	private function orderLevel(array $nodeKeys, array $menuPositions): array
	{
		$listed = [];
		$rest = [];
		foreach ($nodeKeys as $nodeKey)
		{
			if (isset($menuPositions[$nodeKey]))
			{
				$listed[] = $nodeKey;
			}
			else
			{
				$rest[] = $nodeKey;
			}
		}

		usort($listed, static fn(string $a, string $b): int => $menuPositions[$a] <=> $menuPositions[$b]);

		return array_merge($listed, $rest);
	}

	/**
	 * @param array{ID:int, CODE:?string, TITLE:string, FOLDER_ID:?int} $page
	 * @param array<int, string> $folderCodes folder id => folder code, {@see SiteCatalog::folderCodesById}
	 * @param array<int, true> $foldersKeyedAfterTheMove {@see SiteCatalog::foldersKeyedAfterTheMove}
	 * @return array{id:string, urlId:string, title:string, children:array}
	 */
	private function pageNode(
		string $siteCode,
		array $page,
		array $folderCodes,
		array $foldersKeyedAfterTheMove = [],
	): array
	{
		return [
			'id' => $this->siteCatalog->pageExternalId($siteCode, $page, $folderCodes, $foldersKeyedAfterTheMove),
			'urlId' => LandingId::pageAnchor((int)$page['ID']),
			'title' => $page['TITLE'] !== ''
				? $page['TITLE']
				: ($this->untitledRowTitle)($page, 'NOTE_IMPORT_LANDING_UNTITLED_PAGE'),
			'children' => [],
		];
	}

	/**
	 * The tree in menu mode: the nodes of the main menu, then every article the menu leaves out, in
	 * the root by id. A page is the same node as without the menu; a section of the menu has a key of
	 * its own and no anchor - no address of landing leads to it.
	 *
	 * @param array<int, string> $folderCodes folder id => folder code, {@see SiteCatalog::folderCodesById}
	 * @param array<int, array{ID:int, CODE:?string, TITLE:string, FOLDER_ID:?int}> $pages
	 * @param array{nodes:list<array>, placedPageIds:list<int>} $menuLayout
	 *     {@see MenuLayout::forSite}
	 * @param array<int, true> $foldersKeyedAfterTheMove {@see SiteCatalog::foldersKeyedAfterTheMove}
	 * @return array<int, array{id:string, urlId:?string, title:string, children:array}>
	 */
	public function buildMenuTree(
		string $siteCode,
		array $folderCodes,
		array $pages,
		array $menuLayout,
		?int $homePageId,
		array $foldersKeyedAfterTheMove,
	): array
	{
		$pagesById = array_column($pages, null, 'ID');
		$tree = $this->menuNodes($menuLayout['nodes'], $siteCode, $folderCodes, $pagesById, $foldersKeyedAfterTheMove);

		$placedPageIds = array_flip($menuLayout['placedPageIds']);
		usort($pages, static fn(array $a, array $b): int => (int)$a['ID'] <=> (int)$b['ID']);
		foreach ($pages as $page)
		{
			$pageId = (int)$page['ID'];
			if ($pageId !== $homePageId && !isset($placedPageIds[$pageId]))
			{
				$tree[] = $this->pageNode($siteCode, $page, $folderCodes, $foldersKeyedAfterTheMove);
			}
		}

		return $tree;
	}

	/**
	 * @param list<array{pageId:?int, id:?string, title:string, children:list<array>}> $nodes
	 * @param array<int, string> $folderCodes
	 * @param array<int, array{ID:int, CODE:?string, TITLE:string, FOLDER_ID:?int}> $pagesById
	 * @param array<int, true> $foldersKeyedAfterTheMove {@see SiteCatalog::foldersKeyedAfterTheMove}
	 * @return array<int, array{id:string, urlId:?string, title:string, children:array}>
	 */
	private function menuNodes(
		array $nodes,
		string $siteCode,
		array $folderCodes,
		array $pagesById,
		array $foldersKeyedAfterTheMove,
	): array
	{
		$level = [];
		foreach ($nodes as $node)
		{
			// The pages of the menu are checked by a read of their own: a page that entered the base after
			// the listing was read is no node of this tree, and the items under it take its place.
			if ($node['pageId'] !== null && !isset($pagesById[$node['pageId']]))
			{
				array_push($level, ...$this->menuNodes(
					$node['children'],
					$siteCode,
					$folderCodes,
					$pagesById,
					$foldersKeyedAfterTheMove,
				));

				continue;
			}

			$treeNode = $node['pageId'] !== null
				? $this->pageNode($siteCode, $pagesById[$node['pageId']], $folderCodes, $foldersKeyedAfterTheMove)
				: [
					'id' => $node['id'],
					'urlId' => null,
					'title' => ($this->menuSectionTitle)($node['title']),
				]
			;
			$treeNode['children'] = $this->menuNodes(
				$node['children'],
				$siteCode,
				$folderCodes,
				$pagesById,
				$foldersKeyedAfterTheMove,
			);
			$level[] = $treeNode;
		}

		return $level;
	}

	/**
	 * Full public path of every section ("guides", "guides/advanced"), lower-cased for matching.
	 * Parents come from {@see resolveFolderParents}, so a loop in b_landing.FOLDER_ID cannot send
	 * this walk into recursion either.
	 *
	 * @param array<int, array{ID:int, CODE:?string, FOLDER_ID:?int}> $folders
	 * @return array<int, string> folder id => path
	 */
	public function folderPaths(array $folders): array
	{
		$codes = $this->siteCatalog->folderCodesById($folders);
		$parents = $this->resolveFolderParents($folders, $codes);

		$paths = [];
		foreach (array_keys($codes) as $folderId)
		{
			$segments = [];
			$currentId = $folderId;
			while ($currentId !== self::TREE_ROOT_ID && isset($codes[$currentId]))
			{
				array_unshift($segments, mb_strtolower($codes[$currentId]));
				$currentId = $parents[$currentId] ?? self::TREE_ROOT_ID;
			}

			$paths[$folderId] = implode('/', $segments);
		}

		return $paths;
	}
}
