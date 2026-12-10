<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Sidebar;

use Bitrix\Note\Internal\Repository\SharedSectionGrantRepository;

/**
 * Top level of the "shared with me" section: the reader's explicit grants and subtree roots as one page
 * over (sharedAt DESC, id DESC), a document once at its latest own grant and only when the reader sees it
 * in the section. The cost is the number of subtree roots of the reader's codes plus the page, whatever
 * the size of what they open.
 *
 * Explicit grants are read as streams, one per code, in portions of the index alone; the rights of a
 * portion are checked by a second query over its document ids, and a stream is read on until it holds
 * enough visible rows or ends. Subtree roots are few and carry their rights inside their own query.
 */
final class SharedSectionGrantService
{
	// Ceiling of a stream portion: a portion grows from the asked limit while its rows keep being hidden.
	private const MAX_PORTION = 1000;

	public function __construct(
		private readonly SharedSectionGrantRepository $repository = new SharedSectionGrantRepository(),
	) {}

	/**
	 * @param string[] $codes personal access codes of the reader
	 * @param array{sharedAt: int, id: int}|null $after last row of the previous page, exclusive
	 * @param int[] $wholeCollectionIds bases the reader sees whole: their documents are not in the section
	 * @return list<array{documentId: int, sharedAt: int}> newest first, at most $limit
	 */
	public function getPage(array $codes, ?array $after, int $limit, array $wholeCollectionIds): array
	{
		return $this->readPage($codes, $after, $limit, $wholeCollectionIds)['rows'];
	}

	/**
	 * A page that reads at most $scanLimit explicit grants, hidden ones included: a reader whose grants are
	 * mostly hidden from the section (bases seen whole, archive, trash) would otherwise make the page read
	 * all of them. A cut page holds rows of the section, but not every row down to its last one.
	 *
	 * @param string[] $codes personal access codes of the reader
	 * @param array{sharedAt: int, id: int}|null $after last row of the previous page, exclusive
	 * @param int[] $wholeCollectionIds
	 * @param int $firstPortion the first portion of a stream when it is to be larger than $limit
	 * @param list<array{documentId: int, sharedAt: int}>|null $subtreeRoots roots read ahead by
	 * {@see readSubtreeRoots()} for a pass over several pages; null reads them for this page
	 * @return array{rows: list<array{documentId: int, sharedAt: int}>, read: int, cut: bool}
	 */
	public function getPageWithin(
		array $codes,
		?array $after,
		int $limit,
		array $wholeCollectionIds,
		int $scanLimit,
		int $firstPortion = 0,
		?array $subtreeRoots = null,
	): array
	{
		return $this->readPage(
			$codes,
			$after,
			$limit,
			$wholeCollectionIds,
			max(1, $scanLimit),
			$firstPortion,
			$subtreeRoots,
		);
	}

	/**
	 * The subtree roots of the reader, newest first, at most $limit. Every root of every code is looked up,
	 * so a pass over several pages reads them once and hands them to each page, which is valid as long as
	 * the pass takes no more than $limit rows in all.
	 *
	 * @param string[] $codes personal access codes of the reader
	 * @param int[] $wholeCollectionIds
	 * @return list<array{documentId: int, sharedAt: int}>
	 */
	public function readSubtreeRoots(array $codes, int $limit, array $wholeCollectionIds): array
	{
		if (empty($codes) || $limit <= 0)
		{
			return [];
		}

		$sourceIds = $this->repository->listSubtreeSources($codes);
		if (empty($sourceIds))
		{
			return [];
		}

		return $this->mergeNewestFirst(
			$this->repository->listSubtreeRoots($sourceIds, $codes, null, $limit, $wholeCollectionIds),
			$limit,
		);
	}

	/**
	 * @param list<array{documentId: int, sharedAt: int}>|null $subtreeRoots
	 * @return array{rows: list<array{documentId: int, sharedAt: int}>, read: int, cut: bool}
	 */
	private function readPage(
		array $codes,
		?array $after,
		int $limit,
		array $wholeCollectionIds,
		?int $scanLimit = null,
		int $firstPortion = 0,
		?array $subtreeRoots = null,
	): array
	{
		if (empty($codes) || $limit <= 0)
		{
			return ['rows' => [], 'read' => 0, 'cut' => false];
		}

		$read = 0;
		$cut = false;
		$rows = $this->readVisibleExplicitGrants(
			$codes,
			$after,
			$limit,
			$wholeCollectionIds,
			$scanLimit,
			$firstPortion,
			$read,
			$cut,
		);

		if ($subtreeRoots !== null)
		{
			foreach ($subtreeRoots as $root)
			{
				if ($after === null || self::isOlderThan($root, $after))
				{
					$rows[] = $root;
				}
			}
		}
		else
		{
			$sourceIds = $this->repository->listSubtreeSources($codes);
			if (!empty($sourceIds))
			{
				array_push(
					$rows,
					...$this->repository->listSubtreeRoots($sourceIds, $codes, $after, $limit, $wholeCollectionIds),
				);
			}
		}

		return ['rows' => $this->mergeNewestFirst($rows, $limit), 'read' => $read, 'cut' => $cut];
	}

	/**
	 * The keyset of the page, (sharedAt, id) DESC, over a row read ahead.
	 *
	 * @param array{documentId: int, sharedAt: int} $row
	 * @param array{sharedAt: int, id: int} $after
	 */
	private static function isOlderThan(array $row, array $after): bool
	{
		return $row['sharedAt'] < (int)$after['sharedAt']
			|| ($row['sharedAt'] === (int)$after['sharedAt'] && $row['documentId'] < (int)$after['id']);
	}

	/**
	 * Visible explicit grants of every code. A stream goes on while it holds fewer than $limit visible
	 * rows; a portion grows while its rows keep being hidden, so a long run of them costs a few rounds
	 * rather than one per page. With $scanLimit the streams stop once that many grants are read, and
	 * $cut tells that some were left.
	 *
	 * @param string[] $codes
	 * @param array{sharedAt: int, id: int}|null $after
	 * @param int[] $wholeCollectionIds
	 * @return list<array{documentId: int, sharedAt: int}> a document possibly more than once
	 */
	private function readVisibleExplicitGrants(
		array $codes,
		?array $after,
		int $limit,
		array $wholeCollectionIds,
		?int $scanLimit,
		int $firstPortion,
		int &$read,
		bool &$cut,
	): array
	{
		$afterByCode = array_fill_keys($codes, $after);
		$kept = array_fill_keys($codes, 0);
		$verdicts = [];
		$visibleRows = [];
		$portion = max($limit, $firstPortion);
		while (!empty($afterByCode))
		{
			if ($scanLimit !== null)
			{
				$left = $scanLimit - $read;
				if ($left <= 0)
				{
					$cut = true;
					break;
				}
				// Every stream takes a portion of its own, so the streams share what is left.
				$portion = max(1, min($portion, intdiv($left + count($afterByCode) - 1, count($afterByCode))));
			}

			$portions = $this->repository->readExplicitGrantPortions($afterByCode, $portion, $codes);
			$this->judge(
				array_column(array_merge([], ...array_values($portions)), 'documentId'),
				$verdicts,
				$codes,
				$wholeCollectionIds,
			);

			$next = [];
			foreach (array_keys($afterByCode) as $code)
			{
				$rows = $portions[$code] ?? [];
				$read += count($rows);
				foreach ($rows as $row)
				{
					if ($verdicts[$row['documentId']])
					{
						$visibleRows[] = $row;
						$kept[$code]++;
					}
				}

				// A short portion is the end of the stream.
				if (count($rows) === $portion && $kept[$code] < $limit)
				{
					$last = end($rows);
					$next[$code] = ['sharedAt' => $last['sharedAt'], 'id' => $last['documentId']];
				}
			}

			$afterByCode = $next;
			$portion = min($portion * 2, max(self::MAX_PORTION, $limit));
		}

		return $visibleRows;
	}

	/**
	 * Adds the verdicts of documents not judged yet: whether the reader sees them in the section.
	 *
	 * @param int[] $documentIds
	 * @param array<int, bool> $verdicts
	 * @param string[] $codes
	 * @param int[] $wholeCollectionIds
	 */
	private function judge(array $documentIds, array &$verdicts, array $codes, array $wholeCollectionIds): void
	{
		$unknown = [];
		foreach ($documentIds as $documentId)
		{
			if (!isset($verdicts[$documentId]))
			{
				$unknown[$documentId] = true;
			}
		}

		$visible = $this->repository->listVisibleDocumentIds(array_keys($unknown), $codes, $wholeCollectionIds);
		foreach (array_keys($unknown) as $documentId)
		{
			$verdicts[$documentId] = isset($visible[$documentId]);
		}
	}

	/**
	 * Rows of several streams folded into one page: a document once, at its latest date, newest first.
	 *
	 * @param list<array{documentId: int, sharedAt: int}> $rows
	 * @return list<array{documentId: int, sharedAt: int}>
	 */
	private function mergeNewestFirst(array $rows, int $limit): array
	{
		$latest = [];
		foreach ($rows as $row)
		{
			$documentId = $row['documentId'];
			if (!isset($latest[$documentId]) || $row['sharedAt'] > $latest[$documentId])
			{
				$latest[$documentId] = $row['sharedAt'];
			}
		}

		$page = [];
		foreach ($latest as $documentId => $sharedAt)
		{
			$page[] = ['documentId' => (int)$documentId, 'sharedAt' => $sharedAt];
		}

		usort(
			$page,
			static fn(array $left, array $right): int =>
				[$right['sharedAt'], $right['documentId']] <=> [$left['sharedAt'], $left['documentId']],
		);

		return array_slice($page, 0, $limit);
	}
}
