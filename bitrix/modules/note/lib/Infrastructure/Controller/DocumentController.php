<?php

declare(strict_types=1);

namespace Bitrix\Note\Infrastructure\Controller;

use Bitrix\Main\Command\Exception\CommandException;
use Bitrix\Main\Config\Feature;
use Bitrix\Main\Context;
use Bitrix\Main\Engine\ActionFilter\CloseSession;
use Bitrix\Main\Engine\ActionFilter\HttpMethod;
use Bitrix\Main\Engine\Controller;
use Bitrix\Main\Error;
use Bitrix\Main\Loader;
use Bitrix\Main\Localization\Loc;
use Bitrix\Main\Result;
use Bitrix\Main\SystemException;
use Bitrix\Main\Type\DateTime;
use Bitrix\Note\Internal\Access\Service\CollectionAccessService;
use Bitrix\Note\Internal\Access\Service\DocumentAccessService;
use Bitrix\Note\Internal\Config\Feature\TreeBranchesRename;
use Bitrix\Note\Internal\Configuration;
use Bitrix\Note\Internal\Entity\Document\BreadcrumbAncestor;
use Bitrix\Note\Internal\Exceptions\AccessDeniedException;
use Bitrix\Note\Internal\Exceptions\CollectionNotFoundException;
use Bitrix\Note\Internal\Exceptions\CollectionNotWritableException;
use Bitrix\Note\Internal\Exceptions\DocumentArchivedException;
use Bitrix\Note\Internal\Exceptions\DocumentDuplicateException;
use Bitrix\Note\Internal\Exceptions\DocumentInRecycleBinException;
use Bitrix\Note\Internal\Exceptions\DocumentNotFoundException;
use Bitrix\Note\Internal\Exceptions\InvalidEmojiException;
use Bitrix\Note\Internal\Exceptions\MainDocumentOperationException;
use Bitrix\Note\Internal\Exceptions\MoveAccessEscalationException;
use Bitrix\Note\Internal\Exceptions\MoveTargetArchivedException;
use Bitrix\Note\Internal\Exceptions\MoveTargetNotFoundException;
use Bitrix\Note\Internal\Integration\Disk\DiskGateway;
use Bitrix\Note\Internal\Repository\CollectionRepository;
use Bitrix\Note\Internal\Repository\DocumentRepository;
use Bitrix\Note\Internal\Repository\DocumentUpdateRepository;
use Bitrix\Note\Internal\Repository\FavoriteRepository;
use Bitrix\Note\Internal\Repository\RecycleBinRepository;
use Bitrix\Note\Internal\Model\Collection;
use Bitrix\Note\Internal\Model\Document;
use Bitrix\Note\Internal\Entity\RecycleBin\RecycleBinRecord;
use Bitrix\Note\Internal\Model\CollectionTable;
use Bitrix\Note\Internal\Model\DocumentTable;
use Bitrix\Note\Internal\Model\FavoriteTable;
use Bitrix\Note\Internal\Service\Access\AccessRequestLifecycleCoordinator;
use Bitrix\Note\Internal\Service\Access\AccessRequestRateLimitService;
use Bitrix\Note\Internal\Service\Access\AccessRequestRecipientResolver;
use Bitrix\Note\Internal\Service\Access\AccessRequestService;
use Bitrix\Note\Internal\Service\Document\DocumentBacklinksSnapshotResolver;
use Bitrix\Note\Internal\Service\Document\DocumentLastChangeResolver;
use Bitrix\Note\Internal\Service\Document\DocumentSubscriptionStateResolver;
use Bitrix\Note\Internal\Service\Document\DocumentViewsSnapshotResolver;
use Bitrix\Note\Internal\Service\Document\Position\MoveTargetGuard;
use Bitrix\Note\Internal\Service\Document\Position\PositionService;
use Bitrix\Note\Internal\Service\File\DocumentFilesMapService;
use Bitrix\Note\Internal\Service\History\ViewTrackingService;
use Bitrix\Note\Internal\Service\Bulk\BulkAccessAggregator;
use Bitrix\Note\Internal\Service\Bulk\SelectionResolver;
use Bitrix\Note\Infrastructure\Agent\Document\OwnedMoveContinuationScheduler;
use Bitrix\Note\Infrastructure\Controller\Param\DuplicateDocumentInput;
use Bitrix\Note\Internal\Service\Sidebar\AccessibleTreeService;
use Bitrix\Note\Internal\Service\Sidebar\DirectOpenContextService;
use Bitrix\Note\Internal\Service\Sidebar\SharedSectionReadService;
use Bitrix\Note\Internal\Service\Template\TemplateAccessWriter;
use Bitrix\Note\Internal\Service\Template\TemplatesCollection;
use Bitrix\Note\Public\Command\ArchiveAllInCollectionCommand;
use Bitrix\Note\Public\Command\ArchiveAllOwnedInCollectionCommand;
use Bitrix\Note\Public\Command\ArchiveDocumentCommand;
use Bitrix\Note\Public\Command\BulkArchiveDocumentsCommand;
use Bitrix\Note\Public\Command\BulkDeleteDocumentsCommand;
use Bitrix\Note\Public\Command\BulkMoveDocumentsCommand;
use Bitrix\Note\Public\Command\MoveSelectedDocumentsCommand;
use Bitrix\Note\Public\Command\BulkRestoreDocumentsCommand;
use Bitrix\Note\Public\Command\CreateDocumentCommand;
use Bitrix\Note\Public\Command\DeleteAllArchivedDocumentsCommand;
use Bitrix\Note\Public\Command\DeleteAllInCollectionCommand;
use Bitrix\Note\Public\Command\DeleteAllOwnedInCollectionCommand;
use Bitrix\Note\Public\Command\DeleteDocumentCommand;
use Bitrix\Note\Public\Command\DuplicateDocumentCommand;
use Bitrix\Note\Public\Command\MoveAllInCollectionCommand;
use Bitrix\Note\Public\Command\MoveAllOwnedInCollectionCommand;
use Bitrix\Note\Public\Command\MoveDocumentCommand;
use Bitrix\Note\Public\Command\RestoreAllArchivedDocumentsCommand;
use Bitrix\Note\Public\Command\RestoreDocumentCommand;
use Bitrix\Note\Public\Command\RestoreDocumentVersionCommand;
use Bitrix\Note\Public\Command\SetDocumentEmojiCommand;
use Bitrix\Note\Public\Command\UpdateDocumentCommand;
use Bitrix\Note\Public\Dto\ContentList\ContentState;
use Bitrix\Note\Public\Provider\BacklinkProvider;
use Bitrix\Note\Public\Provider\CollaborationProvider;
use Bitrix\Note\Public\Provider\CollectionProvider;
use Bitrix\Note\Public\Provider\ContentList\CollectionStateResolver;
use Bitrix\Note\Public\Provider\ContentList\LevelProvider;
use Bitrix\Note\Public\Provider\ContentList\NodeContextResolver;
use Bitrix\Note\Public\Provider\ContentList\SectionLevelPreloader;
use Bitrix\Note\Public\Provider\ContentList\SectionProvider;
use Bitrix\Note\Public\Provider\DocumentPathProvider;
use Bitrix\Note\Public\Provider\DocumentProvider;
use Bitrix\Note\Public\Provider\FeedProvider;
use Bitrix\Note\Public\Provider\Param\Document\DocumentLimits;
use Bitrix\Note\Public\Provider\TreeProvider;
use Bitrix\Note\Public\Provider\VersionProvider;
use Bitrix\Note\Public\Provider\ViewProvider;

class DocumentController extends Controller
{
	use LevelScopeTrait;

	// What requestAccess refuses with - the public error contract of the action (CONTRACT-AR-API).
	// The two refusals a service decides are named by that service's own constant.
	public const ERROR_ACCESS_REQUEST_UNAVAILABLE = 'NOTE_ACCESS_REQUEST_UNAVAILABLE';
	public const ERROR_ACCESS_REQUEST_ALREADY_HAS_ACCESS = 'NOTE_ACCESS_REQUEST_ALREADY_HAS_ACCESS';
	public const ERROR_ACCESS_REQUEST_NO_RECIPIENTS = 'NOTE_ACCESS_REQUEST_NO_RECIPIENTS';

	// How many times getPath decides access anew on a document that moved while its path was read.
	private const PATH_READ_ATTEMPTS = 3;

	protected function getDefaultPreFilters(): array
	{
		return array_merge(
			parent::getDefaultPreFilters(),
			[
				new ActionFilter\NoteAccess(),
			],
		);
	}

	public function configureActions(): array
	{
		return [
			// A copy may take tens of seconds on a document with hundreds of files; held open, the session
			// would queue every other request of the user behind it. Nothing on the path writes to it.
			'duplicate' => [
				'+prefilters' => [
					new CloseSession(),
				],
			],
			// Opening a request writes a row and registers a delivery, so it is not a readable
			// address, and CONTRACT-AR-API describes it as POST.
			'requestAccess' => [
				'+prefilters' => [
					new HttpMethod([HttpMethod::METHOD_POST]),
				],
			],
			'setEmoji' => [
				'+prefilters' => [
					new HttpMethod([HttpMethod::METHOD_POST]),
				],
			],
			// Writes the reader's mark, so it is not a readable address either.
			'markAccessibleTreeSeen' => [
				'+prefilters' => [
					new HttpMethod([HttpMethod::METHOD_POST]),
				],
			],
		];
	}

	public function createAction(
		int $collectionId,
		string $title,
		?int $parentId = null,
		string $markdown = ''
	): ?array
	{
		if (!$this->assertCollectionManageAccess($collectionId))
		{
			return null;
		}

		// Byte-precise limit (UTF-8): char-based Length cannot express it, mirrors REST V3 addAction.
		if ($markdown !== '' && strlen($markdown) > DocumentLimits::MAX_MARKDOWN_BYTES)
		{
			$this->addError(new Error(Loc::getMessage('NOTE_DOCUMENT_MARKDOWN_TOO_LARGE'), 'DOCUMENT_MARKDOWN_TOO_LARGE'));

			return null;
		}

		$contentFormat = $markdown !== '' ? DocumentTable::CONTENT_FORMAT_MD : DocumentTable::CONTENT_FORMAT_YJS;

		// The server names an untitled article in the language of the current hit, i.e. of its author.
		$titleDefault = trim($title) === '' && $markdown === '';
		if ($titleDefault)
		{
			$title = (string)Loc::getMessage('NOTE_DOCUMENT_UNTITLED_TITLE');
		}

		$userId = (int)$this->getCurrentUser()->getId();
		try
		{
			$result = (new CreateDocumentCommand(
				$collectionId,
				$parentId,
				$title,
				$markdown,
				$userId,
				$contentFormat,
				titleDefault: $titleDefault,
			))->run();
		}
		catch (CommandException $e)
		{
			// The state of the base is a server-side ban, so a direct call by id gets a named
			// refusal and not a generic failure.
			if ($e->getPrevious() instanceof CollectionNotWritableException)
			{
				$this->addError(new Error(
					(string)Loc::getMessage('NOTE_COLLECTION_READ_ONLY'),
					'NOTE_COLLECTION_READ_ONLY',
				));

				return null;
			}

			$this->addError(new Error(Loc::getMessage('NOTE_DOCUMENT_CREATE_ERROR')));

			return null;
		}
		catch (CollectionNotWritableException)
		{
			$this->addError(new Error(
				(string)Loc::getMessage('NOTE_COLLECTION_READ_ONLY'),
				'NOTE_COLLECTION_READ_ONLY',
			));

			return null;
		}
		catch (SystemException $e)
		{
			$this->addError(new Error(Loc::getMessage('NOTE_DOCUMENT_CREATE_ERROR')));

			return null;
		}

		$document = $result->getData()['document'] ?? null;
		if (!$document instanceof Document)
		{
			return null;
		}

		return $this->mapDocumentMeta($document);
	}

	/**
	 * Copies a document right under it from the markdown of the client's snapshot; the attachment sets come as
	 * one JSON string, see {@see DuplicateDocumentInput}.
	 *
	 * @return array|null meta of the copy with `affectedPositions`, `files` (originalFileId/fileId pairs),
	 *                    `skipped` and `markdownChecksum`
	 */
	public function duplicateAction(int $id, string $markdown, string $assets, string $snapshotMode): ?array
	{
		$existingDocument = (new DocumentProvider())->getMetaById($id);
		if ($existingDocument === null)
		{
			$this->addDuplicateError(DocumentDuplicateException::REASON_NOT_ALLOWED);

			return null;
		}

		$collectionId = (int)$existingDocument->getCollectionId();
		if (!$this->assertCollectionManageAccess($collectionId) || !$this->assertDocumentViewAccess($id, $collectionId))
		{
			return null;
		}

		$input = DuplicateDocumentInput::parse($assets, $snapshotMode);
		if ($input === null)
		{
			$this->addDuplicateError(DocumentDuplicateException::REASON_CONTENT_REJECTED);

			return null;
		}

		$userId = (int)$this->getCurrentUser()->getId();
		try
		{
			$data = (new DuplicateDocumentCommand(
				$id,
				$markdown,
				$input->fileIds,
				$input->diskObjectIds,
				$input->snapshotMode,
				$userId,
			))->run()->getData();
		}
		catch (CommandException $e)
		{
			$cause = $e->getPrevious();
			if ($cause instanceof CollectionNotWritableException)
			{
				$this->addError(new Error(
					(string)Loc::getMessage('NOTE_COLLECTION_READ_ONLY'),
					'NOTE_COLLECTION_READ_ONLY',
				));

				return null;
			}

			$this->addDuplicateError(
				$cause instanceof DocumentDuplicateException
					? $cause->getReason()
					: DocumentDuplicateException::REASON_FAILED
			);

			return null;
		}
		catch (SystemException)
		{
			$this->addDuplicateError(DocumentDuplicateException::REASON_FAILED);

			return null;
		}

		return $this->mapDocumentMeta($data['document']) + [
			'affectedPositions' => $data['affectedPositions'] ?? [],
			'files' => $data['files'] ?? [],
			'skipped' => $data['skipped'] ?? [],
			'markdownChecksum' => (string)($data['markdownChecksum'] ?? ''),
		];
	}

	/**
	 * A refusal a retry would not get past is told by its own code: the original cannot be copied from where it
	 * is now, or it is past the limits of a document. A busy branch gets its own code too, because a retry in a
	 * few seconds does pass. Every other reason, a rejected content included, is one generic failure.
	 */
	private function addDuplicateError(string $reason): void
	{
		$error = match ($reason)
		{
			DocumentDuplicateException::REASON_NOT_ALLOWED => new Error(
				(string)Loc::getMessage('NOTE_DOCUMENT_DUPLICATE_NOT_ALLOWED'),
				'NOTE_DOCUMENT_DUPLICATE_NOT_ALLOWED',
			),
			DocumentDuplicateException::REASON_TOO_LARGE => new Error(
				(string)Loc::getMessage('NOTE_DOCUMENT_DUPLICATE_TOO_LARGE', [
					'#MAX_SIZE#' => \CFile::FormatSize(DocumentLimits::MAX_MARKDOWN_BYTES),
					'#MAX_ATTACHMENTS#' => (string)DiskGateway::MAX_ATTACHMENTS_PER_DOCUMENT,
				]),
				'NOTE_DOCUMENT_DUPLICATE_TOO_LARGE',
			),
			DocumentDuplicateException::REASON_BRANCH_BUSY => new Error(
				(string)Loc::getMessage('NOTE_DOCUMENT_DUPLICATE_BRANCH_BUSY'),
				'NOTE_DOCUMENT_DUPLICATE_BRANCH_BUSY',
			),
			default => new Error(
				(string)Loc::getMessage('NOTE_DOCUMENT_DUPLICATE_ERROR'),
				'NOTE_DOCUMENT_DUPLICATE_ERROR',
			),
		};

		$this->addError($error);
	}

	public function updateAction(int $id, ?string $title = null): ?array
	{
		$existingDocument = (new DocumentProvider())->getMetaById($id, includeTemplates: true);
		if ($existingDocument === null || !$this->assertDocumentEditAccess($id, (int)$existingDocument->getCollectionId()))
		{
			return null;
		}

		// An empty rename returns the article to the untitled state, named in the language of the current hit.
		$titleDefault = $title !== null && trim($title) === '';
		if ($titleDefault)
		{
			$title = (string)Loc::getMessage('NOTE_DOCUMENT_UNTITLED_TITLE');
		}

		$userId = (int)$this->getCurrentUser()->getId();
		try
		{
			$result = (new UpdateDocumentCommand($id, $title, $userId, titleDefault: $titleDefault))->run();
		}
		catch (DocumentInRecycleBinException)
		{
			$this->addError(new Error(Loc::getMessage('NOTE_DOCUMENT_TRASHED'), 'DOCUMENT_TRASHED'));

			return null;
		}
		catch (DocumentArchivedException)
		{
			$this->addError(new Error(Loc::getMessage('NOTE_DOCUMENT_ARCHIVED')));

			return null;
		}
		catch (SystemException $e)
		{
			$this->addError(new Error(Loc::getMessage('NOTE_DOCUMENT_UPDATE_ERROR')));

			return null;
		}
		$document = $result->getData()['document'] ?? null;
		if (!$document instanceof Document)
		{
			return null;
		}

		return $this->mapDocumentMeta($document);
	}

	/**
	 * Sets the emoji of a document, or removes it with an empty value. The answer carries the stored value,
	 * so the tab that asked shows what the server kept.
	 *
	 * @return array{id: int, collectionId: int, emoji: string|null}|null
	 */
	public function setEmojiAction(int $id, ?string $emoji = null): ?array
	{
		$existingDocument = (new DocumentProvider())->getMetaById($id, includeTemplates: true);
		if ($existingDocument === null)
		{
			// A missing document is refused like a hidden one, or the answer tells which ids exist.
			$this->denyAccess();

			return null;
		}

		if (!$this->assertDocumentEditAccess($id, (int)$existingDocument->getCollectionId()))
		{
			return null;
		}

		$userId = (int)$this->getCurrentUser()->getId();
		try
		{
			$data = (new SetDocumentEmojiCommand($id, $emoji, $userId))->run()->getData();
		}
		catch (CommandException $e)
		{
			$this->addError($this->buildSetEmojiError($e->getPrevious()));

			return null;
		}
		catch (SystemException)
		{
			$this->addError($this->buildSetEmojiError(null));

			return null;
		}

		return [
			'id' => $id,
			'collectionId' => (int)$data['collectionId'],
			'emoji' => $data['emoji'] ?? null,
		];
	}

	private function buildSetEmojiError(?\Throwable $cause): Error
	{
		return match (true)
		{
			$cause instanceof DocumentInRecycleBinException => new Error(
				(string)Loc::getMessage('NOTE_DOCUMENT_TRASHED'),
				'DOCUMENT_TRASHED',
			),
			$cause instanceof DocumentArchivedException => new Error(
				(string)Loc::getMessage('NOTE_DOCUMENT_ARCHIVED'),
				'DOCUMENT_ARCHIVED',
			),
			$cause instanceof CollectionNotWritableException => new Error(
				(string)Loc::getMessage('NOTE_DOCUMENT_EMOJI_READ_ONLY'),
				'NOTE_COLLECTION_READ_ONLY',
			),
			$cause instanceof InvalidEmojiException => new Error(
				(string)Loc::getMessage('NOTE_DOCUMENT_EMOJI_INVALID'),
				'NOTE_EMOJI_INVALID',
			),
			default => new Error(
				(string)Loc::getMessage('NOTE_DOCUMENT_EMOJI_ERROR'),
				'NOTE_DOCUMENT_EMOJI_ERROR',
			),
		};
	}

	/**
	 * Moves a document and answers with where it now stands, its new path included, so the client
	 * redraws the header without reading the document again.
	 *
	 * `operationId` is the tab's name for this move: with it the tree push reaches the initiator too and
	 * carries the name back, so the tab that asked skips it and the initiator's other tabs apply it. It is
	 * admitted in the agreed shape only, as for restoreVersion, and untyped for the same reason: anything
	 * else counts as no name, and such a move goes out exactly as one nobody named.
	 *
	 * `withNested` = false moves the document alone: its children take its place first, and
	 * `childrenLifted` in the answer says whether there were any.
	 */
	public function moveAction(
		int $id,
		int $collectionId,
		?int $parentId = null,
		?int $position = null,
		$operationId = null,
		bool $withNested = true,
	): ?array
	{
		// A template reaches the command, which refuses it with its own error.
		$existingDocument = (new DocumentProvider())->getMetaById($id, includeTemplates: true);
		if ($existingDocument === null)
		{
			return null;
		}

		if (
			!$this->assertCollectionManageAccess($existingDocument->getCollectionId())
			|| !$this->assertCollectionManageAccess($collectionId)
		)
		{
			return null;
		}

		$userId = (int)$this->getCurrentUser()->getId();
		try
		{
			$result = (new MoveDocumentCommand(
				$id,
				$collectionId,
				$parentId,
				$position,
				$userId,
				withNested: $withNested,
				operationId: $this->normalizeOperationId($operationId),
			))->run();
		}
		catch (CommandException $e)
		{
			// AbstractCommand::run() wraps every exception thrown from execute() into a CommandException,
			// so the domain-typed exceptions arrive as its previous — unwrap to keep their typed handling.
			// Without this the escalation code never reaches the frontend (it degrades to a generic error).
			$cause = $e->getPrevious();
			if ($cause instanceof DocumentInRecycleBinException)
			{
				$this->addError(new Error(Loc::getMessage('NOTE_DOCUMENT_TRASHED'), 'DOCUMENT_TRASHED'));

				return null;
			}
			// The target codes tell the dialog that the chosen place is gone; the archived document itself is not.
			if ($cause instanceof MoveTargetArchivedException)
			{
				$this->addError(new Error(
					(string)Loc::getMessage('NOTE_DOCUMENT_MOVE_TARGET_ARCHIVED'),
					'NOTE_MOVE_TARGET_ARCHIVED',
				));

				return null;
			}
			if ($cause instanceof MoveTargetNotFoundException)
			{
				$this->addError(new Error(
					(string)Loc::getMessage('NOTE_DOCUMENT_MOVE_TARGET_NOT_FOUND'),
					'NOTE_MOVE_TARGET_NOT_FOUND',
				));

				return null;
			}
			if ($cause instanceof DocumentArchivedException)
			{
				$this->addError(new Error(Loc::getMessage('NOTE_DOCUMENT_ARCHIVED')));

				return null;
			}
			if ($cause instanceof CollectionNotWritableException)
			{
				// The receiving base is read-only in its state.
				$this->addError(new Error(
					(string)Loc::getMessage('NOTE_COLLECTION_READ_ONLY'),
					'NOTE_COLLECTION_READ_ONLY',
				));

				return null;
			}
			if ($cause instanceof MoveAccessEscalationException)
			{
				$this->addError(new Error(
					Loc::getMessage('NOTE_DOCUMENT_MOVE_ACCESS_ESCALATION'),
					PositionService::ERROR_MOVE_ACCESS_ESCALATION,
				));

				return null;
			}

			$this->addError(new Error(Loc::getMessage('NOTE_DOCUMENT_MOVE_ERROR')));

			return null;
		}
		catch (SystemException $e)
		{
			$this->addError(new Error(Loc::getMessage('NOTE_DOCUMENT_MOVE_ERROR')));

			return null;
		}
		$data = $result->getData();
		$document = $data['document'] ?? null;
		if (!$document instanceof Document)
		{
			return null;
		}

		$documentId = (int)$document->getId();
		// MoveDocumentCommand performed the single full read needed for the title — reuse it
		// here instead of issuing another getById.
		$fullDocument = $data['fullDocument'] ?? null;
		if (!$fullDocument instanceof Document)
		{
			return null;
		}

		$collectionIdOut = (int)$fullDocument->getCollectionId();
		$childrenCountMap = (new DocumentRepository())->getChildrenCountMapByParentIds(
			$collectionIdOut,
			[$documentId],
		);
		// The initiator holds MANAGE in the base the document landed in, so the path is the whole chain.
		$breadcrumbs = $this->buildBreadcrumbs($collectionIdOut, $fullDocument->getParentId(), false);

		return [
			'id' => $documentId,
			'collectionId' => $collectionIdOut,
			'parentId' => $fullDocument->getParentId(),
			'position' => $fullDocument->getPosition(),
			'title' => $fullDocument->getTitle(),
			'emoji' => $fullDocument->getEmoji(),
			'hasChildren' => isset($childrenCountMap[$documentId]),
			'affectedPositions' => $data['affectedPositions'] ?? [],
			'ancestors' => $breadcrumbs['ancestors'],
			'collectionTitle' => $breadcrumbs['collectionTitle'],
			'collectionEmoji' => $breadcrumbs['collectionEmoji'],
			'collectionState' => $breadcrumbs['collectionState'],
			'childrenLifted' => (bool)($data['childrenLifted'] ?? false),
		];
	}

	public function archiveAction(int $id, bool $withNested = true): ?array
	{
		$ownership = (new DocumentProvider())->getOwnershipInfo($id);
		if ($ownership === null || !$this->assertCollectionManageAccess($ownership['collectionId']))
		{
			return null;
		}

		$userId = (int)$this->getCurrentUser()->getId();
		try
		{
			(new ArchiveDocumentCommand($id, $userId, withNested: $withNested))->run();
		}
		catch (SystemException $e)
		{
			$this->addError(new Error(Loc::getMessage('NOTE_DOCUMENT_ARCHIVE_ERROR')));

			return null;
		}

		return ['id' => $id];
	}

	public function restoreAction(int $id): ?array
	{
		$ownership = (new DocumentProvider())->getOwnershipInfo($id);
		if ($ownership === null || !$this->assertCollectionManageAccess($ownership['collectionId']))
		{
			return null;
		}

		$userId = (int)$this->getCurrentUser()->getId();
		try
		{
			$result = (new RestoreDocumentCommand($id, $userId))->run();
		}
		catch (DocumentNotFoundException)
		{
			$this->addError(new Error(Loc::getMessage('NOTE_DOCUMENT_RESTORE_ERROR')));

			return null;
		}
		catch (SystemException $e)
		{
			$this->addError(new Error(Loc::getMessage('NOTE_DOCUMENT_RESTORE_ERROR')));

			return null;
		}

		$document = $result->getData()['document'] ?? null;
		if (!$document instanceof Document)
		{
			return null;
		}

		$response = $this->mapDocumentMeta($document);
		$restoredCollection = $result->getData()['restoredCollection'] ?? null;
		if ($restoredCollection instanceof Collection)
		{
			$response['restoredCollection'] = (new CollectionProvider())
				->mapCollectionForCurrentUser($restoredCollection)
			;
		}

		return $response;
	}

	public function restoreAllAction(): ?array
	{
		$userId = (int)$this->getCurrentUser()->getId();
		if ($userId <= 0)
		{
			return null;
		}

		try
		{
			$result = (new RestoreAllArchivedDocumentsCommand($userId))->run();
		}
		catch (SystemException $e)
		{
			$this->addError(new Error(Loc::getMessage('NOTE_DOCUMENT_RESTORE_ALL_ERROR')));

			return null;
		}

		$restoredCollections = $result->getData()['restoredCollections'] ?? [];
		$collectionProvider = new CollectionProvider();
		$mappedCollections = [];
		foreach ($restoredCollections as $restoredCollection)
		{
			if ($restoredCollection instanceof Collection)
			{
				$mappedCollections[] = $collectionProvider->mapCollectionForCurrentUser($restoredCollection);
			}
		}

		return [
			'restoredCount' => (int)($result->getData()['restoredCount'] ?? 0),
			'restoredCollections' => $mappedCollections,
		];
	}

	public function deleteAllArchivedAction(): ?array
	{
		$userId = (int)$this->getCurrentUser()->getId();
		if ($userId <= 0)
		{
			return null;
		}

		try
		{
			$result = (new DeleteAllArchivedDocumentsCommand($userId))->run();
		}
		catch (SystemException)
		{
			$this->addError(new Error(Loc::getMessage('NOTE_DOCUMENT_DELETE_ALL_ARCHIVED_ERROR')));

			return null;
		}

		return [
			'deletedCount' => (int)($result->getData()['deletedCount'] ?? 0),
		];
	}

	/**
	 * Read-only pre-count of the documents a bulk
	 * action would touch. Runs only the selection resolver (no access check, no mutation,
	 * no side effects) so the frontend can confirm the volume before acting.
	 *
	 * @param int[] $documentIds
	 */
	public function resolveBulkSelectionAction(array $documentIds, string $section, bool $withNested = false): ?array
	{
		$userId = (int)$this->getCurrentUser()->getId();
		if ($userId <= 0)
		{
			return null;
		}

		// Validate the section against the same whitelist the mutating bulk actions enforce
		// (plus recycle, which this read-only pre-count also serves via canRestore).
		if (!in_array(
			$section,
			[SelectionResolver::SECTION_ACTIVE, SelectionResolver::SECTION_ARCHIVE, SelectionResolver::SECTION_RECYCLE],
			true,
		))
		{
			$this->addError(new Error(Loc::getMessage('NOTE_BULK_INVALID_SECTION'), 'NOTE_BULK_INVALID_SECTION'));

			return null;
		}

		$rootIds = array_values(array_unique(array_filter(
			array_map(static fn($id): int => (int)$id, $documentIds),
			static fn(int $id): bool => $id > 0,
		)));
		if (empty($rootIds))
		{
			$this->addError(new Error(Loc::getMessage('NOTE_BULK_EMPTY_SELECTION'), 'NOTE_BULK_EMPTY_SELECTION'));

			return null;
		}

		$accessCodes = CollectionAccessService::buildUserAccessCodes($userId);
		$resolver = new SelectionResolver();
		$aggregator = new BulkAccessAggregator();

		// First narrow the selected roots to those the caller may actually act on (MANAGE on the
		// owning collection, or canRestore in the recycle bin). Roots-only resolve gives the
		// collection grouping the aggregator needs, without expanding subtrees yet.
		$rootResolution = $resolver->resolve($rootIds, $section, false);

		// The root count alone can exceed the cap (e.g. "select all loaded" over an infinite scroll).
		// The resolver already flags it with an empty expansion; report the cap straight away rather
		// than falling through to the empty-access branch, which would mislabel it as "0 / not over
		// limit". The count reflects what the caller itself submitted, so it leaks nothing about
		// foreign ids; hasNested stays false (no expansion was performed).
		if ($rootResolution['limitExceeded'])
		{
			return [
				'affectedCount' => 0,
				'limitExceeded' => true,
				'hasNested' => false,
			];
		}

		$accessibleRootIds = $aggregator->aggregate(
			$rootResolution['ids'],
			$rootResolution['byCollection'],
			$section,
			CollectionAccessService::LEVEL_MANAGE,
			$userId,
			$accessCodes,
			BulkAccessAggregator::RECYCLE_CAP_RESTORE,
		)['allowedIds'];

		// Nothing accessible: there is no subtree to expand and no cap to report, so the
		// structural flags stay false — the endpoint cannot be used to probe the existence,
		// child-presence or subtree size of foreign ids.
		if (empty($accessibleRootIds))
		{
			return [
				'affectedCount' => 0,
				'limitExceeded' => false,
				'hasNested' => false,
			];
		}

		// Compute the real pre-count over the accessible roots only. limitExceeded / hasNested
		// now describe exactly the caller's own accessible slice: an over-limit accessible
		// selection reports limitExceeded=true (with an empty expansion, per the resolver
		// contract), and neither flag exposes anything about inaccessible ids.
		$resolution = $resolver->resolve($accessibleRootIds, $section, $withNested);
		$access = $aggregator->aggregate(
			$resolution['ids'],
			$resolution['byCollection'],
			$section,
			CollectionAccessService::LEVEL_MANAGE,
			$userId,
			$accessCodes,
			BulkAccessAggregator::RECYCLE_CAP_RESTORE,
		);

		return [
			'affectedCount' => count($access['allowedIds']),
			'limitExceeded' => (bool)$resolution['limitExceeded'],
			'hasNested' => (bool)$resolution['hasNested'],
		];
	}

	/**
	 * Bulk archive of a tree selection (active section).
	 * Per-document MANAGE is decided inside the command; undeletable rows land in
	 * skippedByAccessCount, they are not an endpoint error.
	 *
	 * @param int[] $documentIds
	 */
	public function archiveManyAction(array $documentIds, bool $withNested = true): ?array
	{
		$userId = (int)$this->getCurrentUser()->getId();
		if ($userId <= 0)
		{
			return null;
		}

		$rootIds = $this->normalizeDocumentIds($documentIds);
		if (empty($rootIds))
		{
			$this->addError(new Error(Loc::getMessage('NOTE_BULK_EMPTY_SELECTION'), 'NOTE_BULK_EMPTY_SELECTION'));

			return null;
		}

		return $this->runBulkCommand(new BulkArchiveDocumentsCommand($userId, $rootIds, $withNested));
	}

	/**
	 * Bulk soft-delete of a tree selection from the
	 * active or archive section.
	 *
	 * @param int[] $documentIds
	 */
	public function deleteManyAction(array $documentIds, string $section, bool $withNested = true): ?array
	{
		$userId = (int)$this->getCurrentUser()->getId();
		if ($userId <= 0)
		{
			return null;
		}

		if (!in_array($section, [SelectionResolver::SECTION_ACTIVE, SelectionResolver::SECTION_ARCHIVE], true))
		{
			$this->addError(new Error(Loc::getMessage('NOTE_BULK_INVALID_SECTION'), 'NOTE_BULK_INVALID_SECTION'));

			return null;
		}

		$rootIds = $this->normalizeDocumentIds($documentIds);
		if (empty($rootIds))
		{
			$this->addError(new Error(Loc::getMessage('NOTE_BULK_EMPTY_SELECTION'), 'NOTE_BULK_EMPTY_SELECTION'));

			return null;
		}

		return $this->runBulkCommand(new BulkDeleteDocumentsCommand($userId, $rootIds, $section, $withNested));
	}

	/**
	 * Bulk restore of a tree selection from the archive
	 * section. Per-document MANAGE is decided inside the command; documents the user cannot
	 * manage land in skippedByAccessCount, they are not an endpoint error. Jointly selected
	 * parent/child pairs are restored top-down so the child re-attaches under its parent.
	 *
	 * The branch is what the interface offers, but withNested defaults to off all the same: the
	 * parameter was added to an action that already existed, and a caller from before it has to keep
	 * getting what it used to ask for. The client of this surface always sends the flag.
	 *
	 * @param int[] $documentIds
	 */
	public function restoreManyAction(array $documentIds, bool $withNested = false): ?array
	{
		$userId = (int)$this->getCurrentUser()->getId();
		if ($userId <= 0)
		{
			return null;
		}

		$rootIds = $this->normalizeDocumentIds($documentIds);
		if (empty($rootIds))
		{
			$this->addError(new Error(Loc::getMessage('NOTE_BULK_EMPTY_SELECTION'), 'NOTE_BULK_EMPTY_SELECTION'));

			return null;
		}

		// A card in the archive stands for its branch, exactly as it did when it was
		// archived; the composition is expanded on the server, the client does not hold it.
		return $this->runBulkCommand(
			new BulkRestoreDocumentsCommand(
				$userId,
				$rootIds,
				SelectionResolver::SECTION_ARCHIVE,
				null,
				$withNested,
			),
		);
	}

	/**
	 * Bulk move of selected roots (each with its subtree)
	 * into a target collection/parent. Requires MANAGE on the target collection (checked here)
	 * AND on every source document's collection (checked per document inside the command).
	 *
	 * Roots the user cannot manage, and roots whose target falls inside their own subtree, land
	 * in the outcome as skipped (partial success). Only when every root's target sits inside its
	 * own subtree is the request wholly unsatisfiable — that becomes NOTE_INVALID_TARGET.
	 *
	 * $selectedOnly picks the form of the move, not the right to make it: with it only the selected
	 * documents travel and everything else stays in the source collection. It is not about authorship
	 * and not tied to any one tab — "My articles" always sends it, "All documents" sends it whenever
	 * the "with nested" toggle is off. A target inside the selection makes the whole request
	 * unsatisfiable and is reported as NOTE_INVALID_TARGET.
	 *
	 * The target is refused as a whole before anything moves, with the codes of the single move: a parent
	 * that is gone, archived or in the recycle bin, a read-only base, and a move that would open the set to
	 * a subtree share (NOTE_MOVE_ACCESS_ESCALATION). `operationId` names the move as for moveAction.
	 *
	 * @param int[] $documentIds
	 */
	public function moveManyAction(
		array $documentIds,
		int $targetCollectionId,
		?int $targetParentId = null,
		bool $selectedOnly = false,
		$operationId = null,
	): ?array
	{
		$userId = (int)$this->getCurrentUser()->getId();
		if ($userId <= 0)
		{
			return null;
		}

		$rootIds = $this->normalizeDocumentIds($documentIds);
		if (empty($rootIds))
		{
			$this->addError(new Error(Loc::getMessage('NOTE_BULK_EMPTY_SELECTION'), 'NOTE_BULK_EMPTY_SELECTION'));

			return null;
		}

		$normalizedParentId = $this->normalizeMoveTarget($targetCollectionId, $targetParentId);
		if ($normalizedParentId === false)
		{
			return null;
		}

		$normalizedOperationId = $this->normalizeOperationId($operationId);
		try
		{
			$command = $selectedOnly
				? new MoveSelectedDocumentsCommand(
					$userId,
					$rootIds,
					$targetCollectionId,
					$normalizedParentId,
					operationId: $normalizedOperationId,
				)
				: new BulkMoveDocumentsCommand(
					$userId,
					$rootIds,
					$targetCollectionId,
					$normalizedParentId,
					operationId: $normalizedOperationId,
				)
			;
			$result = $command->run();
		}
		catch (SystemException $e)
		{
			if (!$this->addMoveRefusal($e))
			{
				$this->addError(new Error(Loc::getMessage('NOTE_BULK_ERROR'), 'NOTE_BULK_ERROR'));
			}

			return null;
		}

		if (!$result->isSuccess())
		{
			$this->addMoveErrors($result);

			return null;
		}

		$data = $result->getData();

		$outcome = $data['outcome'] ?? null;
		if (!is_array($outcome))
		{
			$this->addError(new Error(Loc::getMessage('NOTE_BULK_ERROR'), 'NOTE_BULK_ERROR'));

			return null;
		}

		if (($outcome['limitExceeded'] ?? false) === true)
		{
			$this->addError(new Error(Loc::getMessage('NOTE_BULK_LIMIT_EXCEEDED'), 'NOTE_BULK_LIMIT_EXCEEDED'));

			return null;
		}

		if (($data['invalidTargetForAll'] ?? false) === true)
		{
			$this->addError(new Error(Loc::getMessage('NOTE_INVALID_TARGET'), 'NOTE_INVALID_TARGET'));

			return null;
		}

		return ['outcome' => $outcome];
	}

	/**
	 * "Select all": archive every document of the
	 * active collection. The count is taken server-side over the whole collection structure.
	 */
	public function archiveAllInCollectionAction(int $collectionId): ?array
	{
		return $this->runAllInCollection($collectionId, true);
	}

	/**
	 * "Select all": soft-delete every document of the
	 * active collection. The count is taken server-side over the whole collection structure.
	 */
	public function deleteAllInCollectionAction(int $collectionId): ?array
	{
		return $this->runAllInCollection($collectionId, false);
	}

	private function runAllInCollection(int $collectionId, bool $archive): ?array
	{
		$userId = (int)$this->getCurrentUser()->getId();
		if ($userId <= 0)
		{
			return null;
		}

		if ((new CollectionRepository())->getById($collectionId) === null)
		{
			$this->addError(new Error(
				(string)Loc::getMessage('NOTE_COLLECTION_NOT_FOUND'),
				'NOTE_COLLECTION_NOT_FOUND',
			));

			return null;
		}

		// The documents of a deleted base are already in the bin; archiving them from here would
		// change what a restore brings back.
		if (!DocumentAccessService::isCollectionAlive($collectionId))
		{
			$this->addError(new Error(
				(string)Loc::getMessage('NOTE_COLLECTION_IN_RECYCLE_BIN'),
				'NOTE_COLLECTION_IN_RECYCLE_BIN',
			));

			return null;
		}

		if (!$this->assertCollectionManageAccess($collectionId))
		{
			return null;
		}

		$command = $archive
			? new ArchiveAllInCollectionCommand($collectionId, $userId)
			: new DeleteAllInCollectionCommand($collectionId, $userId)
		;

		return $this->runBulkCommand($command);
	}

	/**
	 * "Select all" on the "My articles" tab: archive every live document of the collection the
	 * calling user authored. The set is resolved on the server over the whole base, the rows the
	 * client happened to load do not take part in it.
	 */
	public function archiveAllOwnedInCollectionAction(int $collectionId): ?array
	{
		return $this->runAllOwnedInCollection($collectionId, true);
	}

	/**
	 * "Select all" on the "My articles" tab: soft-delete every live document of the collection the
	 * calling user authored.
	 */
	public function deleteAllOwnedInCollectionAction(int $collectionId): ?array
	{
		return $this->runAllOwnedInCollection($collectionId, false);
	}

	/**
	 * VIEW, not MANAGE: the tab belongs to everyone who sees the base, and whether a document may
	 * actually be archived or deleted is decided per document inside the command. A user without
	 * MANAGE gets an outcome with zeroes and a skippedByAccessCount — the partial success the whole
	 * bulk pipeline answers with, not NOTE_ACCESS_DENIED.
	 */
	private function runAllOwnedInCollection(int $collectionId, bool $archive): ?array
	{
		$userId = (int)$this->getCurrentUser()->getId();
		if ($userId <= 0)
		{
			return null;
		}

		if (!$this->collectionExists($collectionId))
		{
			$this->addError(new Error(
				(string)Loc::getMessage('NOTE_COLLECTION_NOT_FOUND'),
				'NOTE_COLLECTION_NOT_FOUND',
			));

			return null;
		}

		if (!$this->assertCollectionViewAccess($collectionId))
		{
			return null;
		}

		$command = $archive
			? new ArchiveAllOwnedInCollectionCommand($collectionId, $userId)
			: new DeleteAllOwnedInCollectionCommand($collectionId, $userId)
		;

		return $this->runBulkCommand($command);
	}

	/**
	 * How many documents "archive/delete all my articles" would touch in this base — the number the
	 * confirmation dialog prints. VIEW is the threshold: the count answers whether the set is
	 * visible, not whether the operation over it would go through.
	 *
	 * The shape is narrower than resolveBulkSelection's on purpose: a server-resolved set has no cap
	 * to exceed and no "with nested" toggle to describe.
	 */
	public function countOwnedInCollectionAction(int $collectionId): ?array
	{
		$userId = (int)$this->getCurrentUser()->getId();
		if ($userId <= 0)
		{
			return null;
		}

		if (!$this->assertCollectionViewAccess($collectionId))
		{
			return null;
		}

		return [
			'affectedCount' => (new DocumentRepository())->countLiveOwnedCollectionDocuments($collectionId, $userId),
		];
	}

	/**
	 * "Move everything to another base": every live article of the knowledge base goes under one parent
	 * of the target base, each with its whole subtree - the archived and trashed descendants of a live
	 * article included. An archived or trashed document with no live ancestor stays in the source base,
	 * and so does the collection entity itself; processedCount counts the live documents that moved.
	 */
	public function moveAllInCollectionAction(
		int $collectionId,
		int $targetCollectionId,
		?int $targetParentId = null,
		$operationId = null,
	): ?array
	{
		$userId = (int)$this->getCurrentUser()->getId();
		if ($userId <= 0)
		{
			return null;
		}

		if (!$this->assertMoveAllSource($collectionId, CollectionAccessService::LEVEL_MANAGE))
		{
			return null;
		}

		if ($targetCollectionId === $collectionId)
		{
			// The set would be the content of its own destination. Only here: the author-scoped move
			// below takes "lift all my articles to the root of this base" as a legitimate request.
			$this->addError(new Error(Loc::getMessage('NOTE_INVALID_TARGET'), 'NOTE_INVALID_TARGET'));

			return null;
		}

		$normalizedParentId = $this->normalizeMoveTarget($targetCollectionId, $targetParentId);
		if ($normalizedParentId === false)
		{
			return null;
		}

		return $this->runMoveAll(
			new MoveAllInCollectionCommand(
				$collectionId,
				$targetCollectionId,
				$normalizedParentId,
				$userId,
				operationId: $this->normalizeOperationId($operationId),
			),
			false,
		);
	}

	/**
	 * "Move all my articles to another base". VIEW on the source, for the same reason the rest of the
	 * tab asks for VIEW: what may actually be moved is decided per document inside the command. The
	 * target base may be the source one — lifting one's own articles to its root is a move like any
	 * other.
	 *
	 * @param bool $selectedOnly true (the default, the former behaviour) moves my articles alone and
	 *                           re-hangs the rest of their subtrees in the source; false moves my top
	 *                           articles together with everything below them.
	 */
	public function moveAllOwnedInCollectionAction(
		int $collectionId,
		int $targetCollectionId,
		?int $targetParentId = null,
		bool $selectedOnly = true,
		$operationId = null,
	): ?array
	{
		$userId = (int)$this->getCurrentUser()->getId();
		if ($userId <= 0)
		{
			return null;
		}

		if (!$this->assertMoveAllSource($collectionId, CollectionAccessService::LEVEL_VIEW))
		{
			return null;
		}

		$normalizedParentId = $this->normalizeMoveTarget($targetCollectionId, $targetParentId);
		if ($normalizedParentId === false)
		{
			return null;
		}

		return $this->runMoveAll(
			new MoveAllOwnedInCollectionCommand(
				$collectionId,
				$targetCollectionId,
				$normalizedParentId,
				$userId,
				deferralSink: new OwnedMoveContinuationScheduler(),
				operationId: $this->normalizeOperationId($operationId),
				withNested: !$selectedOnly,
			),
			true,
		);
	}

	/**
	 * How many live documents the base holds - the processedCount of "move the whole base", which
	 * carries the live articles and leaves a standalone archived or trashed document behind.
	 */
	public function countInCollectionAction(int $collectionId): ?array
	{
		$userId = (int)$this->getCurrentUser()->getId();
		if ($userId <= 0)
		{
			return null;
		}

		if (!$this->assertCollectionViewAccess($collectionId))
		{
			return null;
		}

		return ['affectedCount' => (new DocumentRepository())->countLiveInCollection($collectionId)];
	}

	private function assertMoveAllSource(int $collectionId, int $requiredLevel): bool
	{
		if (!$this->collectionExists($collectionId))
		{
			$this->addError(new Error(
				(string)Loc::getMessage('NOTE_COLLECTION_NOT_FOUND'),
				'NOTE_COLLECTION_NOT_FOUND',
			));

			return false;
		}

		$granted = $requiredLevel === CollectionAccessService::LEVEL_MANAGE
			? $this->assertCollectionManageAccess($collectionId)
			: $this->assertCollectionViewAccess($collectionId)
		;

		// Carrying documents away is a write into the source base, so an archived one is refused with
		// the same code an archived target is. The commands keep their own guard for other callers.
		return $granted && $this->assertCollectionWritable($collectionId);
	}

	private function assertCollectionWritable(int $collectionId): bool
	{
		try
		{
			CollectionAccessService::assertCollectionAcceptsWrites($collectionId);
		}
		catch (CollectionNotWritableException)
		{
			$this->addError(new Error(
				(string)Loc::getMessage('NOTE_COLLECTION_READ_ONLY'),
				'NOTE_COLLECTION_READ_ONLY',
			));

			return false;
		}

		return true;
	}

	/**
	 * The receiving end of a set move: a base that accepts writes, MANAGE on it, and a target parent
	 * that is a live document of that very base - not archived, not in the recycle bin and not the
	 * main document ({@see MoveTargetGuard}).
	 *
	 * @return int|null|false the normalized parent id, or false when the request was already refused
	 */
	private function normalizeMoveTarget(int $targetCollectionId, ?int $targetParentId): int|null|false
	{
		if (!$this->assertCollectionWritable($targetCollectionId))
		{
			return false;
		}

		if (!$this->hasCollectionLevel($targetCollectionId, CollectionAccessService::LEVEL_MANAGE))
		{
			$this->addError(new Error(Loc::getMessage('NOTE_ACCESS_DENIED'), 'NOTE_ACCESS_DENIED'));

			return false;
		}

		$normalizedParentId = $targetParentId !== null && $targetParentId > 0 ? $targetParentId : null;
		try
		{
			(new MoveTargetGuard())->assertLive($normalizedParentId, $targetCollectionId);
		}
		catch (\Throwable $e)
		{
			if (!$this->addMoveRefusal($e))
			{
				throw $e;
			}

			return false;
		}

		return $normalizedParentId;
	}

	/**
	 * The refusals a set move shares with the single one, under the same codes, whether they come from the
	 * check before the command or from the command itself, wrapped by AbstractCommand::run().
	 *
	 * @return bool false when the cause is none of them and nothing was added
	 */
	private function addMoveRefusal(\Throwable $e): bool
	{
		$cause = $e instanceof CommandException ? $e->getPrevious() : $e;

		$error = match (true)
		{
			$cause instanceof MoveTargetArchivedException => new Error(
				(string)Loc::getMessage('NOTE_DOCUMENT_MOVE_TARGET_ARCHIVED'),
				'NOTE_MOVE_TARGET_ARCHIVED',
			),
			$cause instanceof MoveTargetNotFoundException => new Error(
				(string)Loc::getMessage('NOTE_DOCUMENT_MOVE_TARGET_NOT_FOUND'),
				'NOTE_MOVE_TARGET_NOT_FOUND',
			),
			$cause instanceof DocumentInRecycleBinException => new Error(
				(string)Loc::getMessage('NOTE_DOCUMENT_TRASHED'),
				'DOCUMENT_TRASHED',
			),
			$cause instanceof MainDocumentOperationException => new Error(
				(string)Loc::getMessage('NOTE_INVALID_TARGET'),
				'NOTE_INVALID_TARGET',
			),
			$cause instanceof CollectionNotWritableException => new Error(
				(string)Loc::getMessage('NOTE_COLLECTION_READ_ONLY'),
				'NOTE_COLLECTION_READ_ONLY',
			),
			default => null,
		};
		if ($error === null)
		{
			return false;
		}

		$this->addError($error);

		return true;
	}

	/**
	 * The errors of a set move command, the escalation one with the user-facing text of the single move.
	 */
	private function addMoveErrors(Result $result): void
	{
		foreach ($result->getErrors() as $error)
		{
			if ($error->getCode() === PositionService::ERROR_MOVE_ACCESS_ESCALATION)
			{
				$error = new Error(
					(string)Loc::getMessage('NOTE_DOCUMENT_MOVE_ACCESS_ESCALATION'),
					PositionService::ERROR_MOVE_ACCESS_ESCALATION,
				);
			}

			$this->addError($error);
		}
	}

	/**
	 * Past runBulkCommand() on purpose: it reads nothing but ['outcome'] out of the command, and a set
	 * move answers with more — the errors of its own guards and the flag that says a tail went to the
	 * background.
	 */
	private function runMoveAll(\Bitrix\Main\Command\AbstractCommand $command, bool $withDeferredTail): ?array
	{
		try
		{
			$result = $command->run();
		}
		catch (SystemException $e)
		{
			if (!$this->addMoveRefusal($e))
			{
				$this->addError(new Error(Loc::getMessage('NOTE_BULK_ERROR'), 'NOTE_BULK_ERROR'));
			}

			return null;
		}

		if (!$result->isSuccess())
		{
			$this->addMoveErrors($result);

			return null;
		}

		$data = $result->getData();
		$outcome = $data['outcome'] ?? null;
		if (!is_array($outcome))
		{
			$this->addError(new Error(Loc::getMessage('NOTE_BULK_ERROR'), 'NOTE_BULK_ERROR'));

			return null;
		}

		if (($outcome['limitExceeded'] ?? false) === true)
		{
			$this->addError(new Error(Loc::getMessage('NOTE_BULK_LIMIT_EXCEEDED'), 'NOTE_BULK_LIMIT_EXCEEDED'));

			return null;
		}

		if (($data['invalidTargetForAll'] ?? false) === true)
		{
			$this->addError(new Error(Loc::getMessage('NOTE_INVALID_TARGET'), 'NOTE_INVALID_TARGET'));

			return null;
		}

		return $withDeferredTail
			? ['outcome' => $outcome, 'deferredTail' => (bool)($data['deferredTail'] ?? false)]
			: ['outcome' => $outcome]
		;
	}

	/**
	 * Runs a bulk command and normalizes its BulkOutcome (DTO-01) into the wire response.
	 * A resolved selection over the cap is surfaced as NOTE_BULK_LIMIT_EXCEEDED, not a
	 * zero-count success.
	 */
	private function runBulkCommand(\Bitrix\Main\Command\AbstractCommand $command): ?array
	{
		try
		{
			$outcome = $command->run()->getData()['outcome'] ?? null;
		}
		catch (SystemException)
		{
			$this->addError(new Error(Loc::getMessage('NOTE_BULK_ERROR'), 'NOTE_BULK_ERROR'));

			return null;
		}

		if (!is_array($outcome))
		{
			$this->addError(new Error(Loc::getMessage('NOTE_BULK_ERROR'), 'NOTE_BULK_ERROR'));

			return null;
		}

		if (($outcome['limitExceeded'] ?? false) === true)
		{
			$this->addError(new Error(Loc::getMessage('NOTE_BULK_LIMIT_EXCEEDED'), 'NOTE_BULK_LIMIT_EXCEEDED'));

			return null;
		}

		return ['outcome' => $outcome];
	}

	/**
	 * @param int[] $documentIds
	 * @return int[]
	 */
	private function normalizeDocumentIds(array $documentIds): array
	{
		return array_values(array_unique(array_filter(
			array_map(static fn($id): int => (int)$id, $documentIds),
			static fn(int $id): bool => $id > 0,
		)));
	}

	public function listArchivedAction(int $limit = 50, ?array $afterCursor = null): ?array
	{
		$userId = (int)$this->getCurrentUser()->getId();
		if ($userId <= 0)
		{
			return null;
		}

		$limit = max(1, min(200, $limit));
		$accessCodes = CollectionAccessService::buildUserAccessCodes($userId);

		return (new DocumentProvider())->getArchivedForUser($accessCodes, $userId, $limit, $afterCursor);
	}

	/**
	 * Knowledge bases that hold anything in the archive, with their counters. Alphabetical:
	 * freshness is not a task on this surface. The list of bases is paged like everything else here -
	 * the answer names the base it stopped at, and the next page is asked for from there.
	 *
	 * @param array{title: string, collectionId: int}|null $cursor
	 */
	public function archiveSectionsAction(?array $cursor = null): ?array
	{
		$userId = (int)$this->getCurrentUser()->getId();
		if ($userId <= 0)
		{
			return null;
		}

		$payload = (new SectionProvider())->getArchiveSections($userId, $cursor);
		$payload['levels'] = SectionLevelPreloader::forArchive($userId, $payload['sections']);

		return $payload;
	}

	/**
	 * One level of the archive: the top level of a section, or the archived children of one
	 * archived node.
	 *
	 * @param array{changedAt: string, id: int}|null $cursor
	 */
	public function archiveLevelAction(
		?int $collectionId = null,
		?int $parentId = null,
		?array $cursor = null,
		int $limit = LevelProvider::DEFAULT_LIMIT,
	): ?array
	{
		$userId = (int)$this->getCurrentUser()->getId();
		if ($userId <= 0)
		{
			return null;
		}

		$scopeCollectionId = $this->resolveLevelScopeCollectionId($collectionId, $parentId);
		if (
			$scopeCollectionId === self::LEVEL_SCOPE_CONFLICT
			|| !(
				$this->userCanViewCollection($userId, $scopeCollectionId)
				|| $this->userReachesArchiveByGrant($userId, $scopeCollectionId, $parentId)
			)
		)
		{
			$this->addError(new Error((string)Loc::getMessage('NOTE_ACCESS_DENIED')));

			return null;
		}

		return (new LevelProvider())->getArchiveLevel($userId, $scopeCollectionId, $parentId, $cursor, $limit);
	}

	/**
	 * The top level of several archive sections at once - the sections the reader scrolled to, past
	 * the ones whose content arrived with the list. Sections come up open, so asking for them one by
	 * one is one request per section, each with a bootstrap of the core of its own.
	 *
	 * The answer carries `levels` in the shape the section list carries it, so the client reads both
	 * with the same parser. A section it does not name is one there was nothing to answer for - see
	 * {@see SectionLevelPreloader::forArchiveCollections()} - and is asked for the usual way.
	 *
	 * @param int[] $collectionIds no more than SectionLevelPreloader::MAX_BATCH_COLLECTIONS answer
	 * @return array{levels: array<string, array{items: array, nextCursor: ?array}>}|null
	 */
	public function archiveLevelsAction(array $collectionIds, int $limit = LevelProvider::DEFAULT_LIMIT): ?array
	{
		$userId = (int)$this->getCurrentUser()->getId();
		if ($userId <= 0)
		{
			return null;
		}

		return ['levels' => SectionLevelPreloader::forArchiveCollections($userId, $collectionIds, $limit)];
	}

	/**
	 * One level of the live tree, in the shape the bin and the archive answer with: the rule
	 * of the tree is one for every list, the live one included. The order here is POSITION and not a
	 * date - in a live tree the order is the user's, set by dragging.
	 *
	 * @param array{position: int, id: int}|null $cursor
	 */
	public function levelAction(
		?int $parentId = null,
		?int $collectionId = null,
		?array $cursor = null,
		int $limit = LevelProvider::DEFAULT_LIMIT,
	): ?array
	{
		$userId = (int)$this->getCurrentUser()->getId();
		if ($userId <= 0)
		{
			return null;
		}

		// Inside a node the caller knows only the node: the knowledge base is read off the parent.
		$scopeCollectionId = $this->resolveLevelScopeCollectionId($collectionId, $parentId);
		if (
			$scopeCollectionId === self::LEVEL_SCOPE_CONFLICT
			|| !$this->userCanViewCollection($userId, $scopeCollectionId)
		)
		{
			$this->addError(new Error((string)Loc::getMessage('NOTE_ACCESS_DENIED')));

			return null;
		}

		return (new LevelProvider())->getLiveLevel($userId, $scopeCollectionId, $parentId, $cursor, $limit);
	}

	/**
	 * The other way into the archive of a knowledge base: a grant on something inside it. Archiving a
	 * document does not take away the access somebody was given to it, so their archive holds such
	 * documents as a section of their own base.
	 *
	 * The top level of that section is read by the grant itself, so asking for it is safe on its own -
	 * the answer is empty when there is nothing granted. A node, on the other hand, is read by its id
	 * alone, so the node itself has to be one the reader was granted.
	 */
	private function userReachesArchiveByGrant(int $userId, int $collectionId, ?int $parentId): bool
	{
		if ($collectionId <= 0 || $userId <= 0)
		{
			return false;
		}

		$codesPersonal = DocumentAccessService::personalCodes(
			CollectionAccessService::buildUserAccessCodes($userId),
		);
		if (empty($codesPersonal))
		{
			return false;
		}

		if ($parentId === null || $parentId <= 0)
		{
			return DocumentAccessService::userHasAnyGrant($codesPersonal);
		}

		return DocumentAccessService::filterGrantedDocumentIds([$parentId], $codesPersonal) !== [];
	}

	/**
	 * A base in the bin answers by the rule of the bin: its content is open to whoever may manage it
	 * there and to nobody else, so a level left in its ACL is not a way in. A base that has no row at
	 * all - the technical section, id 0 - is answered by the level as before.
	 */
	private function userCanViewCollection(int $userId, int $collectionId): bool
	{
		$state = DocumentAccessService::collectionState($collectionId);
		if ($state !== null && $state['trashed'])
		{
			return DocumentAccessService::canManageCollectionInRecycleBin($userId, $collectionId);
		}

		return CollectionAccessService::userHasLevel(
			$collectionId,
			$userId,
			CollectionAccessService::LEVEL_VIEW,
		);
	}

	public function deleteAction(int $id, bool $withNested = true): ?bool
	{
		// A collection's main document is deleted only via the owning collection's cascade,
		// never as a standalone document. Report it as "not found" so no transport can drop it
		// on its own (DeleteDocumentCommand enforces the same invariant one layer deeper).
		if ($id > 0 && (new DocumentRepository())->isMainDocument($id))
		{
			return null;
		}

		$ownership = (new DocumentProvider())->getOwnershipInfo($id);
		if ($ownership === null)
		{
			return null;
		}

		// The owner of a template holds no level on the system base: the template's own rule decides.
		if (TemplatesCollection::isTemplates((int)$ownership['collectionId']))
		{
			if (!DocumentAccessService::canManageTemplate((int)$this->getCurrentUser()->getId(), $id))
			{
				$this->denyAccess();

				return null;
			}
		}
		elseif (!$this->assertCollectionManageAccess($ownership['collectionId']))
		{
			return null;
		}

		$result = (new DeleteDocumentCommand(
			$id,
			(int)$this->getCurrentUser()->getId(),
			withNested: $withNested,
		))->run();

		return (bool)($result->getData()['success'] ?? false);
	}

	public function getAction(int $id): ?array
	{
		$document = (new DocumentProvider())->getById($id, includeTemplates: true);
		if ($document === null)
		{
			return null;
		}

		$decision = $this->resolveViewDecision($document);
		if (!$decision['canView'])
		{
			$this->denyAccess();

			return null;
		}

		$trashRecord = $decision['trashRecord'];
		if ($trashRecord !== null)
		{
			$userId = (int)$this->getCurrentUser()->getId();

			return $this->mapTrashedDocument(
				$document,
				$trashRecord,
				DocumentAccessService::canRestoreFromRecycleBin($userId, $trashRecord),
				DocumentAccessService::canHardDeleteFromRecycleBin($userId, $trashRecord),
			);
		}

		(new SharedSectionReadService())->markOpened((int)$this->getCurrentUser()->getId(), $id);

		return $this->mapDocument($document, $decision['snapshot']);
	}

	/**
	 * Where a document sits, without its content: the crumbs of the get payload plus the parent, for a
	 * client that has to redraw the path after a move it did not make. The document is read by its
	 * metadata only - neither markdown nor the YJS state - and the view decision is the one get takes:
	 * a refusal is a refusal, while a missing document and one in the recycle bin have no path at all.
	 *
	 * @return array{
	 *   documentId: int, parentId: int|null, collectionTitle: string, collectionEmoji: string|null,
	 *   collectionState: string, collectionId?: int,
	 *   ancestors: array<int, array{id: int, title: string, emoji: string|null}>, sharedCollectionId?: int,
	 * }|null
	 */
	public function getPathAction(int $id): ?array
	{
		$documentProvider = new DocumentProvider();
		$document = $documentProvider->getFreshMetaById($id, includeTemplates: true);

		for ($attempt = 0; $attempt < self::PATH_READ_ATTEMPTS; $attempt++)
		{
			if ($document === null)
			{
				return null;
			}

			$decision = $this->resolveViewDecision($document);
			if (!$decision['canView'])
			{
				$this->denyAccess();

				return null;
			}

			if ($decision['trashRecord'] !== null)
			{
				return null;
			}

			// The chain is walked above the place the decision was taken on and inside its base only.
			$breadcrumbs = $this->buildBreadcrumbs(
				(int)$document->getCollectionId(),
				$document->getParentId(),
				(bool)($decision['snapshot']['sharedAccess'] ?? false),
			);

			// A move that landed meanwhile makes that place a past one: the answer would describe where
			// the document no longer is, so the access is decided anew on where it stands now.
			$current = $documentProvider->getFreshMetaById($id, includeTemplates: true);
			if ($current !== null && $this->isSamePlace($document, $current))
			{
				return array_merge(
					[
						'documentId' => (int)$document->getId(),
						'parentId' => $document->getParentId(),
					],
					$breadcrumbs,
				);
			}

			$document = $current;
		}

		// A document that keeps moving under the read gets no path rather than one nobody checked.
		$this->denyAccess();

		return null;
	}

	/**
	 * Opening a document also answers with where it sits and what lies inside it. That is
	 * what feeds the screen inside a deleted or archived node and the "Documents inside" block on an
	 * ordinary page: the path is given whole, without folding the middle away - only a search card
	 * shortens it. The children counted are direct ones in the same state as the node itself, and a
	 * deleted node also names both dates of its deletion - the client cannot derive the second one.
	 */
	public function getOpenContextAction(int $id): ?array
	{
		// The size of the level and the dates of a deletion come with the context itself, so the
		// server-rendered page carries the same answer as this action.
		$context = (new DirectOpenContextService())->resolve($id);
		if ($context !== null)
		{
			(new ViewTrackingService())->track($id, (int)$this->getCurrentUser()->getId());

			return $context;
		}

		// With the request scenario off the refusal carries no code, and the client would show the
		// same message a plain empty answer gives it - so the lookup behind the refusal is not paid.
		if (!Configuration::isAccessRequestEnabled())
		{
			return null;
		}

		// The service answers with nothing for six different reasons and only one of them is a
		// refusal. A document that does not exist keeps the plain empty answer: a marked refusal
		// on it would turn the code into a way of enumerating ids.
		if ($this->isViewDeniedForExistingDocument($id))
		{
			$this->denyAccess();
		}

		return null;
	}

	public function listSharedWithMeAction(int $limit = 50, ?array $afterCursor = null): ?array
	{
		$userId = (int)$this->getCurrentUser()->getId();
		if ($userId <= 0)
		{
			return null;
		}

		$limit = max(1, min(200, $limit));
		$accessCodes = CollectionAccessService::buildUserAccessCodes($userId);

		return (new DocumentProvider())->getSharedWithMe($accessCodes, $limit, $afterCursor);
	}

	/**
	 * Documents reachable purely via document-level grants (no collection VIEW), newest grant first.
	 * Keyset over (sharedAt, id).
	 */
	public function listAccessibleTreeAction(int $limit = 50, ?array $afterCursor = null): ?array
	{
		$userId = (int)$this->getCurrentUser()->getId();
		if ($userId <= 0)
		{
			return null;
		}

		$limit = max(1, min(200, $limit));
		$accessCodes = CollectionAccessService::buildUserAccessCodes($userId);

		return (new AccessibleTreeService())->list($userId, $accessCodes, $limit, $afterCursor);
	}

	/**
	 * Every row of the "shared with me" section shared so far stops being new to the current user.
	 */
	public function markAccessibleTreeSeenAction(): ?array
	{
		$userId = (int)$this->getCurrentUser()->getId();
		if ($userId <= 0)
		{
			return null;
		}

		(new SharedSectionReadService())->markAllSeen($userId);

		return [];
	}

	/**
	 * Direct children of one document inside the accessible tree. listByParent cannot be
	 * reused: it gates on collection VIEW, which a document-grant recipient lacks by definition.
	 */
	public function listAccessibleChildrenAction(
		int $collectionId,
		int $parentId,
		int $limit = 50,
		?array $afterCursor = null,
	): ?array
	{
		$userId = (int)$this->getCurrentUser()->getId();
		if ($userId <= 0)
		{
			return null;
		}

		$limit = max(1, min(200, $limit));
		$accessCodes = CollectionAccessService::buildUserAccessCodes($userId);

		return (new AccessibleTreeService())->listChildren(
			$userId,
			$accessCodes,
			$collectionId,
			$parentId,
			$limit,
			$afterCursor,
		);
	}

	/**
	 * The remembered open branches of "Shared with me" restored in one call, see
	 * {@see AccessibleTreeService::listBranches()}.
	 *
	 * @param int[] $documentIds
	 */
	public function listAccessibleBranchesAction(array $documentIds = []): ?array
	{
		if (!Feature::isEnabled(TreeBranchesRename::class))
		{
			return ['branches' => [], 'gone' => [], 'deferred' => []];
		}

		$userId = (int)$this->getCurrentUser()->getId();
		if ($userId <= 0)
		{
			return null;
		}

		if (count($documentIds) > TreeProvider::BRANCHES_MAX)
		{
			$this->addError(new Error(
				(string)Loc::getMessage('NOTE_TREE_TOO_MANY_BRANCHES', ['#MAX#' => TreeProvider::BRANCHES_MAX]),
				'TOO_MANY_BRANCHES',
			));

			return null;
		}

		return (new AccessibleTreeService())->listBranches(
			$userId,
			CollectionAccessService::buildUserAccessCodes($userId),
			array_values(array_filter($documentIds, 'is_scalar')),
		);
	}

	public function getPermissionsAction(int $id): ?array
	{
		$document = (new DocumentProvider())->getMetaById($id);
		if ($document === null)
		{
			return null;
		}

		$collectionId = (int)$document->getCollectionId();
		if (!$this->assertDocumentPermissionsAccess($collectionId))
		{
			return null;
		}

		return [
			'documentId' => $id,
			'permissions' => DocumentAccessService::getDocumentPermissions($id),
		];
	}

	public function getMyAccessAction(int $id): array
	{
		$document = (new DocumentProvider())->getMetaById($id, includeTemplates: true);
		if ($document === null)
		{
			// Lost-access path: caller knows the document id but can no longer resolve it.
			// Return a fully-locked snapshot so the editor can tear down without leaking metadata.
			return [
				'documentId' => $id,
				'collectionId' => null,
				'canView' => false,
				'canEdit' => false,
				'canViewCollection' => false,
				'canEditCollection' => false,
				'canManagePermissions' => false,
				'sharedAccess' => true,
				'recycleBinId' => null,
				'trashedAt' => null,
				'canRestore' => false,
				'canHardDelete' => false,
				'isOrphan' => false,
				// The document does not resolve: the scenario is unavailable and the block tells
				// nothing further about it.
				'accessRequest' => ['available' => false, 'requested' => false, 'retryAfterSeconds' => 0],
			];
		}

		$collectionId = (int)$document->getCollectionId();

		// Trashed documents resolve access via the recycle-bin gate (mirrors getAction):
		// the author / trasher keep view access on an orphaned doc even after the source
		// collection — and thus the normal ACL path — is gone. Trashed docs are read-only.
		$trashRecord = (new RecycleBinRepository())->getByDocumentId($id);
		if ($trashRecord !== null)
		{
			$userId = (int)$this->getCurrentUser()->getId();
			$canView = DocumentAccessService::canViewInRecycleBin($userId, $trashRecord);
			$trashedAt = $trashRecord->getTrashedAt();

			// Action flags power the in-editor more-menu after a push-driven mode flip.
			// Outsiders get false-everything together with canView so they cannot enumerate trash rows.
			$canRestore = $canView && DocumentAccessService::canRestoreFromRecycleBin($userId, $trashRecord);
			$canHardDelete = $canView && DocumentAccessService::canHardDeleteFromRecycleBin($userId, $trashRecord);

			// Orphan-state mirrors mapTrashedDocument's logic — banner copy depends on it.
			$rawCollectionId = (int)$document->getCollectionId();
			// An orphan is a document with no base at all; a document of a deleted base is not one.
			$isOrphan = $rawCollectionId <= 0 || !$this->collectionExists($rawCollectionId);

			$payload = [
				'documentId' => $id,
				'collectionId' => null,
				'canView' => $canView,
				'canEdit' => false,
				'canViewCollection' => false,
				'canEditCollection' => false,
				'canManagePermissions' => false,
				'sharedAccess' => true,
				// Editor uses these to power the in-place restore banner after a cascade trash
				// arrives via NOTE_COLLECTION_{id} without a per-doc payload — record is already
				// loaded above, so this is a free exposure.
				'recycleBinId' => $canView ? (int)$trashRecord->getId() : null,
				'trashedAt' => $canView ? $trashedAt->format('Y-m-d H:i:s') : null,
				'canRestore' => $canRestore,
				'canHardDelete' => $canHardDelete,
				'isOrphan' => $canView && $isOrphan,
			];

			if (!$canView)
			{
				// A trashed document has nothing to request access to, so the scenario is unavailable.
				$payload['accessRequest'] = $this->buildAccessRequestState($id, documentIsLive: false);
			}

			return $payload;
		}

		$snapshot = DocumentAccessService::getCurrentUserSnapshot(
			$id,
			$collectionId,
			(bool)$document->getIsArchived(),
			[DocumentAccessService::STATE_ARCHIVED],
		);

		$canView = (bool)($snapshot['canView'] ?? false);
		// The state of the base travels with the rights: the page has to say which notice it is
		// showing, and without it the editor learns a new state only from a reload.
		$collectionState = $canView
			? (new CollectionStateResolver())->resolve($collectionId)->value
			: null
		;

		$payload = [
			'documentId' => $id,
			// Hide collection id when the user has no document access - same privacy rule as the REST read model.
			'collectionId' => $canView ? $collectionId : null,
			'canView' => $canView,
			'canEdit' => (bool)($snapshot['canEdit'] ?? false),
			'canViewCollection' => (bool)($snapshot['canViewCollection'] ?? false),
			'canEditCollection' => (bool)($snapshot['canEditCollection'] ?? false),
			'canManagePermissions' => (bool)($snapshot['canManagePermissions'] ?? false),
			'sharedAccess' => (bool)($snapshot['sharedAccess'] ?? true),
			'recycleBinId' => null,
			'trashedAt' => null,
			'canRestore' => false,
			'canHardDelete' => false,
			'isOrphan' => false,
			'collectionState' => $collectionState,
		];

		if (!$canView)
		{
			// An archived document is not requestable either, and availability has to predict the
			// answer of the request action: a button promising what the action refuses is worse
			// than no button.
			$payload['accessRequest'] = $this->buildAccessRequestState(
				$id,
				documentIsLive: !$document->getIsArchived(),
			);
		}

		return $payload;
	}

	/**
	 * Opens an access request for the current user. The notifications are handed to the background
	 * pass registered by the coordinator, so the answer never waits for the moderators to be written
	 * to and its time does not depend on how many of them there are.
	 *
	 * The order of the checks is the contract, not a convenience: everything that cannot reveal
	 * whether the article exists is asked first, and a missing article is refused exactly like an
	 * unavailable scenario. The rights are re-read here on every call - the flags the snapshot handed
	 * the client only decide whether a button is drawn.
	 */
	public function requestAccessAction(int $id): ?array
	{
		// Before everything else, so a switched-off scenario opens, schedules and resets nothing.
		if (!Configuration::isAccessRequestEnabled())
		{
			return $this->denyAccessRequest(self::ERROR_ACCESS_REQUEST_UNAVAILABLE);
		}

		if ($id <= 0 || !Loader::includeModule('im'))
		{
			return $this->denyAccessRequest(self::ERROR_ACCESS_REQUEST_UNAVAILABLE);
		}

		$document = (new DocumentProvider())->getMetaById($id);
		// Masked deliberately: a distinct "not found" would turn the action into a way of enumerating
		// article ids. A template is answered the same way: it has no rights of its own to ask for.
		if ($document === null || DocumentAccessService::resolveKind($id) === DocumentAccessService::KIND_TEMPLATE)
		{
			return $this->denyAccessRequest(self::ERROR_ACCESS_REQUEST_UNAVAILABLE);
		}

		if ((bool)$document->getIsArchived() || (new RecycleBinRepository())->getByDocumentId($id) !== null)
		{
			return $this->denyAccessRequest(self::ERROR_ACCESS_REQUEST_UNAVAILABLE);
		}

		$userId = (int)$this->getCurrentUser()->getId();
		$lifecycle = new AccessRequestLifecycleCoordinator();

		$snapshot = DocumentAccessService::getCurrentUserSnapshot($id, (int)$document->getCollectionId());
		if ($snapshot['canView'])
		{
			// Where the view came from - a personal row, a group, a department, the `*` policy - makes
			// no difference, and the wait is dropped because it was holding back a pointless request.
			$lifecycle->resetRateLimit($id, $userId);

			return $this->denyAccessRequest(self::ERROR_ACCESS_REQUEST_ALREADY_HAS_ACCESS);
		}

		if ((new AccessRequestService())->find($id, $userId) !== null)
		{
			// A repeat over an open request schedules nothing: the pass of the first one may already be
			// done, and a second registration would notify every moderator twice.
			return ['requested' => true];
		}

		$retryAfterSeconds = (new AccessRequestRateLimitService())->remainingSeconds($id, $userId, new DateTime());
		if ($retryAfterSeconds > 0)
		{
			return $this->denyAccessRequest(
				AccessRequestRateLimitService::ERROR_RATE_LIMITED,
				['retryAfterSeconds' => $retryAfterSeconds],
			);
		}

		// Before the audience and not after it: the cap is a read, its refusal is final, and walking
		// up to five thousand candidates for a request that will not be opened is the one cost a
		// sweep of article ids could still impose. The coordinator asks again under its lock, and
		// that answer is the one that decides.
		if ($lifecycle->hasReachedOpenRequestCap($userId))
		{
			return $this->denyAccessRequest(AccessRequestLifecycleCoordinator::ERROR_TOO_MANY_OPEN_REQUESTS);
		}

		// The full resolve(), not the cheap hasAnyRecipient(): an empty list is the refusal itself,
		// and this path is already the expensive one - a plain read never reaches it.
		if ((new AccessRequestRecipientResolver())->resolve($id, $userId) === [])
		{
			return $this->denyAccessRequest(self::ERROR_ACCESS_REQUEST_NO_RECIPIENTS);
		}

		$created = $lifecycle->createAndSchedule($id, $userId);
		if ($created->getErrorCollection()->getErrorByCode(
			AccessRequestLifecycleCoordinator::ERROR_ALREADY_HAS_ACCESS,
		) !== null)
		{
			$lifecycle->resetRateLimit($id, $userId);

			return $this->denyAccessRequest(self::ERROR_ACCESS_REQUEST_ALREADY_HAS_ACCESS);
		}

		return $created->isSuccess() ? ['requested' => true] : $this->answerFailedAccessRequest($created);
	}

	/**
	 * The answer to a create that did not go through. An existing request is not a failure at all:
	 * the pair got one between the read above and the lock, which ends the same way a plain repeat
	 * does.
	 */
	private function answerFailedAccessRequest(Result $created): ?array
	{
		$errors = $created->getErrorCollection();

		if ($errors->getErrorByCode(AccessRequestService::ERROR_REQUEST_EXISTS) !== null)
		{
			return ['requested' => true];
		}

		$rateLimited = $errors->getErrorByCode(AccessRequestRateLimitService::ERROR_RATE_LIMITED);
		if ($rateLimited !== null)
		{
			// Carried over as it is: the seconds were counted against the moment the refusal was made
			// under the lock, and counting them again here would answer about a different moment.
			return $this->denyAccessRequest(
				AccessRequestRateLimitService::ERROR_RATE_LIMITED,
				$rateLimited->getCustomData(),
			);
		}

		if ($errors->getErrorByCode(AccessRequestLifecycleCoordinator::ERROR_TOO_MANY_OPEN_REQUESTS) !== null)
		{
			// Its own code, not the retryable one: waiting changes nothing here, answering the
			// requests already open does, and only a distinct code lets the client say so.
			return $this->denyAccessRequest(AccessRequestLifecycleCoordinator::ERROR_TOO_MANY_OPEN_REQUESTS);
		}

		// Storage, lock or scheduling: nothing the requester can mend, and nothing that makes the
		// scenario unavailable for good either - hence the hint to offer a manual retry.
		return $this->denyAccessRequest(self::ERROR_ACCESS_REQUEST_UNAVAILABLE, ['retryable' => true]);
	}

	/**
	 * Lazy body fetch for the version-preview popup. IDOR: rights and
	 * body are resolved by the version's own DOCUMENT_ID (VersionProvider), never by the
	 * $documentId passed in — a mismatch is treated the same as "does not exist" (404).
	 */
	public function getVersionAction(int $documentId, int $versionId): ?array
	{
		try
		{
			$version = (new VersionProvider())->getVersionBody($versionId);
		}
		catch (DocumentNotFoundException)
		{
			Context::getCurrent()->getResponse()->setStatus(404);

			return null;
		}
		catch (AccessDeniedException)
		{
			Context::getCurrent()->getResponse()->setStatus(403);
			$this->denyAccess();

			return null;
		}

		if ($version['documentId'] !== $documentId)
		{
			// Requested documentId does not match the version's real owner — 404, not 403,
			// so the response does not confirm the version exists elsewhere.
			Context::getCurrent()->getResponse()->setStatus(404);

			return null;
		}

		return [
			'id' => $version['id'],
			'markdown' => $version['markdown'],
			'title' => $version['title'],
			'createdAt' => $version['createdAt'],
			// N-1 snapshot for the preview diff ('' when this is the first version).
			'previousMarkdown' => $version['previousMarkdown'],
			'previousTitle' => $version['previousTitle'],
			'files' => (object)(new DocumentFilesMapService())->build($documentId),
		];
	}

	/**
	 * Two snapshots of one document for a side-by-side comparison. Read-only: neither a snapshot
	 * nor an event is written here, and no restore right is asked for — a reader who cannot edit the
	 * document may still compare its versions.
	 *
	 * The owner of each version comes from its own row (VersionProvider), and reading the pair takes the
	 * right to read the document's content. A missing version or a version of another document than the
	 * requested one is 404, whatever the reader may do with that document; a pair of the requested
	 * document the reader may not read is 403.
	 */
	public function compareVersionsAction(int $documentId, int $leftVersionId, int $rightVersionId): ?array
	{
		if ($documentId <= 0 || $leftVersionId <= 0 || $rightVersionId <= 0)
		{
			Context::getCurrent()->getResponse()->setStatus(400);

			return null;
		}

		try
		{
			$pair = (new VersionProvider())->getVersionPair($documentId, $leftVersionId, $rightVersionId);
		}
		catch (DocumentNotFoundException)
		{
			Context::getCurrent()->getResponse()->setStatus(404);

			return null;
		}
		catch (AccessDeniedException)
		{
			Context::getCurrent()->getResponse()->setStatus(403);
			$this->denyAccess();

			return null;
		}

		// The client picked which side is the base and which is the target; the order it asked for
		// is the order it gets back.
		return [
			'left' => $pair['left'],
			'right' => $pair['right'],
		];
	}

	/**
	 * Restores document content to a past version's snapshot. Requires
	 * LEVEL_EDIT (server-checked, not just a disabled button). If the patch window is
	 * non-empty, rejects with 409 NOTE_RESTORE_DIRTY_WINDOW instead of silently discarding
	 * unsaved patches — the client is expected to compact() then retry (see SDD P1.T2).
	 *
	 * `operationId` is the client's name for this restore, echoed back in the overwrite push so the tab
	 * that asked for it can tell its own operation from a foreign write that landed first. It is not stored
	 * anywhere and it goes straight out into a notification channel, so only the agreed shape - 32 hex
	 * characters - travels on; anything else is treated as if the client had named nothing. Untyped for the
	 * same reason as the sync flags: the value comes off a request, where `operationId[]=x` arrives as an
	 * array, and a malformed name must cost the restore nothing.
	 */
	public function restoreVersionAction(int $documentId, int $versionId, $operationId = null): ?array
	{
		$document = (new DocumentProvider())->getMetaById($documentId, includeTemplates: true);
		if ($document === null)
		{
			Context::getCurrent()->getResponse()->setStatus(404);

			return null;
		}

		if (!$this->assertDocumentEditAccess($documentId, (int)$document->getCollectionId()))
		{
			Context::getCurrent()->getResponse()->setStatus(403);

			return null;
		}

		if ((new DocumentUpdateRepository())->hasAnyByDocumentId($documentId))
		{
			Context::getCurrent()->getResponse()->setStatus(409);
			$this->addError(new Error(Loc::getMessage('NOTE_RESTORE_DIRTY_WINDOW'), 'NOTE_RESTORE_DIRTY_WINDOW'));

			return null;
		}

		$userId = (int)$this->getCurrentUser()->getId();
		try
		{
			$result = (new RestoreDocumentVersionCommand(
				$documentId,
				$versionId,
				$userId,
				$this->normalizeOperationId($operationId),
			))->run();
		}
		catch (CommandException $e)
		{
			// AbstractCommand::run() is final and always wraps a thrown \Exception into a
			// CommandException — and RestoreDocumentVersionCommand nests OverwriteDocumentContentCommand,
			// so the real domain exception can be wrapped twice. Unwrap to the innermost cause
			// (mirrors Rest\V3\Controller\Document::mapDocumentDomainException).
			return $this->handleRestoreVersionFailure($this->unwrapCommandException($e));
		}

		// false: no documentContentOverwritten will follow, so the client reads the document itself.
		return [
			'success' => true,
			'contentPushed' => $result->getData()['contentPushed'],
		];
	}

	/**
	 * Activity feed of one document. Role visibility (MTX-01) is
	 * enforced by FeedProvider itself, before the caller's $types filter — the
	 * pre-filter narrows what is already visible, it never widens it.
	 */
	public function listFeedAction(
		int $documentId,
		array $types = [],
		int $limit = 50,
		?array $afterCursor = null,
	): ?array
	{
		try
		{
			return (new FeedProvider())->listByDocument($documentId, $types, $afterCursor, $limit);
		}
		catch (DocumentNotFoundException)
		{
			Context::getCurrent()->getResponse()->setStatus(404);

			return null;
		}
		catch (AccessDeniedException)
		{
			Context::getCurrent()->getResponse()->setStatus(403);
			$this->denyAccess();

			return null;
		}
	}

	/**
	 * "Who viewed the document" - list + unique counter. Plain
	 * LEVEL_VIEW, no role matrix (unlike listFeedAction): every viewer sees every
	 * other viewer.
	 */
	public function getViewsAction(int $documentId, int $limit = 50, ?array $afterCursor = null): ?array
	{
		try
		{
			return (new ViewProvider())->getViews($documentId, $limit, $afterCursor);
		}
		catch (DocumentNotFoundException)
		{
			Context::getCurrent()->getResponse()->setStatus(404);

			return null;
		}
		catch (AccessDeniedException)
		{
			Context::getCurrent()->getResponse()->setStatus(403);
			$this->denyAccess();

			return null;
		}
	}

	/**
	 * Documents linking to this one, keyset page. A missing document and a
	 * forbidden one answer alike — the list itself would otherwise tell the caller that some
	 * document exists behind the id.
	 *
	 * @param int|null $afterSourceId raw SOURCE_ID keyset cursor, echoed back as received
	 */
	public function getBacklinksAction(int $documentId, int $limit = 20, ?int $afterSourceId = null): ?array
	{
		try
		{
			return (new BacklinkProvider())->getSources($documentId, $limit, $afterSourceId);
		}
		catch (DocumentNotFoundException|AccessDeniedException)
		{
			return $this->denyBacklinks();
		}
	}

	/**
	 * Backlinks counter for the widget badge, capped at BacklinkProvider::COUNT_CAP.
	 */
	public function getBacklinksCountAction(int $documentId): ?array
	{
		try
		{
			return (new BacklinkProvider())->getCount($documentId);
		}
		catch (DocumentNotFoundException|AccessDeniedException)
		{
			return $this->denyBacklinks();
		}
	}

	/**
	 * The single refusal of both backlink actions: no document and no right are answered the same
	 * way, so the endpoints do not disclose whether the target exists.
	 */
	private function denyBacklinks(): ?array
	{
		Context::getCurrent()->getResponse()->setStatus(403);
		$this->denyAccess();

		return null;
	}

	/**
	 * The client's identifier for an operation (a restore, a move), on its way to a push channel the tabs
	 * of the document or the base listen on. It is echoed verbatim and never stored, so it is admitted only
	 * in the agreed shape - 32 hex characters - and anything else becomes "no identifier": an unnamed
	 * operation is still carried out, it just cannot be recognised by the tab that asked for it.
	 */
	private function normalizeOperationId(mixed $operationId): ?string
	{
		if (!is_string($operationId))
		{
			return null;
		}

		return preg_match('/^[0-9a-f]{32}$/i', $operationId) === 1 ? $operationId : null;
	}

	private function unwrapCommandException(\Throwable $e): \Throwable
	{
		while ($e instanceof CommandException && $e->getPrevious() !== null)
		{
			$e = $e->getPrevious();
		}

		return $e;
	}

	private function handleRestoreVersionFailure(\Throwable $cause): ?array
	{
		if ($cause instanceof DocumentNotFoundException)
		{
			Context::getCurrent()->getResponse()->setStatus(404);

			return null;
		}

		if ($cause instanceof DocumentInRecycleBinException)
		{
			Context::getCurrent()->getResponse()->setStatus(404);
			$this->addError(new Error(Loc::getMessage('NOTE_DOCUMENT_TRASHED'), 'DOCUMENT_TRASHED'));

			return null;
		}

		if ($cause instanceof DocumentArchivedException)
		{
			// Document exists and the request state is otherwise valid, but the archived
			// state blocks the operation — 409, same class of failure as the dirty-window
			// check above, and distinct from 200-with-body-error so the client does not
			// mistake this for a successful restore.
			Context::getCurrent()->getResponse()->setStatus(409);
			$this->addError(new Error(Loc::getMessage('NOTE_DOCUMENT_ARCHIVED'), 'DOCUMENT_ARCHIVED'));

			return null;
		}

		$this->addError(new Error(Loc::getMessage('NOTE_DOCUMENT_RESTORE_ERROR')));

		return null;
	}

	/**
	 * Full replacement of a document's manageable permissions.
	 * Each entry: { subjectCode, level: none|view|edit, scope?: document|subtree }. `scope` defaults
	 * to 'document'; 'subtree' is valid only with a positive level. Scope/level and feature-flag
	 * validation live in the service and surface here as error-collection entries.
	 *
	 * @param array<int, array{subjectCode: string, level: string, scope?: string}> $permissions
	 */
	public function savePermissionsAction(int $id, array $permissions = []): ?bool
	{
		// A template reaches the service, which refuses it with its own error code.
		$document = (new DocumentProvider())->getMetaById($id, includeTemplates: true);
		if ($document === null)
		{
			return null;
		}

		$collectionId = (int)$document->getCollectionId();
		if (!$this->assertDocumentPermissionsAccess($collectionId))
		{
			return null;
		}

		$result = DocumentAccessService::replaceDocumentPermissions(
			$id,
			$permissions,
			(int)$this->getCurrentUser()->getId(),
		);

		if (!$result->isSuccess())
		{
			$this->addErrors($result->getErrors());

			return null;
		}

		return true;
	}

	public function getTreeAction(int $collectionId): ?array
	{
		try
		{
			$result = (new TreeProvider())->getAccessibleTree($collectionId);
		}
		catch (CollectionNotFoundException)
		{
			return null;
		}
		catch (AccessDeniedException)
		{
			$this->denyAccess();

			return null;
		}

		return $result['items'];
	}

	public function listByCollectionAction(
		int $collectionId,
		bool $ownedByMe = false,
		int $limit = 50,
		?array $afterCursor = null,
		bool $rootsOnly = false,
	): ?array
	{
		$userId = (int)$this->getCurrentUser()->getId();
		if ($userId <= 0)
		{
			return null;
		}

		$limit = max(1, min(200, $limit));

		try
		{
			return (new DocumentProvider())->getListByCollection(
				$collectionId,
				$ownedByMe,
				$userId,
				$limit,
				$afterCursor,
				$rootsOnly,
			);
		}
		catch (CollectionNotFoundException)
		{
			$this->addError(new Error(
				(string)(Loc::getMessage('NOTE_COLLECTION_NOT_FOUND')),
				'COLLECTION_NOT_FOUND',
			));

			return null;
		}
		catch (AccessDeniedException)
		{
			$this->addError(new Error(
				(string)(Loc::getMessage('NOTE_ACCESS_DENIED')),
				'ACCESS_DENIED',
			));

			return null;
		}
	}

	public function listByParentAction(
		int $collectionId,
		?int $parentId = null,
		int $limit = 50,
		?int $afterPosition = null,
		?int $afterId = null,
	): ?array
	{
		if (!$this->assertCollectionViewAccess($collectionId))
		{
			return null;
		}

		return (new TreeProvider())->getListByParent($collectionId, $parentId, $limit, $afterPosition, $afterId);
	}

	/**
	 * The remembered branches of the sidebar restored in one call, see {@see TreeProvider::getBranches()}.
	 * Each base is checked inside, and a base the reader may not see is named in goneCollections rather
	 * than refused: the list is the browser's memory, and part of it going stale is the normal case.
	 *
	 * @param int[] $collectionIds
	 * @param array<int, array{id: int, collectionId: int}> $documents
	 * @param string[] $loaded
	 */
	public function listBranchesAction(array $collectionIds = [], array $documents = [], array $loaded = []): ?array
	{
		if (!Feature::isEnabled(TreeBranchesRename::class))
		{
			return ['branches' => [], 'gone' => [], 'goneCollections' => [], 'deferred' => []];
		}

		$collectionIds = array_values(array_filter($collectionIds, 'is_scalar'));
		$documents = array_values(array_filter($documents, 'is_array'));
		$loaded = array_values(array_filter($loaded, 'is_scalar'));
		if (
			count($collectionIds) + count($documents) > TreeProvider::BRANCHES_MAX
			|| count($loaded) > TreeProvider::BRANCHES_MAX
		)
		{
			$this->addError(new Error(
				(string)Loc::getMessage('NOTE_TREE_TOO_MANY_BRANCHES', ['#MAX#' => TreeProvider::BRANCHES_MAX]),
				'TOO_MANY_BRANCHES',
			));

			return null;
		}

		return (new TreeProvider())->getBranches($collectionIds, $documents, $loaded);
	}

	/**
	 * A branch opened with everything inside it, see {@see TreeProvider::getSubtree()}. $documentId null
	 * opens the base from its root.
	 */
	public function listSubtreeAction(
		int $collectionId,
		?int $documentId = null,
		int $cap = TreeProvider::SUBTREE_MAX_DOCUMENTS,
	): ?array
	{
		if (!Feature::isEnabled(TreeBranchesRename::class))
		{
			return ['branches' => [], 'expanded' => []];
		}

		if (!$this->assertCollectionViewAccess($collectionId))
		{
			return null;
		}

		return (new TreeProvider())->getSubtree($collectionId, $documentId, $cap);
	}

	private function mapDocumentMeta(Document $document): array
	{
		return [
			'id' => $document->getId(),
			'collectionId' => $document->getCollectionId(),
			'parentId' => $document->getParentId(),
			'title' => $document->getTitle(),
			'emoji' => $document->getEmoji(),
			'position' => $document->getPosition(),
			'isArchived' => $document->getIsArchived(),
			'isTitleDefault' => (bool)$document->getIsTitleDefault(),
		];
	}

	/**
	 * Bootstrap payload of one document — the contract getAction hands the editor. Optional keys are
	 * absent, not null, and the client tells the two apart: `collectionId` present means the crumb
	 * opens the workspace, `yjsState` vs `markdown` selects the content path.
	 *
	 * `collaboration.canEnableCollaboration` false means the document was overwritten and can never go
	 * back to the collaborative format, so the client must not ask for a promotion. Read through the ORM
	 * cache here, hence a hint (see CollaborationEligibility); the uncached verdict rides on
	 * CollaborationSyncController::loadForCollaboration.
	 *
	 * @param array{canEdit: bool, sharedAccess: bool, canEditCollection: bool, canManagePermissions: bool} $snapshot
	 * @return array{
	 *   id: int, canEdit: bool, canEditCollection: bool, canManagePermissions: bool, sharedAccess: bool,
	 *   isMain: bool, isTemplate: bool, parentId: int|null, title: string, isTitleDefault: bool,
	 *   contentFormat: string, position: int,
	 *   isArchived: bool, archivedAt: string|null, isTrashed: bool, recycleBinId: int|null,
	 *   trashedAt: string|null, isOrphan: bool, canRestore: bool,
	 *   createdBy: int, updatedBy: int, createdAt: string, updatedAt: string,
	 *   views: array<string, mixed>, lastChange: array<string, mixed>|null,
	 *   subscription: array<string, mixed>, collectionTitle: string, collectionEmoji?: string|null,
	 *   emoji: string|null, ancestors: array<int, array{id: int, title: string, emoji: string|null}>,
	 *   collectionId?: int, sharedCollectionId?: int,
	 *   yjsState?: string, markdown?: string|array,
	 *   collaboration?: array<string, mixed>,
	 * }
	 */
	private function mapDocument(Document $document, ?array $snapshot = null): array
	{
		$documentId = (int)$document->getId();
		$collectionId = (int)$document->getCollectionId();
		$userId = (int)$this->getCurrentUser()->getId();
		$isArchived = (bool)$document->getIsArchived();

		$snapshot ??= DocumentAccessService::getCurrentUserSnapshot(
			$documentId,
			$collectionId,
			$isArchived,
			[DocumentAccessService::STATE_ARCHIVED],
		);
		$isTemplate = TemplatesCollection::isTemplates($collectionId);
		$canEdit = $snapshot['canEdit'];
		// A template has no base anyone works in and no grants but its owner's and the visibility switch.
		$sharedAccess = !$isTemplate && $snapshot['sharedAccess'];
		$canEditCollection = !$isTemplate && $snapshot['canEditCollection'];
		$canManagePermissions = !$isTemplate && $snapshot['canManagePermissions'];

		$collabMeta = (new CollaborationProvider())->buildCollaborationMeta(
			$documentId,
			$collectionId,
			$userId,
			$canEdit,
			$document->getContentFormat(),
			$document->getMaterializedUptoId(),
		);

		$archivedAt = $document->getArchivedAt();

		$payload = [
			'id' => $document->getId(),
			'canEdit' => $canEdit,
			'canEditCollection' => $canEditCollection,
			'canManagePermissions' => $canManagePermissions,
			'sharedAccess' => $sharedAccess,
			'isMain' => (bool)$document->getIsMain(),
			'isTemplate' => $isTemplate,
			'parentId' => $document->getParentId(),
			'title' => $document->getTitle(),
			'emoji' => $document->getEmoji(),
			'isTitleDefault' => (bool)$document->getIsTitleDefault(),
			'contentFormat' => $document->getContentFormat(),
			'position' => $document->getPosition(),
			'isArchived' => $isArchived,
			'archivedAt' => $archivedAt !== null ? $archivedAt->format('c') : null,
			'isTrashed' => false,
			'recycleBinId' => null,
			'trashedAt' => null,
			'isOrphan' => false,
			'canRestore' => false,
			'createdBy' => $document->getCreatedBy(),
			'updatedBy' => $document->getUpdatedBy(),
			'createdAt' => $document->getCreatedAt()->format('c'),
			'updatedAt' => $document->getUpdatedAt()->format('c'),
			// [#6] Initial "who viewed" snapshot bundled with the bootstrap payload — the
			// views widget uses this as its base and skips its own getViews call on mount.
			'views' => (new DocumentViewsSnapshotResolver())->resolve($documentId),
			// Activity-line chip's "last change" — same bootstrap-bundling rationale as views above.
			'lastChange' => (new DocumentLastChangeResolver())->resolve($documentId),
			// Bell state — bundled so the bell skips its own getState request on mount. Nobody follows a
			// template, so it has no bell to ask about.
			'subscription' => (new DocumentSubscriptionStateResolver())->resolve(
				$isTemplate ? 0 : $documentId,
				$userId,
			),
			// Star state, bundled next to the bell for the same reason: the header adopts it
			// instead of asking for it on mount.
			'isFavorite' => $this->isFavorite($documentId, $userId),
			// Backlinks counter - same bootstrap-bundling rationale as views above.
			'backlinks' => (new DocumentBacklinksSnapshotResolver())->resolve($documentId),
		];

		if ($isTemplate)
		{
			// A template stands outside any tree, and its system base is named nowhere.
			$payload['collectionTitle'] = '';
			$payload['collectionEmoji'] = null;
			$payload['collectionState'] = ContentState::Live->value;
			$payload['ancestors'] = [];
			$payload['template'] = $this->mapTemplateInfo($documentId, (int)$document->getCreatedBy(), $userId);
		}
		else
		{
			$payload = array_merge(
				$payload,
				$this->buildBreadcrumbs($collectionId, $document->getParentId(), $sharedAccess),
			);
		}

		$yjsState = $document->getYjsState();
		if (
			$document->getContentFormat() === DocumentTable::CONTENT_FORMAT_YJS
			&& $yjsState !== null
			&& $yjsState !== ''
		)
		{
			$payload['yjsState'] = $yjsState;
		}
		else
		{
			$payload['markdown'] = $document->getMarkdown();
		}

		if ($collabMeta !== null)
		{
			$payload['collaboration'] = $collabMeta;
		}

		// The count getOpenContext answers with, by the rights of the reader: the block of nested documents
		// must not depend on whether the document was opened from the tree or by a link.
		$node = (new NodeContextResolver())->resolve($documentId, $userId);
		$payload['childCount'] = $node['childCount'];
		$payload['hasChildren'] = $node['hasChildren'];

		// An object even when empty: the client reads it as a map by file id.
		$payload['files'] = (object)(new DocumentFilesMapService())->build($documentId);

		return $payload;
	}

	/**
	 * @return array{isPublic: bool, canManage: bool, ownerId: int}
	 */
	private function mapTemplateInfo(int $templateId, int $ownerId, int $userId): array
	{
		return [
			'isPublic' => (new TemplateAccessWriter())->isPublic([$templateId])[$templateId] ?? false,
			'canManage' => DocumentAccessService::canManageTemplate($userId, $templateId),
			'ownerId' => $ownerId,
		];
	}

	private function mapTrashedDocument(
		Document $document,
		RecycleBinRecord $record,
		bool $canRestore,
		bool $canHardDelete = false,
	): array
	{
		$rawCollectionId = (int)$document->getCollectionId();
		$isTemplate = TemplatesCollection::isTemplates($rawCollectionId);
		// Presence of the base, not its state: an archived base is named in the bin on purpose,
		// and its documents are not orphans.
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

		$payload = [
			'id' => (int)$document->getId(),
			'canEdit' => false,
			'canEditCollection' => false,
			'canManagePermissions' => false,
			'sharedAccess' => false,
			'isTemplate' => $isTemplate,
			'parentId' => $document->getParentId(),
			'title' => $document->getTitle(),
			'emoji' => $document->getEmoji(),
			'contentFormat' => $document->getContentFormat(),
			'position' => $document->getPosition(),
			'isArchived' => (bool)$document->getIsArchived(),
			'archivedAt' => $document->getArchivedAt()?->format('c'),
			'isTrashed' => true,
			'recycleBinId' => (int)$record->getId(),
			'trashedAt' => $record->getTrashedAt()->format('c'),
			'isOrphan' => !$hasCollection && !$isTemplate,
			'canRestore' => $canRestore,
			'canHardDelete' => $canHardDelete,
			'createdBy' => $document->getCreatedBy(),
			'updatedBy' => $document->getUpdatedBy(),
			'createdAt' => $document->getCreatedAt()->format('c'),
			'updatedAt' => $document->getUpdatedAt()->format('c'),
			'collectionId' => $exposedCollectionId,
			'collectionTitle' => $exposedCollectionTitle,
			'collectionEmoji' => $hasCollection ? $collectionEmoji : null,
			'ancestors' => [],
			'views' => (new DocumentViewsSnapshotResolver())->resolve((int)$document->getId()),
			'lastChange' => (new DocumentLastChangeResolver())->resolve((int)$document->getId()),
			'subscription' => (new DocumentSubscriptionStateResolver())->resolve((int)$document->getId(), (int)$this->getCurrentUser()->getId()),
			'backlinks' => (new DocumentBacklinksSnapshotResolver())->resolve((int)$document->getId()),
			'isFavorite' => $this->isFavorite((int)$document->getId(), (int)$this->getCurrentUser()->getId()),
		];

		$yjsState = $document->getYjsState();
		if (
			$document->getContentFormat() === DocumentTable::CONTENT_FORMAT_YJS
			&& $yjsState !== null
			&& $yjsState !== ''
		)
		{
			$payload['yjsState'] = $yjsState;
		}
		else
		{
			$payload['markdown'] = $document->getMarkdown();
		}

		return $payload;
	}

	/**
	 * A base in the bin is governed by one right, and it is not the right to read: its content is
	 * open to whoever may manage the bin and to nobody else, so a reader holding VIEW alone is
	 * answered as for a base that is not there.
	 */
	private function assertCollectionViewAccess(int $collectionId): bool
	{
		if (!DocumentAccessService::isCollectionAlive($collectionId))
		{
			$userId = (int)$this->getCurrentUser()->getId();
			if (DocumentAccessService::canManageCollectionInRecycleBin($userId, $collectionId))
			{
				return true;
			}

			$this->addError(new Error(
				(string)Loc::getMessage('NOTE_COLLECTION_NOT_FOUND'),
				'COLLECTION_NOT_FOUND',
			));

			return false;
		}

		if ($this->hasCollectionLevel($collectionId, CollectionAccessService::LEVEL_VIEW))
		{
			return true;
		}

		$this->denyAccess();

		return false;
	}

	/**
	 * Star state of one document for the bootstrap payload. Unknown means not starred, the
	 * same safe default the bundled bell state degrades to.
	 */
	private function isFavorite(int $documentId, int $userId): bool
	{
		return (new FavoriteRepository())->findRow(
			$userId,
			FavoriteTable::ENTITY_TYPE_DOCUMENT,
			$documentId,
		) !== null;
	}

	private function assertCollectionManageAccess(int $collectionId): bool
	{
		if ($this->hasCollectionLevel($collectionId, CollectionAccessService::LEVEL_MANAGE))
		{
			return true;
		}

		$this->denyAccess();

		return false;
	}

	private function assertDocumentViewAccess(int $documentId, int $collectionId): bool
	{
		if (DocumentAccessService::currentUserHasLevel($documentId, $collectionId, DocumentAccessService::LEVEL_VIEW))
		{
			return true;
		}

		$this->denyAccess();

		return false;
	}

	private function assertDocumentEditAccess(int $documentId, int $collectionId): bool
	{
		if (DocumentAccessService::currentUserHasLevel($documentId, $collectionId, DocumentAccessService::LEVEL_EDIT))
		{
			return true;
		}

		$this->denyAccess();

		return false;
	}

	private function hasCollectionLevel(int $collectionId, int $requiredLevel): bool
	{
		return CollectionAccessService::currentUserHasLevel($collectionId, $requiredLevel);
	}

	private function assertDocumentPermissionsAccess(int $collectionId): bool
	{
		if (CollectionAccessService::currentUserHasLevel($collectionId, CollectionAccessService::LEVEL_MODERATE))
		{
			return true;
		}

		$this->denyAccess();

		return false;
	}

	/**
	 * The code is what opens the refusal screen of the request scenario on the client; with the scenario
	 * off the refusal goes without it, and the client falls back to its message and the main page.
	 */
	private function denyAccess(): void
	{
		if (!Configuration::isAccessRequestEnabled())
		{
			$this->addError(new Error((string)(Loc::getMessage('NOTE_ACCESS_DENIED'))));

			return;
		}

		$this->addError(new Error((string)(Loc::getMessage('NOTE_ACCESS_DENIED')), 'NOTE_ACCESS_DENIED'));
	}

	/**
	 * Refusal of the request scenario. The message key repeats the machine code the client branches
	 * on, the same pairing denyAccess() uses, so a new code cannot ship without its text.
	 */
	private function denyAccessRequest(string $code, mixed $customData = null): ?array
	{
		$this->addError(new Error((string)(Loc::getMessage($code)), $code, $customData));

		return null;
	}

	/**
	 * Asked on the refusal path only, so a normal read never pays for it: a document that does not
	 * exist is not a refusal, and a marked one on it would turn the code into a way of enumerating
	 * ids.
	 */
	private function isViewDeniedForExistingDocument(int $id): bool
	{
		$document = (new DocumentProvider())->getMetaById($id, includeTemplates: true);

		return $document !== null && !$this->resolveViewDecision($document)['canView'];
	}

	/**
	 * Whether the current user may read this document, and what that was decided by: a record in the
	 * recycle bin is judged by the recycle-bin gate, a live one by the access snapshot. One gate for
	 * the read and for the refusal both, and a caller that needs the record or the snapshot
	 * afterwards takes them from here instead of reading them a second time.
	 *
	 * @return array{canView: bool, trashRecord: ?RecycleBinRecord, snapshot: ?array}
	 */
	private function resolveViewDecision(Document $document): array
	{
		$documentId = (int)$document->getId();

		$trashRecord = (new RecycleBinRepository())->getByDocumentId($documentId);
		if ($trashRecord !== null)
		{
			return [
				'canView' => DocumentAccessService::canViewInRecycleBin(
					(int)$this->getCurrentUser()->getId(),
					$trashRecord,
				),
				'trashRecord' => $trashRecord,
				'snapshot' => null,
			];
		}

		$snapshot = DocumentAccessService::getCurrentUserSnapshot(
			$documentId,
			(int)$document->getCollectionId(),
			(bool)$document->getIsArchived(),
			[DocumentAccessService::STATE_ARCHIVED],
		);

		return [
			'canView' => (bool)($snapshot['canView'] ?? false),
			'trashRecord' => null,
			'snapshot' => $snapshot,
		];
	}

	/**
	 * Request-scenario flags of a snapshot without `view`. Availability is answered by the cheap
	 * hasAnyRecipient() and never by the full resolve(): the refusal page opens on every follow of
	 * a foreign link, and the audience behind it runs to thousands.
	 *
	 * @return array{available: bool, requested: bool, retryAfterSeconds: int}
	 */
	private function buildAccessRequestState(int $id, bool $documentIsLive): array
	{
		// A switched-off scenario offers nothing and reads nothing: no audience, no request, no wait.
		if (!Configuration::isAccessRequestEnabled())
		{
			return ['available' => false, 'requested' => false, 'retryAfterSeconds' => 0];
		}

		$userId = (int)$this->getCurrentUser()->getId();
		$rateLimitService = new AccessRequestRateLimitService();

		return [
			'available' => $documentIsLive
				&& $userId > 0
				&& Loader::includeModule('im')
				&& (new AccessRequestRecipientResolver())->hasAnyRecipient($id, $userId),
			'requested' => (new AccessRequestService())->find($id, $userId) !== null,
			'retryAfterSeconds' => $rateLimitService->remainingSeconds($id, $userId, new DateTime()),
		];
	}

	/**
	 * Presence of the base row, which is what an orphan is the absence of: a base in the recycle bin
	 * keeps its row and its documents go back with it.
	 */
	private function collectionExists(int $collectionId): bool
	{
		return DocumentAccessService::collectionState($collectionId) !== null;
	}

	/**
	 * Where the document sits, in the shape and key order of the get payload: the base by its title
	 * and state, then either the open base with the whole chain, or - under shared access - the chain
	 * cut at the first hidden ancestor and the base as a label only.
	 *
	 * @return array{
	 *   collectionTitle: string, collectionEmoji: string|null, collectionState: string,
	 *   collectionId?: int, ancestors: array<int, array{id: int, title: string, emoji: string|null}>,
	 *   sharedCollectionId?: int,
	 * }
	 */
	private function buildBreadcrumbs(int $collectionId, ?int $parentId, bool $sharedAccess): array
	{
		$collectionTitle = '';
		$collectionEmoji = null;
		$collection = (new CollectionProvider())->getById($collectionId);
		if ($collection !== null)
		{
			$collectionTitle = trim($collection->getName());
			$collectionEmoji = $collection->getEmoji();
		}

		$breadcrumbs = [
			'collectionTitle' => $collectionTitle,
			'collectionEmoji' => $collectionEmoji,
			// State of the base itself, not of the document: the path above the text names the base
			// wherever the document is read, but opens it only while the base is live.
			'collectionState' => (new CollectionStateResolver())->resolve($collectionId)->value,
		];

		$pathProvider = new DocumentPathProvider();
		if (!$sharedAccess)
		{
			$breadcrumbs['collectionId'] = $collectionId;
			$breadcrumbs['ancestors'] = BreadcrumbAncestor::listToArray(
				$pathProvider->getAncestorsAbove($collectionId, $parentId),
			);

			return $breadcrumbs;
		}

		// Shared access: the container collection is a label only (no collectionId, so the
		// breadcrumb renders it as plain text - the user cannot open the workspace), and the
		// ancestor chain is cut at the first ancestor the user may not see.
		$breadcrumbs['ancestors'] = BreadcrumbAncestor::listToArray(
			$pathProvider->getAccessibleAncestorsAbove(
				$collectionId,
				$parentId,
				(int)$this->getCurrentUser()->getId(),
			),
		);
		// Container id for the accessible-tree namespace: the children block and the "Shared
		// with me" branches are keyed by it. Deliberately NOT collectionId - that field is what
		// makes the breadcrumb container clickable, and this workspace stays closed. The id is
		// no secret here: listAccessibleTree already hands the same user their container ids.
		$breadcrumbs['sharedCollectionId'] = $collectionId;

		return $breadcrumbs;
	}

	/**
	 * Whether two reads of a document find it in one place: the same base, parent and archive state -
	 * everything the view decision and the chain above it were taken on.
	 */
	private function isSamePlace(Document $read, Document $reread): bool
	{
		return (int)$read->getCollectionId() === (int)$reread->getCollectionId()
			&& (int)$read->getParentId() === (int)$reread->getParentId()
			&& (bool)$read->getIsArchived() === (bool)$reread->getIsArchived()
		;
	}

}
