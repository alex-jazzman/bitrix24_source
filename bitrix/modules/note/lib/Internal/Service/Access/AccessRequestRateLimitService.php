<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Access;

use Bitrix\Main\DB\DuplicateEntryException;
use Bitrix\Main\DB\SqlQueryException;
use Bitrix\Main\Error;
use Bitrix\Main\ORM\Fields\Relations\Reference;
use Bitrix\Main\ORM\Query\Join;
use Bitrix\Main\ORM\Query\Query;
use Bitrix\Main\Result;
use Bitrix\Main\Type\DateTime;
use Bitrix\Note\Internal\Model\DocumentAccessRequestLimitTable;
use Bitrix\Note\Internal\Model\DocumentTable;

/**
 * b_note_document_access_request_limit access: how long the pair (document, user) has to wait
 * before a new access request is accepted again.
 *
 * The ladder climbs one step per accepted new request - 60, 60, 120, 180, 300, 600, 900 and then
 * 1200 seconds for every further one - and is counted from the moment the last new request was
 * accepted. Only an accepted request moves it: a refusal, an expired request, a repeat while the
 * request is still open and a failure anywhere in the creation neither spend a step nor move the time.
 *
 * Server time comes in as a parameter, never from a clock read inside the calculation: the caller
 * checks the attempt and stores the state against the same moment, and a check is reproducible.
 *
 * The service authorizes nothing and opens no transaction of its own. Writing an acceptance belongs
 * to the creation transaction that carries the request and the notification agent, and the lock
 * around it is held by the coordinator.
 */
class AccessRequestRateLimitService
{
	public const ERROR_RATE_LIMITED = 'NOTE_ACCESS_REQUEST_RATE_LIMITED';
	public const ERROR_STORAGE_FAILED = 'NOTE_ACCESS_REQUEST_LIMIT_STORAGE_FAILED';

	/**
	 * Without an accepted request for this long the ladder starts over, so the next request counts
	 * as the first one. Checked on every read and every attempt - no agent decides the moment.
	 */
	public const RESET_AFTER_SECONDS = 86400;

	/** Seconds to wait after the request that put the pair on stage 1, 2, ... */
	private const DELAYS = [60, 60, 120, 180, 300, 600, 900, 1200];
	private const FIRST_STAGE = 1;
	private const LAST_STAGE = 8;

	private const ROW_FIELDS = ['DOCUMENT_ID', 'USER_ID', 'STAGE', 'LAST_ACCEPTED_AT'];

	/**
	 * Seconds left until a new request of this pair may be accepted; 0 when it may be accepted now.
	 * Reading costs nothing: neither the stage nor the accepted time changes here.
	 */
	public function remainingSeconds(int $documentId, int $userId, DateTime $now): int
	{
		if ($documentId <= 0 || $userId <= 0)
		{
			return 0;
		}

		$state = $this->findState($documentId, $userId);

		return $state === null ? 0 : self::calculateRemainingSeconds($state, $now);
	}

	/**
	 * Records that a new request of this pair has been accepted at $now and returns the stage it
	 * reached as `stage`, with the wait it arms as `retryAfterSeconds`.
	 *
	 * The attempt is checked here as well, so the accepted time moves only once the previous wait is
	 * over: an attempt before the boundary comes back as ERROR_RATE_LIMITED carrying the seconds left
	 * in the error data, and leaves the state exactly as it was.
	 */
	public function registerAccepted(int $documentId, int $userId, DateTime $now): Result
	{
		$result = new Result();

		if ($documentId <= 0 || $userId <= 0)
		{
			return $result->addError(new Error('Invalid access request limit parameters.'));
		}

		$state = $this->findState($documentId, $userId);

		if ($state === null)
		{
			return $this->insertState($documentId, $userId, $now, $result);
		}

		$remaining = self::calculateRemainingSeconds($state, $now);
		if ($remaining > 0)
		{
			return $result->addError(new Error(
				'Access request is not allowed yet.',
				self::ERROR_RATE_LIMITED,
				['retryAfterSeconds' => $remaining],
			));
		}

		$stage = self::isResetDue($state, $now)
			? self::FIRST_STAGE
			: min($state['STAGE'] + 1, self::LAST_STAGE)
		;

		return $this->updateState($documentId, $userId, $stage, $now, $result);
	}

	/**
	 * Drops the wait of the pair, so the next request counts as the first one again. Granting view or
	 * higher resets the limit; a refusal, an expired request and a withdrawn notification do not.
	 */
	public function reset(int $documentId, int $userId): void
	{
		if ($documentId <= 0 || $userId <= 0)
		{
			return;
		}

		DocumentAccessRequestLimitTable::deleteByFilter([
			'=DOCUMENT_ID' => $documentId,
			'=USER_ID' => $userId,
		]);
	}

	/**
	 * {@see reset()} for a whole set of users of one document, in a single statement: a grant to a
	 * department drops the waits of everyone it satisfied at once, and the caller must not pay a
	 * DELETE per user inside an HTTP hit.
	 *
	 * @param int[] $userIds
	 */
	public function resetForUsers(int $documentId, array $userIds): void
	{
		$userIds = array_values(array_unique(array_filter(
			array_map(static fn($id): int => (int)$id, $userIds),
			static fn(int $id): bool => $id > 0,
		)));
		if ($documentId <= 0 || $userIds === [])
		{
			return;
		}

		DocumentAccessRequestLimitTable::deleteByFilter([
			'=DOCUMENT_ID' => $documentId,
			'@USER_ID' => $userIds,
		]);
	}

	/**
	 * A page of states whose last accepted request is older than $threshold. Reads only; the sweep
	 * decides its own threshold from RESET_AFTER_SECONDS.
	 *
	 * @return array<int, array{DOCUMENT_ID: int, USER_ID: int, STAGE: int, LAST_ACCEPTED_AT: DateTime}>
	 */
	public function findOlderThan(
		DateTime $threshold,
		int $afterDocumentId = 0,
		int $afterUserId = 0,
		int $limit = 100,
	): array
	{
		$query = DocumentAccessRequestLimitTable::query()
			->setSelect(self::ROW_FIELDS)
			->where('LAST_ACCEPTED_AT', '<', $threshold)
			->addOrder('DOCUMENT_ID')
			->addOrder('USER_ID')
			->setLimit(max(1, $limit))
		;
		if ($afterDocumentId > 0)
		{
			$query->where(
				Query::filter()->logic('or')
					->where('DOCUMENT_ID', '>', $afterDocumentId)
					->where(
						Query::filter()
							->where('DOCUMENT_ID', $afterDocumentId)
							->where('USER_ID', '>', $afterUserId)
					)
			);
		}

		$rows = $query->fetchAll();

		return array_map(static fn(array $row): array => self::normalizeRow($row), $rows);
	}

	/**
	 * Removes the states $threshold has left behind. Housekeeping only - a state older than the reset
	 * window imposes no wait anyway, so dropping it changes nothing for the pair.
	 */
	public function deleteOlderThan(DateTime $threshold): void
	{
		DocumentAccessRequestLimitTable::deleteByFilter(['<LAST_ACCEPTED_AT' => $threshold]);
	}

	/**
	 * Every pair of the given documents that holds a state, in one statement. Only those who asked
	 * have a row, so a grant reads its handful of waits here instead of walking an audience counted
	 * in thousands.
	 *
	 * @param int[] $documentIds
	 * @return array<int, array{DOCUMENT_ID: int, USER_ID: int, STAGE: int, LAST_ACCEPTED_AT: DateTime}>
	 */
	public function findByDocuments(array $documentIds): array
	{
		$documentIds = array_values(array_unique(array_filter(
			array_map(static fn($id): int => (int)$id, $documentIds),
			static fn(int $id): bool => $id > 0,
		)));
		if ($documentIds === [])
		{
			return [];
		}

		$rows = DocumentAccessRequestLimitTable::query()
			->setSelect(self::ROW_FIELDS)
			->whereIn('DOCUMENT_ID', $documentIds)
			->fetchAll()
		;

		return array_map(static fn(array $row): array => self::normalizeRow($row), $rows);
	}

	/**
	 * {@see findByDocuments()} for the documents of one knowledge base, states first: the collection
	 * holds thousands of documents while only the asked ones have a row here.
	 *
	 * @return array<int, array{DOCUMENT_ID: int, USER_ID: int, STAGE: int, LAST_ACCEPTED_AT: DateTime}>
	 */
	public function findByCollection(int $collectionId): array
	{
		if ($collectionId <= 0)
		{
			return [];
		}

		$rows = DocumentAccessRequestLimitTable::query()
			->registerRuntimeField(new Reference(
				'DOCUMENT',
				DocumentTable::class,
				Join::on('this.DOCUMENT_ID', 'ref.ID'),
				['join_type' => Join::TYPE_INNER],
			))
			->setSelect(self::ROW_FIELDS)
			->where('DOCUMENT.COLLECTION_ID', $collectionId)
			->fetchAll()
		;

		return array_map(static fn(array $row): array => self::normalizeRow($row), $rows);
	}

	public function deleteByDocument(int $documentId): void
	{
		$this->deleteByDocuments([$documentId]);
	}

	/**
	 * The ladder of every pair of the given documents, in one statement: an article removed for good
	 * takes the waits it armed with it, and the cascade removes whole batches of articles at once
	 * ({@see \Bitrix\Note\Internal\Service\RecycleBin\HardDeleteService}).
	 *
	 * @param int[] $documentIds
	 */
	public function deleteByDocuments(array $documentIds): void
	{
		$documentIds = array_values(array_unique(array_filter(
			array_map(static fn($id): int => (int)$id, $documentIds),
			static fn(int $id): bool => $id > 0,
		)));
		if ($documentIds === [])
		{
			return;
		}

		DocumentAccessRequestLimitTable::deleteByFilter(['@DOCUMENT_ID' => $documentIds]);
	}

	public function deleteByUser(int $userId): void
	{
		if ($userId <= 0)
		{
			return;
		}

		DocumentAccessRequestLimitTable::deleteByFilter(['=USER_ID' => $userId]);
	}

	private function insertState(int $documentId, int $userId, DateTime $now, Result $result): Result
	{
		try
		{
			$addResult = DocumentAccessRequestLimitTable::add([
				'DOCUMENT_ID' => $documentId,
				'USER_ID' => $userId,
				'STAGE' => self::FIRST_STAGE,
				'LAST_ACCEPTED_AT' => $now,
			]);

			if (!$addResult->isSuccess())
			{
				return $result->addErrors($addResult->getErrors());
			}
		}
		catch (DuplicateEntryException)
		{
			// The pair is the only constraint of the table, so the row appeared between our read and
			// this insert: another acceptance of the same pair got there first and its wait now applies.
			// Reading the table back to say which wait would mean a query inside a transaction
			// PostgreSQL has already aborted, so the attempt is refused instead and the caller's
			// transaction - the request and its notification agent - rolls back with it.
			return $result->addError(
				new Error('Access request limit is being updated concurrently.', self::ERROR_STORAGE_FAILED),
			);
		}
		catch (SqlQueryException $exception)
		{
			return $result->addError(new Error($exception->getMessage(), self::ERROR_STORAGE_FAILED));
		}

		return $result->setData(self::acceptedData(self::FIRST_STAGE));
	}

	private function updateState(int $documentId, int $userId, int $stage, DateTime $now, Result $result): Result
	{
		try
		{
			$updateResult = DocumentAccessRequestLimitTable::update(
				[
					'DOCUMENT_ID' => $documentId,
					'USER_ID' => $userId,
				],
				[
					'STAGE' => $stage,
					'LAST_ACCEPTED_AT' => $now,
				],
			);

			if (!$updateResult->isSuccess())
			{
				return $result->addErrors($updateResult->getErrors());
			}
		}
		catch (SqlQueryException $exception)
		{
			return $result->addError(new Error($exception->getMessage(), self::ERROR_STORAGE_FAILED));
		}

		return $result->setData(self::acceptedData($stage));
	}

	/**
	 * @return array{DOCUMENT_ID: int, USER_ID: int, STAGE: int, LAST_ACCEPTED_AT: DateTime}|null
	 */
	private function findState(int $documentId, int $userId): ?array
	{
		$row = DocumentAccessRequestLimitTable::query()
			->setSelect(self::ROW_FIELDS)
			->where('DOCUMENT_ID', $documentId)
			->where('USER_ID', $userId)
			->setLimit(1)
			->fetch()
		;

		return $row === false ? null : self::normalizeRow($row);
	}

	/**
	 * @return array{stage: int, retryAfterSeconds: int}
	 */
	private static function acceptedData(int $stage): array
	{
		return [
			'stage' => $stage,
			'retryAfterSeconds' => self::delayOfStage($stage),
		];
	}

	/**
	 * @param array{STAGE: int, LAST_ACCEPTED_AT: DateTime} $state
	 */
	private static function calculateRemainingSeconds(array $state, DateTime $now): int
	{
		if (self::isResetDue($state, $now))
		{
			return 0;
		}

		$remaining = self::delayOfStage($state['STAGE']) - self::elapsedSeconds($state, $now);

		return max(0, $remaining);
	}

	/**
	 * @param array{STAGE: int, LAST_ACCEPTED_AT: DateTime} $state
	 */
	private static function isResetDue(array $state, DateTime $now): bool
	{
		return self::elapsedSeconds($state, $now) >= self::RESET_AFTER_SECONDS;
	}

	/**
	 * @param array{STAGE: int, LAST_ACCEPTED_AT: DateTime} $state
	 */
	private static function elapsedSeconds(array $state, DateTime $now): int
	{
		return $now->getTimestamp() - $state['LAST_ACCEPTED_AT']->getTimestamp();
	}

	private static function delayOfStage(int $stage): int
	{
		$stage = max(self::FIRST_STAGE, min($stage, self::LAST_STAGE));

		return self::DELAYS[$stage - 1];
	}

	/**
	 * @return array{DOCUMENT_ID: int, USER_ID: int, STAGE: int, LAST_ACCEPTED_AT: DateTime}
	 */
	private static function normalizeRow(array $row): array
	{
		return [
			'DOCUMENT_ID' => (int)$row['DOCUMENT_ID'],
			'USER_ID' => (int)$row['USER_ID'],
			'STAGE' => (int)$row['STAGE'],
			'LAST_ACCEPTED_AT' => $row['LAST_ACCEPTED_AT'],
		];
	}
}
