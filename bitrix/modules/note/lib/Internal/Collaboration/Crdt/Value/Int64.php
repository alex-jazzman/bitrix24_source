<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Crdt\Value;

/**
 * A 64-bit integer value of the `any` format (tag 122): kept apart from the numbers of the other tags.
 */
final class Int64
{
	public function __construct(public readonly int $value)
	{
	}
}
