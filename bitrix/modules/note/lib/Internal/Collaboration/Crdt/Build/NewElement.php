<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Crdt\Build;

/**
 * An element that is not in a document yet: a name, attributes in the order they are written, children.
 * An attribute whose value is null is not written.
 */
final class NewElement
{
	/**
	 * @param array<string, mixed> $attributes
	 * @param list<NewElement|NewText> $children
	 */
	public function __construct(
		public readonly string $name,
		public readonly array $attributes = [],
		public readonly array $children = [],
	)
	{
	}
}
