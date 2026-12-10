<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Import\Source;

use Bitrix\Main\Loader;
use Bitrix\Main\Localization\Loc;
use Bitrix\Note\Internal\Service\Import\ImportLogger;
use Bitrix\Note\Internal\Integration\Landing\BlockReader;
use Bitrix\Note\Internal\Integration\Landing\FileReader;
use Bitrix\Note\Internal\Integration\Landing\MenuReader;
use Bitrix\Note\Internal\Integration\Landing\PageReader;
use Bitrix\Note\Internal\Integration\Landing\RightsReader;
use Bitrix\Note\Internal\Integration\Landing\SiteReader;
use Bitrix\Note\Internal\Service\Import\Source\Landing\AccessLevelMapper;
use Bitrix\Note\Internal\Service\Import\Source\Landing\AddressIndex;
use Bitrix\Note\Internal\Service\Import\Source\Landing\BindingLinks;
use Bitrix\Note\Internal\Service\Import\Source\Landing\DiskFiles;
use Bitrix\Note\Internal\Service\Import\Source\Landing\DocumentTree;
use Bitrix\Note\Internal\Service\Import\Source\Landing\ExternalImageDownloader;
use Bitrix\Note\Internal\Service\Import\Source\Landing\LandingId;
use Bitrix\Note\Internal\Service\Import\Source\Landing\MenuLayout;
use Bitrix\Note\Internal\Service\Import\Source\Landing\SiteCatalog;
use Bitrix\Note\Internal\Service\Import\Transformer\Landing\BlockConverter;
use Bitrix\Note\Internal\Service\Import\Transformer\Landing\MenuConverter;
use Bitrix\Note\Internal\Service\Import\Transformer\LandingMdTransformer;
use Bitrix\Note\Internal\Service\Import\Transformer\LandingMentionTransformer;

/**
 * Reads Knowledge Base 1.0 (landing module, TYPE='KNOWLEDGE') from the same portal.
 *
 * external_id and anchor formats live in {@see LandingId} (TPL-01): the key of a page
 * carries its folder because a landing page CODE is unique only inside one, while the
 * anchor carries the id of the source element - the base its site id, a page its b_landing
 * row id, a section its folder id, each in a prefix of its own. In-content links are brought
 * to those same ids here ({@see AddressIndex::resolvePublicAddressLinks}), because that needs landing's own
 * rows.
 *
 * The home page of the base becomes no document: it is absent from the tree, while
 * getDocumentsPage() marks it `isCollectionDescription`, on which
 * {@see \Bitrix\Note\Internal\Service\Import\Step\FillContentStep} writes its content into the
 * knowledge base description.
 *
 * The index page of a section becomes no document of its own either: landing shows it at the
 * address of the folder, so its content is the BODY of the section document ([P3.T19]). The
 * section keeps its own key and anchor - it stays a section - while everything that pointed at
 * the page (its old address, an in-content link, a menu item and the position it gives) is
 * brought to the section instead. {@see SiteCatalog::sectionBodyPageId} is the single statement of the rule.
 *
 * A base with a main menu ({@see MenuLayout::forSite}) is shaped by that menu alone: its items place the
 * articles, an item without a page becomes a section of its own, folders give no sections, and the
 * index page of a folder is an ordinary article. So is a folder of landing's old model, a row of
 * b_landing with blocks of its own ({@see SiteCatalog::menuModePages}).
 *
 * attachment URL syntax produced by the renderer:
 *   landing-file://<b_file.ID>
 * FileReader::filesForBlock selects b_landing_file.FILE_ID, which is the core
 * b_file row id - that is the value embedded in the URL and consumed downstream
 * by CFile::CopyFile via ImportFileService::copyFromLanding.
 */
final class LandingSource implements SourceInterface
{
	public const ATTACHMENT_SCHEME = 'landing-file://';
	// Placeholder for external `<img src="http...">` images that are not stored as portal files.
	// The URL is base64url-encoded after the scheme so the download step can fetch it while the
	// `?w=..&a=..` positioning suffix stays separable. See {@see externalAttachmentUrl()}.
	public const EXTERNAL_ATTACHMENT_SCHEME = 'landing-ext://';
	public const FOLDER_EXTERNAL_ID_PREFIX = LandingId::FOLDER_EXTERNAL_ID_PREFIX;

	private SiteReader $siteReader;
	private PageReader $pageReader;
	private BlockReader $blockReader;
	private FileReader $fileReader;
	private MenuReader $menuReader;
	private RightsReader $rightsReader;
	private LandingBlockMarkdownRenderer $blockRenderer;
	private MenuConverter $menuConverter;
	private SiteCatalog $siteCatalog;
	private DocumentTree $documentTree;
	private ExternalImageDownloader $externalImageDownloader;
	private DiskFiles $diskFiles;
	private AddressIndex $addressIndex;
	private MenuLayout $menuLayout;
	private BindingLinks $bindingLinks;

	/**
	 * @param string|null $collectionId the base being converted, as the state of the conversion names it
	 *   - the boundary a file has to be inside of to be copied over ({@see downloadAttachment}). Every
	 *   other read is asked about a base by name, so only the attachment step needs it, and it is last
	 *   in the list to keep the readers where the callers of this class already pass them.
	 */
	public function __construct(
		private readonly int $userId,
		?SiteReader $siteReader = null,
		?PageReader $pageReader = null,
		?BlockReader $blockReader = null,
		?FileReader $fileReader = null,
		?LandingBlockMarkdownRenderer $blockRenderer = null,
		?MenuReader $menuReader = null,
		?MenuConverter $menuConverter = null,
		?RightsReader $rightsReader = null,
		private readonly ?string $collectionId = null,
	)
	{
		$this->siteReader = $siteReader ?? new SiteReader();
		$this->pageReader = $pageReader ?? new PageReader();
		$this->blockReader = $blockReader ?? new BlockReader();
		$this->fileReader = $fileReader ?? new FileReader();
		$this->blockRenderer = $blockRenderer ?? new BlockConverter($this->fileReader);
		$this->menuReader = $menuReader ?? new MenuReader();
		$this->menuConverter = $menuConverter ?? new MenuConverter($this->pageReader);
		$this->rightsReader = $rightsReader ?? new RightsReader();
		$this->siteCatalog = new SiteCatalog($this->siteReader, $this->pageReader);
		$this->documentTree = new DocumentTree(
			$this->siteCatalog,
			$this->untitledRowTitle(...),
			$this->menuSectionTitle(...),
		);
		$this->externalImageDownloader = new ExternalImageDownloader();
		$this->diskFiles = new DiskFiles(
			$this->userId,
			$this->collectionId,
			$this->blockReader,
			$this->pageReader,
			$this->siteCatalog,
		);
		$this->addressIndex = new AddressIndex(
			$this->siteReader,
			$this->siteCatalog,
			$this->documentTree,
			fn(int $siteId): ?array => $this->menuLayout->forSite($siteId),
		);
		$this->menuLayout = new MenuLayout(
			$this->siteReader,
			$this->pageReader,
			$this->menuReader,
			$this->siteCatalog,
			$this->addressIndex,
		);
		$this->bindingLinks = new BindingLinks(
			$this->pageReader,
			$this->siteCatalog,
			$this->menuLayout,
			$this->diskFiles,
		);
	}

	public function checkConnection(): SourceResult
	{
		if (!Loader::includeModule('landing'))
		{
			return new SourceResult(
				false,
				error: Loc::getMessage('NOTE_IMPORT_LANDING_ERROR_MODULE_UNAVAILABLE'),
			);
		}

		$sites = $this->siteReader->listKnowledgeBaseSitesForUser($this->userId);
		if (empty($sites))
		{
			return new SourceResult(
				false,
				error: Loc::getMessage('NOTE_IMPORT_LANDING_ERROR_NO_ACCESSIBLE_SITES'),
			);
		}

		return new SourceResult(true, [
			'instanceName' => $this->resolvePortalName(),
		]);
	}

	public function getCollections(): SourceResult
	{
		$sites = $this->siteReader->listKnowledgeBaseSitesForUser($this->userId);

		$collections = [];
		foreach ($sites as $site)
		{
			// The key of a base is its normalised site CODE, the anchor is its site id (TPL-01):
			// the key has to stay stable for a repeat conversion, the anchor has to name one row.
			$externalId = $this->siteExternalId($site);
			$collections[] = [
				'id' => $externalId,
				'urlId' => LandingId::collectionAnchor((int)$site['ID']),
				'name' => $site['TITLE'] !== '' ? $site['TITLE'] : ('Site #' . $site['ID']),
				'externalId' => $externalId,
				'pageCount' => $site['pageCount'] ?? 0,
			];
		}

		return new SourceResult(true, ['collections' => $collections]);
	}

	public function getDocumentTree(string $collectionId): SourceResult
	{
		$siteId = $this->siteCatalog->resolveSiteIdByExternalId($collectionId);
		if ($siteId === null)
		{
			return new SourceResult(false, error: Loc::getMessage('NOTE_IMPORT_LANDING_ERROR_SITE_NOT_FOUND'));
		}

		$site = $this->siteReader->getSiteById($siteId);
		if ($site === null)
		{
			return new SourceResult(false, error: Loc::getMessage('NOTE_IMPORT_LANDING_ERROR_SITE_NOT_FOUND'));
		}

		$siteCode = $this->siteCatalog->siteCode($site);
		$folders = $this->siteCatalog->foldersForSite($siteId);
		// The home page (LANDING_ID_INDEX) is left out of the listing: it becomes no document of
		// its own, its content is written into the knowledge base description instead (see
		// getDocumentsPage()). The listing hands it out like any other page, so DocumentTree::buildTree()
		// drops it by id.
		$pages = $this->siteCatalog->pagesForSite($siteId);

		$menuLayout = $this->menuLayout->forSite($siteId);
		if ($menuLayout !== null)
		{
			return new SourceResult(true, [
				'documents' => $this->documentTree->buildMenuTree(
					$siteCode,
					$this->siteCatalog->folderCodesById($folders),
					$this->siteCatalog->menuModePages($siteId),
					$menuLayout,
					$this->siteCatalog->indexPageId($site),
					$this->siteCatalog->foldersKeyedAfterTheMove($siteId),
				),
			]);
		}

		// Read once per step: the menu supplies the author's order for every tree level.
		$menu = $this->menuReader->getMenuForSite($siteId);

		$tree = $this->documentTree->buildTree(
			$siteCode,
			$folders,
			$pages,
			$menu,
			$this->siteCatalog->indexPageId($site),
		);

		return new SourceResult(true, ['documents' => $tree]);
	}

	public function getDocumentsPage(string $collectionId, int $offset, int $limit): SourceResult
	{
		$siteId = $this->siteCatalog->resolveSiteIdByExternalId($collectionId);
		if ($siteId === null)
		{
			return new SourceResult(false, error: Loc::getMessage('NOTE_IMPORT_LANDING_ERROR_SITE_NOT_FOUND'));
		}

		$site = $this->siteReader->getSiteById($siteId);
		if ($site === null)
		{
			return new SourceResult(false, error: Loc::getMessage('NOTE_IMPORT_LANDING_ERROR_SITE_NOT_FOUND'));
		}

		$siteCode = $this->siteCatalog->siteCode($site);
		$indexPageId = $this->siteCatalog->indexPageId($site);
		// The window this batch is answered with: the one the caller asked for, narrowed to what the
		// reader of pages hands out at once. It is named in the answer rather than left for the caller
		// to assume, because the step tells the end of a base by a batch shorter than its window - given
		// its own number instead, a caller whose window is wider than the ceiling would read the very
		// first batch as the end of the base and leave the rest of it unconverted.
		$windowLimit = min($limit, PageReader::MAX_PAGE_LIMIT);

		// Section documents come first (offset 0), then pages ordered by ID asc.
		// The home page (LANDING_ID_INDEX) is part of the page listing, so its content - and the in-body
		// cross-page links it carries - gets imported too, while the index page of a section is left
		// out of it: it is the body of that section.
		// With a main menu the sections are those of the menu, and the index page of a folder is a page
		// like any other - the batches hold exactly the documents of the tree ({@see getDocumentTree}).
		// The folders of the old model, pages of their own then, follow the sections: the listing of
		// pages leaves them out.
		$folders = $this->siteCatalog->foldersForSite($siteId);
		$folderCodes = $this->siteCatalog->folderCodesById($folders);
		$menuLayout = $this->menuLayout->forSite($siteId);
		$sections = $menuLayout !== null ? $menuLayout['sections'] : $folders;
		$folderPageIds = $menuLayout !== null
			? array_map(static fn(array $page): int => $page['ID'], $this->siteCatalog->folderPages($folders))
			: []
		;
		$sectionBodyPageIds = $menuLayout !== null
			? []
			: array_keys($this->siteCatalog->sectionIdsByIndexPage($folders, $indexPageId))
		;
		$sectionCount = count($sections);
		$headCount = $sectionCount + count($folderPageIds);

		$documents = [];
		$pageOffset = $offset;
		// How far the window reached down the list of the base, which is not the number of documents
		// it produced: a page whose row cannot be read produces none and still occupies the window
		// ({@see pageDocuments}). The step pages by this number and stops on it, so counting documents
		// instead would rewind the window onto pages already converted and call the base finished
		// early - the rest of it would never be read.
		$consumed = 0;
		// What is left of the window after the sections of this batch.
		$remaining = $windowLimit;

		if ($pageOffset < $headCount)
		{
			$sectionSlice = array_slice($sections, $pageOffset, $remaining);
			$folderPageSlice = array_slice(
				$folderPageIds,
				max(0, $pageOffset - $sectionCount),
				$remaining - count($sectionSlice),
			);
			array_push(
				$documents,
				...($menuLayout !== null
					? $this->menuSectionDocuments($sectionSlice)
					: $this->folderDocuments($siteId, $siteCode, $sectionSlice, $indexPageId)
				),
			);
			if ($folderPageSlice !== [])
			{
				array_push(
					$documents,
					...$this->pageDocuments(
						$siteId,
						$siteCode,
						$folderPageSlice,
						$folderCodes,
						[],
						$indexPageId,
						$this->siteCatalog->foldersKeyedAfterTheMove($siteId),
					),
				);
			}
			$consumed = count($sectionSlice) + count($folderPageSlice);
			$pageOffset = 0;
			$remaining -= $consumed;
		}
		else
		{
			$pageOffset -= $headCount;
		}

		if ($remaining > 0)
		{
			$pageIds = $this->pageReader->listPageIdsForSite(
				$siteId,
				$pageOffset,
				$remaining,
				$sectionBodyPageIds,
			);
			$consumed += count($pageIds);
			// Only the home page needs the menu - it becomes the table of contents of the base
			// description - so it is read for the batch that carries it and for no other.
			$menu = ($indexPageId !== null && in_array($indexPageId, $pageIds, true))
				? $this->menuReader->getMenuForSite($siteId)
				: []
			;

			array_push(
				$documents,
				...$this->pageDocuments($siteId, $siteCode, $pageIds, $folderCodes, $menu, $indexPageId),
			);
		}

		// The batch carries no count of the base: the step pages by `consumed` and tells the end of a
		// base by a batch shorter than `windowLimit`, so counting the base would cost a query on
		// every step for a number nobody reads.
		return new SourceResult(true, [
			'documents' => $documents,
			'consumed' => $consumed,
			'windowLimit' => $windowLimit,
		]);
	}

	public function downloadAttachment(string $attachmentId): SourceResult
	{
		// External images carry the `landing-ext://<base64url>` scheme, files of Disk the
		// `landing-disk://<object>/<block>` one; everything else is a numeric `landing-file://` core
		// file id resolved locally (no HTTP).
		if (str_starts_with($attachmentId, self::EXTERNAL_ATTACHMENT_SCHEME))
		{
			return $this->externalImageDownloader->downloadExternalImage(
				substr($attachmentId, strlen(self::EXTERNAL_ATTACHMENT_SCHEME)),
			);
		}

		if (str_starts_with($attachmentId, LandingMdTransformer::DISK_ATTACHMENT_SCHEME))
		{
			return $this->diskFiles->downloadDiskFile(
				substr($attachmentId, strlen(LandingMdTransformer::DISK_ATTACHMENT_SCHEME)),
			);
		}

		// ImageConverter / VideoConverter emit `landing-file://<b_file.ID>`: the URL
		// already carries the core file id (FileReader::filesForBlock returns FILE_ID,
		// not b_landing_file.ID). Skip the b_landing_file lookup and validate that the
		// core file row still exists - CFile::CopyFile downstream needs exactly this id.
		$fileId = (int)$attachmentId;
		if ($fileId <= 0)
		{
			return new SourceResult(false, error: 'Invalid landing file id');
		}

		$file = \CFile::GetFileArray($fileId);
		if (!is_array($file) || (int)($file['ID'] ?? 0) <= 0)
		{
			return new SourceResult(false, error: 'Landing file not found');
		}

		if (!$this->fileBelongsToConvertedBase($fileId))
		{
			return new SourceResult(false, error: 'Landing file does not belong to the converted base');
		}

		return new SourceResult(true, [
			'fileId' => $fileId,
			'inLanding' => true,
		]);
	}

	/**
	 * Whether the file is a file of the base being converted - the boundary of the whole attachment
	 * step, and the reason a number in a marker is not enough to copy a file by.
	 *
	 * `b_file` holds the files of the whole portal: avatars, documents of Disk, files of another base.
	 * The number in the marker used to be checked for one thing only - that such a row is still there -
	 * so a page authored with `landing-file://<any id>` had a file of the portal copied into a document
	 * of note, where the base it named nothing about. The markers a conversion writes itself are
	 * neutralised in the authored text ({@see neutralizeAuthoredMarkers}), and this is the answer that
	 * does not depend on where a marker came from.
	 *
	 * A file of the base is a file attached to a block of one of its pages, to a page of it, or to the
	 * base itself - the three kinds of link landing keeps in b_landing_file, all three inside the same
	 * base. The state of the block or the page is not asked about: a file of a block long deleted is
	 * still a file of this base and nothing of anybody else's.
	 *
	 * Without the base in hand - a caller that named no base - nothing is copied: the question cannot be
	 * answered, and an unanswered question about a boundary is not an answer of yes.
	 */
	private function fileBelongsToConvertedBase(int $fileId): bool
	{
		$siteId = $this->collectionId !== null
			? $this->siteCatalog->resolveSiteIdByExternalId($this->collectionId)
			: null
		;
		if ($siteId === null)
		{
			ImportLogger::logError(
				"landing import: file {$fileId} is not copied - the conversion named no base to check it "
				. 'against'
			);

			return false;
		}

		$links = $this->fileReader->entityLinksForFile($fileId);
		if (in_array($siteId, $links['S'], true))
		{
			return true;
		}

		$pageIds = $links['L'];
		if ($links['B'] !== [])
		{
			array_push($pageIds, ...$this->blockReader->pageIdsForBlocks($links['B']));
		}

		if ($pageIds === [])
		{
			return false;
		}

		foreach ($this->pageReader->getByIds($pageIds) as $page)
		{
			if ($page['SITE_ID'] === $siteId)
			{
				return true;
			}
		}

		return false;
	}

	/**
	 * Wraps an external image URL in the `landing-ext://<base64url>` placeholder so the
	 * download step fetches it (and the URL survives the `?w=&a=` positioning suffix intact).
	 * Returns null for anything that is not an http(s) URL (data:, relative, protocol-relative),
	 * which the caller then leaves untouched.
	 */
	public static function externalAttachmentUrl(string $src): ?string
	{
		if (preg_match('~^https?://~i', $src) !== 1)
		{
			return null;
		}

		return self::EXTERNAL_ATTACHMENT_SCHEME . rtrim(strtr(base64_encode($src), '+/', '-_'), '=');
	}

	/**
	 * Reverse of {@see externalAttachmentUrl()}: the address the placeholder was built from, or null
	 * when the token does not carry one. Public because the last step of the attachment chain unwraps
	 * every placeholder it could not download back into a working address - see
	 * LandingMdTransformer::unwrapUnresolvedAttachments().
	 */
	public static function decodeExternalAttachmentUrl(string $token): ?string
	{
		$decoded = base64_decode(strtr($token, '-_', '+/'), true);
		if ($decoded === false || preg_match('~^https?://~i', $decoded) !== 1)
		{
			return null;
		}

		return $decoded;
	}

	public function getCollectionAccess(string $collectionId): SourceResult
	{
		$siteId = $this->siteCatalog->resolveSiteIdByExternalId($collectionId);
		if ($siteId === null)
		{
			return new SourceResult(false, error: Loc::getMessage('NOTE_IMPORT_LANDING_ERROR_SITE_NOT_FOUND'));
		}

		$accessByCode = $this->rightsReader->getSiteAccessTypes($siteId);
		$access = $accessByCode === []
			? ['permissions' => [], 'policyLevel' => null]
			: $this->collectionAccessFromRights($accessByCode)
		;

		// [P6.T5] A base whose rights carry no level of a collection - because its site has no rights
		// of its own, or holds none that name one (DTO-01, last row) - says so in a word of its own.
		// The empty list alone is the same shape a site that was never read would produce, and the
		// consumer would then have to guess which of the two it is holding.
		if ($access['permissions'] === [] && $access['policyLevel'] === null)
		{
			$access['nothingToTransfer'] = true;
		}

		return new SourceResult(true, $access);
	}

	/**
	 * The access map of a base out of the landing rights of its site: a level per named subject and
	 * one policy level for the global subjects, which carry no row of the list of their own. Which
	 * right means which level is {@see AccessLevelMapper} alone (DTO-01) - this only sorts the
	 * answers into the two fields of the map.
	 *
	 * @param array<string, string[]> $accessByCode access code => landing rights, {@see RightsReader}
	 * @return array{permissions: array<int, array{subjectCode:string, level:string}>, policyLevel: ?string}
	 */
	private function collectionAccessFromRights(array $accessByCode): array
	{
		$permissions = [];
		$policyLevel = null;

		foreach ($accessByCode as $subjectCode => $rights)
		{
			$level = AccessLevelMapper::levelFor($subjectCode, $rights);
			if ($level === null)
			{
				continue;
			}

			if (AccessLevelMapper::isGlobalSubject($subjectCode))
			{
				$policyLevel = AccessLevelMapper::maxLevel($policyLevel, $level);

				continue;
			}

			$permissions[$subjectCode] = AccessLevelMapper::maxLevel($permissions[$subjectCode] ?? null, $level);
		}

		ksort($permissions);

		return [
			'permissions' => array_map(
				static fn(string $subjectCode, string $level): array => [
					'subjectCode' => $subjectCode,
					'level' => $level,
				],
				array_keys($permissions),
				$permissions,
			),
			'policyLevel' => $policyLevel,
		];
	}

	private function siteExternalId(array $site): string
	{
		return $this->siteCatalog->siteCode($site);
	}

	/**
	 * Title for a row the author left unnamed. A title is written into the document once, at
	 * import time, and nothing rewrites it afterwards - so where the phrase is not translated
	 * yet, the last resort is the row's own code ({@see SiteCatalog::rowCode}, the slug of its public
	 * address), not a literal of ours in a language the reader may not speak.
	 */
	private function untitledRowTitle(array $row, string $messageCode): string
	{
		$title = (string)Loc::getMessage($messageCode);

		return $title !== '' ? $title : $this->siteCatalog->rowCode($row);
	}

	/**
	 * A section of the menu is titled with the text of its item; an item without text is named the way
	 * an unnamed folder is.
	 */
	private function menuSectionTitle(string $text): string
	{
		return $text !== '' ? $text : (string)Loc::getMessage('NOTE_IMPORT_LANDING_UNTITLED_FOLDER');
	}

	/**
	 * Content documents of the sections of the main menu: nothing of landing holds content for them, so
	 * the text is empty, and no address leads to them, so there is no anchor.
	 *
	 * @param list<array{id:string, title:string}> $sections
	 * @return list<array{id:string, title:string, text:string}>
	 */
	private function menuSectionDocuments(array $sections): array
	{
		return array_map(
			fn(array $section): array => [
				'id' => $section['id'],
				'title' => $this->menuSectionTitle($section['title']),
				'text' => '',
			],
			$sections,
		);
	}

	/**
	 * Content documents of one section batch. A section whose folder has an index page in landing
	 * carries the content of that page as its body: that is the page landing shows at the address of
	 * the folder, and it becomes no document of its own ([P3.T19]). A section without one keeps the
	 * placeholder text - nothing in landing holds content for it.
	 *
	 * @param array<int, array{ID:int, CODE:?string, TITLE:string, INDEX_ID:?int}> $folders
	 * @param int|null $indexPageId home page of the base, {@see SiteCatalog::indexPageId}
	 * @return array<int, array{id:string, urlId:string, title:string, text:string}>
	 */
	private function folderDocuments(int $siteId, string $siteCode, array $folders, ?int $indexPageId): array
	{
		$bodyPageIds = [];
		foreach ($folders as $folder)
		{
			$bodyPageIds[(int)$folder['ID']] = $this->siteCatalog->sectionBodyPageId($folder, $indexPageId);
		}

		$blocksByPage = $this->readBlocksByPage(array_values(array_filter($bodyPageIds)));

		$documents = [];
		foreach ($folders as $folder)
		{
			$bodyPageId = $bodyPageIds[(int)$folder['ID']];
			$documents[] = [
				'id' => $this->siteCatalog->folderExternalId($siteCode, $folder),
				'urlId' => LandingId::sectionAnchor((int)$folder['ID']),
				'title' => $folder['TITLE'] !== ''
					? $folder['TITLE']
					: $this->untitledRowTitle($folder, 'NOTE_IMPORT_LANDING_UNTITLED_FOLDER'),
				'text' => $bodyPageId !== null
					? $this->addressIndex->resolvePublicAddressLinks(
						$this->renderPageBody($blocksByPage[$bodyPageId] ?? [], $siteId, $siteCode, $indexPageId),
						$siteId,
						$siteCode,
						$indexPageId,
					)
					: $this->renderFolderText(),
			];
		}

		return $documents;
	}

	/**
	 * Content documents of one page batch. The home page ($indexPageId) is marked as the
	 * description of the base and carries the menu table of contents on top of its content; every
	 * other page becomes an ordinary document.
	 *
	 * A page whose row is gone by the time it is read - deleted between the listing and this pass -
	 * yields no document: there is nothing left to give it a title, a code or a place. It is said out
	 * loud rather than dropped in silence, and the caller counts it as read all the same, or the
	 * conversion would take the short batch for the end of the base ({@see getDocumentsPage}).
	 *
	 * @param int[] $pageIds
	 * @param array<int, string> $folderCodes folder id => folder code, {@see SiteCatalog::folderCodesById}
	 * @param array<int, array{title:string, pageId:int, href:string, depth:int}> $menu
	 * @param array<int, true> $foldersKeyedAfterTheMove {@see SiteCatalog::foldersKeyedAfterTheMove}
	 * @return array<int, array{id:string, urlId:string, title:string, text:string}>
	 */
	private function pageDocuments(
		int $siteId,
		string $siteCode,
		array $pageIds,
		array $folderCodes,
		array $menu,
		?int $indexPageId,
		array $foldersKeyedAfterTheMove = [],
	): array
	{
		$blocksByPage = $this->readBlocksByPage($pageIds);
		$pages = $this->pageReader->getByIds($pageIds);

		$documents = [];
		foreach ($pageIds as $pageId)
		{
			$page = $pages[$pageId] ?? null;
			if ($page === null)
			{
				ImportLogger::logError(
					"landing import: page {$pageId} of site {$siteId} is listed but its row cannot be "
					. 'read - it is converted into nothing'
				);

				continue;
			}

			$body = $this->renderPageBody($blocksByPage[$pageId] ?? [], $siteId, $siteCode, $indexPageId);
			$document = [
				'id' => $this->siteCatalog->pageExternalId($siteCode, $page, $folderCodes, $foldersKeyedAfterTheMove),
				'urlId' => LandingId::pageAnchor($pageId),
				'title' => $page['TITLE'] !== ''
					? $page['TITLE']
					: $this->untitledRowTitle($page, 'NOTE_IMPORT_LANDING_UNTITLED_PAGE'),
				'text' => $body,
			];

			if ($pageId === $indexPageId)
			{
				// The home page carries the description of the whole base rather than a document of
				// its own: the content step writes it into the collection's main document and maps
				// the page onto it, so the address it used to live at keeps working.
				$document['isCollectionDescription'] = true;
				$document['text'] = $this->prependMenu($body, $menu, $siteCode);
			}

			// Last pass over the finished text: the table of contents and any address an author
			// typed by hand are still public landing addresses at this point.
			$document['text'] = $this->addressIndex->resolvePublicAddressLinks(
				$document['text'],
				$siteId,
				$siteCode,
				$indexPageId,
			);

			$documents[] = $document;
		}

		return $documents;
	}

	/**
	 * Markdown of the blocks of one landing page with its in-body binding links resolved - the two
	 * passes every body goes through, whether the page becomes a document of its own or the body of
	 * a section ({@see folderDocuments}). The public-address pass is left to the caller: the
	 * description of the base gets its table of contents in between.
	 *
	 * @param array $blocks rows from BlockReader::listForPages of one page
	 * @param int|null $homePageId home page of the base, {@see SiteCatalog::indexPageId}
	 */
	private function renderPageBody(array $blocks, int $siteId, string $siteCode, ?int $homePageId): string
	{
		$rendered = LandingMentionTransformer::neutralizeLinkMarkers(
			$this->blockRenderer->renderPage(self::neutralizeAuthoredMarkers($blocks)),
		);

		return $this->bindingLinks->resolveBodyInternalLinks($rendered, $siteId, $siteCode, $homePageId, $blocks);
	}

	/**
	 * The blocks of a page with every marker they were authored with rendered inert, before a converter
	 * reads a single one of them: what a marker names - an element of the base, a file of the portal -
	 * may be named by the conversion and not by the page it converts.
	 *
	 * Every string of the row goes through it, not the content alone. A block keeps authored values in
	 * fields of its own as well (the address of a video in SOURCE_PARAMS is one), converters read those
	 * fields straight into the markdown they emit, and a marker is a marker wherever it was written.
	 * Nothing of landing is lost to the pass: none of the schemes is landing's, they are all note's own.
	 *
	 * @param array $blocks rows from BlockReader::listForPages
	 */
	private static function neutralizeAuthoredMarkers(array $blocks): array
	{
		foreach ($blocks as &$block)
		{
			$block = self::neutralizeAuthoredValue($block);
		}
		unset($block);

		return $blocks;
	}

	private static function neutralizeAuthoredValue(mixed $value): mixed
	{
		if (is_string($value))
		{
			return LandingMentionTransformer::neutralizeSourceMarkers($value);
		}

		if (is_array($value))
		{
			return array_map(static fn(mixed $item): mixed => self::neutralizeAuthoredValue($item), $value);
		}

		return $value;
	}

	/**
	 * Blocks of a batch of pages, grouped by page, with the file links of every block of the batch
	 * read in one go. A converter asks about the files of the one block it converts
	 * ({@see FileReader::filesForBlock}), so a batch of a hundred pages means about a thousand reads
	 * of b_landing_file unless they are answered ahead of the conversion.
	 *
	 * @param int[] $pageIds
	 * @return array<int, array> pageId -> blocks
	 */
	private function readBlocksByPage(array $pageIds): array
	{
		$blocks = $this->blockReader->listForPages($pageIds);
		$this->fileReader->preloadForBlocks(array_column($blocks, 'ID'));

		return $this->groupBlocksByPage($blocks);
	}

	/**
	 * @param array $blocks rows from BlockReader::listForPages (already ordered)
	 * @return array<int, array> pageId -> blocks
	 */
	private function groupBlocksByPage(array $blocks): array
	{
		$grouped = [];
		foreach ($blocks as $block)
		{
			$grouped[$block['LID']][] = $block;
		}

		return $grouped;
	}

	/**
	 * Body of a section document whose folder has no index page. Unlike a title, it may stay
	 * empty: a section with no body of its own reads fine as a bare heading of its children.
	 */
	private function renderFolderText(): string
	{
		return (string)Loc::getMessage('NOTE_IMPORT_LANDING_FOLDER_PLACEHOLDER');
	}

	/**
	 * Puts the site menu, rendered as a markdown table of contents, in front of the home page
	 * content - that is, at the top of the knowledge base description. The menu is the author's
	 * navigation of the base, so the home page is where a reader looks for it; the first document
	 * of the base, where the table of contents used to end up, is an arbitrary section or page.
	 *
	 * Its links stay public landing addresses and are rewritten by the same link pass as the rest
	 * of the content on the fill step.
	 *
	 * @param array<int, array{title:string, pageId:int, href:string, depth:int}> $menu
	 */
	private function prependMenu(string $markdown, array $menu, string $siteCode): string
	{
		// Titles and addresses of the items are authored, and the menu carries no marker of its own at
		// this point - its links are still public landing addresses - so all the schemes are neutralised.
		$menuMd = LandingMentionTransformer::neutralizeSourceMarkers(
			$this->menuConverter->convert($menu, $siteCode),
		);

		return $menuMd !== '' ? $menuMd . "\n\n" . $markdown : $markdown;
	}

	private function resolvePortalName(): string
	{
		$name = (string)\COption::GetOptionString('main', 'site_name', '');

		return $name !== '' ? $name : 'Bitrix24';
	}
}
