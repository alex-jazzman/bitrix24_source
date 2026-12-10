<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Access;

use Bitrix\Main\Application;
use Bitrix\Main\DB\DuplicateEntryException;
use Bitrix\Main\DB\SqlQueryException;
use Bitrix\Main\Error;
use Bitrix\Main\ORM\Fields\ExpressionField;
use Bitrix\Main\ORM\Query\Query;
use Bitrix\Main\Result;
use Bitrix\Main\Security\Random;
use Bitrix\Main\Type\DateTime;
use Bitrix\Note\Internal\Model\DocumentAccessRequestTable;
use Bitrix\Note\Internal\Repository\DocumentRepository;

/**
 * b_note_document_access_request access: open a request, read it, close it and remove it by
 * document or by user.
 *
 * The service authorizes nothing - who may ask for access and who may answer is decided by the
 * controller and by the answer handler above it. Rows are returned as plain arrays: a request
 * carries no behaviour, so it has no entity class.
 *
 * delete(), deleteByDocuments() and deleteByUser() are storage primitives of the request lifecycle
 * protocol, not its entry points: closing a request goes through the coordinator, which registers
 * the removal of its notifications first. deleteByUser() has no caller in the module yet - nothing
 * here reacts to a deleted account.
 */
class AccessRequestService
{
	public const ERROR_REQUEST_EXISTS = 'NOTE_ACCESS_REQUEST_EXISTS';
	public const ERROR_STORAGE_FAILED = 'NOTE_ACCESS_REQUEST_STORAGE_FAILED';
	public const ERROR_TEMPLATE = 'NOTE_ACCESS_REQUEST_TEMPLATE';

	private const ROW_FIELDS = ['DOCUMENT_ID', 'USER_ID', 'REQUEST_ID', 'CREATED_AT'];
	private const REQUEST_ID_BYTES = 16;
	private const REQUEST_ID_INDEX = 'UX_NOTE_DOCUMENT_ACCESS_REQUEST_REQUEST_ID';

	/**
	 * Opens a request for the pair and returns its fresh REQUEST_ID as `requestId`.
	 *
	 * "One open request per pair" is the primary key, not a preceding read: a pair that already
	 * has a request comes back as ERROR_REQUEST_EXISTS.
	 *
	 * One insert, never a retry loop. create() runs inside the coordinator's transaction, and on
	 * PostgreSQL a constraint violation aborts that transaction, so a second insert after it could
	 * only fail as well; while the collision such a retry would exist for - two equal draws of 128
	 * random bits - does not happen. A collision is therefore answered as a storage failure, for the
	 * caller to repeat as a whole and outside the transaction it poisoned.
	 */
	public function create(int $documentId, int $userId): Result
	{
		$result = new Result();

		if ($documentId <= 0 || $userId <= 0)
		{
			return $result->addError(new Error('Invalid access request parameters.'));
		}

		// A template follows its base and has no rights of its own to ask for.
		if ((new DocumentRepository())->isTemplate($documentId))
		{
			return $result->addError(new Error('A template has no access to request.', self::ERROR_TEMPLATE));
		}

		$requestId = $this->generateRequestId();

		try
		{
			$addResult = DocumentAccessRequestTable::add([
				'DOCUMENT_ID' => $documentId,
				'USER_ID' => $userId,
				'REQUEST_ID' => $requestId,
				'CREATED_AT' => new DateTime(),
			]);

			if (!$addResult->isSuccess())
			{
				return $result->addErrors($addResult->getErrors());
			}

			return $result->setData(['requestId' => $requestId]);
		}
		catch (DuplicateEntryException $exception)
		{
			// Two constraints can refuse the row and the drivers report both the same way, so the
			// index name in the database message is what tells them apart. The pair is the safe
			// default: reading the table back to ask which it was would run a query inside a
			// transaction PostgreSQL has already aborted.
			if ($this->isRequestIdCollision($exception))
			{
				return $result->addError(new Error($exception->getMessage(), self::ERROR_STORAGE_FAILED));
			}

			return $result->addError(new Error('Access request already exists.', self::ERROR_REQUEST_EXISTS));
		}
		catch (SqlQueryException $exception)
		{
			return $result->addError(new Error($exception->getMessage(), self::ERROR_STORAGE_FAILED));
		}
	}

	/**
	 * @return array{DOCUMENT_ID: int, USER_ID: int, REQUEST_ID: string, CREATED_AT: DateTime}|null
	 */
	public function find(int $documentId, int $userId): ?array
	{
		if ($documentId <= 0 || $userId <= 0)
		{
			return null;
		}

		$row = DocumentAccessRequestTable::query()
			->setSelect(self::ROW_FIELDS)
			->where('DOCUMENT_ID', $documentId)
			->where('USER_ID', $userId)
			->setLimit(1)
			->fetch()
		;

		return $row === false ? null : self::normalizeRow($row);
	}

	/**
	 * Closes the request of the pair, but only the one $requestId names, and reports whether this
	 * call is the one that removed it. Two handlers racing to answer the same request both find a
	 * row, and only the one whose DELETE matched gets true - the other must not act a second time.
	 */
	public function delete(int $documentId, int $userId, string $requestId): bool
	{
		if ($documentId <= 0 || $userId <= 0 || $requestId === '')
		{
			return false;
		}

		DocumentAccessRequestTable::deleteByFilter([
			'=DOCUMENT_ID' => $documentId,
			'=USER_ID' => $userId,
			'=REQUEST_ID' => $requestId,
		]);

		return Application::getConnection()->getAffectedRowsCount() > 0;
	}

	/**
	 * Open requests for the documents of one knowledge base, requests first: one open request per
	 * pair and the cap on open requests keep this table small, while the collection behind it holds
	 * thousands of documents.
	 *
	 * @return array<int, array{DOCUMENT_ID: int, USER_ID: int, REQUEST_ID: string, CREATED_AT: DateTime}>
	 */
	public function findOpenByCollection(int $collectionId): array
	{
		if ($collectionId <= 0)
		{
			return [];
		}

		$rows = DocumentAccessRequestTable::query()
			->setSelect(self::ROW_FIELDS)
			->where('DOCUMENT.COLLECTION_ID', $collectionId)
			->fetchAll()
		;

		return array_map(static fn(array $row): array => self::normalizeRow($row), $rows);
	}

	/**
	 * How many requests this user has open right now, over all documents.
	 *
	 * A row lives exactly as long as its request does: whatever closes one - an answer, a grant, a
	 * physically deleted document or the TTL cleanup - removes the row, so a closed request is not
	 * counted here and the place it took is free again.
	 */
	public function countOpenByUser(int $userId): int
	{
		if ($userId <= 0)
		{
			return 0;
		}

		$row = DocumentAccessRequestTable::query()
			->registerRuntimeField(new ExpressionField('CNT', 'COUNT(*)'))
			->setSelect(['CNT'])
			->where('USER_ID', $userId)
			->fetch()
		;

		return $row === false ? 0 : (int)$row['CNT'];
	}

	public function deleteByDocument(int $documentId): void
	{
		$this->deleteByDocuments([$documentId]);
	}

	/**
	 * Every request of the given documents, in one statement: the cascade of a physical deletion
	 * removes whole batches of documents at once ({@see \Bitrix\Note\Internal\Service\RecycleBin\HardDeleteService}).
	 *
	 * @param int[] $documentIds
	 */
	public function deleteByDocuments(array $documentIds): void
	{
		$documentIds = self::normalizeIds($documentIds);
		if ($documentIds === [])
		{
			return;
		}

		DocumentAccessRequestTable::deleteByFilter(['@DOCUMENT_ID' => $documentIds]);
	}

	public function deleteByUser(int $userId): void
	{
		if ($userId <= 0)
		{
			return;
		}

		DocumentAccessRequestTable::deleteByFilter(['=USER_ID' => $userId]);
	}

	/**
	 * Open requests of the given documents. Reads only: what an open request costs besides its row
	 * (the notifications already sent) is known one level up, so the closing happens there.
	 *
	 * @param int[] $documentIds
	 * @return array<int, array{DOCUMENT_ID: int, USER_ID: int, REQUEST_ID: string, CREATED_AT: DateTime}>
	 */
	public function findOpenByDocuments(array $documentIds): array
	{
		$documentIds = self::normalizeIds($documentIds);
		if ($documentIds === [])
		{
			return [];
		}

		$rows = DocumentAccessRequestTable::query()
			->setSelect(self::ROW_FIELDS)
			->whereIn('DOCUMENT_ID', $documentIds)
			->fetchAll()
		;

		return array_map(static fn(array $row): array => self::normalizeRow($row), $rows);
	}

	/**
	 * A page of requests older than $threshold. Reads only - what an expired request costs
	 * besides its row (the notification) is known one level up, so the removal happens there.
	 *
	 * @return array<int, array{DOCUMENT_ID: int, USER_ID: int, REQUEST_ID: string, CREATED_AT: DateTime}>
	 */
	public function findOlderThan(
		DateTime $threshold,
		int $afterDocumentId = 0,
		int $afterUserId = 0,
		int $limit = 100,
	): array
	{
		$query = DocumentAccessRequestTable::query()
			->setSelect(self::ROW_FIELDS)
			->where('CREATED_AT', '<', $threshold)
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
	 * @param int[] $ids
	 * @return int[]
	 */
	private static function normalizeIds(array $ids): array
	{
		return array_values(array_unique(array_filter(
			array_map(static fn($id): int => (int)$id, $ids),
			static fn(int $id): bool => $id > 0,
		)));
	}

	private function generateRequestId(): string
	{
		return bin2hex(Random::getBytes(self::REQUEST_ID_BYTES));
	}

	private function isRequestIdCollision(DuplicateEntryException $exception): bool
	{
		// PostgreSQL keeps index names in lower case, MySQL as declared.
		return stripos($exception->getDatabaseMessage(), self::REQUEST_ID_INDEX) !== false;
	}

	/**
	 * @return array{DOCUMENT_ID: int, USER_ID: int, REQUEST_ID: string, CREATED_AT: DateTime}
	 */
	private static function normalizeRow(array $row): array
	{
		return [
			'DOCUMENT_ID' => (int)$row['DOCUMENT_ID'],
			'USER_ID' => (int)$row['USER_ID'],
			'REQUEST_ID' => (string)$row['REQUEST_ID'],
			'CREATED_AT' => $row['CREATED_AT'],
		];
	}
}
