<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Crdt\Xml;

/**
 * Whatever sits among the children of a node and is neither an element nor a text: a value, a string, a type of
 * another kind. The engine keeps it and gives it back; the editor does not know it.
 */
final class ForeignNode
{
	public function __construct(public readonly string $kind, public readonly mixed $value = null)
	{
	}
}
