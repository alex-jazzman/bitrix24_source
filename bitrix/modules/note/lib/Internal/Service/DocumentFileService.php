<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service;

use Bitrix\Main\IO\Path;
use Bitrix\Main\UI\Viewer\ItemAttributes;
use Bitrix\Note\Internal\Access\Service\DocumentAccessService;
use Bitrix\Note\Internal\Exceptions\FileTooLargeException;
use Bitrix\Note\Internal\Exceptions\FileTypeNotAllowedException;
use Bitrix\Note\Internal\Repository\DocumentFileLinkRepository;
use Bitrix\Note\Internal\Repository\DocumentRepository;
use Bitrix\Note\Internal\Service\File\ImagePreviewService;
use Bitrix\Note\Internal\Util\IdNormalizer;

class DocumentFileService
{
	private const NOTE_MODULE_ID = 'note';
	private const NOTE_FILE_SUBDIR_PREFIX = 'note/editor';
	private const SOURCE_CHUNK_SIZE = 500;

	// The names a file is shown by as a frame of the Disk sandbox; note itself only ever serves it as a download.
	public const HTML_EXTENSIONS = ['html', 'htm'];

	// Conservative whitelist for the write API: images we already preview natively
	// + common documents + the HTML files the editor uploads too. Extensions enforced before MIME (CFile picks MIME by
	// extension after SaveFile, so the extension is the source of truth here).
	private const ALLOWED_EXTENSIONS = [
		'png', 'jpg', 'jpeg', 'gif', 'webp', 'svg',
		'pdf', 'txt', 'md', 'csv',
		'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx',
		'mp4', 'webm', 'mov',
		...self::HTML_EXTENSIONS,
	];

	public function assertValidUpload(string $binary, string $fileName): void
	{
		$this->assertValidNoteFileSize(strlen($binary));
		$this->assertValidNoteFileExtension($fileName);
	}

	public function assertValidNoteFileSize(int $bytes): void
	{
		$max = self::getMaxNoteFileSize();
		if ($max > 0 && $bytes > $max)
		{
			throw new FileTooLargeException();
		}
	}

	public static function getMaxNoteFileSize(): int
	{
		// Reuse main.max_file_size (in KB). Falls back to a safe 25 MiB cap so
		// REST never accepts unbounded uploads even when the option is unset.
		$kb = (int)\Bitrix\Main\Config\Option::get('main', 'max_file_size', 0);
		if ($kb > 0)
		{
			return $kb * 1024;
		}

		return 25 * 1024 * 1024;
	}

	public function assertValidNoteFileExtension(string $fileName): void
	{
		$ext = strtolower(Path::getExtension($fileName));
		if ($ext === '' || !in_array($ext, self::ALLOWED_EXTENSIONS, true))
		{
			throw new FileTypeNotAllowedException();
		}
	}

	public function extractFileIds(array $markdown): array
	{
		$ids = [];
		$this->collectFileIds($markdown, $ids);

		return IdNormalizer::normalize($ids);
	}

	public function getValidatedNoteFile(int $fileId): ?array
	{
		if ($fileId <= 0)
		{
			return null;
		}

		$fileData = \CFile::GetFileArray($fileId);
		if (!is_array($fileData))
		{
			return null;
		}

		if (!$this->isNoteFileData($fileData))
		{
			return null;
		}

		return $fileData;
	}

	public function getValidatedNoteFileIds(array $fileIds): array
	{
		$normalizedFileIds = IdNormalizer::normalize($fileIds);
		if (empty($normalizedFileIds))
		{
			return [];
		}

		$validFileIds = [];
		$rows = \CFile::GetList(arFilter: ['@ID' => $normalizedFileIds]);
		while ($row = $rows->Fetch())
		{
			if (!is_array($row))
			{
				continue;
			}

			$fileId = (int)($row['ID'] ?? 0);
			if ($fileId <= 0)
			{
				continue;
			}

			if (!$this->isNoteFileData($row))
			{
				continue;
			}

			$validFileIds[$fileId] = true;
		}

		return array_values(array_filter(
			$normalizedFileIds,
			static fn(int $fileId): bool => isset($validFileIds[$fileId]),
		));
	}

	/**
	 * Batch sibling of getValidatedNoteFile: one CFile::GetList for the whole set instead of a
	 * per-file GetFileArray. Returns the raw b_file rows (FILE_SIZE / ORIGINAL_NAME included) keyed
	 * by id, keeping only note-owned files.
	 *
	 * @param int[] $fileIds
	 * @return array<int, array<string, mixed>>
	 */
	public function getValidatedNoteFilesMap(array $fileIds): array
	{
		$normalizedFileIds = IdNormalizer::normalize($fileIds);
		if (empty($normalizedFileIds))
		{
			return [];
		}

		$map = [];
		$rows = \CFile::GetList(arFilter: ['@ID' => $normalizedFileIds]);
		while ($row = $rows->Fetch())
		{
			if (!is_array($row))
			{
				continue;
			}

			$fileId = (int)($row['ID'] ?? 0);
			if ($fileId <= 0 || !$this->isNoteFileData($row))
			{
				continue;
			}

			$map[$fileId] = $row;
		}

		return $map;
	}

	public function isNoteOwnedFile(int $fileId): bool
	{
		return $this->getValidatedNoteFile($fileId) !== null;
	}

	/**
	 * Builds the client payload for a note file (URLs, name, size, mime, viewer attrs).
	 * Single source of truth shared by upload / resolve / adopt. Returns null when the
	 * file has no resolvable show URL (deleted/unknown).
	 *
	 * The addresses may be supplied by the caller, and one caller does: the public circuit serves the
	 * same file through its own token-less actions. Everything else about the payload - the
	 * name, the size, the viewer attributes - is identical there, and building a second copy of it
	 * would mean a client parsing two shapes of one thing.
	 *
	 * The dimensions are those of b_file as they are, 0 where it has none. A picture large enough to
	 * have a reduced copy also gets the address of the copy and its largest side.
	 *
	 * @param array<string, mixed> $fallback used only where the row of b_file carries nothing
	 * @param array<string, mixed>|null $fileData the row of b_file the caller has already read
	 */
	public function buildFilePayload(
		int $fileId,
		array $fallback = [],
		?string $showUrl = null,
		?string $downloadUrl = null,
		?array $fileData = null,
		?string $previewUrl = null,
	): ?array
	{
		// The row of b_file may come from the caller: one that read a whole set at once already holds
		// it, and reading it again per file is exactly what the batch reader exists to avoid. The
		// fallback stays what it was - values used only where the row says nothing.
		$fileData ??= \CFile::GetFileArray($fileId) ?: [];
		// The address of the copy defaults to the ordinary circuit only with the show address: a caller
		// that serves the file elsewhere and names no copy gets none rather than a link of another circuit.
		$isOrdinaryCircuit = $showUrl === null;
		$showUrl ??= NoteFileUrlService::createShowUrl($fileId);
		if ($showUrl === '')
		{
			return null;
		}

		$downloadUrl = ($downloadUrl === null || $downloadUrl === '') ? $showUrl : $downloadUrl;

		$fileName = (string)($fileData['ORIGINAL_NAME'] ?? $fallback['name'] ?? '');
		// The row in hand is the row the viewer attributes are built from: asking by id reads b_file
		// again, once per file, which is the very thing a batch reader exists to avoid.
		$viewerAttributes = ($fileData === []
			? ItemAttributes::tryBuildByFileId($fileId, $showUrl)
			: ItemAttributes::tryBuildByFileData($fileData, $showUrl)
		)
			->setTitle($fileName)
		;

		$payload = [
			'id' => $fileId,
			'fileId' => $fileId,
			'name' => $fileName,
			'size' => (int)($fileData['FILE_SIZE'] ?? $fallback['size'] ?? 0),
			'type' => (string)($fileData['CONTENT_TYPE'] ?? $fallback['type'] ?? ''),
			'downloadUrl' => $downloadUrl,
			'showUrl' => $showUrl,
			'viewerAttrs' => $viewerAttributes->toDataSet(),
			'width' => (int)($fileData['WIDTH'] ?? 0),
			'height' => (int)($fileData['HEIGHT'] ?? 0),
		];

		if ((new ImagePreviewService())->needsPreview($fileData))
		{
			$previewUrl ??= $isOrdinaryCircuit ? NoteFileUrlService::createShowUrl($fileId, preview: true) : null;
			if ($previewUrl !== null)
			{
				$payload['previewUrl'] = $previewUrl;
				$payload['previewWidth'] = ImagePreviewService::MAX_SIDE;
			}
		}

		return $payload;
	}

	/**
	 * Resolves a set of fileIds for a target document, cloning files that belong to a
	 * different document into the target so cross-document copy/paste keeps working.
	 *
	 * Gate: VIEW on the source document (callers gate EDIT on the target). A file already
	 * linked to the target is resolved in place; a file linked elsewhere is physically
	 * copied (\CFile::CopyFile), linked to the target, and reported with originalFileId so
	 * the client can remap the node's id.
	 *
	 * A copy that could not be linked is deleted, unless $keepUnlinkedCopies: then the failure carries it as copyId
	 * and the caller deletes it, e.g. once it has released a named lock that a deletion of a file would release.
	 *
	 * @return array{files: array<int, array>, failed: array<int, array{fileId:int, reason:string, copyId?:int}>}
	 */
	public function adoptFiles(
		int $targetDocumentId,
		array $fileIds,
		int $userId,
		bool $keepUnlinkedCopies = false,
	): array
	{
		$files = [];
		$failed = [];

		$normalizedFileIds = IdNormalizer::normalize($fileIds);
		if ($targetDocumentId <= 0 || $userId <= 0 || empty($normalizedFileIds))
		{
			return ['files' => $files, 'failed' => $failed];
		}

		$linkRepository = new DocumentFileLinkRepository();
		$documentRepository = new DocumentRepository();

		// One query resolves every owning document up front: a file links to a single
		// document (the link repository enforces this), so this map decides all three branches —
		// already-linked-here, borrowed-from-elsewhere, or orphan.
		$linksByFileId = $linkRepository->getLinksByFileIds($normalizedFileIds);
		// an edit by content adopts files of any number of documents, under the lock of its own
		$sourceViewCache = $this->sourceViews($linksByFileId, $targetDocumentId, $userId);

		foreach ($normalizedFileIds as $fileId)
		{
			if ($this->getValidatedNoteFile($fileId) === null)
			{
				$failed[] = ['fileId' => $fileId, 'reason' => 'file_source'];

				continue;
			}

			$sourceDocumentId = (int)($linksByFileId[$fileId] ?? 0);

			if ($sourceDocumentId === $targetDocumentId)
			{
				$payload = $this->buildFilePayload($fileId);
				if ($payload === null)
				{
					$failed[] = ['fileId' => $fileId, 'reason' => 'not_found'];

					continue;
				}
				$payload['originalFileId'] = $fileId;
				$files[] = $payload;

				continue;
			}

			$refusal = $this->findSourceRefusal($sourceDocumentId, $documentRepository, $sourceViewCache, $userId);
			if ($refusal !== null)
			{
				$failed[] = ['fileId' => $fileId, 'reason' => $refusal];

				continue;
			}

			$newFileId = (int)\CFile::CopyFile($fileId);
			if ($newFileId <= 0)
			{
				$failed[] = ['fileId' => $fileId, 'reason' => 'copy'];

				continue;
			}

			$linkResult = $linkRepository->link($targetDocumentId, $newFileId, $userId);
			if (!$linkResult->isSuccess())
			{
				if ($keepUnlinkedCopies)
				{
					$failed[] = ['fileId' => $fileId, 'reason' => 'link', 'copyId' => $newFileId];

					continue;
				}
				\CFile::Delete($newFileId);
				$failed[] = ['fileId' => $fileId, 'reason' => 'link'];

				continue;
			}

			$payload = $this->buildFilePayload($newFileId);
			if ($payload === null)
			{
				$failed[] = ['fileId' => $fileId, 'reason' => 'not_found'];

				continue;
			}
			$payload['originalFileId'] = $fileId;
			$files[] = $payload;
		}

		return ['files' => $files, 'failed' => $failed];
	}

	/**
	 * Physical copies of note files for a duplicate of a document, under the same rule as {@see adoptFiles()}:
	 * a note file linked to a document the user may read. The copies are linked to nothing yet; a file that
	 * fails the rule is reported in `skipped`. When a copy fails, the copies already made are deleted.
	 *
	 * @return array{map: array<int, int>, skipped: int[]} map: original fileId => fileId of its copy.
	 * @throws \RuntimeException
	 */
	public function copyForDuplicate(array $fileIds, int $userId): array
	{
		$map = [];
		$skipped = [];

		$normalizedFileIds = IdNormalizer::normalize($fileIds);
		if ($userId <= 0 || empty($normalizedFileIds))
		{
			return ['map' => $map, 'skipped' => $normalizedFileIds];
		}

		$documentRepository = new DocumentRepository();
		$sourceViewCache = [];
		$linksByFileId = (new DocumentFileLinkRepository())->getLinksByFileIds($normalizedFileIds);
		$noteFiles = $this->getValidatedNoteFilesMap($normalizedFileIds);

		try
		{
			foreach ($normalizedFileIds as $fileId)
			{
				$sourceDocumentId = (int)($linksByFileId[$fileId] ?? 0);
				$refusal = !isset($noteFiles[$fileId])
					? 'file_source'
					: $this->findSourceRefusal($sourceDocumentId, $documentRepository, $sourceViewCache, $userId)
				;
				if ($refusal !== null)
				{
					$skipped[] = $fileId;

					continue;
				}

				$newFileId = $this->copyFile($fileId);
				if ($newFileId <= 0)
				{
					throw new \RuntimeException('Failed to copy file ' . $fileId . ' for a document duplicate.');
				}

				$map[$fileId] = $newFileId;
			}
		}
		catch (\Throwable $exception)
		{
			$this->deleteCopies(array_values($map));

			throw $exception;
		}

		return ['map' => $map, 'skipped' => $skipped];
	}

	/**
	 * Files the user may not put into the document, under the same rule as {@see adoptFiles()}: a note file linked
	 * to the document itself or to a document the user may read. Nothing is copied or linked.
	 *
	 * @param int[] $fileIds
	 * @return array<int, string> fileId => `file_source` (not a note file), `not_linked` or `access`; allowed files
	 *     are absent
	 */
	public function refusedFilesFor(int $targetDocumentId, int $userId, array $fileIds): array
	{
		$normalizedFileIds = IdNormalizer::normalize($fileIds);
		if (empty($normalizedFileIds))
		{
			return [];
		}

		$linksByFileId = (new DocumentFileLinkRepository())->getLinksByFileIds($normalizedFileIds);
		$noteFiles = $this->getValidatedNoteFilesMap($normalizedFileIds);

		$sourceIds = [];
		foreach ($normalizedFileIds as $fileId)
		{
			$sourceDocumentId = (int)($linksByFileId[$fileId] ?? 0);
			if (isset($noteFiles[$fileId]) && $sourceDocumentId > 0 && $sourceDocumentId !== $targetDocumentId)
			{
				$sourceIds[$sourceDocumentId] = true;
			}
		}
		// an edit may name files of thousands of documents, and it waits for the answer under the lock of its own
		$viewable = $this->sourcesWithViewableContent(array_keys($sourceIds), $userId);

		$refused = [];
		foreach ($normalizedFileIds as $fileId)
		{
			if (!isset($noteFiles[$fileId]))
			{
				$refused[$fileId] = 'file_source';

				continue;
			}

			$sourceDocumentId = (int)($linksByFileId[$fileId] ?? 0);
			if ($targetDocumentId > 0 && $sourceDocumentId === $targetDocumentId)
			{
				continue;
			}

			if ($sourceDocumentId <= 0)
			{
				$refused[$fileId] = 'not_linked';
			}
			elseif (!isset($viewable[$sourceDocumentId]))
			{
				$refused[$fileId] = 'access';
			}
		}

		return $refused;
	}

	/**
	 * @param array<int, int> $linksByFileId fileId => documentId
	 * @return array<int, bool> documentId => whether the user may read it, for every document but the target
	 */
	private function sourceViews(array $linksByFileId, int $targetDocumentId, int $userId): array
	{
		$sourceIds = [];
		foreach ($linksByFileId as $documentId)
		{
			$documentId = (int)$documentId;
			if ($documentId > 0 && $documentId !== $targetDocumentId)
			{
				$sourceIds[$documentId] = true;
			}
		}
		$viewable = $this->sourcesWithViewableContent(array_keys($sourceIds), $userId);

		$views = [];
		foreach (array_keys($sourceIds) as $documentId)
		{
			$views[$documentId] = isset($viewable[$documentId]);
		}

		return $views;
	}

	/**
	 * @param list<int> $documentIds
	 * @return array<int, true>
	 */
	private function sourcesWithViewableContent(array $documentIds, int $userId): array
	{
		$collectionIdByDocumentId = [];
		foreach (array_chunk($documentIds, self::SOURCE_CHUNK_SIZE) as $chunk)
		{
			foreach ((new DocumentRepository())->getMetaByIds($chunk, ['ID', 'COLLECTION_ID']) as $document)
			{
				$collectionIdByDocumentId[(int)$document->getId()] = (int)$document->getCollectionId();
			}
		}

		return DocumentAccessService::documentsWithViewableContent($collectionIdByDocumentId, $userId);
	}

	/**
	 * Removes copies made by {@see copyForDuplicate()} that never became part of a document.
	 *
	 * @param int[] $fileIds
	 */
	public function deleteCopies(array $fileIds): void
	{
		foreach (IdNormalizer::normalize($fileIds) as $fileId)
		{
			\CFile::Delete($fileId);
		}
	}

	protected function copyFile(int $fileId): int
	{
		return (int)\CFile::CopyFile($fileId);
	}

	/**
	 * Why a note file linked to $sourceDocumentId may not be copied out of it: `not_linked` when it links to no
	 * document, `access` when the user may not read that document; null when it may.
	 *
	 * @param array<int, bool> $viewCache
	 */
	private function findSourceRefusal(
		int $sourceDocumentId,
		DocumentRepository $documentRepository,
		array &$viewCache,
		?int $userId = null,
	): ?string
	{
		if ($sourceDocumentId <= 0)
		{
			return 'not_linked';
		}

		$viewCache[$sourceDocumentId] ??= $this->canViewDocument($sourceDocumentId, $documentRepository, $userId);

		return $viewCache[$sourceDocumentId] ? null : 'access';
	}

	private function canViewDocument(int $documentId, DocumentRepository $documentRepository, ?int $userId): bool
	{
		if ($documentId <= 0)
		{
			return false;
		}

		$document = $documentRepository->getById($documentId);
		if ($document === null)
		{
			return false;
		}

		if ($userId === null)
		{
			return DocumentAccessService::currentUserCanViewDocumentContent(
				$documentId,
				(int)$document->getCollectionId(),
			);
		}

		return DocumentAccessService::canViewDocumentContent($documentId, (int)$document->getCollectionId(), $userId);
	}

	private function isNoteFileData(array $fileData): bool
	{
		$moduleId = strtolower((string)($fileData['MODULE_ID'] ?? ''));

		return $moduleId === self::NOTE_MODULE_ID;
	}

	private function collectFileIds(array $node, array &$ids): void
	{
		$attrs = $node['attrs'] ?? null;
		if (is_array($attrs) && isset($attrs['fileId']))
		{
			$ids[] = (int)$attrs['fileId'];
		}

		$content = $node['content'] ?? null;
		if (!is_array($content))
		{
			return;
		}

		foreach ($content as $child)
		{
			if (is_array($child))
			{
				$this->collectFileIds($child, $ids);
			}
		}
	}
}
