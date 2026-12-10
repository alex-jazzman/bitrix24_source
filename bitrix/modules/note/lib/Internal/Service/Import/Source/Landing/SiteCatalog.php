<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Import\Source\Landing;

use Bitrix\Note\Internal\Integration\Landing\PageReader;
use Bitrix\Note\Internal\Integration\Landing\SiteReader;

/**
 * Rows of a landing knowledge base - its site, sections and pages - and what is worked out of them alone:
 * the codes, keys and home page of a base, the folders of landing's old model, the index pages of sections.
 *
 * The rows are read once per source and kept for its life: the tree, every content batch and the link
 * index of a step need the same rows, and a step builds a new source of its own anyway
 * ({@see \Bitrix\Note\Internal\Service\Import\Source\LandingSource}).
 */
final class SiteCatalog
{
	/** @var array<int, array<int, array{ID:int, CODE:?string, TITLE:string, FOLDER_ID:?int, INDEX_ID:?int}>> */
	private array $foldersBySite = [];
	/** @var array<int, array<int, array{ID:int, CODE:?string, TITLE:string, FOLDER_ID:?int}>> */
	private array $pagesBySite = [];
	/** @var array<int, array<int, true>> site id => {@see foldersKeyedAfterTheMove} */
	private array $foldersKeyedAfterTheMove = [];
	/** @var array<string, int|null> external id => site id, {@see resolveSiteIdByExternalId} */
	private array $siteIdsByExternalId = [];

	public function __construct(
		private readonly SiteReader $siteReader,
		private readonly PageReader $pageReader,
	)
	{
	}

	/**
	 * The answer is remembered for the life of the source, misses included: the base of a step does
	 * not change under it, while the question is put once per attachment
	 * ({@see \Bitrix\Note\Internal\Service\Import\Source\LandingSource::downloadAttachment}), and a base
	 * named by its CODE costs a query every time it is asked.
	 */
	public function resolveSiteIdByExternalId(string $externalId): ?int
	{
		// externalId is either the site CODE or its ID-as-string fallback.
		// Try numeric form first to avoid an extra query when site CODE is unset.
		if (self::isDigits($externalId))
		{
			return (int)$externalId;
		}

		if (array_key_exists($externalId, $this->siteIdsByExternalId))
		{
			return $this->siteIdsByExternalId[$externalId];
		}

		return $this->siteIdsByExternalId[$externalId] = $this->siteReader->findSiteIdByCode($externalId);
	}

	/**
	 * `ctype_digit()` equivalent: PHP on the cloud infrastructure is built without the `ctype`
	 * extension, so any call to it is a fatal error there. The `D` modifier keeps the semantics
	 * exactly - a trailing newline does not pass - and an empty string stays false.
	 */
	private static function isDigits(string $value): bool
	{
		return preg_match('/^[0-9]+$/D', $value) === 1;
	}

	/**
	 * Knowledge-base sites store CODE wrapped in slashes (`/american-football/`),
	 * but public URLs and in-content links use the bare form (`american-football`).
	 * We normalise to the bare form so the external id (`<siteCode>:<pageCode>`) and
	 * the URLs produced by MenuConverter / resolveBodyInternalLinks line up with what
	 * {@see \Bitrix\Note\Internal\Service\Import\Transformer\LandingMentionTransformer}
	 * parses out of `/knowledge/<siteCode>/...` links. {@see SiteReader::findSiteIdByCode}
	 * matches the slash-wrapped DB value back from this bare form.
	 */
	public function siteCode(array $site): string
	{
		$code = $site['CODE'] !== null ? LandingId::normalizeSiteCode((string)$site['CODE']) : '';

		return $code !== '' ? $code : (string)$site['ID'];
	}

	/**
	 * Home page of the base (b_landing_site.LANDING_ID_INDEX), or null for a base that has none.
	 */
	public function indexPageId(array $site): ?int
	{
		$indexPageId = (int)($site['LANDING_ID_INDEX'] ?? 0);

		return $indexPageId > 0 ? $indexPageId : null;
	}

	/**
	 * A folder of landing's old model, a page in menu mode ({@see menuModePages}), is keyed the way its row
	 * is once landing moves the base to the new model ({@see \Bitrix\Landing\Update\Landing\FolderNew}): a
	 * page of the same code in a new folder of that code, at the root of the base. A conversion run again
	 * after the move finds the document it made before instead of making a second one. Only the key takes
	 * that form: the anchor and the address stay those of the folder.
	 *
	 * @param array{ID:int, CODE:?string, FOLDER_ID:?int, IS_FOLDER?:bool} $page
	 * @param array<int, string> $folderCodes folder id => folder code, {@see folderCodesById}
	 * @param array<int, true> $foldersKeyedAfterTheMove {@see foldersKeyedAfterTheMove}
	 */
	public function pageExternalId(
		string $siteCode,
		array $page,
		array $folderCodes,
		array $foldersKeyedAfterTheMove = [],
	): string
	{
		$code = $this->rowCode($page);
		if (!empty($page['IS_FOLDER']) && isset($foldersKeyedAfterTheMove[(int)$page['ID']]))
		{
			return LandingId::pageExternalId($siteCode, $code, $code);
		}

		$folderId = (int)($page['FOLDER_ID'] ?? 0);

		return LandingId::pageExternalId($siteCode, $folderCodes[$folderId] ?? '', $code);
	}

	public function folderExternalId(string $siteCode, array $folder): string
	{
		return LandingId::folderExternalId($siteCode, $this->rowCode($folder));
	}

	/**
	 * Sections of a site, read once per step: the tree, the content batch and the link index
	 * all need the same rows, and a step builds a new source of its own anyway.
	 *
	 * @return array<int, array{ID:int, CODE:?string, TITLE:string, FOLDER_ID:?int, INDEX_ID:?int}>
	 */
	public function foldersForSite(int $siteId): array
	{
		return $this->foldersBySite[$siteId] ??= $this->pageReader->listFoldersForSite($siteId);
	}

	/**
	 * Pages of a site, the home page among them ({@see PageReader::listForSite}), read once per step
	 * like the sections: the tree and the link index need the same rows.
	 *
	 * @return array<int, array{ID:int, CODE:?string, TITLE:string, FOLDER_ID:?int}>
	 */
	public function pagesForSite(int $siteId): array
	{
		return $this->pagesBySite[$siteId] ??= $this->pageReader->listForSite($siteId);
	}

	/**
	 * Pages of a site in menu mode: the listing and the folders of landing's old model. Such a folder is
	 * a row of b_landing with blocks of its own, shown at the address of the folder; with no sections of
	 * folders it is converted the way a page is, or its content would be lost.
	 *
	 * @return array<int, array{ID:int, CODE:?string, TITLE:string, FOLDER_ID:?int}>
	 */
	public function menuModePages(int $siteId): array
	{
		return array_merge($this->pagesForSite($siteId), $this->folderPages($this->foldersForSite($siteId)));
	}

	/**
	 * The folders of landing's old model among the sections of a site, as rows of pages: the parent folder
	 * stays in `FOLDER_ID`, as for a page of that folder, and `IS_FOLDER` is set, as in the rows
	 * {@see PageReader::getByIds} reads.
	 *
	 * @param array<int, array{ID:int, CODE:?string, TITLE:string, FOLDER_ID:?int, IS_LANDING_ROW?:bool}> $folders
	 * @return list<array{ID:int, CODE:?string, TITLE:string, FOLDER_ID:?int, IS_FOLDER:bool}>
	 */
	public function folderPages(array $folders): array
	{
		$pages = [];
		foreach ($folders as $folder)
		{
			if (!empty($folder['IS_LANDING_ROW']))
			{
				$pages[] = [
					'ID' => (int)$folder['ID'],
					'CODE' => $folder['CODE'],
					'TITLE' => $folder['TITLE'],
					'FOLDER_ID' => $folder['FOLDER_ID'],
					'IS_FOLDER' => true,
				];
			}
		}

		return $pages;
	}

	/**
	 * The folders of landing's old model that take the key of their row after the move to the new model
	 * ({@see pageExternalId}). A folder keeps the key of its address where that key would name another
	 * document of the same conversion: a page of its code inside it, or another folder of its code. The
	 * move keeps the codes, so such rows share a key after it as well. Codes are compared the way the
	 * database does, ignoring case.
	 * The pages inside the folders come from the listing when the step has read it, or from one read of
	 * those folders alone.
	 *
	 * @return array<int, true> folder row id => true
	 */
	public function foldersKeyedAfterTheMove(int $siteId): array
	{
		if (isset($this->foldersKeyedAfterTheMove[$siteId]))
		{
			return $this->foldersKeyedAfterTheMove[$siteId];
		}

		$folderIdsByCode = [];
		foreach ($this->folderPages($this->foldersForSite($siteId)) as $folder)
		{
			$folderIdsByCode[mb_strtolower($this->rowCode($folder))][] = $folder['ID'];
		}

		$codesByFolderId = [];
		foreach ($folderIdsByCode as $code => $folderIds)
		{
			if (count($folderIds) === 1)
			{
				$codesByFolderId[$folderIds[0]] = (string)$code;
			}
		}

		if ($codesByFolderId !== [])
		{
			$pages = $this->pagesBySite[$siteId]
				?? $this->pageReader->listPagesInFolders($siteId, array_keys($codesByFolderId))
			;
			foreach ($pages as $page)
			{
				$folderId = (int)($page['FOLDER_ID'] ?? 0);
				if (
					isset($codesByFolderId[$folderId])
					&& mb_strtolower($this->rowCode($page)) === $codesByFolderId[$folderId]
				)
				{
					unset($codesByFolderId[$folderId]);
				}
			}
		}

		return $this->foldersKeyedAfterTheMove[$siteId] = array_fill_keys(array_keys($codesByFolderId), true);
	}

	/**
	 * @param array<int, array{ID:int, CODE:?string}> $folders
	 * @return array<int, string> folder id => folder code
	 */
	public function folderCodesById(array $folders): array
	{
		$codes = [];
		foreach ($folders as $folder)
		{
			$codes[(int)$folder['ID']] = $this->rowCode($folder);
		}

		return $codes;
	}

	/**
	 * Code of a b_landing row as it appears in keys and public URLs, with the row id as
	 * fallback for a code-less row. Folders and pages are both b_landing rows, so one
	 * resolution serves both.
	 */
	public function rowCode(array $row): string
	{
		$code = (string)($row['CODE'] ?? '');

		return $code !== '' ? $code : (string)$row['ID'];
	}

	/**
	 * The page whose content becomes the body of a section document, or null for a section that has
	 * none: landing keeps it in `INDEX_ID` and shows it at the address of the folder.
	 *
	 * The home page of the base is never taken, even when a section names it: it is already the
	 * description of the base, and one page cannot become two things at once.
	 *
	 * @param array{ID:int, INDEX_ID:?int} $folder
	 * @param int|null $homePageId home page of the base, {@see indexPageId}
	 */
	public function sectionBodyPageId(array $folder, ?int $homePageId): ?int
	{
		$pageId = (int)($folder['INDEX_ID'] ?? 0);

		return ($pageId > 0 && $pageId !== $homePageId) ? $pageId : null;
	}

	/**
	 * Which section every index page is the body of. Whatever pointed at such a page - an address,
	 * an in-content link, a menu item - has to point at that section instead, and this is the one
	 * map all of them consult.
	 *
	 * @param array<int, array{ID:int, INDEX_ID:?int}> $folders
	 * @param int|null $homePageId home page of the base, {@see indexPageId}
	 * @return array<int, int> index page id => section id
	 */
	public function sectionIdsByIndexPage(array $folders, ?int $homePageId): array
	{
		$sectionIds = [];
		foreach ($folders as $folder)
		{
			$pageId = $this->sectionBodyPageId($folder, $homePageId);
			if ($pageId !== null)
			{
				$sectionIds[$pageId] ??= (int)$folder['ID'];
			}
		}

		return $sectionIds;
	}
}
