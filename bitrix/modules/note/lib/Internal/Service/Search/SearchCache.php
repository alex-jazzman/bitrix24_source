<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Search;

use Bitrix\Main\Application;
use Bitrix\Main\Data\Cache;
use Bitrix\Main\Security\Random;
use Bitrix\Note\Internal\Configuration;

/**
 * What the search keeps between requests: the live documents of every base, one entry for the whole portal, and
 * the ranked windows of queries, under the generation of the search of the portal. Every write that changes what
 * the search may answer drops the counts, the generation or both, see invalidateAll() and invalidateWindows().
 */
final class SearchCache
{
	public const LIVE_DOCUMENTS_TTL = 3600;
	public const GENERATION_TTL = 3600;
	public const WINDOW_TTL = 300;
	public const ORDER_TTL = 900;

	/**
	 * Columns of b_note_document a write changes the search by; a new or a deleted row
	 * changes it whatever its columns.
	 */
	public const DOCUMENT_FIELDS = ['COLLECTION_ID', 'IS_MAIN', 'IS_ARCHIVED', 'TITLE', 'TRASHED_AT'];

	/**
	 * Columns of b_note_document the filters of the search read: a write of them changes the windows of filtered
	 * queries, never the counts of live documents.
	 */
	public const FILTER_FIELDS = ['CREATED_BY', 'UPDATED_BY', 'CREATED_AT', 'UPDATED_AT', 'CONTENT_UPDATED_AT'];

	/**
	 * Columns of b_note_collection the search depends on: whether the documents of the base are live and who reads
	 * them. Its name, emoji, place and dates are read by the answer itself.
	 */
	public const COLLECTION_FIELDS = ['IS_ARCHIVED', 'TRASHED_AT'];
	public const COLLECTION_ACCESS_FIELDS = ['POLICY_LEVEL'];

	private const LIVE_DOCUMENTS_ID = 'note_search_live_documents';
	private const GENERATION_ID = 'note_search_generation';
	private const TABLE_ID = 'b_note_document';
	private const WINDOW_DIR = '/note/search/window';
	private const ORDER_DIR = '/note/search/order';
	private const GENERATION_LENGTH = 16;

	/** @var array<string, true> entries to drop once more after the response */
	private static array $retry = [];

	/**
	 * @param callable(): array<int, int> $count
	 * @return array<int, int> collectionId => live documents
	 */
	public function liveDocumentsByCollection(callable $count): array
	{
		$cache = Application::getInstance()->getManagedCache();
		if ($cache->read(self::LIVE_DOCUMENTS_TTL, self::LIVE_DOCUMENTS_ID, self::TABLE_ID))
		{
			$counts = $cache->get(self::LIVE_DOCUMENTS_ID);
			if (is_array($counts))
			{
				return $counts;
			}
		}

		$counts = $count();
		// Not stored if the entry was cleaned since read(): the count may predate the change.
		$cache->setImmediate(self::LIVE_DOCUMENTS_ID, $counts);

		return $counts;
	}

	/**
	 * The generation the windows are stored under. A lost entry gives way to a new random one, never to an old
	 * one: windows stored under any previous generation are not reached again.
	 */
	public function generation(): string
	{
		$cache = Application::getInstance()->getManagedCache();
		if ($cache->read(self::GENERATION_TTL, self::GENERATION_ID, self::TABLE_ID))
		{
			$generation = $cache->get(self::GENERATION_ID);
			if (is_string($generation) && $generation !== '')
			{
				return $generation;
			}
		}

		$generation = Random::getString(self::GENERATION_LENGTH);
		// Not stored if the entry was cleaned since read(): windows of this generation are then never reused.
		$cache->setImmediate(self::GENERATION_ID, $generation);

		return $generation;
	}

	public function windowKey(ParsedQuery $query, SearchScope $scope): string
	{
		// The access request setting decides whether a personal grant outweighs a group deny.
		$precedence = Configuration::isAccessRequestEnabled() ? 'P' : '';

		return md5(
			$this->generation() . '|' . $precedence . '||' . $scope->fingerprint()
			. '|' . $query->fingerprint()
		);
	}

	/**
	 * @return array{hits: list<array{int, int, string, float, bool}>, forms: array<int, list<string>>}|null
	 */
	public function window(string $key): ?array
	{
		$cache = Cache::createInstance();
		if (!$cache->initCache(self::WINDOW_TTL, $key, self::WINDOW_DIR))
		{
			return null;
		}

		$data = $cache->getVars();

		return is_array($data) && is_array($data['hits'] ?? null) && is_array($data['forms'] ?? null)
			? $data
			: null
		;
	}

	/**
	 * @param array{hits: list<array{int, int, string, float, bool}>, forms: array<int, list<string>>} $data
	 */
	public function storeWindow(string $key, array $data): void
	{
		$cache = Cache::createInstance();
		$cache->noOutput();
		$cache->forceRewriting(true);
		if ($cache->startDataCache(self::WINDOW_TTL, $key, self::WINDOW_DIR))
		{
			$cache->endDataCache($data);
		}
	}


	/**
	 * The order of the results by a date as the first page of them saw it, for the next pages of the same
	 * results: a document edited meanwhile keeps its place instead of moving above the pages already shown and
	 * dropping out of them. Kept apart from the generation, so the edit that drops the windows keeps it.
	 *
	 * The same results of the same user give the same entry.
	 *
	 * @param list<int> $documentIds
	 * @return string the token the next pages name the order by
	 */
	public function storeOrder(int $userId, string $context, array $documentIds): string
	{
		$documentIds = array_values(array_map('intval', $documentIds));
		$token = md5(implode(',', $documentIds));
		$cache = Cache::createInstance();
		$cache->noOutput();
		$cache->forceRewriting(true);
		if ($cache->startDataCache(self::ORDER_TTL, $this->orderKey($userId, $context, $token), self::ORDER_DIR))
		{
			$cache->endDataCache($documentIds);
		}

		return $token;
	}

	/**
	 * @return list<int>|null null when the order is unknown or has expired
	 */
	public function order(int $userId, string $context, string $token): ?array
	{
		$cache = Cache::createInstance();
		if (!$cache->initCache(self::ORDER_TTL, $this->orderKey($userId, $context, $token), self::ORDER_DIR))
		{
			return null;
		}
		$ids = $cache->getVars();

		return is_array($ids) ? array_values(array_map('intval', $ids)) : null;
	}

	private function orderKey(int $userId, string $context, string $token): string
	{
		return md5($userId . '|' . $context . '|' . $token);
	}

	/**
	 * Drops the counts and the generation now and once more after the response: a write inside an open
	 * transaction is not seen by others until the commit, so a count or a window taken in between would be
	 * stored over the old rows.
	 */
	public static function invalidateAll(): void
	{
		self::invalidate([self::LIVE_DOCUMENTS_ID, self::GENERATION_ID]);
	}

	/**
	 * Drops the generation alone, for writes of rights and of the index: the counts of live documents stay.
	 */
	public static function invalidateWindows(): void
	{
		self::invalidate([self::GENERATION_ID]);
	}

	/**
	 * @param array<string, mixed> $fields column => value of an update
	 */
	public static function invalidateAllIfTouched(array $fields): void
	{
		if (array_intersect_key($fields, array_flip(self::DOCUMENT_FIELDS)) !== [])
		{
			self::invalidateAll();
		}
		elseif (array_intersect_key($fields, array_flip(self::FILTER_FIELDS)) !== [])
		{
			self::invalidateWindows();
		}
	}

	/**
	 * @param array<string, mixed> $fields column => value of an update of a base
	 */
	public static function invalidateAllIfCollectionTouched(array $fields): void
	{
		if (array_intersect_key($fields, array_flip(self::COLLECTION_FIELDS)) !== [])
		{
			self::invalidateAll();
		}
		elseif (array_intersect_key($fields, array_flip(self::COLLECTION_ACCESS_FIELDS)) !== [])
		{
			self::invalidateWindows();
		}
	}

	/**
	 * @param list<string> $ids
	 */
	private static function invalidate(array $ids): void
	{
		foreach ($ids as $id)
		{
			self::clean($id);
		}

		$scheduled = self::$retry !== [];
		self::$retry += array_fill_keys($ids, true);
		if ($scheduled)
		{
			return;
		}

		Application::getInstance()->addBackgroundJob(static function (): void
		{
			$ids = array_keys(self::$retry);
			self::$retry = [];
			foreach ($ids as $id)
			{
				self::clean($id);
			}
		});
	}

	private static function clean(string $id): void
	{
		Application::getInstance()->getManagedCache()->clean($id, self::TABLE_ID);
	}
}
