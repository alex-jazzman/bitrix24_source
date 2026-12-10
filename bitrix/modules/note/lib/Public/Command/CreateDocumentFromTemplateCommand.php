<?php

declare(strict_types=1);

namespace Bitrix\Note\Public\Command;

use Bitrix\Main\Application;
use Bitrix\Main\Command\AbstractCommand;
use Bitrix\Main\Error;
use Bitrix\Main\Result;
use Bitrix\Note\Internal\Access\Service\CollectionAccessService;
use Bitrix\Note\Internal\Configuration;
use Bitrix\Note\Internal\Exceptions\CollectionNotWritableException;
use Bitrix\Note\Internal\Exceptions\DocumentDuplicateException;
use Bitrix\Note\Internal\Exceptions\ParentDocumentMismatchException;
use Bitrix\Note\Internal\Model\Document;
use Bitrix\Note\Internal\Model\DocumentTable;
use Bitrix\Note\Internal\Model\EventTable;
use Bitrix\Note\Internal\Repository\DocumentRepository;
use Bitrix\Note\Internal\Repository\RecycleBinRepository;
use Bitrix\Note\Internal\Service\Analytics\AnalyticsService;
use Bitrix\Note\Internal\Service\Collaboration\PushNotificationService;
use Bitrix\Note\Internal\Service\Document\Copy\DocumentContentCopier;
use Bitrix\Note\Internal\Service\Document\DocumentRowSeed;
use Bitrix\Note\Internal\Service\Document\DocumentService;
use Bitrix\Note\Internal\Service\Document\Duplicate\DocumentDuplicateService;
use Bitrix\Note\Internal\Service\Document\Position\PositionService;
use Bitrix\Note\Internal\Service\DomainEventPublisher;
use Bitrix\Note\Internal\Service\History\EventLogService;
use Bitrix\Note\Internal\Service\Link\DocumentLinkIndexService;
use Bitrix\Note\Internal\Service\Search\SearchIndexService;
use Bitrix\Note\Internal\Service\Template\TemplateTextSource;
use Bitrix\Note\Public\Event\OnDocumentLifecycleEvent;

/**
 * Makes an article out of a template, last on the chosen level of a knowledge base - at its root or under
 * a parent article - ready at once: the name, the icon and the text of the template, its files copied for
 * the article. Nobody sees an empty article fill in.
 *
 * Anyone who may read the template uses it ({@see TemplateTextSource}), in a base they manage that takes
 * writes - the right to create an article there, the "+" of the tree.
 *
 * It goes last on its level, below every article there, as a move without a position puts one; the rows the
 * branch renumbers on the way come back with it.
 *
 * The article is born in the markdown format with its derived projections stale, as a copy is: the search
 * and link indexes are built after the response, and the derived-projection agent catches up if the request
 * dies first.
 */
class CreateDocumentFromTemplateCommand extends AbstractCommand
{
	public const ERROR_NOT_FOUND = TemplateTextSource::ERROR_NOT_FOUND;
	public const ERROR_ACCESS_DENIED = TemplateTextSource::ERROR_ACCESS_DENIED;
	public const ERROR_NOT_SYNCED = TemplateTextSource::ERROR_NOT_SYNCED;
	public const ERROR_READ_ONLY = 'NOTE_COLLECTION_READ_ONLY';
	public const ERROR_COPY_FAILED = 'NOTE_TEMPLATE_COPY_FAILED';
	public const ERROR_PARENT_INVALID = 'NOTE_TEMPLATE_PARENT_INVALID';
	public const ERROR_BRANCH_BUSY = PositionService::ERROR_LOCK_NOT_ACQUIRED;

	private bool $succeeded = false;

	public function __construct(
		private readonly int $templateId,
		private readonly int $collectionId,
		private readonly ?int $parentId,
		private readonly int $userId,
		// The client's snapshot of the template, as for PrepareTemplateApplyCommand.
		private readonly ?string $snapshotMarkdown = null,
		private readonly array $snapshotFileIds = [],
		private readonly array $snapshotDiskObjectIds = [],
		private readonly string $snapshotMode = DocumentDuplicateService::SNAPSHOT_COLLABORATIVE,
		private readonly TemplateTextSource $source = new TemplateTextSource(),
		private readonly DocumentContentCopier $copier = new DocumentContentCopier(),
		private readonly DocumentService $documentService = new DocumentService(),
		private readonly DocumentRepository $repository = new DocumentRepository(),
		private readonly PositionService $positionService = new PositionService(),
		private readonly PushNotificationService $pushService = new PushNotificationService(),
		private readonly EventLogService $eventLogService = new EventLogService(),
		private readonly DomainEventPublisher $eventPublisher = new DomainEventPublisher(),
		private readonly SearchIndexService $searchIndexService = new SearchIndexService(),
		private readonly DocumentLinkIndexService $documentLinkIndexService = new DocumentLinkIndexService(),
		private readonly RecycleBinRepository $recycleBinRepository = new RecycleBinRepository(),
	)
	{
	}

	protected function execute(): Result
	{
		$template = $this->source->findUsable($this->templateId, $this->userId);
		if ($template instanceof Error)
		{
			return (new Result())->addError($template);
		}

		if (
			$this->collectionId <= 0
			|| !CollectionAccessService::userHasLevel(
				$this->collectionId,
				$this->userId,
				CollectionAccessService::LEVEL_MANAGE,
			)
		)
		{
			return $this->error('Access denied', self::ERROR_ACCESS_DENIED);
		}

		if (!CollectionAccessService::collectionAcceptsWrites($this->collectionId))
		{
			return $this->error('The knowledge base is read-only', self::ERROR_READ_ONLY);
		}

		$parentId = $this->parentId !== null && $this->parentId > 0 ? $this->parentId : null;
		if ($parentId !== null && !$this->isValidParent($parentId))
		{
			return $this->error('The article cannot be placed there', self::ERROR_PARENT_INVALID);
		}

		$text = $this->source->resolveText(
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

		try
		{
			$placed = $this->positionService->runInBranchAtEnd(
				$this->collectionId,
				$parentId,
				$this->userId,
				// The parent is read again under the lock: it may have gone to the recycle bin meanwhile.
				function () use ($parentId): void {
					if ($parentId !== null && !$this->isValidParent($parentId))
					{
						throw new ParentDocumentMismatchException('The parent is no longer a place for the article.');
					}
				},
				function (int $position) use ($parentId, $template, $content): Document {
					$document = $this->documentService->insertRow(new DocumentRowSeed(
						collectionId: $this->collectionId,
						parentId: $parentId,
						title: (string)$template['TITLE'],
						markdown: $content->markdown,
						contentFormat: DocumentTable::CONTENT_FORMAT_MD,
						position: $position,
						derivedStale: true,
						userId: $this->userId,
						emoji: $template['EMOJI'] ?? null,
					), strictMaterialisation: true);
					$this->copier->attach((int)$document->getId(), $content, $this->userId, isNewTarget: true);

					return $document;
				},
			);
		}
		catch (\Throwable $exception)
		{
			$this->copier->discard($content);
			if ($exception instanceof CollectionNotWritableException)
			{
				return $this->error('The knowledge base is read-only', self::ERROR_READ_ONLY);
			}

			if ($exception instanceof ParentDocumentMismatchException)
			{
				return $this->error('The article cannot be placed there', self::ERROR_PARENT_INVALID);
			}

			if ($exception instanceof DocumentDuplicateException)
			{
				return $this->error('The content of the template could not be copied', self::ERROR_COPY_FAILED);
			}

			throw $exception;
		}

		if (!$placed->isSuccess())
		{
			$this->copier->discard($content);

			return $this->error('The level is busy, try again', self::ERROR_BRANCH_BUSY);
		}
		$document = $placed->getData()['document'];

		$this->succeeded = true;
		$this->announce($document);

		return (new Result())->setData([
			'document' => $document,
			'files' => $content->files(),
			'skipped' => $content->skipped,
			'affectedPositions' => $placed->getData()['affectedPositions'],
		]);
	}

	protected function afterRun(): void
	{
		AnalyticsService::documentCreated($this->succeeded);
	}

	private function announce(Document $document): void
	{
		$documentId = (int)$document->getId();
		if (Configuration::isActivityEnabled())
		{
			// Best-effort: a failure to log the event must not undo an already-created document.
			try
			{
				$this->eventLogService->record(EventTable::SCOPE_DOCUMENT, $documentId, 'created', $this->userId);
			}
			catch (\Throwable)
			{
			}
		}

		$this->scheduleDerivedProjections($documentId);
		$this->pushService->notifyDocumentCreated($document, $this->userId);
		$this->eventPublisher->emitLifecycle(
			OnDocumentLifecycleEvent::CREATED,
			$this->collectionId,
			[$documentId],
			initiatorId: $this->userId,
		);
	}

	/**
	 * The flag is cleared only after the search index is written, as for a copy of a document.
	 */
	private function scheduleDerivedProjections(int $documentId): void
	{
		$searchIndexService = $this->searchIndexService;
		$documentLinkIndexService = $this->documentLinkIndexService;
		$repository = $this->repository;

		Application::getInstance()->addBackgroundJob(static function () use (
			$documentId,
			$searchIndexService,
			$documentLinkIndexService,
			$repository,
		): void {
			try
			{
				$searchIndexService->indexDocument($documentId);
				$repository->clearDerivedStale([$documentId]);
			}
			catch (\Throwable)
			{
			}

			$documentLinkIndexService->rebuild($documentId);
		});
	}

	/**
	 * The rule insertRow() enforces, checked before the copy and the transaction: an article of the same
	 * base, in the tree, not archived and not in the recycle bin.
	 */
	private function isValidParent(int $parentId): bool
	{
		$parent = $this->repository->getMetaById($parentId, ['ID', 'COLLECTION_ID', 'IS_ARCHIVED'], useCache: false);

		return $parent !== null
			&& (int)$parent->getCollectionId() === $this->collectionId
			&& !$parent->getIsArchived()
			&& !$this->repository->isServiceDocument($parentId)
			&& !$this->recycleBinRepository->isInRecycleBin($parentId)
		;
	}

	private function error(string $message, string $code): Result
	{
		return (new Result())->addError(new Error($message, $code));
	}
}
