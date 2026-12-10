<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content\Edit;

/**
 * Replacement of the blocks [fromIndex, toIndex) with the blocks parsed from `markdown`; an empty markdown
 * removes the blocks.
 */
final class BlockEdit
{
	/**
	 * @param list<int> $editIndexes the edits of the request whose matches lie in the range, ascending; empty for
	 *        the replacement of the whole text
	 */
	public function __construct(
		public readonly int $fromIndex,
		public readonly int $toIndex,
		public readonly string $markdown,
		public readonly array $editIndexes = [],
	)
	{
	}

	/**
	 * The edit an error or a warning about the range is told of, null for the replacement of the whole text.
	 */
	public function getFirstEditIndex(): ?int
	{
		return $this->editIndexes[0] ?? null;
	}

	public function withRange(int $fromIndex, int $toIndex, string $markdown): self
	{
		return new self($fromIndex, $toIndex, $markdown, $this->editIndexes);
	}
}
