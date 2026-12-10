<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Access;

use Bitrix\Main\Application;
use Bitrix\Note\Internal\Configuration;

/**
 * The two halves of "these articles just became unreachable, answer whoever was waiting for them",
 * in one place: the transactional close and the notifications that may only follow a commit.
 *
 * Every path that archives a document, moves it to the recycle bin or moves it to another knowledge
 * base owes both - after a move the request answers to the moderators of the new base, not to the
 * ones it was sent to. A request left open by one of them keeps a slot under
 * {@see AccessRequestLifecycleCoordinator::MAX_OPEN_REQUESTS_PER_USER},
 * keeps a confirm notification in front of a moderator who can no longer act on it, and keeps the
 * requester waiting until the daily TTL sweep - which is why the pair lives here rather than being
 * copied into each command.
 *
 * The documents are locked before the state change so the transition meets the access-request paths
 * on the same rows they take ({@see AccessRequestLifecycleCoordinator::createAndSchedule()} and the
 * confirm handler lock the document before deciding that it is live).
 */
final class UnavailableDocumentAccessRequestCloser
{
	private const LOCK_CHUNK = 500;

	public function __construct(
		private readonly AccessRequestLifecycleCoordinator $lifecycle = new AccessRequestLifecycleCoordinator(),
	)
	{
	}

	/**
	 * Owns the transaction for a caller that has none of its own: locks the documents, lets
	 * $applyStateChange make them unavailable, closes their requests, commits, and only then
	 * notifies. With the scenario switched off there is nothing to meet and nothing to close, so the
	 * state change runs as it would without the scenario: no transaction and no row locks of its own.
	 *
	 * @param int[] $documentIds
	 */
	public function closeAround(array $documentIds, callable $applyStateChange): void
	{
		$ids = self::normalizeIds($documentIds);
		if ($ids === [] || !Configuration::isAccessRequestEnabled())
		{
			$applyStateChange();

			return;
		}

		$connection = Application::getConnection();
		$connection->startTransaction();
		try
		{
			self::lockDocuments($ids);
			$applyStateChange();
			$closedRequests = $this->closeInTransaction($ids);
			$connection->commitTransaction();
		}
		catch (\Throwable $e)
		{
			$connection->rollbackTransaction();

			throw $e;
		}

		$this->finish($closedRequests);
	}

	/**
	 * Closes the open requests of the documents inside the caller's own transaction, so the request
	 * rows and the state transition are committed or rolled back together.
	 *
	 * @param int[] $documentIds
	 * @return array<int, array{DOCUMENT_ID: int, USER_ID: int, REQUEST_ID: string}> hand this to
	 *         {@see finish()} once the transaction is committed
	 */
	public function closeInTransaction(array $documentIds): array
	{
		$ids = self::normalizeIds($documentIds);
		if ($ids === [])
		{
			return [];
		}

		$closeResult = $this->lifecycle->closeByUnavailableDocuments($ids);
		if (!$closeResult->isSuccess())
		{
			// The cleanup of a confirm notification that could not be registered would leave a live
			// button on a dead article, so the whole state change goes back instead.
			throw new \RuntimeException('Unable to close access requests for unavailable documents.');
		}

		return $closeResult->getData()['closedRequests'] ?? [];
	}

	/**
	 * @param array<int, array{DOCUMENT_ID: int, USER_ID: int, REQUEST_ID: string}> $closedRequests
	 */
	public function finish(array $closedRequests): void
	{
		if ($closedRequests === [])
		{
			return;
		}

		$this->lifecycle->finishUnavailableDocuments($closedRequests);
	}

	/**
	 * @param int[] $documentIds already normalised: positive, unique and sorted
	 */
	private static function lockDocuments(array $documentIds): void
	{
		$connection = Application::getConnection();
		foreach (array_chunk($documentIds, self::LOCK_CHUNK) as $chunk)
		{
			$connection->query(
				'SELECT ID FROM b_note_document WHERE ID IN (' . implode(',', $chunk) . ')'
				. ' ORDER BY ID FOR UPDATE',
			)->fetchAll();
		}
	}

	/**
	 * @param int[] $documentIds
	 * @return int[]
	 */
	private static function normalizeIds(array $documentIds): array
	{
		$ids = array_values(array_unique(array_filter(
			array_map(static fn($id): int => (int)$id, $documentIds),
			static fn(int $id): bool => $id > 0,
		)));
		sort($ids);

		return $ids;
	}
}
