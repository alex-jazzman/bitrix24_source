<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Sidebar;

use Bitrix\Main\Type\DateTime;
use Bitrix\Note\Internal\Repository\DocumentViewRepository;
use Bitrix\Note\Internal\Repository\SharedSeenRepository;

/**
 * New rows of the "shared with me" section. A row is new while its grant is later than both the user's last
 * view of the document and the mark "everything seen" of the section: a grant raised to a higher level is
 * dated anew and brings the row back as new.
 */
final class SharedUnreadService
{
	// The panel prints a count at the cap as "cap - 1 +", like the counters of favorites.
	public const COUNT_CAP = 100;
	// The first portion holds what a reader usually has since the mark; a longer pass takes larger ones, since
	// every portion costs a round of queries.
	private const SCAN_PAGE = 100;
	private const SCAN_PAGE_MAX = 400;
	// Grants read past the mark at most: a reader who opened them one by one has new rows scattered among
	// read ones, and the count stays a lower bound rather than a pass over everything shared.
	public const SCAN_LIMIT = 1000;
	// Grants read at most, hidden ones included: every stream of a code reads a portion of its own, and a
	// reader whose grants are mostly hidden from the section would otherwise have all of them read.
	private const READ_LIMIT = 3000;
	// Seconds the mark keeps behind now when it moves up on its own.
	private const MARK_MARGIN = 60;

	public function __construct(
		private readonly SharedSectionGrantService $grantService = new SharedSectionGrantService(),
		private readonly SharedSeenRepository $seenRepository = new SharedSeenRepository(),
		private readonly DocumentViewRepository $viewRepository = new DocumentViewRepository(),
	) {}

	/**
	 * The mark of the user in seconds, written on the first read. A user without one gets $firstMark, or now.
	 */
	public function seenAt(int $userId, ?DateTime $firstMark = null): int
	{
		return $this->seenRepository->getOrCreate($userId, $firstMark ?? new DateTime())->getTimestamp();
	}

	public function markAllSeen(int $userId): void
	{
		// Only ever forward: a slower request of an earlier press must not take back a later one.
		$now = new DateTime();
		$this->seenRepository->getOrCreate($userId, $now);
		$this->seenRepository->raise($userId, $now);
	}

	/**
	 * @param list<array{documentId: int, sharedAt: int}> $grants
	 * @return array<int, true> ids of the new ones
	 */
	public function unreadAmong(int $userId, array $grants, int $seenAt): array
	{
		$fresh = [];
		foreach ($grants as $grant)
		{
			if ($grant['sharedAt'] > $seenAt)
			{
				$fresh[$grant['documentId']] = $grant['sharedAt'];
			}
		}
		if ($fresh === [])
		{
			return [];
		}

		$viewedAt = $this->viewRepository->getViewedAtMap($userId, array_keys($fresh));
		$unread = [];
		foreach ($fresh as $documentId => $sharedAt)
		{
			if (!isset($viewedAt[$documentId]) || $sharedAt > $viewedAt[$documentId])
			{
				$unread[$documentId] = true;
			}
		}

		return $unread;
	}

	/**
	 * New rows of the top level, at most the cap. The section is read newest first down to the mark, so the
	 * cost follows what was shared since the mark, not the whole section.
	 *
	 * @param string[] $codesPersonal
	 * @param int[] $wholeCollectionIds
	 * @param list<array{documentId: int, sharedAt: int}>|null $subtreeRoots read ahead with at least
	 * {@see SCAN_LIMIT}; null reads them here, once for all portions
	 */
	public function count(
		int $userId,
		array $codesPersonal,
		array $wholeCollectionIds,
		int $seenAt,
		?array $subtreeRoots = null,
	): int
	{
		$subtreeRoots ??= $this->grantService->readSubtreeRoots(
			$codesPersonal,
			self::SCAN_LIMIT,
			$wholeCollectionIds,
		);
		$count = 0;
		$scanned = 0;
		$read = 0;
		$after = null;
		$reachedMark = false;
		// The second down from which every grant newer than the mark is read: the mark may take its place.
		$readUpTo = null;
		$lastUnreadAt = null;
		$take = self::SCAN_PAGE;
		while ($count < self::COUNT_CAP && $scanned < self::SCAN_LIMIT && $read < self::READ_LIMIT)
		{
			$take = min($take, self::SCAN_LIMIT - $scanned);
			$within = $this->grantService->getPageWithin(
				$codesPersonal,
				$after,
				$take,
				$wholeCollectionIds,
				self::READ_LIMIT - $read,
				subtreeRoots: $subtreeRoots,
			);
			$page = $within['rows'];
			$read += $within['read'];
			if ($page === [])
			{
				$reachedMark = !$within['cut'];
				break;
			}

			$unread = $this->unreadAmong($userId, $page, $seenAt);
			$count += count($unread);
			$scanned += count($page);
			foreach ($page as $grant)
			{
				if ($grant['sharedAt'] <= $seenAt)
				{
					break;
				}
				if (isset($unread[$grant['documentId']]))
				{
					$readUpTo = null;
					$lastUnreadAt = $grant['sharedAt'];
				}
				elseif ($readUpTo === null)
				{
					// A new row of the same second stays above the mark.
					$readUpTo = $grant['sharedAt'] === $lastUnreadAt ? $grant['sharedAt'] - 1 : $grant['sharedAt'];
				}
			}

			// Grants left unread may be newer than the mark: the mark stays.
			if ($within['cut'])
			{
				break;
			}

			$last = end($page);
			if (count($page) < $take || $last['sharedAt'] <= $seenAt)
			{
				$reachedMark = $count < self::COUNT_CAP;
				break;
			}
			$after = ['sharedAt' => $last['sharedAt'], 'id' => $last['documentId']];
			$take = min($take * 2, self::SCAN_PAGE_MAX);
		}

		// Otherwise the mark stays where the reader first saw the section, and a reader who opens new rows one
		// by one makes every count read through all that came since. It goes only up to a second every grant
		// of which is read, so no row changes state, and stays a margin behind a grant not committed yet.
		if ($reachedMark && $readUpTo !== null)
		{
			$markAt = min($readUpTo, time() - self::MARK_MARGIN);
			if ($markAt > $seenAt)
			{
				$this->seenRepository->raise($userId, DateTime::createFromTimestamp($markAt));
			}
		}

		return min($count, self::COUNT_CAP);
	}
}
