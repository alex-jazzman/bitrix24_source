<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Repository;

use Bitrix\Main\Application;
use Bitrix\Main\Type\DateTime;
use Bitrix\Note\Internal\Model\SharedSeenTable;

/**
 * b_note_shared_seen access: the moment the "shared with me" section of a user was last seen as a whole.
 */
class SharedSeenRepository
{
	/**
	 * The mark of the user; a user without one gets $now. Without that first mark every grant ever handed to
	 * the user would come up as new the day the section starts telling new ones.
	 */
	public function getOrCreate(int $userId, DateTime $now): DateTime
	{
		$seenAt = $this->find($userId);
		if ($seenAt !== null)
		{
			return $seenAt;
		}

		// A parallel first read keeps the mark it wrote: the update half changes nothing.
		$this->merge($userId, $now, ['USER_ID' => $userId]);

		return $this->find($userId) ?? $now;
	}

	public function save(int $userId, DateTime $seenAt): void
	{
		$this->merge($userId, $seenAt, ['SEEN_AT' => $seenAt]);
	}

	/**
	 * Moves the mark up to $seenAt, never back: a mark set meanwhile by "mark everything seen" stays.
	 */
	public function raise(int $userId, DateTime $seenAt): void
	{
		$connection = Application::getConnection();
		$helper = $connection->getSqlHelper();
		$at = $helper->convertToDbDateTime($seenAt);

		$connection->queryExecute(
			'UPDATE ' . $helper->quote(SharedSeenTable::getTableName())
			. ' SET SEEN_AT = ' . $at
			. ' WHERE USER_ID = ' . $userId
			. ' AND SEEN_AT < ' . $at
		);
	}

	private function find(int $userId): ?DateTime
	{
		$row = SharedSeenTable::query()
			->setSelect(['SEEN_AT'])
			->where('USER_ID', $userId)
			->fetch()
		;
		$seenAt = $row['SEEN_AT'] ?? null;

		return $seenAt instanceof DateTime ? $seenAt : null;
	}

	/**
	 * @param array<string, mixed> $update
	 */
	private function merge(int $userId, DateTime $seenAt, array $update): void
	{
		$connection = Application::getConnection();
		[$sql] = $connection->getSqlHelper()->prepareMerge(
			SharedSeenTable::getTableName(),
			['USER_ID'],
			['USER_ID' => $userId, 'SEEN_AT' => $seenAt],
			$update,
		);

		if ($sql !== '')
		{
			$connection->queryExecute($sql);
		}
	}
}
