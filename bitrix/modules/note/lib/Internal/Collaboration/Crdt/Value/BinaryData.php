<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Crdt\Value;

/**
 * A byte string value of the `any` format (tag 116): not a text.
 */
final class BinaryData
{
	public function __construct(public readonly string $bytes)
	{
	}
}
