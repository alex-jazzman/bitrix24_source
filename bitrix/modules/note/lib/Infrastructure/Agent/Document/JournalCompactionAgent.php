<?php

declare(strict_types=1);

namespace Bitrix\Note\Infrastructure\Agent\Document;

use Bitrix\Main\Config\Feature;
use Bitrix\Main\Config\Option;
use Bitrix\Main\Result;
use Bitrix\Note\Internal\Config\Feature\RestContentEdit;
use Bitrix\Note\Internal\Repository\DocumentUpdateRepository;
use Bitrix\Note\Internal\Service\Collaboration\ServerCompactionOutcome;
use Bitrix\Note\Internal\Service\Collaboration\ServerCompactor;
use Bitrix\Note\Public\Command\CompactDocumentJournalCommand;

/**
 * Folds the journals nobody folds: a document whose newest row is older than an hour gets one pass of the server,
 * a batch of such documents per run, in the order of their ids from the cursor the previous run left. The cursor
 * passes a document before its pass: a pass that kills the process leaves the next run after that document, not
 * on it again. A pass that folded only a part of a long journal brings the next run back to its document in a
 * minute.
 *
 * Takes no lock of its own: the lock of every document is the one its pass takes, and on MySQL 5.6 taking a second
 * named lock in the same session would silently release the first.
 */
final class JournalCompactionAgent
{
	private const BATCH_SIZE = 20;
	private const CURSOR_OPTION = 'journal_compaction_cursor';
	// A full batch means more documents are waiting: the next one comes in a minute, not in a day. Not sooner, so
	// that on a portal running agents on hits the backlog is not folded on the requests of its users.
	private const BATCH_RESCHEDULE_SECONDS = 60;
	private const RESCHEDULE_EXPRESSION = 'Bitrix\Note\Infrastructure\Agent\Document\JournalCompactionAgent::run();';

	/**
	 * @param DocumentUpdateRepository|null $updateRepository Seams the scheduler never passes: the agent is
	 * @param \Closure(int): mixed|null $compactDocument a call expression, so a test has no other way to reach the
	 *                                                   selection or to make the pass over one document fail.
	 * @return string The reschedule expression (the agent always stays registered).
	 */
	public static function run(
		?DocumentUpdateRepository $updateRepository = null,
		?\Closure $compactDocument = null,
	): string
	{
		if (!Feature::isEnabled(RestContentEdit::class))
		{
			return self::RESCHEDULE_EXPRESSION;
		}

		$updateRepository ??= new DocumentUpdateRepository();
		$compactDocument ??= static fn(int $documentId): mixed
			=> (new CompactDocumentJournalCommand($documentId))->run()
		;

		$cursor = (int)Option::get('note', self::CURSOR_OPTION, '0');
		$documentIds = $updateRepository->listStaleDocumentIds(
			$cursor,
			ServerCompactor::getQuietCutoff(),
			self::BATCH_SIZE,
		);

		$partialId = null;
		foreach ($documentIds as $documentId)
		{
			Option::set('note', self::CURSOR_OPTION, (string)$documentId);
			try
			{
				$result = $compactDocument($documentId);
				if (
					$partialId === null
					&& $result instanceof Result
					&& ($result->getData()['outcome'] ?? null) === ServerCompactionOutcome::PARTIAL
				)
				{
					$partialId = $documentId;
				}
			}
			catch (\Throwable $exception)
			{
				// The command logs its own failures and does not throw; whatever got past it must not stop the batch.
				(new ServerCompactor())->logFailure($documentId, $exception);
			}
		}

		if ($partialId !== null)
		{
			Option::set('note', self::CURSOR_OPTION, (string)($partialId - 1));
		}
		elseif (count($documentIds) < self::BATCH_SIZE)
		{
			// a write drops the cached options of the whole module: an idle run at the start writes nothing
			if ($cursor !== 0 || $documentIds !== [])
			{
				Option::set('note', self::CURSOR_OPTION, '0');
			}

			return self::RESCHEDULE_EXPRESSION;
		}

		global $pPERIOD;
		$pPERIOD = self::BATCH_RESCHEDULE_SECONDS;

		return self::RESCHEDULE_EXPRESSION;
	}
}
