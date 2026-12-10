<?php

declare(strict_types=1);

namespace Bitrix\Note\Infrastructure\Agent\Link;

use Bitrix\Main\Config\Option;
use Bitrix\Note\Internal\Model\DocumentTable;
use Bitrix\Note\Internal\Repository\DocumentRepository;
use Bitrix\Note\Internal\Service\Link\DocumentLinkIndexService;

/**
 * One-time pass that fills b_note_document_link for content written before the feature
 * existed. The live writer only reacts to a save, so without this pass a document nobody touches
 * again would never appear in anyone's backlinks.
 *
 * Forward-only keyset scan over b_note_document.ID in chunks of {@see CHUNK_SIZE}, so the pass is
 * strictly finite and self-unregisters (returns '') when the scan runs out of rows. The cursor and the
 * running totals are stored after every chunk, not once per tick: a process that dies mid-tick — on a
 * huge document, say — loses one chunk at most. That chunk is announced before its work starts
 * ({@see OPTION_CURRENT}); the next entry finds it above the cursor and hands its documents to the
 * derived-projection queue in one write instead of reading them again, so a document that kills the
 * process is not met by the scan a second time. Stored per chunk rather than per document: every
 * Option::set drops the module's option cache.
 *
 * Each document goes through the ordinary {@see DocumentLinkIndexService} rebuild, which rewrites the
 * whole target set of a source: meeting the same document twice — a chunk repeated after a crash, a
 * second pass, an ordinary save racing the agent — writes the same set again and nothing else, so
 * reentrancy costs nothing extra here.
 *
 * The rollout order this belongs to is: install with the UI flag off, let the pass finish, then
 * turn the flag on. A durable "done" marker ({@see OPTION_DONE}) survives {@see clearState()} and is
 * checked on entry, so a pass registered again after it finished costs one empty tick instead of a
 * second full scan. The check has to live here rather than in the updater that registers the agent:
 * an updater runs with the module unloaded, where note classes are not autoloadable and the new
 * files may not have arrived yet, so registration is necessarily blind.
 *
 * Documents in the legacy json format are counted, not rebuilt: their MARKDOWN holds an encoded
 * TipTap tree the extractor must never see (same reasoning as in the index service). The count goes
 * into the completion record, which is what makes the ADR's "practically none are left" assumption
 * checkable on a live portal instead of assumed.
 */
final class DocumentLinkBackfillAgent
{
	private const MODULE_ID = 'note';
	private const CHUNK_SIZE = 10;
	private const WATCHDOG_SECONDS = 10.0;
	private const MAX_FRUITLESS_TICKS = 3;
	private const OPTION_CURSOR = 'document_link_backfill_cursor';
	private const OPTION_FRUITLESS_TICKS = 'document_link_backfill_fruitless_ticks';
	private const OPTION_REBUILT = 'document_link_backfill_rebuilt';
	private const OPTION_SKIPPED = 'document_link_backfill_skipped';
	private const OPTION_FAILED = 'document_link_backfill_failed';
	// Last id of the chunk in work. Above the cursor only when the process died inside that chunk; absent,
	// unreadable or not above the cursor, it means nothing.
	private const OPTION_CURRENT = 'document_link_backfill_current';
	// [C4] Permanent completion marker — the ONE option {@see clearState()} must not erase. {@see run()}
	// checks it on entry so a re-registered pass leaves without re-scanning the table.
	public const OPTION_DONE = 'document_link_backfill_done';
	private const RESCHEDULE_EXPRESSION = 'Bitrix\Note\Infrastructure\Agent\Link\DocumentLinkBackfillAgent::run();';

	/**
	 * @param \Closure|null $stopwatch returns the current time in seconds; replaceable in tests
	 * @return string Empty string to self-unregister; otherwise the reschedule expression.
	 */
	public static function run(
		?\Closure $stopwatch = null,
		?DocumentLinkIndexService $indexService = null,
		?DocumentRepository $documentRepository = null,
	): string
	{
		// [C4] Whoever registered this row could not know the pass is over — see the class comment.
		if (self::isDone())
		{
			return '';
		}

		$stopwatch ??= static fn(): float => microtime(true);
		$indexService ??= new DocumentLinkIndexService();
		$documentRepository ??= new DocumentRepository();

		$cursor = self::loadCursor();
		$current = self::loadCurrent();
		if ($current > $cursor)
		{
			if (!self::recoverCrashedChunk($documentRepository, $cursor, $current))
			{
				return self::RESCHEDULE_EXPRESSION;
			}

			$cursor = $current;
		}

		$startTime = $stopwatch();
		$rebuilt = 0;
		$attempted = 0;
		$finished = false;

		while (true)
		{
			$rows = $documentRepository->listIdsWithContentFormatAfter($cursor, self::CHUNK_SIZE);
			if (empty($rows))
			{
				$finished = true;

				break;
			}

			$lastId = (int)end($rows)['ID'];
			self::saveCurrent($lastId);

			$mdIds = [];
			$chunkSkipped = 0;
			foreach ($rows as $row)
			{
				if ($row['CONTENT_FORMAT'] === DocumentTable::CONTENT_FORMAT_JSON)
				{
					$chunkSkipped++;

					continue;
				}

				$mdIds[] = $row['ID'];
			}

			$result = ['rebuilt' => 0, 'failedIds' => [], 'attempted' => 0];
			if (!empty($mdIds))
			{
				// [C2-perf] Whole chunk in two batched reads instead of two SELECTs per document.
				$result = $indexService->rebuildBatch($mdIds);
			}

			$failedIds = array_map('intval', $result['failedIds']);
			if (!empty($failedIds))
			{
				// [C2-corr] A failed document is NOT left to a save that may never come: the cursor is about
				// to move past it and clearState() will wipe the pass, so its derived-projection flag is
				// raised and the projection agent rebuilds it.
				try
				{
					$documentRepository->markDerivedStale($failedIds);
				}
				catch (\Throwable $e)
				{
					// The cursor stays before the chunk and the chunk stays announced: the next entry hands
					// the whole chunk to the queue.
					self::logError('chunk up to document ' . $lastId . ': flagging failed documents failed: '
						. $e->getMessage());

					return self::RESCHEDULE_EXPRESSION;
				}

				foreach ($failedIds as $failedId)
				{
					self::logError('document ' . $failedId . ': backfill rebuild failed');
				}
			}

			$cursor = $lastId;
			self::saveCursor($cursor);
			self::addToTotals($result['rebuilt'], $chunkSkipped, count($failedIds));

			$rebuilt += $result['rebuilt'];
			$attempted += $result['attempted'];

			if (($stopwatch() - $startTime) > self::WATCHDOG_SECONDS)
			{
				break;
			}
		}

		if ($finished)
		{
			self::logCompletion(self::loadTotals(), 'complete');
			self::markDone();
			self::clearState();

			return '';
		}

		if ($rebuilt > 0)
		{
			self::resetFruitlessTicks();

			return self::RESCHEDULE_EXPRESSION;
		}

		if ($attempted === 0)
		{
			// A chunk of nothing but legacy documents is not a fruitless tick: the scan moved on.
			return self::RESCHEDULE_EXPRESSION;
		}

		// Every document this tick actually tried to reindex failed. That is a broken portal, not a
		// broken document, so the retries are bounded instead of running the table out.
		if (self::registerFruitlessTick() >= self::MAX_FRUITLESS_TICKS)
		{
			// [C4] Deliberately NOT markDone(): the scan stopped short of the end of the table, so the
			// tail is still unindexed. clearState() drops the run state (cursor included), which lets the
			// next update check re-register the agent for a fresh full pass that reaches the stuck tail
			// again — setting the done marker here would gate that re-registration off forever.
			self::logCompletion(
				self::loadTotals(),
				'stopped after ' . self::MAX_FRUITLESS_TICKS . ' ticks without progress',
			);
			self::clearState();

			return '';
		}

		return self::RESCHEDULE_EXPRESSION;
	}

	/**
	 * The process died inside the chunk ending at $current. Its documents are not read again — one of them
	 * may be what killed the process — but handed to the derived-projection queue in one write, and counted
	 * as failed. They are no part of what a tick tried to rebuild, so they never make a tick fruitless.
	 *
	 * @return bool false when the flags could not be written: the cursor and the announced chunk stay put
	 */
	private static function recoverCrashedChunk(DocumentRepository $documentRepository, int $cursor, int $current): bool
	{
		$ids = [];
		foreach ($documentRepository->listIdsWithContentFormatAfter($cursor, self::CHUNK_SIZE) as $row)
		{
			if ((int)$row['ID'] > $current)
			{
				break;
			}

			if ($row['CONTENT_FORMAT'] !== DocumentTable::CONTENT_FORMAT_JSON)
			{
				$ids[] = (int)$row['ID'];
			}
		}

		if (!empty($ids))
		{
			try
			{
				$documentRepository->markDerivedStale($ids);
			}
			catch (\Throwable $e)
			{
				self::logError('chunk up to document ' . $current . ': handing the interrupted chunk to the '
					. 'projection queue failed: ' . $e->getMessage());

				return false;
			}
		}

		self::saveCursor($current);
		self::addToTotals(0, 0, count($ids));

		return true;
	}

	private static function loadCursor(): int
	{
		return max(0, (int)Option::get(self::MODULE_ID, self::OPTION_CURSOR, '0'));
	}

	private static function saveCursor(int $cursor): void
	{
		Option::set(self::MODULE_ID, self::OPTION_CURSOR, (string)max(0, $cursor));
	}

	private static function loadCurrent(): int
	{
		return max(0, (int)Option::get(self::MODULE_ID, self::OPTION_CURRENT, '0'));
	}

	private static function saveCurrent(int $id): void
	{
		Option::set(self::MODULE_ID, self::OPTION_CURRENT, (string)max(0, $id));
	}

	/**
	 * The counters are carried across chunks and ticks so the closing record covers the whole pass, not
	 * the last chunk of it.
	 */
	private static function addToTotals(int $rebuilt, int $skipped, int $failed): void
	{
		self::addToTotal(self::OPTION_REBUILT, $rebuilt);
		self::addToTotal(self::OPTION_SKIPPED, $skipped);
		self::addToTotal(self::OPTION_FAILED, $failed);
	}

	private static function addToTotal(string $name, int $delta): void
	{
		if ($delta > 0)
		{
			Option::set(self::MODULE_ID, $name, (string)(self::loadTotal($name) + $delta));
		}
	}

	/**
	 * @return array{rebuilt: int, skipped: int, failed: int}
	 */
	private static function loadTotals(): array
	{
		return [
			'rebuilt' => self::loadTotal(self::OPTION_REBUILT),
			'skipped' => self::loadTotal(self::OPTION_SKIPPED),
			'failed' => self::loadTotal(self::OPTION_FAILED),
		];
	}

	private static function loadTotal(string $name): int
	{
		return max(0, (int)Option::get(self::MODULE_ID, $name, '0'));
	}

	private static function registerFruitlessTick(): int
	{
		$ticks = (int)Option::get(self::MODULE_ID, self::OPTION_FRUITLESS_TICKS, '0') + 1;
		Option::set(self::MODULE_ID, self::OPTION_FRUITLESS_TICKS, (string)$ticks);

		return $ticks;
	}

	private static function resetFruitlessTicks(): void
	{
		if ((int)Option::get(self::MODULE_ID, self::OPTION_FRUITLESS_TICKS, '0') !== 0)
		{
			Option::set(self::MODULE_ID, self::OPTION_FRUITLESS_TICKS, '0');
		}
	}

	/**
	 * [C4] Whether the one-time pass has already run to completion on this portal.
	 */
	public static function isDone(): bool
	{
		return Option::get(self::MODULE_ID, self::OPTION_DONE, 'N') === 'Y';
	}

	private static function markDone(): void
	{
		Option::set(self::MODULE_ID, self::OPTION_DONE, 'Y');
	}

	private static function clearState(): void
	{
		foreach (
			[
				self::OPTION_CURSOR,
				self::OPTION_FRUITLESS_TICKS,
				self::OPTION_REBUILT,
				self::OPTION_SKIPPED,
				self::OPTION_FAILED,
				self::OPTION_CURRENT,
			] as $name
		)
		{
			Option::delete(self::MODULE_ID, ['name' => $name]);
		}
	}

	/**
	 * @param array{rebuilt: int, skipped: int, failed: int} $totals
	 */
	private static function logCompletion(array $totals, string $outcome): void
	{
		\CEventLog::Add([
			'SEVERITY' => $totals['failed'] > 0 ? \CEventLog::SEVERITY_ERROR : \CEventLog::SEVERITY_INFO,
			'AUDIT_TYPE_ID' => 'NOTE_DOCUMENT_LINK_BACKFILL',
			'MODULE_ID' => 'note',
			'DESCRIPTION' => 'DocumentLinkBackfillAgent ' . $outcome
				. ': rebuilt ' . $totals['rebuilt']
				. ', skipped by json format ' . $totals['skipped']
				. ', failed ' . $totals['failed'],
		]);
	}

	private static function logError(string $message): void
	{
		\CEventLog::Add([
			'SEVERITY' => \CEventLog::SEVERITY_ERROR,
			'AUDIT_TYPE_ID' => 'NOTE_DOCUMENT_LINK_BACKFILL_ERROR',
			'MODULE_ID' => 'note',
			'DESCRIPTION' => 'DocumentLinkBackfillAgent: ' . $message,
		]);
	}
}
