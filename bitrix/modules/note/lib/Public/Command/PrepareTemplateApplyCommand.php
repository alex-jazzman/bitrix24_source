<?php

declare(strict_types=1);

namespace Bitrix\Note\Public\Command;

use Bitrix\Main\Application;
use Bitrix\Main\Command\AbstractCommand;
use Bitrix\Main\Error;
use Bitrix\Main\Result;
use Bitrix\Note\Internal\Access\Service\CollectionAccessService;
use Bitrix\Note\Internal\Access\Service\DocumentAccessService;
use Bitrix\Note\Internal\Exceptions\CollectionNotWritableException;
use Bitrix\Note\Internal\Exceptions\DocumentDuplicateException;
use Bitrix\Note\Internal\Repository\DocumentRepository;
use Bitrix\Note\Internal\Repository\DocumentUpdateRepository;
use Bitrix\Note\Internal\Repository\RecycleBinRepository;
use Bitrix\Note\Internal\Repository\TemplateRepository;
use Bitrix\Note\Internal\Service\Document\Copy\DocumentContentCopier;
use Bitrix\Note\Internal\Service\Document\Duplicate\DocumentDuplicateService;
use Bitrix\Note\Internal\Service\Template\TemplateTextSource;
use Bitrix\Note\Internal\Service\Template\TemplatesCollection;

/**
 * Gets the text of a template ready to go into an article: the files of the template are copied and bound
 * to the article, its Disk files attached to it, and the markdown pointing at the copies is returned with
 * the title and the emoji of the template. The editor puts that into the article itself.
 *
 * Anyone who reads the base of the template may use it, in any article they may edit. Which text of the
 * template goes in is told by {@see TemplateTextSource}.
 */
class PrepareTemplateApplyCommand extends AbstractCommand
{
	public const ERROR_NOT_FOUND = TemplateTextSource::ERROR_NOT_FOUND;
	public const ERROR_ACCESS_DENIED = TemplateTextSource::ERROR_ACCESS_DENIED;
	public const ERROR_READ_ONLY = 'NOTE_COLLECTION_READ_ONLY';
	public const ERROR_COPY_FAILED = 'NOTE_TEMPLATE_COPY_FAILED';
	public const ERROR_NOT_SYNCED = TemplateTextSource::ERROR_NOT_SYNCED;

	private const TARGET_SELECT = ['ID', 'COLLECTION_ID', 'IS_MAIN', 'IS_ARCHIVED'];

	public function __construct(
		private readonly int $templateId,
		private readonly int $targetDocumentId,
		private readonly int $userId,
		// The client's snapshot of the template: its markdown, the note files and Disk objects found in it
		// and DocumentDuplicateService::SNAPSHOT_*. Null markdown takes the stored text.
		private readonly ?string $snapshotMarkdown = null,
		private readonly array $snapshotFileIds = [],
		private readonly array $snapshotDiskObjectIds = [],
		private readonly string $snapshotMode = DocumentDuplicateService::SNAPSHOT_COLLABORATIVE,
		private readonly TemplateRepository $templateRepository = new TemplateRepository(),
		private readonly DocumentRepository $documentRepository = new DocumentRepository(),
		private readonly RecycleBinRepository $recycleBinRepository = new RecycleBinRepository(),
		private readonly DocumentContentCopier $copier = new DocumentContentCopier(),
		private readonly DocumentUpdateRepository $updateRepository = new DocumentUpdateRepository(),
	)
	{
	}

	protected function execute(): Result
	{
		$source = new TemplateTextSource($this->templateRepository, $this->documentRepository, $this->updateRepository);
		$template = $source->findUsable($this->templateId, $this->userId);
		if ($template instanceof Error)
		{
			return (new Result())->addError($template);
		}

		$refusal = $this->checkTarget();
		if ($refusal !== null)
		{
			return $refusal;
		}

		$text = $source->resolveText(
			$this->templateId,
			$this->snapshotMarkdown,
			$this->snapshotFileIds,
			$this->snapshotDiskObjectIds,
			$this->snapshotMode,
		);
		if ($text instanceof Error)
		{
			return (new Result())->addError($text);
		}
		[$markdown, $fileIds, $diskObjectIds] = $text;

		try
		{
			$content = $this->copier->prepare(
				$markdown,
				$fileIds,
				$diskObjectIds,
				$this->templateId,
				$this->userId,
				failOnSkipped: false,
			);
		}
		catch (DocumentDuplicateException)
		{
			return $this->error('The content of the template could not be copied', self::ERROR_COPY_FAILED);
		}

		$connection = Application::getConnection();
		$connection->startTransaction();
		try
		{
			$this->copier->attach($this->targetDocumentId, $content, $this->userId);
			$connection->commitTransaction();
		}
		catch (\Throwable $exception)
		{
			$connection->rollbackTransaction();
			$this->copier->discard($content);
			if ($exception instanceof DocumentDuplicateException)
			{
				return $this->error('The content of the template could not be copied', self::ERROR_COPY_FAILED);
			}

			throw $exception;
		}

		return (new Result())->setData([
			'markdown' => $content->markdown,
			'title' => (string)$template['TITLE'],
			'emoji' => $template['EMOJI'],
			'files' => $content->files(),
			'skipped' => $content->skipped,
		]);
	}

	/**
	 * The target is a live article - not a template, not a knowledge base description, not archived or in
	 * the recycle bin - that the user may edit, in a base that takes writes.
	 */
	private function checkTarget(): ?Result
	{
		$target = $this->targetDocumentId > 0
			? $this->documentRepository->getMetaById($this->targetDocumentId, self::TARGET_SELECT, useCache: false)
			: null
		;
		if (
			$target === null
			|| $target->getIsMain()
			|| TemplatesCollection::isTemplates((int)$target->getCollectionId())
			|| $target->getIsArchived()
			|| $this->recycleBinRepository->isInRecycleBin($this->targetDocumentId)
		)
		{
			return $this->error('The template cannot be applied to this document', self::ERROR_ACCESS_DENIED);
		}

		$collectionId = (int)$target->getCollectionId();
		try
		{
			CollectionAccessService::assertCollectionAcceptsWrites($collectionId);
		}
		catch (CollectionNotWritableException)
		{
			return $this->error('The knowledge base is read-only', self::ERROR_READ_ONLY);
		}

		if (
			!DocumentAccessService::userHasLevel(
				$this->targetDocumentId,
				$collectionId,
				$this->userId,
				DocumentAccessService::LEVEL_EDIT,
			)
		)
		{
			return $this->error('Access denied', self::ERROR_ACCESS_DENIED);
		}

		return null;
	}

	private function error(string $message, string $code): Result
	{
		return (new Result())->addError(new Error($message, $code));
	}
}
