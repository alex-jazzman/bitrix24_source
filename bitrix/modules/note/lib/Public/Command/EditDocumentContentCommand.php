<?php

declare(strict_types=1);

namespace Bitrix\Note\Public\Command;

use Bitrix\Main\Application;
use Bitrix\Main\Command\AbstractCommand;
use Bitrix\Main\DB\Connection;
use Bitrix\Main\DB\TransactionException;
use Bitrix\Main\Error;
use Bitrix\Main\Result;
use Bitrix\Main\Validation\ValidationResult;
use Bitrix\Note\Internal\Access\Service\CollectionAccessService;
use Bitrix\Note\Internal\Collaboration\Content\Edit\EditSet;
use Bitrix\Note\Internal\Collaboration\Content\Edit\EditWarning;
use Bitrix\Note\Internal\Collaboration\Content\Edit\Exception\InvalidEditException;
use Bitrix\Note\Internal\Collaboration\Content\Edit\Exception\PatchTooLargeException;
use Bitrix\Note\Internal\Collaboration\Content\Markdown\Parser\ParseBudget;
use Bitrix\Note\Internal\Collaboration\Content\Markdown\RenderResult;
use Bitrix\Note\Internal\Collaboration\Crdt\MemoryExhaustedException;
use Bitrix\Note\Internal\Entity\History\SourceType;
use Bitrix\Note\Internal\Exceptions\DocumentArchivedException;
use Bitrix\Note\Internal\Exceptions\DocumentContentTooLargeException;
use Bitrix\Note\Internal\Exceptions\DocumentInRecycleBinException;
use Bitrix\Note\Internal\Exceptions\DocumentLockTimeoutException;
use Bitrix\Note\Internal\Exceptions\DocumentNotFoundException;
use Bitrix\Note\Internal\Model\DocumentTable;
use Bitrix\Note\Internal\Repository\DocumentRepository;
use Bitrix\Note\Internal\Repository\DocumentUpdateRepository;
use Bitrix\Note\Internal\Repository\RecycleBinRepository;
use Bitrix\Note\Internal\Service\Collaboration\DocumentLockService;
use Bitrix\Note\Internal\Service\Collaboration\PatchAuthorResolver;
use Bitrix\Note\Internal\Service\Collaboration\PushNotificationService;
use Bitrix\Note\Internal\Service\Collaboration\ServerCompactionOutcome;
use Bitrix\Note\Internal\Service\Document\ContentEditFileAdoption;
use Bitrix\Note\Internal\Service\Document\ContentEditFileGate;
use Bitrix\Note\Internal\Service\Document\ContentEditor;
use Bitrix\Note\Internal\Service\Document\ContentSnapshot;
use Bitrix\Note\Internal\Service\Document\DocumentContentReader;
use Bitrix\Note\Internal\Service\DocumentFileService;
use Bitrix\Note\Internal\Service\File\DiskAttachmentSyncService;
use Bitrix\Note\Internal\Service\History\SourceContext;
use Bitrix\Note\Public\Dto\ContentEdit\ContentEditResult;
use Bitrix\Note\Public\Dto\ContentEdit\ContentEditWarning;
use Bitrix\Note\Public\Provider\Dto\OpaqueBlockExcerpt;

/**
 * Edits the content of a document by its text: every edit replaces the text it finds, or the whole text is
 * replaced. The edit becomes one transaction of the Yjs document, a row of the journal of the user and a patch the
 * open editors apply as one of a co-author; MARKDOWN is written with it, a version comes with the next compaction.
 * A document without a Yjs state gets the one the server builds from its markdown, written with the edit. A journal
 * that takes over half of the room a read leaves to it beside the state is compacted once the answer is sent; an
 * edit refused for the size of the journal is tried once more after a compaction that folded rows.
 *
 * The 'compact' lock is held from the check of the document to the end of the write, and nothing under it takes
 * another named lock: on MySQL 5.6 a session holds one at a time. The rights are the caller's.
 *
 * A malformed request fails the validation: the error carries the code of
 * {@see \Bitrix\Note\Internal\Collaboration\Content\Edit\EditErrorCode} and the context of the answer in its
 * custom data. Every other failure comes out as a CommandException whose previous exception tells
 * what happened: an EditException, or one of the exceptions of the document and its content.
 *
 * On success the result data holds `result`: a {@see ContentEditResult}.
 */
class EditDocumentContentCommand extends AbstractCommand
{
	/** Base64 length of an update the push can carry to the open editors. */
	public const PATCH_LIMIT_BYTES = 921_600;

	private const LOCK_TIMEOUT_SECONDS = 10;

	private ?EditSet $editSet = null;

	/**
	 * @param mixed $edits the edits of the request as they came, null when it has none
	 * @param mixed $markdown the whole new text of the request as it came, null when it has none
	 * @param \Closure(int): ServerCompactionOutcome|null $journalCompaction the pass over the journal of a document;
	 *        the one of the server, run even if the journal is fresh, when not set
	 */
	public function __construct(
		private readonly int $documentId,
		private readonly int $userId,
		private readonly mixed $edits,
		private readonly mixed $markdown,
		private readonly DocumentRepository $documentRepository = new DocumentRepository(),
		private readonly DocumentUpdateRepository $updateRepository = new DocumentUpdateRepository(),
		private readonly RecycleBinRepository $recycleBinRepository = new RecycleBinRepository(),
		private readonly DocumentContentReader $reader = new DocumentContentReader(),
		private readonly ContentEditor $editor = new ContentEditor(),
		private readonly ContentEditFileGate $fileGate = new ContentEditFileGate(),
		private readonly DocumentFileService $fileService = new DocumentFileService(),
		private readonly DocumentLockService $lockService = new DocumentLockService(),
		private readonly PushNotificationService $pushService = new PushNotificationService(),
		private readonly DiskAttachmentSyncService $diskAttachmentSyncService = new DiskAttachmentSyncService(),
		private readonly int $maxJournalRows = DocumentContentReader::MAX_JOURNAL_ROWS,
		private readonly int $maxInputBytes = DocumentContentReader::MAX_INPUT_BYTES,
		private readonly ?\Closure $journalCompaction = null,
		private readonly PatchAuthorResolver $authorResolver = new PatchAuthorResolver(),
	)
	{
	}

	protected function validate(): ValidationResult
	{
		$result = new ValidationResult();
		try
		{
			$this->editSet = EditSet::fromRequest($this->edits, $this->markdown);
		}
		catch (InvalidEditException $e)
		{
			$result->addError(new Error($e->getMessage(), $e->getErrorCode(), $e->getContext()));
		}

		return $result;
	}

	protected function execute(): Result
	{
		$set = $this->editSet ?? throw new \LogicException('The edit is run without its validation');

		try
		{
			[$editResult, $patch, $journalHeavy, $adoption] = $this->attempt($set);
		}
		catch (DocumentContentTooLargeException $exception)
		{
			// A journal over a limit of a read may fit once it is folded: the rows of a block rewritten again and
			// again leave little of themselves in the state.
			if (
				!self::isRefusedForTheJournal($exception)
				|| !in_array(
					$this->compactJournal(),
					[ServerCompactionOutcome::COMPACTED, ServerCompactionOutcome::PARTIAL],
					true,
				)
			)
			{
				throw $exception;
			}

			[$editResult, $patch, $journalHeavy, $adoption] = $this->attempt($set);
		}

		if ($patch === null)
		{
			$adoption->discard();
		}
		else
		{
			$this->notifyEditors($patch);
			// Disk attachments follow the text, checked against the rights of the one who wrote it, as for a
			// materialization of the editor.
			$this->diskAttachmentSyncService->syncBestEffort(
				$this->documentId,
				$this->userId,
				actorMarkdown: $editResult->markdown,
			);
			if ($journalHeavy)
			{
				Application::getInstance()->addBackgroundJob(fn() => $this->compactJournal());
			}
		}

		$result = new Result();
		$result->setData(['result' => $editResult]);

		return $result;
	}

	/**
	 * The edit under the lock of the document, with the copies of the files it brought in.
	 *
	 * @return array{0: ContentEditResult, 1: array{patch: string, id: int, prevId: int, journalBaseId: int,
	 *         changedBlocks: list<array{index: int, count: int, removed: int}>}|null,
	 *         2: bool, 3: ContentEditFileAdoption} as {@see editUnderLock()} gives, and the copies
	 */
	private function attempt(EditSet $set): array
	{
		if (!$this->lockService->acquireLock($this->documentId, self::LOCK_TIMEOUT_SECONDS))
		{
			throw new DocumentLockTimeoutException('Could not acquire the document lock for an edit');
		}

		// The copies are given back only once the key is released: deleting a file takes a named lock of its own,
		// and on MySQL 5.6 that would silently release the key of the document.
		$adoption = new ContentEditFileAdoption($this->documentId, $this->userId, $this->fileService);
		try
		{
			try
			{
				$written = $this->editUnderLock($set, $adoption);
			}
			finally
			{
				$this->lockService->releaseLock($this->documentId);
			}
		}
		catch (\Throwable $e)
		{
			$adoption->discard();

			throw $e instanceof MemoryExhaustedException ? DocumentContentReader::tooLargeForMemory($e) : $e;
		}

		return [...$written, $adoption];
	}

	/**
	 * @return array{0: ContentEditResult, 1: array{patch: string, id: int, prevId: int, journalBaseId: int,
	 *         changedBlocks: list<array{index: int, count: int, removed: int}>}|null,
	 *         2: bool} the result, the journal row written, null when nothing was, and whether the journal takes
	 *         over half of the room a read leaves to it beside the state
	 */
	private function editUnderLock(EditSet $set, ContentEditFileAdoption $adoption): array
	{
		$this->assertWritable();

		$snapshot = $this->reader->read($this->documentId);
		$outcome = $this->editor->edit(
			$snapshot->doc,
			$set,
			fn(array $replaced): \Closure => $this->fileGate->refusalFor($this->documentId, $this->userId, $replaced),
			$adoption->adopter(),
		);
		if ($outcome->patchBase64 === null)
		{
			return [$this->result(false, $outcome->render, $outcome->warnings), null, false];
		}

		$patch = $outcome->patchBase64;
		if (strlen($patch) > self::PATCH_LIMIT_BYTES)
		{
			throw PatchTooLargeException::create(strlen($patch), self::PATCH_LIMIT_BYTES);
		}

		$connection = Application::getConnection();
		$connection->startTransaction();
		try
		{
			$render = $outcome->render;
			if ($snapshot->genesis !== null)
			{
				$this->documentRepository->writeServerGenesis(
					$this->documentId,
					$snapshot->genesis->stateBase64,
					$snapshot->contentFormat === DocumentTable::CONTENT_FORMAT_MD
						&& $snapshot->materializedUptoId !== null,
				);
				// The rows of a document without a state belong to no state it can have now.
				$this->updateRepository->deleteByDocumentId($this->documentId);
			}

			$added = $this->updateRepository->add($this->documentId, $this->userId, $patch);
			if (!$added->isSuccess())
			{
				throw self::refusedWrite($added);
			}
			$patchId = (int)$added->getData()['id'];

			if ($snapshot->genesis === null)
			{
				$caught = $this->catchUp($snapshot, $patchId, strlen($patch));
				$journalBytes = $snapshot->journalBytes + array_sum(array_column($caught, 'bytes')) + strlen($patch);
			}
			else
			{
				$this->assertJournalFits($snapshot, 0, 0, strlen($patch));
				$caught = [];
				$journalBytes = strlen($patch);
			}
			if ($caught !== [])
			{
				$render = $this->editor->describe($snapshot->doc);
				if (strlen($render->markdown) > ParseBudget::MAX_BYTES)
				{
					throw InvalidEditException::markdownTooLarge(ParseBudget::MAX_BYTES);
				}
			}

			// What the open editors need to place the row in the journal, read before the cursor moves.
			$prevId = $this->updateRepository->getPreviousId($this->documentId, $patchId) ?? 0;
			$journalBaseId = $prevId === 0
				? ($this->documentRepository->getMaterializedUptoId($this->documentId) ?? 0)
				: 0
			;

			$this->documentRepository->writeServerContent($this->documentId, $render->markdown, $patchId);

			$connection->commitTransaction();
		}
		catch (\Throwable $e)
		{
			self::rollback($connection);

			throw $e;
		}

		return [
			$this->result(true, $render, $outcome->warnings),
			[
				'patch' => $patch,
				'id' => $patchId,
				'prevId' => $prevId,
				'journalBaseId' => $journalBaseId,
				'changedBlocks' => $outcome->changedBlocks,
			],
			$journalBytes * 2 > $this->maxInputBytes - ($snapshot->inputBytes - $snapshot->journalBytes),
		];
	}

	/**
	 * The state of the document read again under the lock: the check of the caller came before it, and an archive
	 * or a recycle bin takes no lock.
	 */
	private function assertWritable(): void
	{
		$document = $this->documentRepository->getMetaById(
			$this->documentId,
			['ID', 'COLLECTION_ID', 'IS_MAIN', 'IS_ARCHIVED'],
			useCache: false,
		);
		if ($document === null || $document->getIsMain())
		{
			throw new DocumentNotFoundException();
		}

		if ($this->recycleBinRepository->isInRecycleBin($this->documentId))
		{
			throw new DocumentInRecycleBinException();
		}

		if ($document->getIsArchived())
		{
			throw new DocumentArchivedException();
		}

		CollectionAccessService::assertCollectionAcceptsWrites((int)$document->getCollectionId());
	}

	/**
	 * Applies the rows that landed in the journal after it was read and below the row of the edit: a reader applies
	 * them together with the edit, so the answer has to hold them.
	 *
	 * @return list<array{id: int, patch: ?string, bytes: int}> the rows applied
	 * @throws DocumentContentTooLargeException the journal would go over the limits of a read with them
	 * @throws \Bitrix\Note\Internal\Exceptions\DocumentContentUnreadableException
	 */
	private function catchUp(ContentSnapshot $snapshot, int $patchId, int $patchBytes): array
	{
		$rows = $this->updateRepository->listPatchesBetween(
			$this->documentId,
			$snapshot->lastJournalId,
			$patchId,
			$this->maxJournalRows + 1,
			$this->maxInputBytes - $snapshot->inputBytes - $patchBytes,
		);
		// a patch left unread is over the limit, and the check throws before any is applied
		$this->assertJournalFits($snapshot, count($rows), array_sum(array_column($rows, 'bytes')), $patchBytes);
		DocumentContentReader::applyUpdates($snapshot->doc, array_column($rows, 'patch'));

		return $rows;
	}

	/**
	 * The next read of the document must fit the limits of a read, or nobody edits it on the server until a
	 * compaction: the rows read, the rows caught up and the row of the edit.
	 *
	 * @throws DocumentContentTooLargeException
	 */
	private function assertJournalFits(
		ContentSnapshot $snapshot,
		int $caughtRows,
		int $caughtBytes,
		int $patchBytes,
	): void
	{
		$rows = count($snapshot->journalIds) + $caughtRows + 1;
		if ($rows > $this->maxJournalRows)
		{
			throw new DocumentContentTooLargeException(
				DocumentContentTooLargeException::REASON_JOURNAL_ROWS,
				$this->maxJournalRows,
			);
		}

		if ($snapshot->inputBytes + $caughtBytes + $patchBytes > $this->maxInputBytes)
		{
			throw new DocumentContentTooLargeException(
				DocumentContentTooLargeException::REASON_INPUT_BYTES,
				$this->maxInputBytes,
			);
		}
	}

	/**
	 * The journal folded by the edit, not once it goes quiet: an edit of the server rewrites a whole block of the
	 * document, and a few dozen edits of a big table fill the room before an editor or the agent folds them. The
	 * pass takes the lock again without waiting; it never fails the edit.
	 */
	private function compactJournal(): ServerCompactionOutcome
	{
		try
		{
			if ($this->journalCompaction !== null)
			{
				return ($this->journalCompaction)($this->documentId);
			}

			return (new CompactDocumentJournalCommand(
				$this->documentId,
				lockService: $this->lockService,
				diskAttachmentSyncService: $this->diskAttachmentSyncService,
				evenIfFresh: true,
			))->run()->getData()['outcome'];
		}
		catch (\Throwable)
		{
			// the pass logs its own failures; only a failure of the log itself comes here
			return ServerCompactionOutcome::FAILED;
		}
	}

	private static function isRefusedForTheJournal(DocumentContentTooLargeException $exception): bool
	{
		return in_array(
			$exception->getReason(),
			[
				DocumentContentTooLargeException::REASON_JOURNAL_ROWS,
				DocumentContentTooLargeException::REASON_INPUT_BYTES,
			],
			true,
		);
	}

	/**
	 * @param array{patch: string, id: int, prevId: int, journalBaseId: int,
	 *        changedBlocks: list<array{index: int, count: int, removed: int}>} $row
	 */
	private function notifyEditors(array $row): void
	{
		$push = $this->pushService;
		$documentId = $this->documentId;
		$userId = $this->userId;
		$authorResolver = $this->authorResolver;
		// the context of the request is gone by the time the patch goes out
		$source = SourceContext::get()?->type === SourceType::AiAssistant ? 'bitrixgpt' : 'rest';
		$push->dispatchAfterCommit(
			static function () use ($push, $documentId, $userId, $row, $source, $authorResolver): void
			{
				// the card of the author may resize a photo: it is made after the answer, not before it; an edit of
				// BitrixGPT is drawn with its own icon and needs no photo
				try
				{
					$edit = [
						'source' => $source,
						'author' => $authorResolver->resolve($userId, withAvatar: $source !== 'bitrixgpt'),
						'blocks' => $row['changedBlocks'],
					];
				}
				catch (\Throwable $error)
				{
					// the description of the edit is for the eye: the patch goes out without it
					Application::getInstance()->getExceptionHandler()->writeToLog($error);
					$edit = null;
				}
				// Nothing of this user's has sent the patch: every tab of theirs learns of it from here.
				$push->sendDocumentPatch(
					$documentId,
					$userId,
					$row['patch'],
					null,
					$row['id'],
					$row['prevId'],
					$row['journalBaseId'],
					skipInitiator: false,
					edit: $edit,
				);
			}
		);
	}

	/**
	 * @param list<EditWarning> $warnings
	 */
	private function result(bool $changed, RenderResult $render, array $warnings): ContentEditResult
	{
		return new ContentEditResult(
			$this->documentId,
			$changed,
			$render->markdown,
			$render->lossless,
			OpaqueBlockExcerpt::listOf($render),
			array_map(
				static fn(EditWarning $warning): ContentEditWarning => new ContentEditWarning(
					$warning->editIndex,
					$warning->code,
					$warning->message,
				),
				$warnings,
			),
		);
	}

	/**
	 * The document changed its state between the check under the lock and the write of the row, which only a write
	 * that takes no lock can do: the refusal is the one the check would have given.
	 */
	private static function refusedWrite(Result $result): \Throwable
	{
		foreach ($result->getErrors() as $error)
		{
			$refusal = match ($error->getCode())
			{
				DocumentUpdateRepository::ERROR_DOCUMENT_ARCHIVED => new DocumentArchivedException(),
				DocumentUpdateRepository::ERROR_DOCUMENT_TRASHED => new DocumentInRecycleBinException(),
				DocumentUpdateRepository::ERROR_DOCUMENT_NOT_FOUND => new DocumentNotFoundException(),
				default => null,
			};
			if ($refusal !== null)
			{
				return $refusal;
			}
		}

		return new \RuntimeException('Failed to write the edit: ' . implode(', ', $result->getErrorMessages()));
	}

	/**
	 * A rollback below the outermost transaction goes back to the savepoint and then throws on MySQL; that must not
	 * replace the failure that caused it.
	 */
	private static function rollback(Connection $connection): void
	{
		try
		{
			$connection->rollbackTransaction();
		}
		catch (TransactionException)
		{
		}
	}
}
