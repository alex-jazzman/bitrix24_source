<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Collaboration;

use Bitrix\Main\Diag\LoggerFactory;
use Bitrix\Main\Type\DateTime;
use Bitrix\Note\Internal\Collaboration\Content\DocumentSchema;
use Bitrix\Note\Internal\Collaboration\Content\Markdown\Renderer;
use Bitrix\Note\Internal\Collaboration\Content\Markdown\RenderTooLargeException;
use Bitrix\Note\Internal\Collaboration\Content\ProseMirrorProjector;
use Bitrix\Note\Internal\Collaboration\Crdt\Compaction;
use Bitrix\Note\Internal\Collaboration\Crdt\CompactedState;
use Bitrix\Note\Internal\Collaboration\Crdt\CrdtException;
use Bitrix\Note\Internal\Collaboration\Crdt\Doc;
use Bitrix\Note\Internal\Collaboration\Crdt\IncompleteStateException;
use Bitrix\Note\Internal\Model\DocumentTable;
use Bitrix\Note\Internal\Repository\DocumentRepository;
use Bitrix\Note\Internal\Repository\DocumentUpdateRepository;
use Bitrix\Note\Internal\Repository\RecycleBinRepository;
use Bitrix\Note\Internal\Service\Document\DocumentContentReader;
use Psr\Log\LoggerInterface;
use Psr\Log\NullLogger;

/**
 * The server's own compaction of a journal nobody folds: the snapshot and the rows are folded chunk by chunk into
 * the normal form, its render becomes MARKDOWN, and the rows of a chunk leave the journal by their ids.
 *
 * Takes neither the lock nor a transaction: the caller holds the 'compact' lock for the whole pass and wraps every
 * chunk into a transaction of its own.
 */
final class ServerCompactor
{
	/** A journal whose newest row is older than this has no editor folding it. */
	public const QUIET_SECONDS = 3600;

	private const LOGGER_ID = 'note.server_compaction';

	private ?LoggerInterface $logger;

	public function __construct(
		private readonly DocumentRepository $documentRepository = new DocumentRepository(),
		private readonly DocumentUpdateRepository $updateRepository = new DocumentUpdateRepository(),
		private readonly RecycleBinRepository $recycleBinRepository = new RecycleBinRepository(),
		private readonly DocumentCompactor $compactor = new DocumentCompactor(),
		private readonly Renderer $renderer = new Renderer(),
		private readonly int $maxJournalRows = DocumentContentReader::MAX_JOURNAL_ROWS,
		private readonly int $maxInputBytes = DocumentContentReader::MAX_INPUT_BYTES,
		?LoggerInterface $logger = null,
	)
	{
		$this->logger = $logger;
	}

	public static function getQuietCutoff(): DateTime
	{
		return (new DateTime())->add('-' . self::QUIET_SECONDS . ' seconds');
	}

	/**
	 * The document read again under the lock, uncached: the selection of the candidates came before it.
	 *
	 * @param bool $evenIfFresh the journal is folded however recent its rows are
	 */
	public function open(int $documentId, bool $evenIfFresh = false): ServerCompactionPass|ServerCompactionOutcome
	{
		$document = $this->documentRepository->getMetaById(
			$documentId,
			['ID', 'COLLECTION_ID', 'TITLE', 'IS_ARCHIVED', 'CONTENT_FORMAT', 'YJS_STATE'],
			useCache: false,
		);
		if (
			$document === null
			|| (string)$document->getContentFormat() !== DocumentTable::CONTENT_FORMAT_YJS
			|| $document->getIsArchived()
			|| $this->recycleBinRepository->isInRecycleBin($documentId)
		)
		{
			return ServerCompactionOutcome::SKIPPED;
		}

		$lastCreatedAt = $this->updateRepository->getLastCreatedAt($documentId);
		$state = (string)$document->getYjsState();
		if ($state === '')
		{
			if ($lastCreatedAt !== null)
			{
				// Without the snapshot the journal alone is not the document; folding it would make the loss final.
				$this->getLogger()->warning(
					'Server compaction skipped: documentId={documentId}, the journal has no snapshot under it',
					['documentId' => $documentId],
				);
			}

			return ServerCompactionOutcome::SKIPPED;
		}

		if (
			$lastCreatedAt === null
			|| (!$evenIfFresh && $lastCreatedAt->getTimestamp() >= self::getQuietCutoff()->getTimestamp())
		)
		{
			return ServerCompactionOutcome::SKIPPED_FRESH;
		}

		return new ServerCompactionPass(
			$documentId,
			(int)$document->getCollectionId(),
			(string)$document->getTitle(),
			(int)$this->updateRepository->getLastId($documentId),
			$state,
		);
	}

	/**
	 * The next rows of the pass folded into its snapshot, or what stops the pass; null when no row up to the head
	 * is left.
	 *
	 * @throws CrdtException
	 */
	public function nextChunk(ServerCompactionPass $pass): ServerCompactionChunk|ServerCompactionOutcome|null
	{
		$state = $pass->getStateBase64();
		$rows = $this->updateRepository->listPatchesUpToId(
			$pass->documentId,
			$pass->headId,
			$this->maxJournalRows,
			$this->maxInputBytes - strlen($state),
		);
		if ($rows === [])
		{
			return null;
		}

		$taken = [];
		foreach ($rows as $row)
		{
			if ($row['patch'] === null)
			{
				break;
			}
			$taken[] = $row;
		}

		if ($taken === [])
		{
			$this->getLogger()->warning(
				'Server compaction stopped: documentId={documentId}, row {rowId} does not fit into {limit} bytes'
					. ' with the snapshot',
				['documentId' => $pass->documentId, 'rowId' => $rows[0]['id'], 'limit' => $this->maxInputBytes],
			);

			return ServerCompactionOutcome::TOO_LARGE;
		}

		try
		{
			$compacted = $this->fold($state, $taken);
		}
		catch (IncompleteStateException $exception)
		{
			$taken = $this->completePrefix($taken, $exception->completeUpdates);
			if ($taken === [])
			{
				$this->getLogger()->warning(
					'Server compaction stopped: documentId={documentId}, row {rowId} waits for a row the chunk'
						. ' does not hold',
					['documentId' => $pass->documentId, 'rowId' => $rows[0]['id']],
				);

				return ServerCompactionOutcome::PENDING;
			}

			$compacted = $this->fold($state, $taken);
		}

		try
		{
			$markdown = $this->render($compacted->state);
		}
		catch (RenderTooLargeException $exception)
		{
			$this->getLogger()->warning(
				'Server compaction stopped: documentId={documentId}, the markdown does not render within {limit} bytes',
				['documentId' => $pass->documentId, 'limit' => $exception->getLimit()],
			);

			return ServerCompactionOutcome::TOO_LARGE;
		}

		return new ServerCompactionChunk(
			array_map(static fn(array $row): int => $row['id'], $taken),
			base64_encode($compacted->state),
			$markdown,
		);
	}

	/**
	 * Writes the chunk and, when it closes the pass, the version of the text it settled on. Runs inside the
	 * transaction of the chunk.
	 *
	 * @return list<int> authors of the rows the chunk drained
	 */
	public function writeChunk(ServerCompactionPass $pass, ServerCompactionChunk $chunk, bool $closesPass): array
	{
		$authorIds = $this->compactor->writeServerChunk(
			$pass->documentId,
			$chunk->stateBase64,
			$chunk->markdown,
			$chunk->ids,
			$closesPass,
		);

		if ($closesPass)
		{
			$this->compactor->recordSettledVersion(
				$pass->documentId,
				$pass->title,
				$chunk->markdown,
				$pass->getAuthorIds($authorIds),
			);
		}

		return $authorIds;
	}

	/**
	 * The version of what a pass stopped before its head has written.
	 */
	public function recordVersion(ServerCompactionPass $pass): void
	{
		$markdown = $pass->getMarkdown();
		if ($markdown === null)
		{
			return;
		}

		$this->compactor->recordSettledVersion($pass->documentId, $pass->title, $markdown, $pass->getAuthorIds());
	}

	/**
	 * The message of a failure from below the engine may carry a query and with it the text of the document:
	 * only the messages of the engine go to the log as they are.
	 */
	public function logFailure(int $documentId, \Throwable $exception): void
	{
		$this->getLogger()->error(
			'Server compaction failed: documentId={documentId}, {exception}: {message}',
			[
				'documentId' => $documentId,
				'exception' => $exception::class,
				'message' => $exception instanceof CrdtException
					? $exception->getMessage()
					: $exception->getFile() . ':' . $exception->getLine()
				,
			],
		);
	}

	/**
	 * @param list<array{id: int, patch: string}> $rows
	 * @throws CrdtException
	 */
	private function fold(string $state, array $rows): CompactedState
	{
		return Compaction::compact(
			$state,
			array_values(array_filter(array_column($rows, 'patch'), static fn(string $patch): bool => $patch !== '')),
		);
	}

	/**
	 * The rows up to the last of the first $completeUpdates updates the engine was given; empty rows are not
	 * given to it.
	 *
	 * @param list<array{id: int, patch: string}> $rows
	 * @return list<array{id: int, patch: string}>
	 */
	private function completePrefix(array $rows, int $completeUpdates): array
	{
		$prefix = [];
		$updates = 0;
		foreach ($rows as $row)
		{
			if ($updates === $completeUpdates)
			{
				break;
			}
			$prefix[] = $row;
			if ($row['patch'] !== '')
			{
				$updates++;
			}
		}

		return $updates > 0 ? $prefix : [];
	}

	/**
	 * The same render content.get answers with.
	 */
	private function render(string $state): string
	{
		$doc = new Doc();
		$doc->applyUpdate($state);

		return $this->renderer
			->render(ProseMirrorProjector::project($doc, DocumentSchema::instance())->document)
			->markdown
		;
	}

	private function getLogger(): LoggerInterface
	{
		$this->logger ??= (new LoggerFactory())->createById(self::LOGGER_ID, [], false) ?? new NullLogger();

		return $this->logger;
	}
}
