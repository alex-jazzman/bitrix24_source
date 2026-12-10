<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\File;

use Bitrix\Note\Internal\Enum\HtmlFrameFailure;
use Bitrix\Note\Internal\Integration\Disk\DiskMirrorGateway;
use Bitrix\Note\Internal\Repository\DocumentFileLinkRepository;
use Bitrix\Note\Internal\Service\DocumentFileService;

/**
 * Gives the HTML files of a document the addresses of their frames: the sandbox of Disk showing the hidden
 * mirror of each file. The right to read the document is the caller's to check; here every file is checked to
 * belong to this very document, so a foreign or unknown id gets the same "unavailable" and nothing is made for it.
 *
 * Ready mirrors cost a constant number of queries for any number of files; making mirrors grows with the files,
 * so no more than MAX_MIRROR_WORK_PER_REQUEST are made per call and the rest are deferred to the next one.
 * Nothing is thrown out of here.
 */
final class HtmlFrameResolver
{
	public const MAX_MIRROR_WORK_PER_REQUEST = 20;

	private HtmlMirrorProvisioner $provisioner;

	public function __construct(
		private readonly DiskMirrorGateway $mirrorGateway = new DiskMirrorGateway(),
		private readonly DocumentFileLinkRepository $linkRepository = new DocumentFileLinkRepository(),
		private readonly DocumentFileService $documentFileService = new DocumentFileService(),
		?HtmlMirrorProvisioner $provisioner = null,
	)
	{
		$this->provisioner = $provisioner ?? new HtmlMirrorProvisioner($this->mirrorGateway, $this->linkRepository);
	}

	/**
	 * @param int[] $fileIds
	 */
	public function resolve(int $documentId, array $fileIds): HtmlFrameBatch
	{
		$batch = new HtmlFrameBatch();
		$fileIds = self::normalizeIds($fileIds);
		if ($fileIds === [])
		{
			return $batch;
		}

		try
		{
			if ($documentId > 0 && $this->mirrorGateway->isAvailable())
			{
				$this->resolveFiles($batch, $documentId, $fileIds);
			}
		}
		catch (\Throwable)
		{
			// Whatever is resolved by now stays; the rest is unavailable below.
		}

		foreach ($fileIds as $fileId)
		{
			if (!$batch->has($fileId))
			{
				$batch->addFailure($fileId, HtmlFrameFailure::Unavailable);
			}
		}
		$batch->sortBy($fileIds);

		return $batch;
	}

	/**
	 * @param int[] $fileIds
	 */
	private function resolveFiles(HtmlFrameBatch $batch, int $documentId, array $fileIds): void
	{
		$linkedFileIds = array_map(
			static fn(array $link): int => (int)$link['FILE_ID'],
			$this->linkRepository->getByDocumentAndFileIds($documentId, $fileIds),
		);
		$files = $this->documentFileService->getValidatedNoteFilesMap($linkedFileIds);
		$maxSize = $this->mirrorGateway->maxHtmlSize();

		$candidates = [];
		foreach ($fileIds as $fileId)
		{
			$file = $files[$fileId] ?? null;
			if ($file === null)
			{
				// Not linked to this document and not existing at all must look the same.
				$batch->addFailure($fileId, HtmlFrameFailure::Unavailable);
			}
			elseif (!$this->isHtmlName((string)($file['ORIGINAL_NAME'] ?? '')))
			{
				$batch->addFailure($fileId, HtmlFrameFailure::NotHtml);
			}
			elseif ((int)($file['FILE_SIZE'] ?? 0) > $maxSize)
			{
				$batch->addFailure($fileId, HtmlFrameFailure::TooLarge);
			}
			else
			{
				$candidates[] = $fileId;
			}
		}

		if ($candidates === [])
		{
			return;
		}

		$attached = $this->mirrorGateway->findAttached($documentId, $candidates);
		$work = 0;
		foreach ($candidates as $fileId)
		{
			$attachedId = $attached[$fileId] ?? null;
			if ($attachedId === null)
			{
				if ($work >= self::MAX_MIRROR_WORK_PER_REQUEST)
				{
					$batch->addFailure($fileId, HtmlFrameFailure::Deferred);

					continue;
				}

				$work++;
				$attachedId = $this->provision($fileId, $documentId, $files[$fileId]);
			}

			if ($attachedId === null)
			{
				$batch->addFailure($fileId, HtmlFrameFailure::Unavailable);

				continue;
			}

			$batch->addFrame($fileId, $this->mirrorGateway->showHtmlUrl($attachedId));
		}
	}

	/**
	 * @param array<string, mixed> $file the row of b_file
	 */
	private function provision(int $fileId, int $documentId, array $file): ?int
	{
		try
		{
			return $this->provisioner->provision(
				$fileId,
				$documentId,
				(string)($file['ORIGINAL_NAME'] ?? ''),
				(int)($file['FILE_SIZE'] ?? 0),
			);
		}
		catch (\Throwable)
		{
			return null;
		}
	}

	/**
	 * Positive and unique, in the order asked: the order is the one mirrors are made in and the answer is given in.
	 * The actions cut their batch after this, so that garbage and repeats take no place in it.
	 *
	 * @param array $fileIds
	 * @return int[]
	 */
	public static function normalizeIds(array $fileIds): array
	{
		$normalized = [];
		foreach ($fileIds as $fileId)
		{
			$fileId = is_scalar($fileId) ? (int)$fileId : 0;
			if ($fileId > 0)
			{
				$normalized[$fileId] = $fileId;
			}
		}

		return array_values($normalized);
	}

	private function isHtmlName(string $name): bool
	{
		$extension = mb_strtolower((string)pathinfo($name, PATHINFO_EXTENSION));

		return in_array($extension, DocumentFileService::HTML_EXTENSIONS, true);
	}
}
