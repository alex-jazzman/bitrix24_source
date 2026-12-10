<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content\Edit;

/**
 * Byte range [start, end) of the source markdown.
 */
final class MatchRange
{
	public function __construct(
		public readonly int $start,
		public readonly int $end,
	)
	{
	}
}
