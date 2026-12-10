<?php

declare(strict_types=1);

namespace Bitrix\Note\Public\Command;

use Bitrix\Main\Application;
use Bitrix\Main\Command\AbstractCommand;
use Bitrix\Main\Error;
use Bitrix\Main\Result;
use Bitrix\Main\SystemException;
use Bitrix\Main\Type\DateTime;
use Bitrix\Note\Internal\Access\Service\CollectionAccessService;
use Bitrix\Note\Internal\Exceptions\CollectionNotWritableException;
use Bitrix\Note\Internal\Exceptions\DocumentDuplicateException;
use Bitrix\Note\Internal\Model\Document;
use Bitrix\Note\Internal\Model\DocumentTable;
use Bitrix\Note\Internal\Repository\DocumentRepository;
use Bitrix\Note\Internal\Repository\RecycleBinRepository;
use Bitrix\Note\Internal\Repository\TemplateRepository;
use Bitrix\Note\Internal\Service\Document\Copy\CopiedContent;
use Bitrix\Note\Internal\Service\Document\Copy\DocumentContentCopier;
use Bitrix\Note\Internal\Service\Document\Duplicate\DocumentDuplicateService;
use Bitrix\Note\Internal\Service\Template\TemplateChangeTracker;
use Bitrix\Note\Internal\Service\Template\TemplateService;
use Bitrix\Note\Internal\Service\Template\TemplatesCollection;

/**
 * Saves an article as a new private template of the person saving, from the markdown of a client snapshot
 * taken the way a duplicate takes it. Every save makes another template; a file of the article that cannot
 * be copied fails the whole save.
 *
 * A template is no article: nothing here writes history, pushes the tree or announces a lifecycle event.
 */
class SaveTemplateCommand extends AbstractCommand
{
	public const ERROR_EMPTY = 'NOTE_TEMPLATE_EMPTY';
	public const ERROR_COPY_FAILED = 'NOTE_TEMPLATE_COPY_FAILED';
	public const ERROR_SOURCE_NOT_ALLOWED = 'NOTE_TEMPLATE_SOURCE_NOT_ALLOWED';
	public const ERROR_ACCESS_DENIED = 'NOTE_ACCESS_DENIED';
	public const ERROR_READ_ONLY = 'NOTE_COLLECTION_READ_ONLY';

	private const SOURCE_SELECT = [
		'ID', 'COLLECTION_ID', 'TITLE', 'IS_TITLE_DEFAULT', 'IS_MAIN', 'IS_ARCHIVED', 'CONTENT_FORMAT',
	];

	// Blank paragraphs as the editor writes them: whitespace, non-breaking spaces and bare line breaks.
	private const EMPTY_TEXT_PATTERN = '/^(?:\s|\x{00A0}|&nbsp;|&#160;|<br\s*\/?>)*$/u';

	/**
	 * @param int[] $fileIds Note files the client found in $markdown.
	 * @param int[] $diskObjectIds Disk objects the client found in $markdown.
	 * @param string $snapshotMode {@see DocumentDuplicateService::SNAPSHOT_COLLABORATIVE} or
	 *                             {@see DocumentDuplicateService::SNAPSHOT_EDITOR}.
	 */
	public function __construct(
		private readonly int $sourceDocumentId,
		private readonly string $markdown,
		private readonly array $fileIds,
		private readonly array $diskObjectIds,
		private readonly string $snapshotMode,
		private readonly int $userId,
		private readonly DocumentRepository $documentRepository = new DocumentRepository(),
		private readonly TemplateRepository $templateRepository = new TemplateRepository(),
		private readonly TemplateService $templateService = new TemplateService(),
		private readonly DocumentContentCopier $copier = new DocumentContentCopier(),
		private readonly RecycleBinRepository $recycleBinRepository = new RecycleBinRepository(),
		private readonly TemplateChangeTracker $changeTracker = new TemplateChangeTracker(),
		private readonly TemplatesCollection $templatesCollection = new TemplatesCollection(),
	)
	{
	}

	protected function execute(): Result
	{
		if (
			!in_array(
				$this->snapshotMode,
				[DocumentDuplicateService::SNAPSHOT_COLLABORATIVE, DocumentDuplicateService::SNAPSHOT_EDITOR],
				true,
			)
		)
		{
			throw new \InvalidArgumentException('Unknown snapshot mode: ' . $this->snapshotMode);
		}

		$source = $this->sourceDocumentId > 0
			? $this->documentRepository->getMetaById($this->sourceDocumentId, self::SOURCE_SELECT, useCache: false)
			: null
		;
		$refusal = $this->checkSource($source);
		if ($refusal !== null)
		{
			return $refusal;
		}

		if (preg_match(self::EMPTY_TEXT_PATTERN, $this->markdown) === 1)
		{
			return $this->error('The article is empty', self::ERROR_EMPTY);
		}

		return $this->createNew($source);
	}

	private function checkSource(?Document $source): ?Result
	{
		if ($source === null)
		{
			return $this->error('The article is not found', self::ERROR_SOURCE_NOT_ALLOWED);
		}

		$collectionId = (int)$source->getCollectionId();
		if (!CollectionAccessService::userHasLevel($collectionId, $this->userId, CollectionAccessService::LEVEL_MANAGE))
		{
			return $this->error('Access denied', self::ERROR_ACCESS_DENIED);
		}

		if (
			$source->getIsMain()
			|| TemplatesCollection::isTemplates((int)$source->getCollectionId())
			|| $source->getIsArchived()
			|| $this->recycleBinRepository->isInRecycleBin((int)$source->getId())
			// The editor of a collaborative document is not the document.
			|| (
				$this->snapshotMode === DocumentDuplicateService::SNAPSHOT_EDITOR
				&& $source->getContentFormat() === DocumentTable::CONTENT_FORMAT_YJS
			)
		)
		{
			return $this->error('The document cannot be saved as a template', self::ERROR_SOURCE_NOT_ALLOWED);
		}

		try
		{
			CollectionAccessService::assertCollectionAcceptsWrites($collectionId);
		}
		catch (CollectionNotWritableException)
		{
			return $this->error('The knowledge base is read-only', self::ERROR_READ_ONLY);
		}

		return null;
	}

	private function createNew(Document $source): Result
	{
		// Before the title lock: a session holds one named lock at a time on MySQL 5.6.
		$templatesCollectionId = $this->templatesCollection->ensure();

		$content = $this->prepareContent();
		if ($content instanceof Result)
		{
			return $content;
		}

		$sourceTitle = (string)$source->getTitle();
		$title = $this->templateService->titleFromSource($sourceTitle, (bool)$source->getIsTitleDefault());
		$emoji = $this->documentRepository->getEmojiById($this->sourceDocumentId);

		try
		{
			$created = $this->templateService->createWithUniqueTitle(
				$this->userId,
				$title,
				fn(string $uniqueTitle): array => $this->insertTemplate(
					$templatesCollectionId,
					$uniqueTitle,
					$emoji,
					$sourceTitle,
					$content,
				),
			);
		}
		catch (\Throwable $exception)
		{
			$this->copier->discard($content);

			return $this->refusalOf($exception);
		}

		return $this->success([
			'template' => [
				'id' => $created['id'],
				'title' => $created['title'],
			],
			'files' => $content->files(),
			'skipped' => $content->skipped,
			'markdownChecksum' => $created['markdownChecksum'],
		]);
	}

	/**
	 * @return array{id: int, title: string, markdownChecksum: string}
	 */
	private function insertTemplate(
		int $collectionId,
		string $title,
		?string $emoji,
		string $sourceTitle,
		CopiedContent $content,
	): array
	{
		$connection = Application::getConnection();
		$connection->startTransaction();
		try
		{
			$document = DocumentTable::createObject()
				->setCollectionId($collectionId)
				->setParentId(null)
				->setTitle($title)
				->setMarkdown($content->markdown)
				->setContentFormat(DocumentTable::CONTENT_FORMAT_MD)
				->setEmoji($emoji)
				->setPosition(0)
				->setIsArchived(false)
				->setIsMain(false)
				->setIsTitleDefault(false)
				->setCreatedBy($this->userId)
				->setUpdatedBy($this->userId)
				->setContentUpdatedAt(new DateTime())
				// A template has no search or link index to build.
				->setDerivedStale(false)
			;
			$saveResult = $this->documentRepository->save($document);
			if (!$saveResult->isSuccess())
			{
				throw new SystemException('Failed to save template: ' . implode(', ', $saveResult->getErrorMessages()));
			}
			$templateId = (int)$document->getId();

			$this->templateRepository->add(
				$templateId,
				$this->userId,
				$sourceTitle,
				$this->changeTracker->summarize($content->markdown),
				$document->getUpdatedAt(),
			);
			$this->copier->attach($templateId, $content, $this->userId, isNewTarget: true);

			// Read back inside the transaction: the string actually stored is what genesis compares against.
			$markdownChecksum = (string)crc32((string)$this->documentRepository->getRawMarkdown($templateId));

			$connection->commitTransaction();
		}
		catch (\Throwable $exception)
		{
			$connection->rollbackTransaction();

			throw $exception;
		}

		return ['id' => $templateId, 'title' => $title, 'markdownChecksum' => $markdownChecksum];
	}

	private function prepareContent(): CopiedContent|Result
	{
		try
		{
			return $this->copier->prepare(
				$this->markdown,
				$this->fileIds,
				$this->diskObjectIds,
				$this->sourceDocumentId,
				$this->userId,
				failOnSkipped: true,
			);
		}
		catch (\Throwable $exception)
		{
			return $this->refusalOf($exception);
		}
	}

	/**
	 * Every refusal of the copy is one answer to the person saving: the template could not be saved.
	 *
	 * @throws \Throwable what is not a refusal of the copy
	 */
	private function refusalOf(\Throwable $exception): Result
	{
		if ($exception instanceof CollectionNotWritableException)
		{
			return $this->error('The knowledge base is read-only', self::ERROR_READ_ONLY);
		}

		if ($exception instanceof DocumentDuplicateException)
		{
			return $this->error('The content of the template could not be copied', self::ERROR_COPY_FAILED);
		}

		throw $exception;
	}

	private function error(string $message, string $code): Result
	{
		return (new Result())->addError(new Error($message, $code));
	}

	private function success(array $data): Result
	{
		return (new Result())->setData($data);
	}
}
