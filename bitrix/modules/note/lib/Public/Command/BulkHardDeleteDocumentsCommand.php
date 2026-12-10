<?php

declare(strict_types=1);

namespace Bitrix\Note\Public\Command;

use Bitrix\Note\Public\Event\OnDocumentLifecycleEvent;
use Bitrix\Main\Application;
use Bitrix\Note\Internal\Service\Bulk\BulkAccessAggregator;
use Bitrix\Note\Internal\Service\Bulk\SelectionResolver;
use Bitrix\Note\Internal\Service\DomainEventPublisher;
use Bitrix\Note\Internal\Service\RecycleBin\HardDeleteService;

/**
 * Bulk hard-delete (empty from the recycle bin)
 * of a selection. Owner of the API-04 contract.
 *
 * With $withNested the server expands each selected node into its branch: after a
 * deleted branch collapses into one card the client no longer holds its composition, so the
 * single card in front of the user means the whole branch. Per-record hard-delete rights are
 * decided by BulkAccessAggregator via bulkComputeRecycleBinAcl
 * (canHardDelete): a live-collection entry needs MANAGE, an orphan needs trashedBy / portal
 * admin. Records the user cannot hard-delete land in skippedByAccessCount, they are not an error.
 *
 * Each chunk is deleted in its own transaction (DB-only cascade); the non-transactional cleanup
 * (CFile storage + search de-index) runs AFTER that chunk's commit so a rollback never leaves
 * orphaned files or a stale index — mirrors HardDeleteDocumentCommand / EmptyRecycleBinCommand.
 */
class BulkHardDeleteDocumentsCommand extends AbstractBulkCommand
{
	private readonly HardDeleteService $hardDeleteService;

	/**
	 * Templates among the deleted ids, told apart while their rows still exist: once deleted, nothing
	 * tells a template from an article any more.
	 *
	 * @var array<int, true>
	 */
	private array $templateIds = [];

	/**
	 * @param int[] $documentIds document ids the recycle-bin caller translated from recycleBinIds
	 */
	public function __construct(
		int $userId,
		array $documentIds,
		bool $withNested = false,
		?HardDeleteService $hardDeleteService = null,
		?SelectionResolver $selectionResolver = null,
		?BulkAccessAggregator $accessAggregator = null,
		?DomainEventPublisher $eventPublisher = null,
	)
	{
		parent::__construct(
			$userId,
			$documentIds,
			SelectionResolver::SECTION_RECYCLE,
			$withNested,
			$selectionResolver ?? new SelectionResolver(),
			$accessAggregator ?? new BulkAccessAggregator(),
			$eventPublisher ?? new DomainEventPublisher(),
		);
		$this->hardDeleteService = $hardDeleteService ?? new HardDeleteService();
	}

	protected function lifecycleReason(): ?string
	{
		return OnDocumentLifecycleEvent::HARD_DELETED;
	}

	protected function emitLifecycleForProcessed(array $processedDocumentIds): void
	{
		parent::emitLifecycleForProcessed(array_values(array_filter(
			$processedDocumentIds,
			fn($id): bool => !isset($this->templateIds[(int)$id]),
		)));
	}

	protected function applyChunk(array $documentIds): array
	{
		foreach ($this->eventDocumentRepository->findTemplateIds($documentIds) as $templateId)
		{
			$this->templateIds[$templateId] = true;
		}

		$preparedLinkChange = $this->hardDeleteService->prepareDelete($documentIds);
		$connection = Application::getConnection();
		$connection->startTransaction();
		try
		{
			$cleanupPayload = $this->hardDeleteService->deleteByDocumentIds($documentIds, $preparedLinkChange);
			$connection->commitTransaction();
		}
		catch (\Throwable $e)
		{
			$connection->rollbackTransaction();
			throw $e;
		}

		// Post-commit, outside any transaction: file storage + search index.
		$this->hardDeleteService->runPostCommitCleanup(
			$cleanupPayload['fileIds'],
			$cleanupPayload['documentIds'],
		);

		return ['processedIds' => $documentIds];
	}
}
