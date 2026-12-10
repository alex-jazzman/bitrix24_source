<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content;

/**
 * Declarative description of a document node, a reduced form of a ProseMirror NodeSpec.
 */
final class NodeSpec
{
	/**
	 * @param string $content content expression ('' for a leaf), for example `paragraph block*`
	 * @param string $group space separated groups the node belongs to
	 * @param string|null $marks marks allowed on the inline content: null for all, '' for none
	 * @param array<string, AttrSpec> $attrs
	 */
	public function __construct(
		public readonly string $name,
		public readonly bool $inline,
		public readonly string $group,
		public readonly string $content,
		public readonly bool $core,
		public readonly array $attrs = [],
		public readonly bool $atom = false,
		public readonly bool $code = false,
		public readonly ?string $marks = null,
	)
	{
	}

	public function isLeaf(): bool
	{
		return $this->content === '';
	}

	public function inGroup(string $group): bool
	{
		return $this->name === $group || in_array($group, explode(' ', $this->group), true);
	}
}
