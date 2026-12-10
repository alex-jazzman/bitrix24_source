<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Template;

use Bitrix\Main\Error;
use Bitrix\Note\Internal\Access\Service\DocumentAccessService;
use Bitrix\Note\Internal\Model\DocumentTable;
use Bitrix\Note\Internal\Repository\DocumentRepository;
use Bitrix\Note\Internal\Repository\DocumentUpdateRepository;
use Bitrix\Note\Internal\Repository\TemplateRepository;
use Bitrix\Note\Internal\Service\Document\Duplicate\DocumentDuplicateService;
use Bitrix\Note\Internal\Service\Document\Duplicate\DuplicateMarkdownTokens;

/**
 * A template about to be used, and its text.
 *
 * Anyone who may read the template uses it: its owner, and everyone for a public one. The text is the one
 * the preview shows. A collaborative template is the journal on top of MARKDOWN, so its text comes as the
 * client's snapshot of the template, taken the way a duplicate takes it; the files of the snapshot are
 * checked against the template by the copier. Without a snapshot the stored MARKDOWN is used only while it covers the whole
 * journal - behind it, it is not the text the preview shows, and the use is refused rather than carrying an
 * older text.
 */
class TemplateTextSource
{
	public const ERROR_NOT_FOUND = 'NOTE_TEMPLATE_NOT_FOUND';
	public const ERROR_ACCESS_DENIED = 'NOTE_ACCESS_DENIED';
	public const ERROR_NOT_SYNCED = 'NOTE_TEMPLATE_NOT_SYNCED';

	public function __construct(
		private readonly TemplateRepository $templateRepository = new TemplateRepository(),
		private readonly DocumentRepository $documentRepository = new DocumentRepository(),
		private readonly DocumentUpdateRepository $updateRepository = new DocumentUpdateRepository(),
	)
	{
	}

	/**
	 * A template hidden from the user is refused as a missing one: the person is not told it exists.
	 *
	 * @return array|Error the row of a live template the user may read, or the refusal
	 */
	public function findUsable(int $templateId, int $userId): array|Error
	{
		$template = $this->templateRepository->getById($templateId);
		if (
			$template === null
			|| $template['IN_RECYCLE_BIN']
			|| !DocumentAccessService::canViewDocumentContent($templateId, TemplatesCollection::id(), $userId)
		)
		{
			return new Error('The template is not found', self::ERROR_NOT_FOUND);
		}

		return $template;
	}

	/**
	 * @param ?string $snapshotMarkdown the client's snapshot; null takes the stored text
	 * @param int[] $snapshotFileIds note files found in the snapshot
	 * @param int[] $snapshotDiskObjectIds Disk objects found in the snapshot
	 * @return array{string, int[], int[]}|Error the markdown with its note files and Disk objects, or a refusal
	 */
	public function resolveText(
		int $templateId,
		?string $snapshotMarkdown,
		array $snapshotFileIds,
		array $snapshotDiskObjectIds,
		string $snapshotMode,
	): array|Error
	{
		$template = $this->documentRepository->getMetaById(
			$templateId,
			['ID', 'CONTENT_FORMAT', 'MATERIALIZED_UPTO_ID'],
			useCache: false,
		);
		$isCollaborative = $template !== null
			&& $template->getContentFormat() === DocumentTable::CONTENT_FORMAT_YJS;

		if ($snapshotMarkdown !== null)
		{
			if (
				!in_array(
					$snapshotMode,
					[DocumentDuplicateService::SNAPSHOT_COLLABORATIVE, DocumentDuplicateService::SNAPSHOT_EDITOR],
					true,
				)
			)
			{
				throw new \InvalidArgumentException('Unknown snapshot mode: ' . $snapshotMode);
			}

			// The editor of a collaborative document is not the document.
			if ($isCollaborative && $snapshotMode === DocumentDuplicateService::SNAPSHOT_EDITOR)
			{
				return new Error('The snapshot of the template is not its synchronized text', self::ERROR_NOT_SYNCED);
			}

			return [$snapshotMarkdown, $snapshotFileIds, $snapshotDiskObjectIds];
		}

		// The cursor is read before the journal head, so a patch landing in between reads as a lag.
		if ($isCollaborative)
		{
			$journalLastId = $this->updateRepository->getLastId($templateId);
			if ($journalLastId !== null && $journalLastId > ($template->getMaterializedUptoId() ?? 0))
			{
				return new Error('The stored text of the template is behind its edits', self::ERROR_NOT_SYNCED);
			}
		}

		$markdown = (string)$this->documentRepository->getRawMarkdown($templateId);

		return [$markdown, ...$this->collectTokenIds($markdown)];
	}

	/**
	 * @return array{int[], int[]} note files and Disk objects of the markdown, by the rule the copier checks
	 */
	private function collectTokenIds(string $markdown): array
	{
		$fileIds = [];
		$diskObjectIds = [];
		foreach (DuplicateMarkdownTokens::parse($markdown)['tokens'] as $token)
		{
			if ($token['kind'] === DuplicateMarkdownTokens::KIND_FILE)
			{
				$fileIds[] = (int)$token['id'];
			}
			else
			{
				$diskObjectIds[] = (int)$token['id'];
			}
		}

		return [$fileIds, $diskObjectIds];
	}
}
