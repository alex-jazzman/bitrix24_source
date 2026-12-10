<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content;

/**
 * What the editor shows for a Yjs document: the ProseMirror tree and the places where the Yjs tree did not fit the
 * schema (the editor drops such nodes, the projection leaves them out as well).
 */
final class ProjectionResult
{
	/**
	 * @param array<string, mixed> $document ProseMirror JSON of the whole document, canonical (see
	 *        {@see DocumentSchema::normalizeTree()})
	 * @param list<Violation> $warnings paths are paths in the Yjs tree: `/content/<index of the child>/...`
	 * @param list<int> $yIndexByBlock index in the Yjs fragment of the child that is `document.content[i]`;
	 *        the children the projection left out make the two indexes differ
	 */
	public function __construct(
		public readonly array $document,
		public readonly array $warnings = [],
		public readonly array $yIndexByBlock = [],
	)
	{
	}

	/**
	 * Translates a range of blocks of the projection into the range of children of the Yjs fragment.
	 *
	 * A non-empty range [from, to) becomes [y[from], y[to - 1] + 1): the children the projection left out
	 * inside it go with the blocks around them, nobody sees them and the replacement must not leave them
	 * stranded in the middle of the new blocks. An empty range (an insertion before the block `from`, at the
	 * end when `from` is the number of blocks) is the position before the child of that block, or the end of
	 * the fragment.
	 *
	 * @param int $yChildCount number of children of the Yjs fragment
	 * @return array{0: int, 1: int}
	 * @throws \OutOfRangeException when the range is not inside the blocks of the document
	 */
	public function yRange(int $from, int $to, int $yChildCount): array
	{
		$blocks = count($this->yIndexByBlock);
		if ($from < 0 || $to < $from || $to > $blocks)
		{
			throw new \OutOfRangeException(
				"The blocks [{$from}, {$to}) are outside of the document of {$blocks} blocks",
			);
		}

		if ($from === $to)
		{
			$position = $from < $blocks ? $this->yIndexByBlock[$from] : $yChildCount;

			return [$position, $position];
		}

		return [$this->yIndexByBlock[$from], $this->yIndexByBlock[$to - 1] + 1];
	}
}
