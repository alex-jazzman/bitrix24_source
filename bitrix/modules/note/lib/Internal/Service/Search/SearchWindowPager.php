<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Search;

use Bitrix\Main\Type\Collection;
use Bitrix\Main\Type\DateTime;
use Bitrix\Note\Internal\Model\Document;
use Bitrix\Note\Internal\Repository\DocumentRepository;
use Bitrix\Note\Internal\Repository\DocumentSearchRepository;

/**
 * Pages of the search window and the cursors between them: the documents of a page the user may see, read
 * in the order the first page fixed.
 */
final class SearchWindowPager
{
	// A page of a fixed order whose documents were hidden meanwhile is filled by the next ids: up to three more
	// reads of a page each, 120 ids in all.
	private const REFILL_BATCH = 30;
	private const REFILL_READS = 3;

	private const DOCUMENT_SELECT = [
		'ID', 'TITLE', 'PARENT_ID', 'COLLECTION_ID', 'EMOJI', 'CREATED_AT', 'UPDATED_AT',
		'CONTENT_UPDATED_AT',
	];

	public function __construct(
		private readonly SearchCache $cache = new SearchCache(),
		private readonly DocumentSearchRepository $searchRepository = new DocumentSearchRepository(),
		private readonly DocumentRepository $documentRepository = new DocumentRepository(),
	) {}

	/**
	 * A page of the best matches. The first page fixes their order for the next ones, as {@see datePage()} does:
	 * a document renamed meanwhile, its title now matching, neither repeats nor drops out between the pages. Without
	 * the order, when it has expired, the page is the slice of the order as it is now from the offset.
	 *
	 * The cached order gives the ids only: who may see a document of the page is read live, so a right withdrawn
	 * a moment ago is kept even by the order fixed before it.
	 *
	 * @param \Closure(): list<int> $orderedIds the ids in the order of the best matches now
	 * @return array{array<int, Document>, array{offset: int, order?: string}|null}
	 */
	public function bestPage(
		int $userId,
		SearchScope $scope,
		string $context,
		\Closure $orderedIds,
		int $offset,
		?array $after,
		int $limit,
	): array
	{
		[$token, $position] = $this->orderPosition($after);
		$order = $offset > 0 && $token !== '' ? $this->cache->order($userId, $context, $token) : null;
		if ($order !== null && $position <= count($order))
		{
			$rest = array_slice($order, $position);
			[$documents, $read] = $this->readVisibleRows($rest, $scope, $limit);

			return [$documents, $read < count($rest)
				? ['offset' => $offset + $limit, 'order' => $token . ':' . ($position + $read)]
				: null,
			];
		}

		$ids = $orderedIds();
		$documents = $this->readVisible(array_slice($ids, $offset, $limit), $scope);
		if ($offset + $limit >= count($ids))
		{
			return [$documents, null];
		}
		$nextCursor = ['offset' => $offset + $limit];
		if ($offset === 0)
		{
			$nextCursor['order'] = $this->cache->storeOrder($userId, $context, $ids) . ':' . $limit;
		}

		return [$documents, $nextCursor];
	}

	/**
	 * A page of the results by a date. The first page fixes their order for the next ones (see
	 * {@see SearchCache::storeOrder()}): a next page continues that order from the position the cursor names, so
	 * an edit made meanwhile neither repeats a document nor drops one between the pages. Without the order, when
	 * it has expired, the page is read by the dates as they are now after the document of the cursor.
	 *
	 * The cursor is the last row the page shows: a document hidden from the user since the order was fixed gives
	 * it neither its title nor its date.
	 *
	 * @param int[] $documentIds
	 * @return array{array<int, Document>, array{at: string, title: string, id: int, order: string}|null}
	 */
	public function datePage(
		int $userId,
		SearchScope $scope,
		string $context,
		array $documentIds,
		SearchDateOrder $sort,
		?array $after,
		int $limit,
	): array
	{
		$cursor = $this->dateCursor($after);
		[$token, $position] = $this->orderPosition($after);
		$order = $cursor !== null && $token !== '' ? $this->cache->order($userId, $context, $token) : null;
		if ($order !== null && $position <= count($order))
		{
			$rest = array_slice($order, $position);
		}
		else
		{
			$keys = $this->dateKeys($documentIds, $sort);
			if ($cursor !== null)
			{
				$direction = $sort->direction() === SORT_DESC ? -1 : 1;
				$keys = array_values(array_filter($keys, static function (array $key) use ($cursor, $direction): bool {
					$comparison = ($key['timestamp'] <=> $cursor['timestamp']) * $direction;
					$comparison = $comparison ?: strcmp($key['title'], $cursor['title']);
					$comparison = $comparison ?: $key['id'] <=> $cursor['id'];

					return $comparison > 0;
				}));
			}
			$rest = array_column($keys, 'id');
			$position = 0;
			$token = count($rest) > $limit ? $this->cache->storeOrder($userId, $context, $rest) : '';
		}

		[$documents, $read] = $this->readVisibleRows($rest, $scope, $limit);
		if ($read >= count($rest))
		{
			return [$documents, null];
		}

		$last = $documents === [] ? null : $documents[array_key_last($documents)];
		if ($last === null && $cursor === null)
		{
			return [$documents, null];
		}
		$key = $last !== null ? $this->dateKey($sort, $last) : null;

		return [$documents, [
			'at' => $key['at'] ?? (string)$after['at'],
			'title' => $key['title'] ?? mb_strtolower((string)$after['title']),
			'id' => $key['id'] ?? $cursor['id'],
			'order' => $token !== '' ? $token . ':' . ($position + $read) : '',
		]];
	}

	/**
	 * The documents of $documentIds the scope may see, with the fields a row of the window shows.
	 *
	 * @param int[] $documentIds
	 * @return array<int, Document>
	 */
	public function readVisible(array $documentIds, SearchScope $scope): array
	{
		return $this->searchRepository->readVisible($documentIds, $scope, self::DOCUMENT_SELECT);
	}

	/**
	 * @param int[] $documentIds
	 * @return list<int> the ids in the order by the date
	 */
	public function dateOrdered(array $documentIds, SearchDateOrder $sort): array
	{
		return array_column($this->dateKeys($documentIds, $sort), 'id');
	}

	/**
	 * The first $limit documents of $documentIds the scope may see, in their order. When the rights to some of
	 * them were withdrawn since the order was fixed, the next ids are read by REFILL_BATCH more, at most
	 * REFILL_READS times, so a page is not answered empty while the documents after it are visible.
	 *
	 * @param list<int> $documentIds
	 * @return array{array<int, Document>, int} the documents by id and how many of the ids were looked through
	 */
	private function readVisibleRows(array $documentIds, SearchScope $scope, int $limit): array
	{
		$documents = [];
		$read = 0;
		$total = count($documentIds);
		for ($reads = 0; $reads <= self::REFILL_READS && $read < $total && count($documents) < $limit; $reads++)
		{
			$batch = array_slice($documentIds, $read, $reads === 0 ? $limit : self::REFILL_BATCH);
			$visible = $this->readVisible($batch, $scope);
			foreach ($batch as $documentId)
			{
				$read++;
				if (isset($visible[$documentId]))
				{
					$documents[$documentId] = $visible[$documentId];
					if (count($documents) === $limit)
					{
						break;
					}
				}
			}
		}

		return [$documents, $read];
	}

	/**
	 * The fixed order and the position in it the cursor continues from, '' and 0 without them.
	 *
	 * @return array{string, int}
	 */
	private function orderPosition(?array $after): array
	{
		$order = $after['order'] ?? null;
		if (!is_string($order) || preg_match('/^([0-9a-f]{32}):([0-9]{1,6})$/D', $order, $match) !== 1)
		{
			return ['', 0];
		}

		return [$match[1], (int)$match[2]];
	}

	/** @param int[] $documentIds */
	private function dateKeys(array $documentIds, SearchDateOrder $sort): array
	{
		$keys = [];
		foreach ($this->documentRepository->getSortKeysByIds($documentIds) as $documentId => $row)
		{
			$keys[] = $this->sortKey(
				$sort,
				$row['CREATED_AT'],
				$row['UPDATED_AT'],
				$row['CONTENT_UPDATED_AT'],
				(string)$row['TITLE'],
				(int)$documentId,
			);
		}
		if ($keys !== [])
		{
			Collection::sortByColumn($keys, [
				'timestamp' => [$sort->direction(), SORT_NUMERIC],
				'title' => [SORT_ASC, SORT_STRING],
				'id' => [SORT_ASC, SORT_NUMERIC],
			]);
		}

		return $keys;
	}

	/** @return array{at: string, timestamp: int, title: string, id: int} */
	private function dateKey(SearchDateOrder $sort, Document $document): array
	{
		return $this->sortKey(
			$sort,
			$document->getCreatedAt(),
			$document->getUpdatedAt(),
			$document->getContentUpdatedAt(),
			(string)$document->getTitle(),
			(int)$document->getId(),
		);
	}

	/** @return array{at: string, timestamp: int, title: string, id: int} */
	private function sortKey(
		SearchDateOrder $sort,
		?DateTime $createdAt,
		?DateTime $updatedAt,
		?DateTime $contentUpdatedAt,
		string $title,
		int $documentId,
	): array
	{
		$at = $sort->byCreation() ? $createdAt : DocumentModifiedAt::of($updatedAt, $contentUpdatedAt);

		return [
			'at' => $at->format('c'),
			'timestamp' => $at->getTimestamp(),
			'title' => mb_strtolower($title),
			'id' => $documentId,
		];
	}

	private function dateCursor(?array $after): ?array
	{
		if (!is_string($after['at'] ?? null) || !is_string($after['title'] ?? null))
		{
			return null;
		}
		$id = $after['id'] ?? null;
		if ((!is_int($id) && (!is_string($id) || preg_match('/^[0-9]+$/D', $id) !== 1)) || (int)$id <= 0)
		{
			return null;
		}
		try
		{
			$at = \DateTimeImmutable::createFromFormat(DATE_ATOM, $after['at']);
		}
		catch (\ValueError)
		{
			return null;
		}
		if ($at === false || $at->format('c') !== $after['at'])
		{
			return null;
		}

		return [
			'timestamp' => $at->getTimestamp(),
			'title' => mb_strtolower($after['title']),
			'id' => (int)$id,
		];
	}
}
