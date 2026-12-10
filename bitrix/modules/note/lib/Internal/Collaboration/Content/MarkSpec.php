<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content;

/**
 * Declarative description of a text mark, a reduced form of a ProseMirror MarkSpec.
 */
final class MarkSpec
{
	/**
	 * @param int $rank position in the schema: marks of a text node are ordered by it
	 * @param string|null $excludes space separated mark names that cannot coexist with this one on the
	 *        same text: null excludes the mark itself only, '' excludes nothing
	 * @param array<string, AttrSpec> $attrs
	 */
	public function __construct(
		public readonly string $name,
		public readonly int $rank,
		public readonly bool $core,
		public readonly array $attrs = [],
		public readonly ?string $excludes = null,
		public readonly bool $code = false,
	)
	{
	}

	/**
	 * @return list<string>
	 */
	public function excludedNames(): array
	{
		if ($this->excludes === null)
		{
			return [$this->name];
		}

		return $this->excludes === '' ? [] : explode(' ', $this->excludes);
	}
}
