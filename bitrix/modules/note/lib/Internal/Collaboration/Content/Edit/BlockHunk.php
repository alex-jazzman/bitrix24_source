<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content\Edit;

/**
 * The old blocks [oldFrom, oldTo) give way to the new blocks [newFrom, newTo); one of the ranges may be empty.
 */
final class BlockHunk
{
	public function __construct(
		public readonly int $oldFrom,
		public readonly int $oldTo,
		public readonly int $newFrom,
		public readonly int $newTo,
	)
	{
	}
}
