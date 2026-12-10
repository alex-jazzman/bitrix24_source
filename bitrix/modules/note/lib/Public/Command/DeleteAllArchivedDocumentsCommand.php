<?php

declare(strict_types=1);

namespace Bitrix\Note\Public\Command;

use Bitrix\Main\Command\AbstractCommand;
use Bitrix\Main\Result;
use Bitrix\Note\Internal\Entity\RecycleBin\RecycleBinRecord;
use Bitrix\Note\Internal\Repository\RecycleBinRepository;
use Bitrix\Note\Internal\Service\Access\UnavailableDocumentAccessRequestCloser;
use Bitrix\Note\Internal\Service\Search\SearchIndexService;
use Bitrix\Note\Public\Provider\DocumentProvider;

class DeleteAllArchivedDocumentsCommand extends AbstractCommand
{
	private readonly int $userId;
	private readonly DocumentProvider $provider;
	private readonly RecycleBinRepository $recycleBinRepository;
	private readonly SearchIndexService $searchIndexService;
	private readonly UnavailableDocumentAccessRequestCloser $accessRequestCloser;

	public function __construct(
		int $userId,
		?DocumentProvider $provider = null,
		?RecycleBinRepository $recycleBinRepository = null,
		?SearchIndexService $searchIndexService = null,
		?UnavailableDocumentAccessRequestCloser $accessRequestCloser = null,
	)
	{
		$this->userId = $userId;
		$this->provider = $provider ?? new DocumentProvider();
		$this->recycleBinRepository = $recycleBinRepository ?? new RecycleBinRepository();
		$this->searchIndexService = $searchIndexService ?? new SearchIndexService();
		$this->accessRequestCloser = $accessRequestCloser ?? new UnavailableDocumentAccessRequestCloser();
	}

	protected function execute(): Result
	{
		$result = new Result();

		// Provider returns archived rows in user's MANAGE-collections that are NOT yet in the bin.
		$archivedIds = $this->provider->listArchivedIdsForUserWithManageAccess($this->userId);
		if (empty($archivedIds))
		{
			$result->setData(['deletedCount' => 0]);

			return $result;
		}

		// The documents are locked and their access requests are closed in the same transaction as
		// the move: a request the trashed article can no longer answer must not survive it, and the
		// lock is what a concurrent grant on the same rows has to meet.
		$this->accessRequestCloser->closeAround($archivedIds, function () use ($archivedIds): void {
			$records = [];
			foreach ($archivedIds as $id)
			{
				$records[] = RecycleBinRecord::createForUserDelete($id, $this->userId);
			}

			// addBatch chunks INSERT IGNORE in 500-row batches; idempotent, so an already-trashed
			// document never gets a duplicate recycle-bin row.
			$this->recycleBinRepository->addBatch($records);
		});

		try
		{
			$this->searchIndexService->deindexDocuments($archivedIds);
		}
		catch (\Throwable)
		{
		}

		$result->setData(['deletedCount' => count($archivedIds)]);

		return $result;
	}
}
