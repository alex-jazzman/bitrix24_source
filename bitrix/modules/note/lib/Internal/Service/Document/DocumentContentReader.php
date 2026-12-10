<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Document;

use Bitrix\Note\Internal\Collaboration\Content\DocumentSchema;
use Bitrix\Note\Internal\Collaboration\Content\InvalidTreeException;
use Bitrix\Note\Internal\Collaboration\Content\Markdown\Parser\MarkdownTooComplexException;
use Bitrix\Note\Internal\Collaboration\Content\Markdown\Renderer;
use Bitrix\Note\Internal\Collaboration\Content\Markdown\RenderTooLargeException;
use Bitrix\Note\Internal\Collaboration\Content\ProseMirrorProjector;
use Bitrix\Note\Internal\Collaboration\Crdt\CrdtException;
use Bitrix\Note\Internal\Collaboration\Crdt\Doc;
use Bitrix\Note\Internal\Collaboration\Crdt\MemoryExhaustedException;
use Bitrix\Note\Internal\Exceptions\DocumentContentFormatUnsupportedException;
use Bitrix\Note\Internal\Exceptions\DocumentContentTooLargeException;
use Bitrix\Note\Internal\Exceptions\DocumentContentUnreadableException;
use Bitrix\Note\Internal\Exceptions\DocumentNotFoundException;
use Bitrix\Note\Internal\Model\DocumentTable;
use Bitrix\Note\Internal\Repository\DocumentRepository;
use Bitrix\Note\Internal\Repository\DocumentUpdateRepository;
use Bitrix\Note\Internal\Service\Collaboration\CollaborationEligibility;
use Bitrix\Note\Internal\Service\Collaboration\GenesisState;
use Bitrix\Note\Internal\Service\Collaboration\ServerGenesis;

/**
 * Reads the current content of a document without a lock and without writing anything.
 *
 * The order of the reads is the one of loadForCollaboration and it is deliberate: the head of the journal first,
 * then its rows, the document last and uncached. Compaction writes the snapshot and cuts the journal in one
 * transaction, so a snapshot read after the journal is never older than it. Every row of the journal is applied,
 * including the rows below MATERIALIZED_UPTO_ID: materialization only moves the projection cursor, a row leaves the
 * journal when compaction folds it into the snapshot. Applying an update twice changes nothing, so a row folded in
 * between is harmless.
 *
 * A document the server may build the state of ({@see CollaborationEligibility::canServerGenesis()}) is read
 * through that state, built from its markdown in memory; its journal is not applied, an edit that writes the state
 * deletes it.
 */
final class DocumentContentReader
{
	public const MAX_JOURNAL_ROWS = 500;

	/** Base64 length of the snapshot plus all journal rows. */
	public const MAX_INPUT_BYTES = 2_097_152;

	public function __construct(
		private readonly DocumentRepository $documents = new DocumentRepository(),
		private readonly DocumentUpdateRepository $journal = new DocumentUpdateRepository(),
		private readonly ServerGenesis $genesis = new ServerGenesis(),
		private readonly Renderer $renderer = new Renderer(),
		private readonly int $maxJournalRows = self::MAX_JOURNAL_ROWS,
		private readonly int $maxInputBytes = self::MAX_INPUT_BYTES,
	)
	{
	}

	/**
	 * @throws DocumentNotFoundException
	 * @throws DocumentContentFormatUnsupportedException
	 * @throws DocumentContentTooLargeException
	 * @throws DocumentContentUnreadableException
	 * @throws MarkdownTooComplexException the markdown of a document without a state goes over the parse budget
	 */
	public function read(int $documentId): ContentSnapshot
	{
		$lastId = $this->journal->getLastId($documentId) ?? 0;
		// One row over the limit tells "too many" from "exactly the limit" without counting the journal.
		$rows = $lastId > 0
			? $this->journal->listPatchesUpToId($documentId, $lastId, $this->maxJournalRows + 1, $this->maxInputBytes)
			: []
		;
		$document = $this->documents->getCollaborationSnapshot($documentId);
		if ($document === null)
		{
			throw new DocumentNotFoundException();
		}

		return $this->build(
			(string)$document->getContentFormat(),
			$document->getMarkdownRaw(),
			$document->getYjsState(),
			array_column($rows, 'patch'),
			$lastId,
			array_column($rows, 'id'),
			$document->getMaterializedUptoId(),
		);
	}

	/**
	 * The pure half of read(): everything after the rows have been fetched.
	 *
	 * @param list<?string> $patches base64 journal rows in the order of their ids; null for a row not read, the
	 *                               rows up to it being over the limit of the input already
	 * @param list<int> $journalIds ids of those rows, in the same order
	 * @throws DocumentContentFormatUnsupportedException
	 * @throws DocumentContentTooLargeException
	 * @throws DocumentContentUnreadableException
	 * @throws MarkdownTooComplexException
	 */
	public function build(
		string $contentFormat,
		?string $markdown,
		?string $yjsState,
		array $patches,
		int $lastJournalId,
		array $journalIds = [],
		?int $materializedUptoId = null,
	): ContentSnapshot
	{
		if ($contentFormat !== DocumentTable::CONTENT_FORMAT_MD && $contentFormat !== DocumentTable::CONTENT_FORMAT_YJS)
		{
			throw new DocumentContentFormatUnsupportedException($contentFormat);
		}

		$hasState = $yjsState !== null && $yjsState !== '';
		if (CollaborationEligibility::canServerGenesis($contentFormat, $hasState, $patches !== []))
		{
			try
			{
				$genesis = $this->genesis->build((string)$markdown);
			}
			catch (MemoryExhaustedException $exception)
			{
				throw self::tooLargeForMemory($exception);
			}
			catch (CrdtException|InvalidTreeException $exception)
			{
				throw new DocumentContentUnreadableException(
					'The markdown of the document cannot be written as a Yjs state',
					0,
					$exception,
				);
			}

			return $this->snapshot(
				$contentFormat,
				[$genesis->stateBase64],
				$lastJournalId,
				[],
				$genesis,
				$materializedUptoId,
			);
		}
		if (!$hasState)
		{
			throw new DocumentContentUnreadableException('The journal of the document has no state under it');
		}

		if (count($patches) > $this->maxJournalRows)
		{
			throw new DocumentContentTooLargeException(
				DocumentContentTooLargeException::REASON_JOURNAL_ROWS,
				$this->maxJournalRows,
			);
		}
		$updates = [(string)$yjsState, ...$patches];
		if (in_array(null, $patches, true) || array_sum(array_map('strlen', $updates)) > $this->maxInputBytes)
		{
			throw new DocumentContentTooLargeException(
				DocumentContentTooLargeException::REASON_INPUT_BYTES,
				$this->maxInputBytes,
			);
		}

		return $this->snapshot($contentFormat, $updates, $lastJournalId, $journalIds, null, $materializedUptoId);
	}

	/**
	 * Applies base64 updates to the document, the rows of a journal that a writer has caught up with included.
	 *
	 * @param list<string> $updates
	 * @throws DocumentContentTooLargeException
	 * @throws DocumentContentUnreadableException
	 */
	public static function applyUpdates(Doc $doc, array $updates): void
	{
		try
		{
			foreach ($updates as $update)
			{
				if ($update !== '')
				{
					$doc->applyUpdateBase64($update);
				}
			}
		}
		catch (MemoryExhaustedException $exception)
		{
			throw self::tooLargeForMemory($exception);
		}
		catch (CrdtException $exception)
		{
			throw new DocumentContentUnreadableException('The Yjs state of the document cannot be read', 0, $exception);
		}
		self::assertNoPendingStructs($doc);
	}

	/**
	 * What the work on the content of a document is refused with when it runs out of the memory of the process.
	 */
	public static function tooLargeForMemory(MemoryExhaustedException $exception): DocumentContentTooLargeException
	{
		return new DocumentContentTooLargeException(
			DocumentContentTooLargeException::REASON_MEMORY_BYTES,
			$exception->ceiling,
			$exception,
		);
	}

	/**
	 * Everything the state and the journal hold must have been integrated: a structure waiting for another one that
	 * never came is a part of the document the projection silently lacks, and an edit built on it would be built on
	 * a document nobody has.
	 *
	 * @throws DocumentContentUnreadableException
	 */
	public static function assertNoPendingStructs(Doc $doc): void
	{
		if ($doc->hasPendingStructs() || $doc->hasPendingDeleteSet())
		{
			throw new DocumentContentUnreadableException('The Yjs state of the document is incomplete');
		}
	}

	/**
	 * @param list<string> $updates base64 updates: the state, then the rows of the journal
	 * @param list<int> $journalIds
	 * @throws DocumentContentTooLargeException the markdown of the document does not render within the limits
	 * @throws DocumentContentUnreadableException
	 */
	private function snapshot(
		string $contentFormat,
		array $updates,
		int $lastJournalId,
		array $journalIds,
		?GenesisState $genesis,
		?int $materializedUptoId,
	): ContentSnapshot
	{
		$doc = new Doc();
		self::applyUpdates($doc, $updates);

		try
		{
			$projection = ProseMirrorProjector::project($doc, DocumentSchema::instance());
			$rendered = $this->renderer->render($projection->document);
		}
		catch (InvalidTreeException $exception)
		{
			throw new DocumentContentUnreadableException('The Yjs state of the document cannot be read', 0, $exception);
		}
		catch (MemoryExhaustedException $exception)
		{
			throw self::tooLargeForMemory($exception);
		}
		catch (RenderTooLargeException $exception)
		{
			throw new DocumentContentTooLargeException(
				DocumentContentTooLargeException::REASON_MARKDOWN_BYTES,
				$exception->getLimit(),
			);
		}

		return new ContentSnapshot(
			contentFormat: $contentFormat,
			doc: $doc,
			projection: $projection,
			rendered: $rendered,
			lastJournalId: $lastJournalId,
			journalIds: $journalIds,
			genesis: $genesis,
			materializedUptoId: $materializedUptoId,
			inputBytes: array_sum(array_map('strlen', $updates)),
			journalBytes: array_sum(array_map('strlen', array_slice($updates, 1))),
		);
	}
}
