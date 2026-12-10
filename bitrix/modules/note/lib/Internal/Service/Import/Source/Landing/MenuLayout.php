<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Import\Source\Landing;

use Bitrix\Note\Internal\Integration\Landing\MenuReader;
use Bitrix\Note\Internal\Integration\Landing\PageReader;
use Bitrix\Note\Internal\Integration\Landing\SiteReader;

/**
 * What the main menu of a landing knowledge base places: the tree of the base by its menu, the sections
 * its items give and the pages they place, worked out once per base and source.
 */
final class MenuLayout
{
	// What a menu item names a page of the base by: a binding, or a public address of the base, the
	// same forms as in the text of a page. {@see menuItemPageId}
	private const MENU_ITEM_BINDING_PATTERN = '~^(?:page:)?#landing(?P<id>\d+)$~';
	private const MENU_ITEM_ADDRESS_PATTERN =
		'~^/(?:mobile/)?knowledge/(?P<path>[A-Za-z0-9_-]+(?:/[A-Za-z0-9_-]+)*)/?(?:\#\S*)?$~D';

	/**
	 * @var array<int, array{
	 *     nodes:list<array>,
	 *     sections:list<array{id:string, title:string}>,
	 *     placedPageIds:list<int>,
	 * }|null> site id => {@see forSite}
	 */
	private array $menuLayouts = [];

	public function __construct(
		private readonly SiteReader $siteReader,
		private readonly PageReader $pageReader,
		private readonly MenuReader $menuReader,
		private readonly SiteCatalog $siteCatalog,
		private readonly AddressIndex $addressIndex,
	)
	{
	}

	/**
	 * The tree of the base by its main menu ({@see MenuTreeBuilder}), or null for a base that has none
	 * and is converted by its folders. Worked out once per source, so the tree, every content batch and
	 * the links of a step agree on it.
	 *
	 * Every step of the conversion builds a source of its own and asks this again, so it reads no more
	 * than it needs: the menu first - a base without one costs no read of its pages - and then only the
	 * pages its items name ({@see menuItemPageIds}).
	 *
	 * @return array{nodes:list<array>, sections:list<array{id:string, title:string}>, placedPageIds:list<int>}|null
	 */
	public function forSite(int $siteId): ?array
	{
		if (array_key_exists($siteId, $this->menuLayouts))
		{
			return $this->menuLayouts[$siteId];
		}

		$this->menuLayouts[$siteId] = null;
		$menuTrees = $this->menuReader->getMenuTreesForSite($siteId);
		if ($menuTrees === [])
		{
			return null;
		}

		$site = $this->siteReader->getSiteById($siteId);
		if ($site === null)
		{
			return null;
		}

		$siteCode = $this->siteCatalog->siteCode($site);
		$homePageId = $this->siteCatalog->indexPageId($site);
		$pageIdsByHref = $this->menuItemPageIds($menuTrees, $siteId, $siteCode, $homePageId);
		// Only the pages the menu names are asked about by the builder, so they are all it needs to know.
		$articlePageIds = [];
		foreach ($pageIdsByHref as $pageId)
		{
			if ($pageId !== null && $pageId !== $homePageId)
			{
				$articlePageIds[$pageId] = true;
			}
		}

		if ($articlePageIds === [])
		{
			return null;
		}

		return $this->menuLayouts[$siteId] = (new MenuTreeBuilder())->build(
			$menuTrees,
			$articlePageIds,
			$homePageId,
			static fn(string $href): ?int => $pageIdsByHref[$href] ?? null,
			$siteCode,
		);
	}

	/**
	 * Page of this base every link of the menu trees names ({@see menuItemPageId}), by the link. The pages
	 * the bindings name are checked against the listing in one read of their ids; an address of the base
	 * still needs the index of its addresses.
	 *
	 * @param list<array{items:list<array{href:string, children:list<array>}>}> $menuTrees
	 * @return array<string, int|null> link, trimmed => page
	 */
	private function menuItemPageIds(array $menuTrees, int $siteId, string $siteCode, ?int $homePageId): array
	{
		$hrefs = [];
		foreach ($menuTrees as $tree)
		{
			self::collectMenuHrefs((array)($tree['items'] ?? []), $hrefs);
		}

		$boundPageIds = [];
		foreach (array_keys($hrefs) as $href)
		{
			if (preg_match(self::MENU_ITEM_BINDING_PATTERN, (string)$href, $matches))
			{
				$boundPageIds[] = (int)$matches['id'];
			}
		}

		$listedPageIds = array_fill_keys($this->pageReader->listedPageIds($siteId, $boundPageIds), true);
		foreach ($this->siteCatalog->folderPages($this->siteCatalog->foldersForSite($siteId)) as $folderPage)
		{
			$listedPageIds[$folderPage['ID']] = true;
		}

		$pageIds = [];
		foreach (array_keys($hrefs) as $href)
		{
			$href = (string)$href;
			$pageIds[$href] = $this->menuItemPageId($href, $siteId, $siteCode, $homePageId, $listedPageIds);
		}

		return $pageIds;
	}

	/**
	 * @param list<array{href:string, children:list<array>}> $items
	 * @param array<string, true> $hrefs every link met, trimmed, the way the builder reads it
	 */
	private static function collectMenuHrefs(array $items, array &$hrefs): void
	{
		foreach ($items as $item)
		{
			$href = trim((string)($item['href'] ?? ''));
			if ($href !== '')
			{
				$hrefs[$href] = true;
			}

			self::collectMenuHrefs((array)($item['children'] ?? []), $hrefs);
		}
	}

	/**
	 * Page of this base a menu item links to, or null for an item that names none. A binding names a
	 * page of the listing, a folder of the old model or the home page; a public address of this base is
	 * read the way the links of a page are, with the address of a folder naming its index page. Anything
	 * else - an address of another base, a full URL, an anchor - names no page.
	 *
	 * @param array<int, true> $listedPageIds pages of the listing among those the menu binds, and the folders
	 *     of the old model ({@see SiteCatalog::menuModePages})
	 */
	private function menuItemPageId(
		string $href,
		int $siteId,
		string $siteCode,
		?int $homePageId,
		array $listedPageIds,
	): ?int
	{
		if (preg_match(self::MENU_ITEM_BINDING_PATTERN, $href, $matches))
		{
			$pageId = (int)$matches['id'];

			return (isset($listedPageIds[$pageId]) || $pageId === $homePageId) ? $pageId : null;
		}

		if (!preg_match(self::MENU_ITEM_ADDRESS_PATTERN, $href, $matches))
		{
			return null;
		}

		$segments = explode('/', $matches['path']);
		if (mb_strtolower((string)array_shift($segments)) !== mb_strtolower($siteCode))
		{
			return null;
		}

		if ($segments === [])
		{
			return $homePageId;
		}

		$index = $this->addressIndex->addressIndex($siteCode, $siteId, $homePageId, true);
		$anchor = $index !== null ? $this->addressIndex->anchorInIndex($index, $segments) : null;
		if ($anchor === null)
		{
			return null;
		}

		if ($anchor === LandingId::collectionAnchor($siteId))
		{
			return $homePageId;
		}

		return preg_match('/^' . LandingId::PAGE_ANCHOR_PREFIX . '(\d+)$/D', $anchor, $matches)
			? (int)$matches[1]
			: null
		;
	}
}
