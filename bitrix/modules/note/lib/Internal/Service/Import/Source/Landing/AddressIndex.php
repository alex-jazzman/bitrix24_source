<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Import\Source\Landing;

use Bitrix\Note\Internal\Integration\Landing\SiteReader;
use Bitrix\Note\Internal\Service\Import\Transformer\LandingMentionTransformer;

/**
 * Public addresses of landing knowledge bases brought to the anchors of the elements they name
 * ({@see LandingId}): the index of the addresses of a base, built once per base and source, and the
 * pass that turns the addresses left in a finished text into link markers.
 */
final class AddressIndex
{
	// [label](/knowledge/<siteCode>[/<segment>...]/[#fragment]) - a public landing address of a page,
	// a section or a base, in the desktop or the /mobile/ form. {@see resolvePublicAddressLinks}
	private const PUBLIC_ADDRESS_PATTERN =
		'~\[(?P<label>[^\]\n]+)\]\((?P<url>/(?:mobile/)?knowledge/'
		. '(?P<path>[A-Za-z0-9_-]+(?:/[A-Za-z0-9_-]+)*)/?(?:\#[^\s)]+)?)\)~';

	// The address index of a base in menu mode is kept next to the one in folder mode; `#` never
	// occurs in a site code.
	private const MENU_MODE_INDEX_KEY_PREFIX = '#menu:';

	/** @var array<string, array{siteId:int, indexPageId:?int}|null> site code => the base it names */
	private array $addressBases = [];
	/** @var array<string, array{siteId:int, byPath:array<string,string>, byCode:array<string,string>}> */
	private array $addressIndexes = [];

	/**
	 * @param \Closure(int): ?array $menuLayout the main menu layout of a base by its site id, null for a base
	 *     converted by its folders - {@see MenuLayout::forSite}.
	 *     A closure, as the menu layout itself reads the addresses of a base through this index.
	 */
	public function __construct(
		private readonly SiteReader $siteReader,
		private readonly SiteCatalog $siteCatalog,
		private readonly DocumentTree $documentTree,
		private readonly \Closure $menuLayout,
	)
	{
	}

	/**
	 * Anchor of the element a `#landing<id>` binding names. Three kinds of row can be behind one:
	 * an ordinary page, a section of a base still on landing's old folder model (sections live in
	 * b_landing there, and a binding can name one), and the index page of a section, which is
	 * converted as the BODY of that section and therefore answers with the section's anchor.
	 *
	 * @param array<int, int> $sectionIdsByIndexPage {@see SiteCatalog::sectionIdsByIndexPage}
	 */
	public static function elementAnchor(int $rowId, bool $isFolder, array $sectionIdsByIndexPage): string
	{
		if (isset($sectionIdsByIndexPage[$rowId]))
		{
			return LandingId::sectionAnchor($sectionIdsByIndexPage[$rowId]);
		}

		return $isFolder ? LandingId::sectionAnchor($rowId) : LandingId::pageAnchor($rowId);
	}

	/**
	 * Brings every public landing address left in the finished text to the id of the element it
	 * points at and embeds that id as a link marker, which the content step turns into a link to
	 * the converted document ({@see LandingMentionTransformer}). Two kinds of link arrive here:
	 * the table of contents built from the site menu, and an address an author typed by hand -
	 * binding hrefs are already handled by {@see BindingLinks::resolveBodyInternalLinks}.
	 *
	 * Bringing an address to an id belongs on this side: it needs landing's own rows and its
	 * addressing rules. The base being converted is indexed from what its readers returned for
	 * this very step; a link to another knowledge base goes through the same readers.
	 *
	 * An address that names no element is left exactly as it was: landing keeps serving that
	 * route, so the reader keeps a working link instead of a dead one.
	 */
	public function resolvePublicAddressLinks(
		string $markdown,
		int $siteId,
		string $siteCode,
		?int $indexPageId,
	): string
	{
		if (!str_contains($markdown, '/knowledge/'))
		{
			return $markdown;
		}

		$this->addressIndex($siteCode, $siteId, $indexPageId);

		$result = preg_replace_callback(
			self::PUBLIC_ADDRESS_PATTERN,
			function (array $m): string {
				$anchor = $this->resolveAddressAnchor($m['path']);
				if ($anchor === null || $anchor === '')
				{
					return $m[0];
				}

				return '[' . $m['label'] . '](' . LandingMentionTransformer::linkMarker($anchor, $m['url']) . ')';
			},
			$markdown,
		);

		return $result ?? $markdown;
	}

	/**
	 * Anchor of the element a public landing path points at, or null when the path names none.
	 * The first segment is the site code; a path of one segment is the base itself.
	 */
	private function resolveAddressAnchor(string $path): ?string
	{
		$segments = array_values(array_filter(
			explode('/', $path),
			static fn(string $segment): bool => $segment !== '',
		));
		if ($segments === [])
		{
			return null;
		}

		$index = $this->addressIndex((string)array_shift($segments));
		if ($index === null)
		{
			return null;
		}

		if ($segments === [])
		{
			return LandingId::collectionAnchor($index['siteId']);
		}

		return $this->anchorInIndex($index, $segments);
	}

	/**
	 * Anchor an address names inside one base, by the segments of the address after the site code.
	 *
	 * @param array{byPath:array<string,string>, byCode:array<string,string>} $index {@see addressIndex}
	 * @param string[] $segments
	 */
	public function anchorInIndex(array $index, array $segments): ?string
	{
		$anchor = $index['byPath'][mb_strtolower(implode('/', $segments))] ?? null;
		if ($anchor === null)
		{
			// A flattened address - the table of contents builds one for every page, folder or
			// not - names its target by code alone, which is unique inside a base as a rule.
			$anchor = $index['byCode'][mb_strtolower((string)end($segments))] ?? null;
		}

		return $anchor;
	}

	/**
	 * Path/code -> element anchor index of one knowledge base, built once per base and kept for the
	 * whole step: the pages of a batch link to the same few bases over and over.
	 *
	 * Anchors and not ids, because the two kinds of element are numbered independently: a section
	 * carries its folder id and a page its b_landing id, and only the anchor says which of them a
	 * number is ({@see LandingId}).
	 *
	 * `byPath` holds the full folder path of every element and resolves a complete address
	 * exactly. `byCode` holds bare codes for flattened addresses; a page wins over a section of
	 * the same code (landing reads the last segment of an address as a page) and a lower id wins
	 * over a higher one, so the result never depends on row order.
	 *
	 * The index page of a section is indexed under the anchor of the SECTION, at both its own
	 * address and its bare code: the page is converted as the body of that section, so an address
	 * that used to open it has to arrive at the section document. The home page of the base is
	 * indexed under the anchor of the COLLECTION the same way: its content is the description of
	 * the collection, not a document of its own.
	 *
	 * In menu mode ($menuMode) there are no sections: the address of a folder - its full path and its
	 * bare code - leads to the article of its index page, when that page is converted at all (the home
	 * page leads to the collection), and is not indexed otherwise; the index page itself is an ordinary
	 * page under its own anchor, and so is a folder of the old model ({@see SiteCatalog::menuModePages}). Both modes of
	 * a base are kept apart. The mode is that of the base the
	 * code names ({@see MenuLayout::forSite}), the base
	 * being converted and any other alike, unless the caller states it.
	 *
	 * $siteId and $indexPageId are passed for the base being converted, whose site row the
	 * caller already holds; for any other base both are resolved here.
	 *
	 * @return array{siteId:int, byPath:array<string,string>, byCode:array<string,string>}|null
	 *         null when the code names no knowledge base of this portal
	 */
	public function addressIndex(
		string $siteCode,
		?int $siteId = null,
		?int $indexPageId = null,
		?bool $menuMode = null,
	): ?array
	{
		$siteCode = LandingId::normalizeSiteCode($siteCode);
		$base = $this->addressBase($siteCode, $siteId, $indexPageId);
		if ($base === null)
		{
			return null;
		}

		$menuMode ??= ($this->menuLayout)($base['siteId']) !== null;

		return $this->addressIndexes[($menuMode ? self::MENU_MODE_INDEX_KEY_PREFIX : '') . $siteCode]
			??= $this->buildAddressIndex($base['siteId'], $base['indexPageId'], $menuMode)
		;
	}

	/**
	 * The base a site code names, with its home page, remembered for the step - misses included.
	 *
	 * @return array{siteId:int, indexPageId:?int}|null
	 */
	private function addressBase(string $siteCode, ?int $siteId, ?int $indexPageId): ?array
	{
		if (array_key_exists($siteCode, $this->addressBases))
		{
			return $this->addressBases[$siteCode];
		}

		$this->addressBases[$siteCode] = null;
		if ($siteCode === '')
		{
			return null;
		}

		if ($siteId === null)
		{
			$siteId = $this->siteReader->findSiteIdByCode($siteCode);
			$site = $siteId !== null ? $this->siteReader->getSiteById($siteId) : null;
			if ($site === null)
			{
				return null;
			}

			$indexPageId = $this->siteCatalog->indexPageId($site);
		}

		return $this->addressBases[$siteCode] = [
			'siteId' => $siteId,
			'indexPageId' => $indexPageId,
		];
	}

	/**
	 * @return array{siteId:int, byPath:array<string,string>, byCode:array<string,string>}
	 */
	private function buildAddressIndex(int $siteId, ?int $indexPageId, bool $menuMode): array
	{
		$folders = $this->siteCatalog->foldersForSite($siteId);
		$folderPaths = $this->documentTree->folderPaths($folders);
		$pages = $menuMode ? $this->siteCatalog->menuModePages($siteId) : $this->siteCatalog->pagesForSite($siteId);
		$sectionIdsByIndexPage = $menuMode ? [] : $this->siteCatalog->sectionIdsByIndexPage($folders, $indexPageId);
		// Without a menu the listing returns leaf pages only, so no row here is a section of the old model;
		// with one such a section is a page.
		$pageAnchor = static fn(int $pageId): string => $pageId === $indexPageId
			? LandingId::collectionAnchor($siteId)
			: self::elementAnchor($pageId, false, $sectionIdsByIndexPage)
		;
		$listedPageIds = array_flip(array_map(static fn(array $page): int => (int)$page['ID'], $pages));

		$byPath = [];
		$sectionAnchorByCode = [];
		foreach ($folders as $folder)
		{
			$folderId = (int)$folder['ID'];
			$bodyPageId = (int)($folder['INDEX_ID'] ?? 0);
			if ($menuMode && !isset($listedPageIds[$bodyPageId]))
			{
				continue;
			}

			$anchor = $menuMode ? $pageAnchor($bodyPageId) : LandingId::sectionAnchor($folderId);
			$path = $folderPaths[$folderId] ?? '';
			if ($path !== '')
			{
				$byPath[$path] ??= $anchor;
			}
			$sectionAnchorByCode[mb_strtolower($this->siteCatalog->rowCode($folder))] ??= $anchor;
		}

		$pageAnchorByCode = [];
		foreach ($pages as $page)
		{
			$anchor = $pageAnchor((int)$page['ID']);
			$code = mb_strtolower($this->siteCatalog->rowCode($page));
			$folderId = (int)($page['FOLDER_ID'] ?? 0);
			// A page whose folder is not part of this listing keeps its bare code only.
			$folderPath = $folderId > 0 ? ($folderPaths[$folderId] ?? null) : '';
			if ($folderPath !== null)
			{
				$byPath[$folderPath === '' ? $code : $folderPath . '/' . $code] ??= $anchor;
			}
			$pageAnchorByCode[$code] ??= $anchor;
		}

		return [
			'siteId' => $siteId,
			'byPath' => $byPath,
			'byCode' => array_replace($sectionAnchorByCode, $pageAnchorByCode),
		];
	}
}
