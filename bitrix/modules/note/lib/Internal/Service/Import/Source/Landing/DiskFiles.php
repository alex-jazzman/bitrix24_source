<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Import\Source\Landing;

use Bitrix\Main\Loader;
use Bitrix\Note\Internal\Integration\Landing\BlockReader;
use Bitrix\Note\Internal\Integration\Landing\PageReader;
use Bitrix\Note\Internal\Service\Import\ImportLogger;
use Bitrix\Note\Internal\Service\Import\Source\SourceResult;
use Bitrix\Note\Internal\Service\Import\Transformer\LandingMdTransformer;

/**
 * Files of Disk a landing page links to: the links of a page turned into `landing-disk://` markers of
 * attachments, and the marker answered on the attachment step with the file to copy, or refused.
 */
final class DiskFiles
{
	// [label](#diskFile<id>) or [label](file:#diskFile<id>), the forms landing itself matches
	// (\Bitrix\Landing\Connector\Disk::FILE_MASK_HREF), with the colour token right around it if any.
	// The label may run over single line breaks: a button writes its text that way.
	// {@see resolveDiskFileLinks}
	private const DISK_LINK_PATTERN = '~(?<!!)(?P<open>\{color:[^{}\n]*\})?'
		. '\[(?P<label>(?:[^\[\]\n]|\n(?![ \t]*\n))+)\]\((?:file:)?#diskFile(?P<oid>\d+)\)'
		. '(?(open)\{/color\})~i';
	private const DISK_HREF_IN_DATA_PATTERN = '~#diskFile(?P<oid>\d+)(?!\d)~i';

	/** @var array<int, array{ID:int, LID:int, CONTENT:string}|null> block id => draft block, {@see diskFileBlock} */
	private array $diskFileBlocks = [];
	/** @var array<int, array{SITE_ID:int}|null> page id => page, {@see diskFilePage} */
	private array $diskFilePages = [];

	/**
	 * @param string|null $collectionId the base being converted, as the state of the conversion names it -
	 *   the boundary a file has to be inside of to be copied over
	 *   ({@see \Bitrix\Note\Internal\Service\Import\Source\LandingSource::__construct})
	 */
	public function __construct(
		private readonly int $userId,
		private readonly ?string $collectionId,
		private readonly BlockReader $blockReader,
		private readonly PageReader $pageReader,
		private readonly SiteCatalog $siteCatalog,
	)
	{
	}

	/**
	 * A file of Disk a link of a block names, `<object>/<block>` of a `landing-disk://` marker
	 * ({@see resolveDiskFileLinks}), handed over to be copied into the article - or refused, and then
	 * the marker stays the download of landing.
	 *
	 * The marker is checked the way landing checks the download it stands for: the block is a block a
	 * reader of the base sees, on a page of the base being converted, and its CONTENT links to the object.
	 * The content alone, as landing serves a file by no other field: the content is where landing drops
	 * every link its author may not read on saving, while the other fields of a block are kept as written.
	 * So nothing but a file a page of this base shows is copied, whoever wrote the marker. The object
	 * has to be a file the INITIATOR may read on Disk - asked for by id, as the steps run in a background
	 * job: a copy in the article would hand the file to every reader of the base.
	 */
	public function downloadDiskFile(string $objectAndBlock): SourceResult
	{
		if (preg_match('~^(?P<object>\d+)/(?P<block>\d+)$~D', $objectAndBlock, $m) !== 1)
		{
			return new SourceResult(false, error: 'Invalid landing disk file marker');
		}

		$objectId = (int)$m['object'];
		$blockId = (int)$m['block'];
		if (!Loader::includeModule('disk'))
		{
			return new SourceResult(false, error: 'Module disk is not installed');
		}

		$siteId = $this->collectionId !== null
			? $this->siteCatalog->resolveSiteIdByExternalId($this->collectionId)
			: null
		;
		if ($siteId === null)
		{
			ImportLogger::logError(
				"landing import: file of Disk {$objectId} is not copied - the conversion named no base to check "
				. 'it against'
			);

			return new SourceResult(false, error: 'Landing disk file does not belong to the converted base');
		}

		$block = $this->diskFileBlock($blockId);
		if ($block === null)
		{
			return new SourceResult(false, error: 'Landing block of the disk file not found');
		}

		$page = $this->diskFilePage($block['LID']);
		if ($page === null || $page['SITE_ID'] !== $siteId)
		{
			return new SourceResult(false, error: 'Landing disk file does not belong to the converted base');
		}

		if (!in_array($objectId, self::diskObjectIdsIn($block['CONTENT']), true))
		{
			return new SourceResult(false, error: 'Landing block does not link to the disk file');
		}

		$file = $this->loadDiskFiles([$objectId])[$objectId] ?? null;
		if ($file === null)
		{
			return new SourceResult(false, error: 'Disk file not found');
		}

		try
		{
			$securityContext = $file->getStorage()?->getSecurityContext($this->userId);
			if ($securityContext === null || !$file->canRead($securityContext))
			{
				return new SourceResult(false, error: 'The initiator may not read the disk file');
			}

			$fileId = (int)$file->getFileId();
			$fileName = (string)$file->getName();
		}
		catch (\Throwable $e)
		{
			ImportLogger::logError("landing import: file of Disk {$objectId} cannot be read: " . $e->getMessage());

			return new SourceResult(false, error: 'Disk file cannot be read');
		}

		if ($fileId <= 0)
		{
			return new SourceResult(false, error: 'Disk file not found');
		}

		return new SourceResult(true, [
			'fileId' => $fileId,
			'inLanding' => true,
			'fileName' => $fileName,
		]);
	}

	/**
	 * The block a file of Disk is copied out of, read once per source: a block with several files is
	 * asked about for each of them, and so is its page ({@see diskFilePage}).
	 *
	 * @return array{ID:int, LID:int, CONTENT:string}|null
	 */
	private function diskFileBlock(int $blockId): ?array
	{
		if (!array_key_exists($blockId, $this->diskFileBlocks))
		{
			$this->diskFileBlocks[$blockId] = $this->blockReader->getDraftBlock($blockId);
		}

		return $this->diskFileBlocks[$blockId];
	}

	/**
	 * @return array{ID:int, CODE:?string, TITLE:string, FOLDER_ID:?int, SITE_ID:int}|null
	 */
	private function diskFilePage(int $pageId): ?array
	{
		if (!array_key_exists($pageId, $this->diskFilePages))
		{
			$this->diskFilePages[$pageId] = $this->pageReader->getById($pageId);
		}

		return $this->diskFilePages[$pageId];
	}

	/**
	 * Every link of the page to a file of Disk, turned into the marker of an attachment of the article,
	 * `[label](landing-disk://<object>/<block>)`. What becomes of it is up to the attachment step - a copy
	 * when the initiator may read the file, the download of landing otherwise - so no right is asked for
	 * here.
	 *
	 * The block is part of the marker because landing serves such a file only through a block whose
	 * content links to it: the first block of the page, in their order, whose content names the object.
	 * A link no content of the page names - one read out of another field of a block, say - or a portal
	 * without Disk leaves the label of the link only.
	 *
	 * The label of a button is the text of the button, which landing writes over several lines: only a
	 * blank line ends it, and its whitespace is collapsed. A colour token right around the link goes with
	 * it - an attachment has no colour, and a token the attachment is moved out of would reach the reader
	 * as it is.
	 *
	 * @param array $blocks rows from BlockReader::listForPages of the page
	 */
	public function resolveDiskFileLinks(string $markdown, array $blocks): string
	{
		if (!preg_match_all(self::DISK_LINK_PATTERN, $markdown, $matches))
		{
			return $markdown;
		}

		$blockIds = Loader::includeModule('disk')
			? self::diskFileBlockIds($blocks, array_map('intval', $matches['oid']))
			: []
		;

		return preg_replace_callback(
			self::DISK_LINK_PATTERN,
			static function (array $m) use ($blockIds): string {
				$label = trim(preg_replace('~\s+~u', ' ', $m['label']) ?? $m['label']);
				$objectId = (int)$m['oid'];
				if (!isset($blockIds[$objectId]))
				{
					return $label;
				}

				return '[' . $label . '](' . LandingMdTransformer::DISK_ATTACHMENT_SCHEME
					. $objectId . '/' . $blockIds[$objectId] . ')';
			},
			$markdown,
		) ?? $markdown;
	}

	/**
	 * @param array $blocks rows from BlockReader::listForPages of one page, in their order
	 * @param int[] $objectIds
	 * @return array<int, int> object id => id of the first block whose content names it
	 */
	private static function diskFileBlockIds(array $blocks, array $objectIds): array
	{
		$wanted = array_fill_keys($objectIds, true);
		$blockIds = [];
		foreach ($blocks as $block)
		{
			foreach (self::diskObjectIdsIn((string)($block['CONTENT'] ?? '')) as $objectId)
			{
				if (isset($wanted[$objectId]) && !isset($blockIds[$objectId]))
				{
					$blockIds[$objectId] = (int)$block['ID'];
				}
			}
		}

		return $blockIds;
	}

	/**
	 * The objects of Disk the content of a block names by `#diskFile<id>`.
	 *
	 * @return int[]
	 */
	private static function diskObjectIdsIn(string $content): array
	{
		preg_match_all(self::DISK_HREF_IN_DATA_PATTERN, $content, $matches);

		return array_map('intval', $matches['oid'] ?? []);
	}

	/**
	 * The objects of Disk a batch of links names, read in one query and keyed by object id.
	 *
	 * A folder is left out by the TYPE of the row: an object of Disk is a file or a folder, and only a
	 * file has something to download. An id that names no such row is simply absent from the answer,
	 * and the caller copies nothing for it - as for a model it could not load.
	 *
	 * @param int[] $objectIds
	 * @return array<int, \Bitrix\Disk\File>
	 */
	private function loadDiskFiles(array $objectIds): array
	{
		try
		{
			$models = \Bitrix\Disk\File::getModelList([
				'filter' => [
					'@ID' => $objectIds,
					'=TYPE' => \Bitrix\Disk\Internals\ObjectTable::TYPE_FILE,
				],
			]);
		}
		catch (\Throwable $e)
		{
			ImportLogger::logError('landing import: the files of Disk cannot be read: ' . $e->getMessage());

			return [];
		}

		$files = [];
		foreach ($models as $file)
		{
			$files[(int)$file->getId()] = $file;
		}

		return $files;
	}
}
