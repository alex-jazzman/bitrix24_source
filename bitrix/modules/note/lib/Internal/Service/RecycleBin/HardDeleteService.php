<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\RecycleBin;

use Bitrix\Main\Diag\LoggerFactory;
use Bitrix\Note\Internal\Access\Service\DocumentAccessService;
use Bitrix\Note\Internal\Configuration;
use Bitrix\Note\Internal\Integration\Disk\DiskGateway;
use Bitrix\Note\Internal\Integration\Disk\DiskMirrorGateway;
use Bitrix\Note\Internal\Integration\Im\ImNotificationGateway;
use Bitrix\Note\Internal\Repository\DocumentFileLinkRepository;
use Bitrix\Note\Internal\Repository\DocumentLinkRepository;
use Bitrix\Note\Internal\Repository\DocumentRepository;
use Bitrix\Note\Internal\Repository\DocumentSearchRepository;
use Bitrix\Note\Internal\Repository\DocumentUpdateRepository;
use Bitrix\Note\Internal\Repository\DocumentVersionRepository;
use Bitrix\Note\Internal\Repository\DocumentViewRepository;
use Bitrix\Note\Internal\Repository\EventAuthorRepository;
use Bitrix\Note\Internal\Repository\EventRepository;
use Bitrix\Note\Internal\Repository\FavoriteRepository;
use Bitrix\Note\Internal\Repository\ImportMapRepository;
use Bitrix\Note\Internal\Repository\RecycleBinRepository;
use Bitrix\Note\Internal\Repository\SubscriptionRepository;
use Bitrix\Note\Internal\Repository\TemplateRepository;
use Bitrix\Note\Internal\Repository\UnresolvedMentionRepository;
use Bitrix\Note\Internal\Service\Access\AccessRequestLifecycleCoordinator;
use Bitrix\Note\Internal\Service\Access\AccessRequestService;
use Bitrix\Note\Internal\Service\Access\SubtreeAclReconciler;
use Bitrix\Note\Internal\Service\File\FileDiskMirrorService;
use Bitrix\Note\Internal\Service\Link\DocumentLinkIndexService;
use Bitrix\Note\Internal\Service\Search\SearchIndexService;
use Psr\Log\LoggerInterface;
use Psr\Log\NullLogger;

class HardDeleteService
{
	/** @var array<int, array{DOCUMENT_ID: int, USER_ID: int, REQUEST_ID: string}> */
	private array $pendingAccessRequestResults = [];

	public function __construct(
		private readonly DocumentRepository $documentRepository = new DocumentRepository(),
		private readonly DocumentUpdateRepository $documentUpdateRepository = new DocumentUpdateRepository(),
		private readonly DocumentFileLinkRepository $documentFileLinkRepository = new DocumentFileLinkRepository(),
		private readonly ImportMapRepository $importMapRepository = new ImportMapRepository(),
		private readonly RecycleBinRepository $recycleBinRepository = new RecycleBinRepository(),
		private readonly UnresolvedMentionRepository $unresolvedMentionRepository = new UnresolvedMentionRepository(),
		private readonly EventRepository $eventRepository = new EventRepository(),
		private readonly EventAuthorRepository $eventAuthorRepository = new EventAuthorRepository(),
		private readonly DocumentVersionRepository $documentVersionRepository = new DocumentVersionRepository(),
		private readonly DocumentViewRepository $documentViewRepository = new DocumentViewRepository(),
		private readonly SubscriptionRepository $subscriptionRepository = new SubscriptionRepository(),
		private readonly FavoriteRepository $favoriteRepository = new FavoriteRepository(),
		private readonly ?DocumentSearchRepository $documentSearchRepository = null,
		private readonly SearchIndexService $searchIndexService = new SearchIndexService(),
		private readonly SubtreeAclReconciler $subtreeAclReconciler = new SubtreeAclReconciler(),
		private readonly DocumentLinkRepository $documentLinkRepository = new DocumentLinkRepository(),
		private readonly DocumentLinkIndexService $documentLinkIndexService = new DocumentLinkIndexService(),
		private readonly DiskGateway $diskGateway = new DiskGateway(),
		private readonly AccessRequestLifecycleCoordinator $accessRequestLifecycle
			= new AccessRequestLifecycleCoordinator(),
		private readonly AccessRequestService $accessRequestService = new AccessRequestService(),
		private readonly ImNotificationGateway $imNotificationGateway = new ImNotificationGateway(),
		private readonly TemplateRepository $templateRepository = new TemplateRepository(),
		private readonly FileDiskMirrorService $fileDiskMirrorService = new FileDiskMirrorService(),
		private ?LoggerInterface $logger = null,
	) {}

	/**
	 * Reads both directions of the link graph before the caller opens the delete transaction.
	 *
	 * @param int[] $documentIds
	 * @return array{affectedTargets: int[], mentionSourceIds: int[]}
	 */
	public function prepareDelete(array $documentIds): array
	{
		$normalized = array_values(array_unique(array_filter(
			array_map(static fn($id): int => (int)$id, $documentIds),
			static fn(int $id): bool => $id > 0,
		)));

		return [
			'affectedTargets' => $this->documentLinkRepository->collectTargetIdsBySources($normalized),
			'mentionSourceIds' => $this->documentLinkIndexService->collectMentionSourceIds($normalized),
		];
	}

	/**
	 * Cascade hard-delete for the given document ids — DB-only side effects.
	 *
	 * Order is fixed to avoid FK-style logical conflicts: dependents first, then the document,
	 * then the recycle-bin entry. Non-transactional side effects (CFile, search index) are
	 * intentionally NOT performed here — the caller MUST invoke {@see runPostCommitCleanup()}
	 * after a successful commit so a rollback never leaves orphaned files or a stale index.
	 *
	 * Transaction is the caller's responsibility (per MODULE.md).
	 *
	 * @param int[] $documentIds
	 * @param array{affectedTargets: int[], mentionSourceIds: int[]} $preparedLinkChange
	 * @return array{fileIds: int[], documentIds: int[]} payload to feed into runPostCommitCleanup()
	 */
	public function deleteByDocumentIds(array $documentIds, array $preparedLinkChange): array
	{
		$normalized = array_values(array_unique(array_filter(
			array_map(static fn($id): int => (int)$id, $documentIds),
			static fn(int $id): bool => $id > 0,
		)));
		if (empty($normalized))
		{
			return ['fileIds' => [], 'documentIds' => []];
		}
		$fileIds = $this->collectFileIds($normalized);
		// Switched off, the requests of the deleted articles are not touched at all: nothing is read here,
		// so the post-commit step has nobody to notify, and the rows are left for the TTL sweep.
		if (Configuration::isAccessRequestEnabled())
		{
			$this->pendingAccessRequestResults = array_merge(
				$this->pendingAccessRequestResults,
				$this->accessRequestService->findOpenByDocuments($normalized),
			);
		}

		// History cascade: this is the ONLY place b_note_event/b_note_event_author are ever
		// deleted (TTL cleanup does not touch them) — co-authors must go before their events.
		$eventIds = $this->eventRepository->getIdsByDocumentIds($normalized);
		$this->eventAuthorRepository->deleteByEventIds($eventIds);
		$this->eventRepository->deleteByDocumentIds($normalized);
		$this->documentVersionRepository->deleteByDocumentIds($normalized);
		$this->documentViewRepository->deleteByDocumentIds($normalized);
		// Subscriptions targeting the removed documents themselves - ancestor
		// subtree subscriptions elsewhere in the tree are unaffected (they never
		// referenced these ids).
		$this->subscriptionRepository->deleteByDocumentIds($normalized);
		// Favorite rows of every user pointing at the removed documents. Only physical
		// deletion clears them: the recycle bin and the archive keep the row and its position.
		$this->favoriteRepository->deleteByDocumentIds($normalized);

		$this->documentFileLinkRepository->deleteByDocumentIds($normalized);
		$this->unresolvedMentionRepository->deleteByDocumentIds($normalized);
		$this->documentUpdateRepository->deleteByDocumentIds($normalized);
		$this->importMapRepository->deleteByDocumentIds($normalized);
		DocumentAccessService::deleteByDocumentIds($normalized);
		// Access requests for an article that no longer exists: nobody can answer them, and until they
		// go they keep holding places under the cap on open requests of the people who asked - nothing
		// else ever frees those. Routed through the coordinator, so the notifications already sent are
		// withdrawn by the same task an ordinary close registers.
		$this->accessRequestLifecycle->closeByDeletedDocuments($normalized);
		// Separate cascade step: any hard-deleted document may itself be a subtree source,
		// whose DERIVED rows live on descendants and are addressed by SOURCE_DOCUMENT_ID — deleting by
		// DOCUMENT_ID above never reaches them. Routed through the reconciler choke-point.
		$this->subtreeAclReconciler->revokeSources($normalized);

		// Both ends of the link index. Collect the targets these sources point at BEFORE
		// the rows go — after the delete there is nobody left to name — then drop every outgoing row of
		// the removed sources in one statement and every incoming row pointing at them. This path must
		// NOT lean on content-repair the way an ordinary edit does: the source is being physically
		// removed, so a row left behind here would never be cleared. The batch DELETE runs inside the
		// caller's transaction and its failure propagates (rolling the delete back), never swallowed.
		// Only physical deletion clears the index; archiving and the recycle bin are reversible and are
		// filtered on the read instead.
		$this->documentLinkRepository->deleteBySourceIds($normalized);
		$this->documentLinkRepository->deleteByTargetIds($normalized);
		// One deduplicated fan-out over the union of affected targets (dispatched after commit), instead
		// of a signal per removed source.
		$this->documentLinkIndexService->notifyBacklinksChanged($preparedLinkChange['affectedTargets'] ?? []);
		$this->documentLinkIndexService->notifyPreparedMentionTargetsChanged(
			$preparedLinkChange['mentionSourceIds'] ?? [],
			$normalized,
		);

		// The row of a template goes with it.
		$this->templateRepository->deleteByDocumentIds($normalized);

		$this->documentRepository->deleteByIds($normalized);
		$this->recycleBinRepository->deleteByDocumentIds($normalized);

		return ['fileIds' => $fileIds, 'documentIds' => $normalized];
	}

	/**
	 * Best-effort post-commit cleanup of non-transactional side effects: file storage, search index
	 * and Disk attachments. Must be called only AFTER the surrounding DB transaction has committed,
	 * otherwise a rollback would resurrect DB rows whose files/index entries are already gone.
	 *
	 * @param int[] $fileIds
	 * @param int[] $documentIds
	 */
	public function runPostCommitCleanup(array $fileIds, array $documentIds): void
	{
		$this->finishAccessRequestCleanup($documentIds);

		// A file with a mirror on Disk goes through it; a b_file Disk failed to take is deleted directly.
		try
		{
			$this->fileDiskMirrorService->deleteFiles($fileIds);
		}
		catch (\Throwable $exception)
		{
			$this->warnFilesNotDeleted($fileIds, $exception);
		}

		if (!empty($documentIds))
		{
			try
			{
				$this->searchIndexService->deindexDocuments($documentIds);
			}
			catch (\Throwable)
			{
			}

			// The attachments of a document deleted for good are rows pointing at an entity that no
			// longer exists, and the projection sync would never see them again — it works off the text
			// of documents that still are. The files themselves stay on Disk: they were never ours (see
			// FileReachabilityService), only the attachment was.
			try
			{
				$this->diskGateway->detachAllForDocuments($documentIds);
			}
			catch (\Throwable)
			{
			}
		}
	}

	/**
	 * The documents are gone already; their files stay behind, and this record is all that tells about them.
	 *
	 * @param int[] $fileIds
	 */
	private function warnFilesNotDeleted(array $fileIds, \Throwable $exception): void
	{
		try
		{
			$this->logger ??= (new LoggerFactory())->createById(DiskMirrorGateway::LOGGER_ID, [], false)
				?? new NullLogger()
			;
			$this->logger->warning(
				'Hard delete: files of deleted documents were not deleted: fileIds={fileIds}, reason={reason}',
				['fileIds' => implode(',', $fileIds), 'reason' => $exception->getMessage()],
			);
		}
		catch (\Throwable)
		{
		}
	}

	/** @param int[] $documentIds */
	private function finishAccessRequestCleanup(array $documentIds): void
	{
		if (empty($this->pendingAccessRequestResults))
		{
			return;
		}

		$documentMap = array_fill_keys($documentIds, true);
		$remaining = [];
		foreach ($this->pendingAccessRequestResults as $request)
		{
			if (!isset($documentMap[$request['DOCUMENT_ID']]))
			{
				$remaining[] = $request;

				continue;
			}

			try
			{
				$this->imNotificationGateway->dropAccessRequestNotifications(
					$request['DOCUMENT_ID'],
					$request['USER_ID'],
					$request['REQUEST_ID'],
				);
				$this->imNotificationGateway->notifyRequester(
					$request['USER_ID'],
					$request['DOCUMENT_ID'],
					$request['REQUEST_ID'],
					'obsolete',
				);
			}
			catch (\Throwable $e)
			{
				\CEventLog::Add([
					'SEVERITY' => \CEventLog::SEVERITY_ERROR,
					'AUDIT_TYPE_ID' => 'NOTE_ACCESS_REQUEST_HARD_DELETE_NOTIFY_ERROR',
					'MODULE_ID' => 'note',
					'DESCRIPTION' => self::class . ': document ' . $request['DOCUMENT_ID']
						. ', requester ' . $request['USER_ID'] . ', request ' . $request['REQUEST_ID']
						. ' - ' . $e->getMessage(),
				]);
			}

			// The article is gone for good; an open "not enough rights" screen of it learns that its
			// request is closed and asks the server once more (AC-019).
			$this->accessRequestLifecycle->announceClosedWithoutGrant($request['DOCUMENT_ID'], $request['USER_ID']);
		}

		$this->pendingAccessRequestResults = $remaining;
	}

	/**
	 * @param int[] $documentIds
	 * @return int[]
	 */
	private function collectFileIds(array $documentIds): array
	{
		$rows = $this->documentFileLinkRepository->getByDocumentIds($documentIds);
		$ids = [];
		foreach ($rows as $row)
		{
			$fileId = (int)($row['FILE_ID'] ?? 0);
			if ($fileId > 0)
			{
				$ids[$fileId] = true;
			}
		}

		return array_keys($ids);
	}
}
