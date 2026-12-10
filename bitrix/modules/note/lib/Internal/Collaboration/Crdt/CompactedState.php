<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Crdt;

/**
 * The result of {@see Compaction::compact()}: binary V1 strings.
 */
final class CompactedState
{
	public function __construct(
		public readonly string $state,
		public readonly string $stateVector,
	)
	{
	}
}
