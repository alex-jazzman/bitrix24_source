<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Collaboration;

use Bitrix\Main\Text\Emoji;
use Bitrix\Note\Internal\Configuration;
use Bitrix\Note\Internal\Entity\History\DocumentVersion;
use Bitrix\Note\Internal\Model\EventTable;
use Bitrix\Note\Internal\Repository\DocumentRepository;
use Bitrix\Note\Internal\Repository\DocumentUpdateRepository;
use Bitrix\Note\Internal\Repository\DocumentVersionRepository;
use Bitrix\Note\Internal\Repository\EventRepository;
use Bitrix\Note\Internal\Service\History\EventLogService;
use Bitrix\Note\Internal\Service\Template\TemplateChangeTracker;

/**
 * The write half of compaction: the projection, the snapshot, the drained journal rows and the version of the
 * settled text. Neither takes the 'compact' lock nor opens a transaction: the caller holds both for as long as
 * the result must stay valid.
 */
final class DocumentCompactor
{
	public function __construct(
		private readonly DocumentRepository $documentRepository = new DocumentRepository(),
		private readonly DocumentUpdateRepository $updateRepository = new DocumentUpdateRepository(),
		private readonly DocumentVersionRepository $documentVersionRepository = new DocumentVersionRepository(),
		private readonly EventLogService $eventLogService = new EventLogService(),
		private readonly EventRepository $eventRepository = new EventRepository(),
		private readonly TemplateChangeTracker $templateChangeTracker = new TemplateChangeTracker(),
	) {}

	/**
	 * Folds the journal up to the cursor of an editor into the snapshot it sent and the projection.
	 *
	 * @return int|false|null the cursor the journal was drained up to, NULL when the journal was kept, or FALSE
	 *     when the window was empty and the document was left untouched
	 */
	public function compactFromEditor(
		int $documentId,
		string $title,
		string $markdown,
		int $processedUpToId,
		?string $yjsState,
	): int|false|null
	{
		// Read under the 'compact' lock held by the caller, so both values stay valid for the whole write. The
		// journal head is the one the drain is measured against, hence a single read shared by the clamp and
		// by deleteUpToIdReturningAuthors.
		$journalLastId = $this->updateRepository->getLastId($documentId);
		$storedUptoId = $this->documentRepository->getMaterializedUptoId($documentId) ?? 0;
		$uptoId = DocumentRepository::clampMaterializationCursor(
			$processedUpToId,
			$journalLastId,
			$storedUptoId,
		);

		// A cursor below the stored watermark belongs to a client compacting a state everyone else has
		// moved past. The forward-only guard refuses its projection, and the destructive half has to be
		// refused with it: YJS_STATE carries no watermark of its own, so the older snapshot would silently
		// roll the CRDT back, and the drain would destroy the very patches needed to catch that snapshot
		// up again. An equal cursor is not behind - materialization gets there without touching the
		// journal or the snapshot, and refusing the drain there would let the journal grow without bound.
		$isBehindWatermark = $uptoId < $storedUptoId;

		// No patch at or below the cursor: everything this client is about to settle has already been
		// compacted. Unless the projection still lags behind, going on would only rewrite the snapshot with
		// the same state and pay for a Disk reconciliation and a content-settled event on top.
		$windowEmpty = $this->updateRepository->getPreviousId($documentId, $uptoId + 1) === null;

		// The drain is only safe when a snapshot arrives to replace what it destroys: the editor rebuilds
		// the document from YJS_STATE and never falls back to MARKDOWN, so cutting the journal without a
		// fresh snapshot leaves the previous one in charge and the next open silently discards the work the
		// cut patches carried. Without a snapshot the command degenerates into materialization - the
		// projection below is written all the same, and the next compaction that does carry one drains the
		// window it left behind. Orthogonal to the watermark guard: that one asks whether this client is
		// current, this one whether it brought the state to keep.
		//
		// An empty string is not a snapshot: the action signature is a nullable string, so a client that
		// sends nothing meaningful still arrives here with '' rather than null. Read as a snapshot it
		// would blank YJS_STATE and drain the journal behind it - everywhere else (getYjsState,
		// CollaborationProvider) an empty state already means "there is none".
		$hasSnapshot = $yjsState !== null && $yjsState !== '';

		// Projection write goes through the shared forward-only guard: it writes MARKDOWN + content date +
		// cursor WITHOUT moving UPDATED_AT, and raises the derived-stale flag. A false return means a concurrent
		// write is already at or ahead of this cursor: the projection is left as-is, without a rollback and,
		// unless the window is empty too, without stopping the compaction, whose journal drain and version below
		// are gated on their own terms.
		$projectionAdvanced = $this->documentRepository->materializeProjection($documentId, $markdown, $uptoId);
		// A document without a stored snapshot is the exception: materialization alone can put the cursor
		// where compaction is asked to go, and the snapshot this client brings is then the only one there is.
		if (
			$windowEmpty
			&& !$projectionAdvanced
			&& !(
				!$isBehindWatermark
				&& $hasSnapshot
				&& $this->documentRepository->getYjsState($documentId) === null
			)
		)
		{
			return false;
		}

		$authorIds = [];
		$drainedUptoId = null;
		if (!$isBehindWatermark && $hasSnapshot)
		{
			// YJS_STATE is persisted via updatePartial (which does not move UPDATED_AT), never save().
			$this->documentRepository->updatePartial($documentId, ['YJS_STATE' => $yjsState]);

			$deleteResult = $this->updateRepository->deleteUpToIdReturningAuthors($documentId, $uptoId);
			$authorIds = $deleteResult->getData()['authorIds'] ?? [];
			$drainedUptoId = $uptoId;
		}

		$this->recordSettledVersion($documentId, $title, $markdown, $authorIds);

		return $drainedUptoId;
	}

	/**
	 * Writes a chunk the server has folded itself: the snapshot, the render of it as MARKDOWN, and exactly the rows
	 * the snapshot holds leave the journal. The write is not refused like the one of an editor: the server has
	 * folded every row of the chunk under the lock, so the cursor only moves forward, and a row with a lower id
	 * that was committed after the chunk was read stays for the next pass.
	 *
	 * A chunk before the last one keeps the MARKDOWN an editor has rendered past it: the rows between are not in its
	 * render, and the next chunk that brings them may never be written.
	 *
	 * @param list<int> $ids the rows of the chunk
	 * @param bool $closesPass the chunk folds the journal up to the head of the pass
	 * @return list<int> authors of those rows
	 */
	public function writeServerChunk(
		int $documentId,
		string $stateBase64,
		string $markdown,
		array $ids,
		bool $closesPass,
	): array
	{
		$this->documentRepository->updatePartial($documentId, ['YJS_STATE' => $stateBase64]);
		$uptoId = max($ids);
		if ($closesPass || ($this->documentRepository->getMaterializedUptoId($documentId) ?? 0) <= $uptoId)
		{
			$this->documentRepository->writeServerContent($documentId, $markdown, $uptoId);
		}

		return $this->updateRepository->deleteByIdsReturningAuthors($documentId, $ids)->getData()['authorIds'] ?? [];
	}

	/**
	 * The version and the content_changed event of the text a compaction settled on.
	 *
	 * The old "markdown != previousMarkdown" check no longer works: materialization keeps MARKDOWN fresh, so
	 * the pre-compact body already equals the incoming text and the check would almost always read
	 * "unchanged". The version is instead gated by three things, independent of materializeProjection's
	 * return (that governs only the projection, never history):
	 *   1. activity kill-switch on (a version without a matching event has no eventId);
	 *   2. authorIds non-empty — patches were actually merged from the journal, i.e. there was a real edit
	 *      (empty window → another editor already compacted this batch, ALG-01 dedup);
	 *   3. the current text differs from the last settled state — suppresses a no-op version (compared
	 *      against history, not MARKDOWN, which materialization keeps fresh).
	 *
	 * @param list<int> $authorIds authors of the journal rows the compaction drained
	 */
	public function recordSettledVersion(int $documentId, string $title, string $markdown, array $authorIds): void
	{
		if (empty($authorIds))
		{
			return;
		}

		if (!Configuration::isActivityEnabled())
		{
			// With the journal off there is no event to carry it, and a template still has to know it was
			// edited since it was taken from its article.
			$this->templateChangeTracker->markEditedIfTemplate($documentId);

			return;
		}

		if (!$this->differsFromLatestVersion($documentId, $markdown))
		{
			return;
		}

		$versionId = null;
		if ($markdown !== '')
		{
			$version = $this->documentVersionRepository->save(
				DocumentVersion::create($documentId, $markdown, $title),
			);
			$versionId = $version->getId();
		}

		$this->eventLogService->record(
			EventTable::SCOPE_DOCUMENT,
			$documentId,
			'content_changed',
			null,
			$versionId,
			$authorIds,
		);
	}

	/**
	 * True when the incoming text differs from the last settled state. Baseline is history rather than
	 * the current MARKDOWN, which materialization keeps equal to the incoming text and would always read
	 * as "unchanged".
	 *
	 * History is not only the version table. Clearing a document is recorded as a content_changed event
	 * WITHOUT a version (an empty version is deliberately not stored), so after "A → cleared" the newest
	 * version still says A. Comparing against it alone made the return to A read as no change at all,
	 * and that genuine edit produced neither a version nor a timeline entry. When the newest
	 * content_changed event carries no version, the last settled state was the empty text.
	 *
	 * The comparison itself runs on a fingerprint (byte length + MD5 computed by the database) so that a
	 * MEDIUMTEXT body is not pulled on every compaction just to be told it changed. Only when the cheap
	 * probe reports a match is the body read back, to settle the improbable collision exactly.
	 */
	private function differsFromLatestVersion(int $documentId, string $markdown): bool
	{
		$latestEvent = $this->eventRepository->getLatestVersionIdOfType(
			EventTable::SCOPE_DOCUMENT,
			$documentId,
			'content_changed',
		);
		if ($latestEvent['found'] && $latestEvent['versionId'] === null)
		{
			return $markdown !== '';
		}

		$fingerprint = $this->documentVersionRepository->getLatestFingerprint($documentId);
		if ($fingerprint === null)
		{
			return true;
		}

		// The fingerprint describes the stored bytes, and MARKDOWN is stored emoji-encoded: compare
		// against the value the field's save modifier would produce, not against the raw string.
		$stored = Emoji::encode($markdown);
		if ($fingerprint['length'] !== strlen($stored) || $fingerprint['hash'] !== md5($stored))
		{
			return true;
		}

		$latest = $this->documentVersionRepository->getById($fingerprint['id']);

		return $latest === null || $latest->getMarkdown() !== $markdown;
	}
}
