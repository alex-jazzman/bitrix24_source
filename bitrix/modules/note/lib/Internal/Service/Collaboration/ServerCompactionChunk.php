<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Collaboration;

/**
 * Journal rows folded into the snapshot they follow: the normal form, its render and the ids that leave the journal.
 */
final class ServerCompactionChunk
{
	/**
	 * @param list<int> $ids in ascending order
	 */
	public function __construct(
		public readonly array $ids,
		public readonly string $stateBase64,
		public readonly string $markdown,
	)
	{
	}

	public function getLastId(): int
	{
		return $this->ids[array_key_last($this->ids)];
	}
}
