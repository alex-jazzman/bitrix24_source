<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Document\Copy;

use Bitrix\Note\Internal\Configuration;
use Bitrix\Note\Internal\Exceptions\DocumentDuplicateException;
use Bitrix\Note\Internal\Integration\Disk\DiskGateway;
use Bitrix\Note\Internal\Repository\DocumentFileLinkRepository;
use Bitrix\Note\Internal\Service\Document\Duplicate\DuplicateMarkdownRewriter;
use Bitrix\Note\Internal\Service\Document\Duplicate\DuplicateMarkdownTokens;
use Bitrix\Note\Internal\Service\DocumentFileService;
use Bitrix\Note\Internal\Util\IdNormalizer;
use Bitrix\Note\Public\Provider\Param\Document\DocumentLimits;

/**
 * Carries the content of one document into another: the markdown the client built out of its snapshot, the
 * note files and the Disk objects it names.
 *
 * The client names the files and Disk objects of its markdown, and the content is refused unless those are
 * exactly the ones {@see DuplicateMarkdownTokens} finds there. Note files are copied (a file belongs to one
 * document), Disk files are attached to the target.
 *
 * {@see prepare()} runs before the target is written and makes the copies; {@see attach()} runs in the
 * transaction that writes the target; {@see discard()} deletes the copies when that transaction never
 * committed. After the commit the copies belong to the target and nothing here touches them again.
 */
class DocumentContentCopier
{
	public function __construct(
		private readonly DocumentFileService $fileService = new DocumentFileService(),
		private readonly DocumentFileLinkRepository $fileLinkRepository = new DocumentFileLinkRepository(),
		private readonly DiskGateway $diskGateway = new DiskGateway(),
		private readonly int $maxMarkdownBytes = DocumentLimits::MAX_MARKDOWN_BYTES,
	)
	{
	}

	/**
	 * @param int[] $fileIds Note files the client found in $markdown.
	 * @param int[] $diskObjectIds Disk objects the client found in $markdown.
	 * @param bool $failOnSkipped A note file the user may not copy fails the whole content instead of being
	 *   dropped from it.
	 * @throws DocumentDuplicateException
	 */
	public function prepare(
		string $markdown,
		array $fileIds,
		array $diskObjectIds,
		int $sourceDocumentId,
		int $userId,
		bool $failOnSkipped,
	): CopiedContent
	{
		if (strlen($markdown) > $this->maxMarkdownBytes)
		{
			throw new DocumentDuplicateException(DocumentDuplicateException::REASON_TOO_LARGE);
		}

		$fileIds = IdNormalizer::normalize($fileIds);
		$diskObjectIds = IdNormalizer::normalize($diskObjectIds);
		if (count($fileIds) + count($diskObjectIds) > DiskGateway::MAX_ATTACHMENTS_PER_DOCUMENT)
		{
			throw new DocumentDuplicateException(DocumentDuplicateException::REASON_TOO_LARGE);
		}

		$parsed = DuplicateMarkdownTokens::parse($markdown);
		if ($parsed['enriched'] || !$this->matchesSentSets($parsed['tokens'], $fileIds, $diskObjectIds))
		{
			throw new DocumentDuplicateException(DocumentDuplicateException::REASON_CONTENT_REJECTED);
		}

		$diskLinkIds = $this->collectDiskLinkIds($parsed['tokens']);
		$expectedBorrowed = $diskLinkIds !== []
			? array_keys($this->diskGateway->listAttachments($sourceDocumentId, $diskLinkIds))
			: []
		;

		$map = [];
		try
		{
			$copies = $this->fileService->copyForDuplicate($fileIds, $userId);
			$map = $copies['map'];
			$skipped = $copies['skipped'];

			if ($failOnSkipped && $skipped !== [])
			{
				throw new DocumentDuplicateException(
					DocumentDuplicateException::REASON_FAILED,
					'Some files of the content could not be copied.',
				);
			}

			$rewritten = DuplicateMarkdownRewriter::rewrite($markdown, $parsed['tokens'], $map, $skipped);
			if (strlen($rewritten) > $this->maxMarkdownBytes)
			{
				throw new DocumentDuplicateException(DocumentDuplicateException::REASON_TOO_LARGE);
			}
		}
		catch (\Throwable $exception)
		{
			$this->fileService->deleteCopies(array_values($map));

			throw $exception;
		}

		return new CopiedContent(
			sourceDocumentId: $sourceDocumentId,
			markdown: $rewritten,
			map: $map,
			skipped: array_values(array_map('intval', $skipped)),
			diskLinkIds: $diskLinkIds,
			expectedBorrowed: array_map('intval', $expectedBorrowed),
		);
	}

	/**
	 * Links the copied note files to the target and attaches the Disk objects of the content. Meant for the
	 * transaction that writes the target.
	 *
	 * @param bool $isNewTarget The target was created in this transaction and holds no attachments yet.
	 * @throws DocumentDuplicateException
	 */
	public function attach(int $targetId, CopiedContent $content, int $userId, bool $isNewTarget = false): void
	{
		$this->linkCopiedFiles($targetId, $content->map, $userId);
		if (Configuration::isDiskAttachmentsEnabled())
		{
			$this->attachDiskObjects($targetId, $content, $userId, $isNewTarget);
		}
	}

	/**
	 * Attaches again the Disk objects a text put aside earlier refers to, before that text goes back into the
	 * target: what the source still holds is lent as in {@see attach()}, the rest is attached the ordinary
	 * way. A file that cannot come back stays an unavailable one, as anywhere else.
	 */
	public function reattachDiskObjects(int $targetId, string $markdown, int $sourceDocumentId, int $userId): void
	{
		if (!Configuration::isDiskAttachmentsEnabled())
		{
			return;
		}

		$diskLinkIds = $this->collectDiskLinkIds(DuplicateMarkdownTokens::parse($markdown)['tokens']);
		if ($diskLinkIds === [])
		{
			return;
		}

		$held = $sourceDocumentId > 0
			? $this->diskGateway->attachBorrowed($targetId, $sourceDocumentId, $diskLinkIds, $userId)
			: []
		;
		$others = array_values(array_diff($diskLinkIds, $held));
		if ($others !== [])
		{
			$this->diskGateway->attach($targetId, $others, $userId);
		}
	}

	/**
	 * Deletes the copies of note files made for a target that never committed.
	 */
	public function discard(CopiedContent $content): void
	{
		$this->fileService->deleteCopies(array_values($content->map));
	}

	/**
	 * @param list<array{kind: string, id: int}> $tokens
	 * @param int[] $fileIds normalized
	 * @param int[] $diskObjectIds normalized
	 */
	private function matchesSentSets(array $tokens, array $fileIds, array $diskObjectIds): bool
	{
		$foundFileIds = [];
		$foundDiskObjectIds = [];
		foreach ($tokens as $token)
		{
			if ($token['kind'] === DuplicateMarkdownTokens::KIND_FILE)
			{
				$foundFileIds[] = (int)$token['id'];
			}
			else
			{
				$foundDiskObjectIds[] = (int)$token['id'];
			}
		}

		return IdNormalizer::normalize($foundFileIds) === $fileIds
			&& IdNormalizer::normalize($foundDiskObjectIds) === $diskObjectIds
		;
	}

	/**
	 * @param list<array{kind: string, id: int, diskLink: bool}> $tokens
	 * @return int[]
	 */
	private function collectDiskLinkIds(array $tokens): array
	{
		$ids = [];
		foreach ($tokens as $token)
		{
			if ($token['kind'] === DuplicateMarkdownTokens::KIND_DISK && $token['diskLink'])
			{
				$ids[] = (int)$token['id'];
			}
		}

		return IdNormalizer::normalize($ids);
	}

	/**
	 * @param array<int, int> $map
	 * @throws DocumentDuplicateException
	 */
	private function linkCopiedFiles(int $targetId, array $map, int $userId): void
	{
		if ($map === [])
		{
			return;
		}

		// Inside the target's transaction: the whole set in one lookup and one insert, not two queries per file.
		$linkResult = $this->fileLinkRepository->linkMany($targetId, array_values($map), $userId);
		if (!$linkResult->isSuccess())
		{
			throw new DocumentDuplicateException(
				DocumentDuplicateException::REASON_FAILED,
				implode('; ', $linkResult->getErrorMessages()),
			);
		}
	}

	/**
	 * What the source holds is lent to the target without asking the person copying; the rest is attached
	 * the ordinary way. The copy fails when a file it should hold is not there: a borrowed one the source
	 * lost in the meantime and the person cannot attach on their own, or one Disk refused to attach although
	 * it is readable. A file the person cannot read stays an unavailable one, as anywhere else.
	 *
	 * @throws DocumentDuplicateException
	 */
	private function attachDiskObjects(int $targetId, CopiedContent $content, int $userId, bool $isNewTarget): void
	{
		$diskLinkIds = $content->diskLinkIds;
		if ($diskLinkIds === [])
		{
			return;
		}

		$expectedBorrowed = $content->expectedBorrowed;
		$borrowed = $expectedBorrowed !== []
			? $this->diskGateway->attachBorrowed(
				$targetId,
				$content->sourceDocumentId,
				$expectedBorrowed,
				$userId,
				isNewDocument: $isNewTarget,
			)
			: []
		;

		$failed = [];
		$others = array_values(array_diff($diskLinkIds, $borrowed));
		$attached = $others !== []
			? array_map('intval', array_column($this->diskGateway->attach($targetId, $others, $userId, $failed), 'objectId'))
			: []
		;

		$missingBorrowed = array_diff($expectedBorrowed, $borrowed, $attached);
		if ($missingBorrowed !== [] || $failed !== [])
		{
			throw new DocumentDuplicateException(
				DocumentDuplicateException::REASON_FAILED,
				'Disk attachments of the copy failed.',
			);
		}
	}
}
