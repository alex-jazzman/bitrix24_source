<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Import\Step;

use Bitrix\Main\Localization\Loc;
use Bitrix\Note\Internal\Service\Document\DocumentService;
use Bitrix\Note\Internal\Service\Import\ImportFileService;
use Bitrix\Note\Internal\Service\Import\ImportLogger;
use Bitrix\Note\Internal\Service\Import\Source\SourceInterface;
use Bitrix\Note\Internal\Service\Import\Transformer\ImportMdTransformer;
use Bitrix\Note\Internal\Service\Import\Transformer\MdTransformerFactory;

/**
 * The second attempt at every attachment the download step lost, in portions of the same size as the
 * download step's: the list stays in the stepper option with a cursor, and the step repeats until the
 * cursor reaches its end. Each entry is tried once, so the counters and the report of errors see it once.
 */
class RetryAttachmentsStep implements StepInterface
{
	private const ATTACHMENT_FILE_LIMIT = 5;
	private const ATTACHMENT_BYTE_LIMIT = 20 * 1024 * 1024;

	/**
	 * @var array<int, array{markdown: string}>
	 */
	private array $docCache = [];

	public function __construct(
		private readonly DocumentService $documentService,
		private readonly ImportFileService $fileService,
	)
	{
	}

	public function execute(array &$option, ?SourceInterface $source): void
	{
		$failed = array_values($option['failedAttachments'] ?? []);
		$index = max(0, (int)($option['retryAttachmentIndex'] ?? 0));
		unset($option['failedAttachments'], $option['retryAttachmentIndex']);

		if (empty($failed))
		{
			$option['step'] = 'reconcile';

			return;
		}

		$this->docCache = [];
		$userId = (int)$option['userId'];
		$mdTransformer = MdTransformerFactory::create($option['sourceType']);
		$retrySuccessByDoc = [];
		$retryCount = count($failed);
		$portionStart = $index;
		$successCount = 0;
		$filesInStep = 0;
		$bytesInStep = 0;

		while (
			$index < $retryCount
			&& $filesInStep < self::ATTACHMENT_FILE_LIMIT
			&& $bytesInStep < self::ATTACHMENT_BYTE_LIMIT
		)
		{
			$entry = $failed[$index];
			$index++;
			$filesInStep++;
			$docId = (int)$entry['docId'];
			$attachmentId = $entry['attachmentId'];

			$downloadResult = $source->downloadAttachment($attachmentId);
			if (!$downloadResult->success)
			{
				ImportLogger::logError(
					"Retry download failed: attachmentId={$attachmentId}, docId={$docId}, error="
					. ($downloadResult->error ?? 'unknown')
				);
				$this->reportFailure(
					$option,
					$mdTransformer,
					(string)$attachmentId,
					(string)$attachmentId,
					(string)Loc::getMessage('NOTE_IMPORT_ERROR_ATTACHMENT_DOWNLOAD_FAILED'),
				);

				continue;
			}

			// A landing-local payload carries the source file id and nothing else: the note-owned copy
			// is what turns it into a file the document may point at, so the retry repeats the copy the
			// download step failed at instead of persisting the payload and linking the landing row.
			// copyFromLanding() links the copy to the document itself - no linkFileToDocument() here.
			if (!empty($downloadResult->data['inLanding']))
			{
				$sourceFileId = (int)($downloadResult->data['fileId'] ?? 0);
				$newFileId = $this->fileService->copyFromLanding(
					$sourceFileId,
					$docId,
					$userId,
					$downloadResult->data['fileName'] ?? null,
				);
				if ($newFileId === null)
				{
					ImportLogger::logError("Retry landing copy failed: sourceFileId={$sourceFileId}, docId={$docId}");
					$this->reportFailure(
						$option,
						$mdTransformer,
						(string)$attachmentId,
						(string)$attachmentId,
						(string)Loc::getMessage('NOTE_IMPORT_ERROR_ATTACHMENT_SAVE_FAILED'),
					);

					continue;
				}

				$meta = $this->fileService->describeLocalFile($newFileId);
				$retrySuccessByDoc[$docId][$attachmentId] = [
					'fileId' => $newFileId,
					'name' => $meta['name'],
					'size' => $meta['size'],
					'mimeType' => $meta['mimeType'],
				];
				$option['doneAttachments'] = ($option['doneAttachments'] ?? 0) + 1;
				$successCount++;
				$bytesInStep += (int)$meta['size'];

				continue;
			}

			$fileName = $downloadResult->data['fileName'];
			$contentType = $downloadResult->data['contentType'];
			$size = $downloadResult->data['size'];

			$bytesInStep += (int)$size;
			$fileId = $this->fileService->persistAttachment($downloadResult->data);
			if ($fileId === null)
			{
				ImportLogger::logError("Retry save failed: attachmentId={$attachmentId}, docId={$docId}, fileName={$fileName}");
				$this->reportFailure(
					$option,
					$mdTransformer,
					(string)$attachmentId,
					(string)$fileName,
					(string)Loc::getMessage('NOTE_IMPORT_ERROR_ATTACHMENT_SAVE_FAILED'),
				);

				continue;
			}

			$this->fileService->linkFileToDocument($docId, $fileId, $userId);
			$retrySuccessByDoc[$docId][$attachmentId] = [
				'fileId' => $fileId,
				'name' => $fileName,
				'size' => $size,
				'mimeType' => $contentType,
			];
			$option['doneAttachments'] = ($option['doneAttachments'] ?? 0) + 1;
			$successCount++;
		}

		$isLastPortion = $index >= $retryCount;
		// A placeholder is taken out of the text on the last portion only: one of a later portion has to
		// stay in place until its own attempt.
		$docIds = $isLastPortion ? $this->documentIds($failed) : array_keys($retrySuccessByDoc);
		$this->preloadDocuments($docIds);
		$this->rewriteDocuments($docIds, $retrySuccessByDoc, $mdTransformer, $isLastPortion);

		$tried = $index - $portionStart;
		ImportLogger::logInfo("retryAttachments: {$successCount}/{$tried} recovered, {$index}/{$retryCount} tried");
		if (!$isLastPortion)
		{
			$option['failedAttachments'] = $failed;
			$option['retryAttachmentIndex'] = $index;
			$option['step'] = 'retryAttachments';

			return;
		}

		$option['step'] = 'reconcile';
	}

	/**
	 * Accounts for an attachment the retry could not bring over. One the transformer leaves a working link
	 * for ({@see ImportMdTransformer::isFallbackLink()}) is an expected outcome, not a lost file: the log
	 * keeps its reason, the report of errors does not, and it counts as done so the attachment progress
	 * reaches its end. Any other is an error of the report, as before.
	 */
	private function reportFailure(
		array &$option,
		ImportMdTransformer $mdTransformer,
		string $attachmentId,
		string $title,
		string $reason,
	): void
	{
		if ($mdTransformer->isFallbackLink($attachmentId))
		{
			ImportLogger::logError("Retry: attachmentId={$attachmentId} stays a link of the source");
			$option['doneAttachments'] = ($option['doneAttachments'] ?? 0) + 1;

			return;
		}

		ImportLogger::addErrorDetail($option, $title, $reason);
	}

	/**
	 * Writes the markdown of the documents a portion touched: what the retry recovered becomes an asset
	 * token. On the last portion every document of the list is written, and whatever is still unresolved
	 * loses its internal placeholder - documents whose retry brought nothing back too: this is the last
	 * step of the attachment chain, so a placeholder left in the text now is a placeholder the reader gets.
	 *
	 * @param int[] $docIds
	 * @param array<int, array<string, array{fileId: int, name: string, size: int, mimeType: string}>> $recoveredByDoc
	 */
	private function rewriteDocuments(
		array $docIds,
		array $recoveredByDoc,
		ImportMdTransformer $mdTransformer,
		bool $unwrapUnresolved,
	): void
	{
		foreach ($docIds as $docId)
		{
			$markdown = $this->docCache[$docId]['markdown'] ?? '';
			if ($markdown === '')
			{
				continue;
			}

			$updated = isset($recoveredByDoc[$docId])
				? $mdTransformer->transform($markdown, $docId, $recoveredByDoc[$docId])->markdown
				: $markdown
			;
			if ($unwrapUnresolved)
			{
				$updated = $mdTransformer->unwrapUnresolvedAttachments($updated);
			}

			if ($updated !== $markdown)
			{
				$this->documentService->setMarkdown($docId, $updated);
			}
		}
	}

	/**
	 * @param array<int, array{docId: int|string, attachmentId: mixed}> $failed
	 * @return int[]
	 */
	private function documentIds(array $failed): array
	{
		$docIds = [];
		foreach ($failed as $entry)
		{
			$id = (int)$entry['docId'];
			if ($id > 0)
			{
				$docIds[$id] = true;
			}
		}

		return array_keys($docIds);
	}

	/**
	 * @param int[] $docIds
	 */
	private function preloadDocuments(array $docIds): void
	{
		if (empty($docIds))
		{
			return;
		}

		$rows = $this->documentService->findByIds($docIds, ['ID', 'MARKDOWN']);
		foreach ($rows as $id => $row)
		{
			$this->docCache[$id] = [
				'markdown' => is_string($row['MARKDOWN']) ? $row['MARKDOWN'] : '',
			];
		}
	}
}
