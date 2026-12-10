<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Sidebar;

use Bitrix\Main\Config\Feature;
use Bitrix\Main\Engine\CurrentUser;
use Bitrix\Note\Internal\Access\Service\DocumentAccessService;
use Bitrix\Note\Internal\Config\Feature\Templates;
use Bitrix\Note\Internal\Entity\Document\BreadcrumbAncestor;
use Bitrix\Note\Internal\Entity\RecycleBin\RecycleBinRecord;
use Bitrix\Note\Internal\Model\CollectionTable;
use Bitrix\Note\Internal\Model\Document;
use Bitrix\Note\Internal\Model\DocumentTable;
use Bitrix\Note\Internal\Model\FavoriteTable;
use Bitrix\Note\Internal\Repository\CollectionRepository;
use Bitrix\Note\Internal\Repository\DocumentRepository;
use Bitrix\Note\Internal\Repository\FavoriteRepository;
use Bitrix\Note\Internal\Repository\RecycleBinRepository;
use Bitrix\Note\Internal\Service\Document\BranchCardBuilder;
use Bitrix\Note\Internal\Service\Document\DocumentBacklinksSnapshotResolver;
use Bitrix\Note\Internal\Service\Document\DocumentLastChangeResolver;
use Bitrix\Note\Internal\Service\Document\DocumentSubscriptionStateResolver;
use Bitrix\Note\Internal\Service\Document\DocumentViewsSnapshotResolver;
use Bitrix\Note\Internal\Service\Document\RowEditRightsResolver;
use Bitrix\Note\Internal\Service\File\DocumentFilesMapService;
use Bitrix\Note\Internal\Service\Template\TemplateAccessWriter;
use Bitrix\Note\Internal\Service\Template\TemplatesCollection;
use Bitrix\Note\Internal\Service\User\AuthorResolver;
use Bitrix\Note\Public\Dto\ContentList\ContentState;
use Bitrix\Note\Public\Provider\CollaborationProvider;
use Bitrix\Note\Public\Provider\ContentList\CollectionStateResolver;
use Bitrix\Note\Public\Provider\ContentList\NodeContextResolver;
class DirectOpenContextService
{
	private const MAX_PARENT_CHAIN_DEPTH = 200;
	// The page listByParent answers a branch with, so "more" continues the level from the cursor given here.
	private const BRANCH_PAGE_SIZE = 50;

	private DocumentRepository $documentRepository;
	private CollectionRepository $collectionRepository;
	private RecycleBinRepository $recycleBinRepository;
	private AuthorResolver $authorResolver;
	private DocumentViewsSnapshotResolver $viewsSnapshotResolver;
	private DocumentLastChangeResolver $lastChangeResolver;
	private DocumentSubscriptionStateResolver $subscriptionStateResolver;
	private DocumentBacklinksSnapshotResolver $backlinksSnapshotResolver;
	private FavoriteRepository $favoriteRepository;
	private NodeContextResolver $nodeContextResolver;
	private CollectionStateResolver $collectionStateResolver;
	private DocumentFilesMapService $filesMapService;
	private BranchCardBuilder $cardBuilder;
	public function __construct(
		?DocumentRepository $documentRepository = null,
		?CollectionRepository $collectionRepository = null,
		?RecycleBinRepository $recycleBinRepository = null,
		?AuthorResolver $authorResolver = null,
		?DocumentViewsSnapshotResolver $viewsSnapshotResolver = null,
		?DocumentLastChangeResolver $lastChangeResolver = null,
		?DocumentSubscriptionStateResolver $subscriptionStateResolver = null,
		?DocumentBacklinksSnapshotResolver $backlinksSnapshotResolver = null,
		?FavoriteRepository $favoriteRepository = null,
		?NodeContextResolver $nodeContextResolver = null,
		?CollectionStateResolver $collectionStateResolver = null,
		?DocumentFilesMapService $filesMapService = null,
	)
	{
		$this->documentRepository = $documentRepository ?? new DocumentRepository();
		$this->collectionRepository = $collectionRepository ?? new CollectionRepository();
		$this->recycleBinRepository = $recycleBinRepository ?? new RecycleBinRepository();
		$this->authorResolver = $authorResolver ?? new AuthorResolver();
		// [#6] Same initial "who viewed" snapshot DocumentController bundles for the plain
		// getAction bootstrap — the direct-open (sidebar deep-link) path needs it too, since
		// both feed the same DocumentEditorComponent/ActivityLineComponent tree on the client.
		$this->viewsSnapshotResolver = $viewsSnapshotResolver ?? new DocumentViewsSnapshotResolver();
		// Same bundling rationale as viewsSnapshotResolver above, for the activity-line chip's
		// "last change" (author(s) + time).
		$this->lastChangeResolver = $lastChangeResolver ?? new DocumentLastChangeResolver();
		// Same bundling rationale again, for the subscription bell state.
		$this->subscriptionStateResolver = $subscriptionStateResolver ?? new DocumentSubscriptionStateResolver();
		// Same bundling once more, for the incoming-links counter. Without it the chip is
		// absent on first paint and pops in after its own request — the direct-open path feeds the
		// very same activity line as getAction.
		$this->backlinksSnapshotResolver = $backlinksSnapshotResolver ?? new DocumentBacklinksSnapshotResolver();
		$this->favoriteRepository = $favoriteRepository ?? new FavoriteRepository();
		// How much lies directly inside the document. The block of nested documents is drawn from it,
		// so it has to travel with the server-rendered page as well: a direct link never asks
		// getOpenContext, and without this the block was there only when the reader came from a list.
		$this->nodeContextResolver = $nodeContextResolver ?? new NodeContextResolver();
		// State of the base the document lies in: the path above the text names the base wherever
		// the document is read, but opens it only while the base itself is live.
		$this->collectionStateResolver = $collectionStateResolver ?? new CollectionStateResolver();
		$this->filesMapService = $filesMapService ?? new DocumentFilesMapService();
		$this->cardBuilder = new BranchCardBuilder();
	}

	public function resolve(int $documentId): ?array
	{
		$context = $this->buildContext($documentId);
		if ($context === null)
		{
			return null;
		}

		// State-aware and counted in one place on the server: how much lies inside, and - for a
		// deleted node - both dates of its deletion. Written onto the document payload, which is what
		// the editor reads, and beside it, which is what the open-context action answers with.
		$node = $this->nodeContextResolver->resolve($documentId, $this->getCurrentUserId());
		if (is_array($context['document'] ?? null))
		{
			$context['document'] = $node + $context['document'];

			// The same map DocumentController::getAction hands out: a direct link opens the editor from
			// this payload and would otherwise resolve every file of the document in a second request.
			if (!($context['document']['isTrashed'] ?? false))
			{
				$context['document']['files'] = (object)$this->filesMapService->build($documentId);
				(new SharedSectionReadService())->markOpened($this->getCurrentUserId(), $documentId);
			}
		}

		return $node + $context;
	}

	private function buildContext(int $documentId): ?array
	{
		if ($documentId <= 0)
		{
			return null;
		}

		$targetDocument = $this->documentRepository->getById($documentId);

		if ($targetDocument === null)
		{
			return null;
		}

		$trashRecord = $this->recycleBinRepository->getByDocumentId($documentId);
		if ($trashRecord !== null)
		{
			$userId = $this->getCurrentUserId();
			if (!DocumentAccessService::canViewInRecycleBin($userId, $trashRecord))
			{
				return null;
			}

			$canRestore = DocumentAccessService::canRestoreFromRecycleBin($userId, $trashRecord);
			$canHardDelete = DocumentAccessService::canHardDeleteFromRecycleBin($userId, $trashRecord);

			return $this->buildTrashedContext(
				$targetDocument,
				$documentId,
				$trashRecord,
				$canRestore,
				$canHardDelete,
			);
		}

		$collectionId = $targetDocument->getCollectionId();
		if ($collectionId <= 0)
		{
			return null;
		}

		$isTargetArchived = (bool)$targetDocument->getIsArchived();
		// A template is opened by the address of a document, but it stands outside any tree: nobody holds a
		// level on its system base, so it is read and edited by its own rows alone.
		$isTemplate = DocumentAccessService::resolveKind($documentId) === DocumentAccessService::KIND_TEMPLATE;
		if ($isTemplate && !Feature::isEnabled(Templates::class))
		{
			return null;
		}

		$snapshot = DocumentAccessService::getCurrentUserSnapshot(
			$documentId,
			$collectionId,
			$isTargetArchived,
			[DocumentAccessService::STATE_ARCHIVED],
		);
		if ($isTemplate)
		{
			return $snapshot['canView'] ? $this->buildTemplateContext($targetDocument, $documentId, $snapshot) : null;
		}

		if (!$snapshot['canViewCollection'])
		{
			if (!$snapshot['canView'])
			{
				return null;
			}

			return $this->buildSharedAccessContext($targetDocument, $documentId, $collectionId, $snapshot);
		}
		$canEditDocument = $snapshot['canEdit'];
		$canEditCollection = $snapshot['canEditCollection'];
		$canManagePermissions = $snapshot['canManagePermissions'];

		// archived target is hidden from the sidebar tree, so skip building expansion state for it
		$shouldExpandSidebarTree = !$isTargetArchived;
		$isTargetInTree = !$isTargetArchived && !$isTemplate;

		$ancestorIds = [];
		$ancestorPairs = [];
		if ($isTargetInTree)
		{
			$ancestorDocuments = $this->documentRepository->getDocumentPathToRoot(
				$documentId,
				self::MAX_PARENT_CHAIN_DEPTH,
			);
			foreach ($ancestorDocuments as $ancestorDocument)
			{
				if (!$ancestorDocument instanceof Document || $ancestorDocument->getIsArchived())
				{
					continue;
				}

				$ancestorId = (int)$ancestorDocument->getId();
				if ($ancestorId <= 0 || $ancestorDocument->getCollectionId() !== $collectionId)
				{
					continue;
				}

				$ancestorIds[] = $ancestorId;
				$ancestorPairs[] = new BreadcrumbAncestor(
					$ancestorId,
					(string)$ancestorDocument->getTitle(),
					$ancestorDocument->getEmoji(),
				);
			}
		}

		$expandedDocs = [];
		foreach ($ancestorIds as $ancestorId)
		{
			$expandedDocs[(string)$ancestorId] = true;
		}

		$branchParentIds = array_merge([null], $ancestorIds);
		// The node on the way to the document in each branch: the next ancestor, the document itself in the
		// last one. An archived document is not in the tree, so there is no way to it to keep.
		$chainIds = $isTargetInTree ? array_merge($ancestorIds, [$documentId]) : [];
		$branchDocumentsByKey = [];
		$branchCursors = [];
		$pinsByKey = [];

		foreach ($branchParentIds as $level => $parentId)
		{
			$branchKey = $this->branchKey($collectionId, $parentId);
			$branchDocuments = $this->documentRepository->getDocumentsByParent(
				$collectionId,
				$parentId,
				self::BRANCH_PAGE_SIZE + 1,
			);
			$hasNextPage = count($branchDocuments) > self::BRANCH_PAGE_SIZE;
			$branchDocuments = array_slice($branchDocuments, 0, self::BRANCH_PAGE_SIZE);
			$branchDocumentsByKey[$branchKey] = $branchDocuments;

			$last = end($branchDocuments);
			$branchCursors[$branchKey] = ($hasNextPage && $last instanceof Document)
				? ['position' => (int)$last->getPosition(), 'id' => (int)$last->getId()]
				: null
			;

			$chainId = $chainIds[$level] ?? null;
			$pageIds = array_map(static fn(Document $document): int => (int)$document->getId(), $branchDocuments);
			if ($hasNextPage && $chainId !== null && !in_array($chainId, $pageIds, true))
			{
				$pinsByKey[$branchKey] = ['id' => $chainId, 'parentId' => $parentId];
			}
		}

		// A node of the chain beyond the first page is pinned after it and leaves the cursor where it is:
		// "more" brings it again in its place, and the client merges rows by id.
		if ($pinsByKey !== [])
		{
			$pinIds = array_column($pinsByKey, 'id');
			$livePinIds = $this->documentRepository->findLiveIdsByFilter(
				['=COLLECTION_ID' => $collectionId],
				$pinIds,
				count($pinIds),
			);
			$pinnedById = [];
			foreach ($this->documentRepository->getMetaByIds($livePinIds) as $pinned)
			{
				$pinnedById[(int)$pinned->getId()] = $pinned;
			}

			foreach ($pinsByKey as $branchKey => $pin)
			{
				$pinned = $pinnedById[$pin['id']] ?? null;
				if ($pinned !== null && $this->toNullableInt($pinned->getParentId()) === $pin['parentId'])
				{
					$branchDocumentsByKey[$branchKey][] = $pinned;
				}
			}
		}

		$branchDocumentIds = [];
		$targetDocumentFromBranches = null;
		foreach ($branchDocumentsByKey as $branchDocuments)
		{
			foreach ($branchDocuments as $branchDocument)
			{
				$branchDocumentId = (int)$branchDocument->getId();
				if ($branchDocumentId <= 0)
				{
					continue;
				}

				$branchDocumentIds[$branchDocumentId] = true;
				if ($branchDocumentId === $documentId)
				{
					$targetDocumentFromBranches = $branchDocument;
				}
			}
		}

		$targetDocumentEntity = $targetDocumentFromBranches ?? $targetDocument;
		$targetDocumentId = (int)$targetDocumentEntity->getId();
		if ($isTargetInTree && !isset($branchDocumentIds[$targetDocumentId]))
		{
			return null;
		}

		// The same counts, stars and authors TreeProvider::getListByParent answers a branch with: a card
		// must not change when the reader comes to it through a link instead of through the tree.
		$cardIds = array_keys($branchDocumentIds);
		$childCountMap = $this->documentRepository->getChildrenCountMapByParentIds(
			$collectionId,
			$cardIds,
		);
		$favoriteIds = $this->favoriteRepository->findFavoriteEntityIds(
			$this->getCurrentUserId(),
			FavoriteTable::ENTITY_TYPE_DOCUMENT,
			$cardIds,
		);

		$rowsByKey = [];
		$authorIds = [];
		foreach ($branchParentIds as $parentId)
		{
			$branchKey = $this->branchKey($collectionId, $parentId);
			$rowsByKey[$branchKey] = [];
			foreach ($branchDocumentsByKey[$branchKey] ?? [] as $child)
			{
				if (!$child instanceof Document || (int)$child->getId() <= 0 || $child->getIsArchived())
				{
					continue;
				}

				$row = $child->collectValues();
				$rowsByKey[$branchKey][] = $row;
				$authorIds[] = (int)$row['CREATED_BY'];
			}
		}
		$authors = $this->authorResolver->resolve($authorIds);

		$allRows = $rowsByKey === [] ? [] : array_merge(...array_values($rowsByKey));
		$cards = (new RowEditRightsResolver())->apply(
			$this->getCurrentUserId(),
			$this->cardBuilder->build($allRows, $authors, $childCountMap, $favoriteIds),
		);
		$cardById = array_column($cards, null, 'id');

		$branches = [];
		foreach ($rowsByKey as $branchKey => $rows)
		{
			$branches[$branchKey] = array_map(static fn(array $row): array => $cardById[(int)$row['ID']], $rows);
		}

		$collectionName = '';
		$collectionEmoji = null;
		$collection = $this->collectionRepository->getById($collectionId);
		if ($collection !== null)
		{
			$collectionName = trim($collection->getName());
			$collectionEmoji = $collection->getEmoji();
		}

		$normalizedCollectionName = trim($collectionName);
		if ($normalizedCollectionName === '')
		{
			$normalizedCollectionName = '#' . $collectionId;
		}

		$userId = $this->getCurrentUserId();
		// The document is read through the ORM cache here (DocumentRepository::getById), so the
		// `canEnableCollaboration` this carries is a hint; the uncached verdict rides on
		// CollaborationSyncController::loadForCollaboration.
		$collabMeta = (new CollaborationProvider())->buildCollaborationMeta(
			$targetDocumentId,
			$collectionId,
			$userId,
			$canEditDocument,
			$targetDocument->getContentFormat(),
			$targetDocument->getMaterializedUptoId(),
		);

		$targetArchivedAt = $targetDocument->getArchivedAt();
		$targetDocumentPayload = [
			'id' => $targetDocumentId,
			'collectionId' => $collectionId,
			'collectionTitle' => $normalizedCollectionName,
			'collectionEmoji' => $collectionEmoji,
			'collectionState' => $this->collectionStateResolver->resolve($collectionId)->value,
			'canEdit' => $canEditDocument,
			'canEditCollection' => $canEditCollection,
			'canManagePermissions' => $canManagePermissions,
			'parentId' => $this->toNullableInt($targetDocumentEntity->getParentId()),
			'title' => $targetDocumentEntity->getTitle(),
			'emoji' => $targetDocument->getEmoji(),
			'isTitleDefault' => (bool)$targetDocument->getIsTitleDefault(),
			// Mirrors DocumentController::getAction so the activity-line "Создан …" fallback
			// works on the direct-open / server-render bootstrap path, not only via getAction.
			'createdAt' => $targetDocument->getCreatedAt()->format('c'),
			'contentFormat' => $targetDocument->getContentFormat(),
			'position' => $targetDocumentEntity->getPosition(),
			'isTemplate' => $isTemplate,
			'isArchived' => $isTargetArchived,
			'archivedAt' => $targetArchivedAt?->format('c'),
			'isTrashed' => false,
			'ancestors' => BreadcrumbAncestor::listToArray($ancestorPairs),
			'views' => $this->viewsSnapshotResolver->resolve($targetDocumentId),
			'lastChange' => $this->lastChangeResolver->resolve($targetDocumentId),
			// Nobody follows a template, so it has no bell to ask about.
			'subscription' => $this->subscriptionStateResolver->resolve(
				$isTemplate ? 0 : $targetDocumentId,
				$this->getCurrentUserId(),
			),
			'backlinks' => $this->backlinksSnapshotResolver->resolve($targetDocumentId),
			'isFavorite' => $this->isFavorite($targetDocumentId),
		];

		$yjsState = $targetDocument->getYjsState();
		if (
			$targetDocument->getContentFormat() === DocumentTable::CONTENT_FORMAT_YJS
			&& $yjsState !== null
			&& $yjsState !== ''
		)
		{
			$targetDocumentPayload['yjsState'] = $yjsState;
		}
		else
		{
			$targetDocumentPayload['markdown'] = $targetDocument->getMarkdown();
		}

		if ($collabMeta !== null)
		{
			$targetDocumentPayload['collaboration'] = $collabMeta;
		}

		$payload = [
			'selectedCollectionId' => $collectionId,
			'selectedDocId' => $targetDocumentId,
			'collections' => [
				[
					'id' => $collectionId,
					'name' => $normalizedCollectionName,
					'position' => 1,
					'canEditCollection' => $canEditCollection,
				],
			],
			'expandedDocs' => $expandedDocs,
			'branches' => $branches,
			'branchCursors' => $branchCursors,
			'document' => $targetDocumentPayload,
		];

		if ($shouldExpandSidebarTree)
		{
			$payload['expandedCollections'] = [(string)$collectionId => true];
		}

		return $payload;
	}

	private function buildSharedAccessContext(
		Document $document,
		int $documentId,
		int $collectionId,
		array $snapshot,
	): array
	{
		$canEdit = $snapshot['canEdit'];
		$userId = $this->getCurrentUserId();
		// Same ORM-cached read as the collection path above, so `canEnableCollaboration` is a hint here too.
		$collabMeta = (new CollaborationProvider())->buildCollaborationMeta(
			$documentId,
			$collectionId,
			$userId,
			$canEdit,
			$document->getContentFormat(),
			$document->getMaterializedUptoId(),
		);

		// Breadcrumb for a shared document: the container collection is a label only (no
		// collectionId — the crumb renders as plain text since the workspace is closed to this
		// user), and the ancestor chain stops at the first ancestor they may not see. parentId
		// follows the same rule, so it never points at a hidden document.
		$ancestors = (new AccessibleAncestorResolver($this->documentRepository))
			->resolve($documentId, $collectionId, $userId)
		;
		$parentId = (int)$document->getParentId();
		$visibleParentId = null;
		foreach ($ancestors as $ancestor)
		{
			if ($ancestor->id === $parentId)
			{
				$visibleParentId = $parentId;
				break;
			}
		}

		$collectionLabel = $this->resolveCollectionLabel($collectionId);
		$archivedAt = $document->getArchivedAt();
		$targetDocumentPayload = [
			'id' => $documentId,
			'canEdit' => $canEdit,
			'canEditCollection' => false,
			'canManagePermissions' => false,
			'sharedAccess' => true,
			'parentId' => $visibleParentId,
			'title' => $document->getTitle(),
			'emoji' => $document->getEmoji(),
			'isTitleDefault' => (bool)$document->getIsTitleDefault(),
			'createdAt' => $document->getCreatedAt()->format('c'),
			'contentFormat' => $document->getContentFormat(),
			'position' => $document->getPosition(),
			'isArchived' => (bool)$document->getIsArchived(),
			'archivedAt' => $archivedAt?->format('c'),
			'isTrashed' => false,
			'hasChildren' =>false,
			'collectionTitle' => $collectionLabel['title'],
			'collectionEmoji' => $collectionLabel['emoji'],
			// Container id for the accessible-tree namespace (children block / shared branches).
			// Not collectionId: that field is what would make the breadcrumb container clickable.
			'sharedCollectionId' => $collectionId,
			'ancestors' => BreadcrumbAncestor::listToArray($ancestors),
			'views' => $this->viewsSnapshotResolver->resolve($documentId),
			'lastChange' => $this->lastChangeResolver->resolve($documentId),
			'subscription' => $this->subscriptionStateResolver->resolve($documentId, $this->getCurrentUserId()),
			'backlinks' => $this->backlinksSnapshotResolver->resolve($documentId),
			'isFavorite' => $this->isFavorite($documentId),
		];

		$yjsState = $document->getYjsState();
		if (
			$document->getContentFormat() === DocumentTable::CONTENT_FORMAT_YJS
			&& $yjsState !== null
			&& $yjsState !== ''
		)
		{
			$targetDocumentPayload['yjsState'] = $yjsState;
		}
		else
		{
			$targetDocumentPayload['markdown'] = $document->getMarkdown();
		}

		if ($collabMeta !== null)
		{
			$targetDocumentPayload['collaboration'] = $collabMeta;
		}

		return [
			'selectedCollectionId' => null,
			'selectedDocId' => $documentId,
			'collections' => [],
			'expandedCollections' => [],
			'expandedDocs' => [],
			'branches' => [],
			'document' => $targetDocumentPayload,
		];
	}

	/**
	 * A template has no tree to open and no base to name: the document alone, with what its reader may do.
	 */
	private function buildTemplateContext(Document $document, int $documentId, array $snapshot): array
	{
		$userId = $this->getCurrentUserId();
		$canEdit = $snapshot['canEdit'];
		$collabMeta = (new CollaborationProvider())->buildCollaborationMeta(
			$documentId,
			(int)$document->getCollectionId(),
			$userId,
			$canEdit,
			$document->getContentFormat(),
			$document->getMaterializedUptoId(),
		);

		$targetDocumentPayload = [
			'id' => $documentId,
			'collectionTitle' => '',
			'collectionEmoji' => null,
			'collectionState' => ContentState::Live->value,
			'canEdit' => $canEdit,
			'canEditCollection' => false,
			'canManagePermissions' => false,
			'sharedAccess' => false,
			'parentId' => null,
			'title' => $document->getTitle(),
			'emoji' => $document->getEmoji(),
			'isTitleDefault' => (bool)$document->getIsTitleDefault(),
			'createdAt' => $document->getCreatedAt()->format('c'),
			'contentFormat' => $document->getContentFormat(),
			'position' => $document->getPosition(),
			'isTemplate' => true,
			'template' => [
				'isPublic' => (new TemplateAccessWriter())->isPublic([$documentId])[$documentId] ?? false,
				'canManage' => DocumentAccessService::canManageTemplate($userId, $documentId),
				'ownerId' => (int)$document->getCreatedBy(),
			],
			'isArchived' => false,
			'archivedAt' => null,
			'isTrashed' => false,
			'ancestors' => [],
			'views' => $this->viewsSnapshotResolver->resolve($documentId),
			'lastChange' => $this->lastChangeResolver->resolve($documentId),
			// Nobody follows a template, so it has no bell to ask about.
			'subscription' => $this->subscriptionStateResolver->resolve(0, $userId),
			'backlinks' => $this->backlinksSnapshotResolver->resolve($documentId),
			'isFavorite' => $this->isFavorite($documentId),
		];

		$yjsState = $document->getYjsState();
		if (
			$document->getContentFormat() === DocumentTable::CONTENT_FORMAT_YJS
			&& $yjsState !== null
			&& $yjsState !== ''
		)
		{
			$targetDocumentPayload['yjsState'] = $yjsState;
		}
		else
		{
			$targetDocumentPayload['markdown'] = $document->getMarkdown();
		}

		if ($collabMeta !== null)
		{
			$targetDocumentPayload['collaboration'] = $collabMeta;
		}

		return [
			'selectedCollectionId' => null,
			'selectedDocId' => $documentId,
			'collections' => [],
			'expandedCollections' => [],
			'expandedDocs' => [],
			'branches' => [],
			'document' => $targetDocumentPayload,
		];
	}

	/**
	 * @return array{title: string, emoji: string|null}
	 */
	private function resolveCollectionLabel(int $collectionId): array
	{
		if ($collectionId <= 0)
		{
			return ['title' => '', 'emoji' => null];
		}

		$row = CollectionTable::query()
			->setSelect(['NAME', 'EMOJI'])
			->where('ID', $collectionId)
			->setCacheTtl(60)
			->fetch()
		;

		return $row === false
			? ['title' => '', 'emoji' => null]
			: ['title' => trim((string)($row['NAME'] ?? '')), 'emoji' => $row['EMOJI'] ?? null]
		;
	}

	private function buildTrashedContext(
		Document $document,
		int $documentId,
		RecycleBinRecord $record,
		bool $canRestore = false,
		bool $canHardDelete = false,
	): array
	{
		$rawCollectionId = (int)$document->getCollectionId();
		$isTemplate = TemplatesCollection::isTemplates($rawCollectionId);
		// Presence of the base, not its state: an archived base keeps its row and its name.
		$hasCollection = false;
		$collectionTitle = '';
		$collectionEmoji = null;
		// The system base of a template is named nowhere; it never goes away, so a template is no orphan.
		if ($rawCollectionId > 0 && !$isTemplate)
		{
			$row = CollectionTable::query()
				->setSelect(['ID', 'NAME', 'EMOJI'])
				->where('ID', $rawCollectionId)
				->fetch()
			;
			if ($row !== false)
			{
				$hasCollection = true;
				$collectionTitle = (string)($row['NAME'] ?? '');
				$collectionEmoji = $row['EMOJI'] ?? null;
			}
		}

		$exposedCollectionId = $hasCollection ? $rawCollectionId : 0;
		$exposedCollectionTitle = $hasCollection ? $collectionTitle : '';

		$archivedAt = $document->getArchivedAt();
		$targetDocumentPayload = [
			'id' => $documentId,
			'collectionId' => $exposedCollectionId,
			'collectionTitle' => $exposedCollectionTitle,
			'collectionEmoji' => $hasCollection ? $collectionEmoji : null,
			'collectionState' => $this->collectionStateResolver->resolve($exposedCollectionId)->value,
			'canEdit' => false,
			'canEditCollection' => false,
			'parentId' => $this->toNullableInt($document->getParentId()),
			'title' => $document->getTitle(),
			'emoji' => $document->getEmoji(),
			'createdAt' => $document->getCreatedAt()->format('c'),
			'contentFormat' => $document->getContentFormat(),
			'position' => $document->getPosition(),
			'isTemplate' => $isTemplate,
			'isArchived' => (bool)$document->getIsArchived(),
			'archivedAt' => $archivedAt !== null ? $archivedAt->format('c') : null,
			'isTrashed' => true,
			'recycleBinId' => (int)$record->getId(),
			'trashedAt' => $record->getTrashedAt()->format('c'),
			'isOrphan' => !$hasCollection && !$isTemplate,
			'canRestore' => $canRestore,
			'canHardDelete' => $canHardDelete,
			'hasChildren' => false,
			'ancestors' => [],
			'views' => $this->viewsSnapshotResolver->resolve($documentId),
			'lastChange' => $this->lastChangeResolver->resolve($documentId),
			'subscription' => $this->subscriptionStateResolver->resolve($documentId, $this->getCurrentUserId()),
			'backlinks' => $this->backlinksSnapshotResolver->resolve($documentId),
			'isFavorite' => $this->isFavorite($documentId),
		];

		$yjsState = $document->getYjsState();
		if (
			$document->getContentFormat() === DocumentTable::CONTENT_FORMAT_YJS
			&& $yjsState !== null
			&& $yjsState !== ''
		)
		{
			$targetDocumentPayload['yjsState'] = $yjsState;
		}
		else
		{
			$targetDocumentPayload['markdown'] = $document->getMarkdown();
		}

		return [
			'selectedCollectionId' => null,
			'selectedDocId' => $documentId,
			'collections' => [],
			'expandedCollections' => [],
			'expandedDocs' => [],
			'branches' => [],
			'document' => $targetDocumentPayload,
		];
	}

	private function toNullableInt($value): ?int
	{
		if ($value === null || $value === '' || $value === false)
		{
			return null;
		}

		return (int)$value;
	}

	/**
	 * Star state of the opened document, bundled next to the bell state for the same
	 * reason: the header adopts it instead of asking for it on mount. Unknown means not starred.
	 */
	private function isFavorite(int $documentId): bool
	{
		return $this->favoriteRepository->findRow(
			$this->getCurrentUserId(),
			FavoriteTable::ENTITY_TYPE_DOCUMENT,
			$documentId,
		) !== null;
	}

	private function branchKey(int $collectionId, ?int $parentId): string
	{
		return $collectionId . ':' . ($parentId === null ? 'root' : (string)$parentId);
	}

	private function getCurrentUserId(): int
	{
		return (int)CurrentUser::get()->getId();
	}

}
