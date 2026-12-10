<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Crdt\Build;

/**
 * A text that is not in a document yet, given as the operations of a delta: `insert` is a string or an embedded
 * value, `attributes` (key to value, in the order they are written; a value is never null) is the formatting.
 */
final class NewText
{
	/**
	 * @param list<array{insert: mixed, attributes?: array<string, mixed>}> $operations
	 */
	public function __construct(public readonly array $operations)
	{
	}
}
