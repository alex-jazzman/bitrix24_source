<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content\Edit;

/**
 * Block indexes [fromIndex, toIndex): fromIndex is the first block, toIndex is one past the last.
 */
final class BlockRange
{
	public function __construct(
		public readonly int $fromIndex,
		public readonly int $toIndex,
	)
	{
	}
}
