<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Import\Source\Landing;

/**
 * Tree of articles of a landing knowledge base by its main menu - the first menu tree of the site with
 * an item on an article. A menu whose only article item is the home page is no main menu.
 *
 * Items are walked in menu order, a parent before its children:
 *   - the first item on a page places its article; a repeat places nothing, and its subitems become
 *     children of that article after its own children, in menu order;
 *   - an item on the home page places nothing, its subitems take its level and place;
 *   - an item without a page of the listing becomes a section when an article ends up below it,
 *     otherwise it is dropped together with its subitems.
 *
 * Reads no database: the menu trees ({@see \Bitrix\Note\Internal\Integration\Landing\MenuReader::getMenuTreesForSite}),
 * the listing and the page a link names come from the caller.
 */
final class MenuTreeBuilder
{
	/** @var array<int, true> */
	private array $articlePageIds = [];
	private ?int $homePageId = null;
	private ?\Closure $pageIdOfHref = null;
	private string $siteCode = '';
	/** @var array<string, int|null> */
	private array $pageIdsByHref = [];
	/** @var array<int, array{pageId:?int, id:?string, title:string}> item position => node */
	private array $nodes = [];
	/** @var array<int, list<int>> item position of a node => positions of its own children */
	private array $ownChildren = [];
	/** @var array<int, list<int>> item position of an article => positions of the children of its repeats */
	private array $repeatChildren = [];
	/** @var array<int, int> page id => item position of its article */
	private array $placedPositions = [];
	private int $nextPosition = 0;
	/** @var list<array{id:string, title:string}> */
	private array $sections = [];
	/** @var list<int> */
	private array $placedPageIds = [];

	/**
	 * @param list<array{blockId:int, items:list<array{text:string, href:string, children:list<array>}>}> $menuTrees
	 * @param array<int, true> $articlePageIds pages to convert, the home page excluded
	 * @param \Closure(string): ?int $pageIdOfHref page of this base an item link names, or null
	 * @return array{nodes:list<array>, sections:list<array{id:string, title:string}>, placedPageIds:list<int>}|null
	 *     null when the base has no main menu. A node is `{pageId:?int, id:?string, title:string, children:list}`:
	 *     an article carries its page id, a section its external id. The title is the item text, empty for an
	 *     item without one - an article is titled by its page, an untitled section by the caller.
	 */
	public function build(
		array $menuTrees,
		array $articlePageIds,
		?int $homePageId,
		\Closure $pageIdOfHref,
		string $siteCode,
	): ?array
	{
		$this->articlePageIds = $articlePageIds;
		$this->homePageId = $homePageId;
		$this->pageIdOfHref = $pageIdOfHref;
		$this->siteCode = $siteCode;
		$this->pageIdsByHref = [];
		$this->nodes = [];
		$this->ownChildren = [];
		$this->repeatChildren = [];
		$this->placedPositions = [];
		$this->nextPosition = 0;
		$this->sections = [];
		$this->placedPageIds = [];

		$mainItems = $this->findMainMenuItems($menuTrees);
		if ($mainItems === null)
		{
			return null;
		}

		$nodes = $this->assemble($this->placeItems($mainItems, []));

		return [
			'nodes' => $nodes,
			'sections' => $this->sections,
			'placedPageIds' => $this->placedPageIds,
		];
	}

	private function findMainMenuItems(array $menuTrees): ?array
	{
		foreach ($menuTrees as $tree)
		{
			$items = (array)($tree['items'] ?? []);
			if ($this->namesAnArticle($items))
			{
				return $items;
			}
		}

		return null;
	}

	private function namesAnArticle(array $items): bool
	{
		foreach ($items as $item)
		{
			if (
				$this->isArticle($this->itemPageId($item))
				|| $this->namesAnArticle((array)($item['children'] ?? []))
			)
			{
				return true;
			}
		}

		return false;
	}

	/**
	 * Places the items of one menu level and returns the positions of the nodes it gives, in menu order.
	 * Positions count items in walk order, so they also order the children of repeats.
	 *
	 * @param list<array{string, int}> $parentPath {@see LandingId::menuSectionExternalId}
	 * @return list<int>
	 */
	private function placeItems(array $items, array $parentPath): array
	{
		$level = [];
		$sameTextCounts = [];
		foreach ($items as $item)
		{
			$position = $this->nextPosition++;
			$text = (string)($item['text'] ?? '');
			$sameTextCounts[$text] = ($sameTextCounts[$text] ?? 0) + 1;
			$path = [...$parentPath, [$text, $sameTextCounts[$text]]];
			$children = (array)($item['children'] ?? []);
			$pageId = $this->itemPageId($item);

			if ($this->isHomePage($pageId))
			{
				$level = array_merge($level, $this->placeItems($children, $path));
			}
			elseif ($this->isArticle($pageId) && isset($this->placedPositions[$pageId]))
			{
				$articlePosition = $this->placedPositions[$pageId];
				// Placed first: repeats among the children append to the same list.
				$childPositions = $this->placeItems($children, $path);
				$this->repeatChildren[$articlePosition] = array_merge(
					$this->repeatChildren[$articlePosition] ?? [],
					$childPositions,
				);
			}
			elseif ($this->isArticle($pageId))
			{
				$this->placedPositions[$pageId] = $position;
				$this->nodes[$position] = [
					'pageId' => $pageId,
					'id' => null,
					'title' => $text,
				];
				$this->ownChildren[$position] = $this->placeItems($children, $path);
				$level[] = $position;
			}
			else
			{
				$childPositions = $this->placeItems($children, $path);
				if ($childPositions !== [])
				{
					$this->nodes[$position] = [
						'pageId' => null,
						'id' => LandingId::menuSectionExternalId($this->siteCode, $path),
						'title' => $text,
					];
					$this->ownChildren[$position] = $childPositions;
					$level[] = $position;
				}
			}
		}

		return $level;
	}

	/**
	 * @param list<int> $positions
	 * @return list<array{pageId:?int, id:?string, title:string, children:list<array>}>
	 */
	private function assemble(array $positions): array
	{
		$level = [];
		foreach ($positions as $position)
		{
			$node = $this->nodes[$position];
			if ($node['pageId'] !== null)
			{
				$this->placedPageIds[] = $node['pageId'];
			}
			else
			{
				$this->sections[] = [
					'id' => $node['id'],
					'title' => $node['title'],
				];
			}

			$repeatChildren = $this->repeatChildren[$position] ?? [];
			sort($repeatChildren);
			$node['children'] = $this->assemble(array_merge($this->ownChildren[$position] ?? [], $repeatChildren));
			$level[] = $node;
		}

		return $level;
	}

	private function itemPageId(array $item): ?int
	{
		$href = trim((string)($item['href'] ?? ''));
		if ($href === '')
		{
			return null;
		}

		if (!array_key_exists($href, $this->pageIdsByHref))
		{
			$this->pageIdsByHref[$href] = ($this->pageIdOfHref)($href);
		}

		return $this->pageIdsByHref[$href];
	}

	private function isHomePage(?int $pageId): bool
	{
		return $pageId !== null && $pageId === $this->homePageId;
	}

	private function isArticle(?int $pageId): bool
	{
		return $pageId !== null && !$this->isHomePage($pageId) && isset($this->articlePageIds[$pageId]);
	}
}
