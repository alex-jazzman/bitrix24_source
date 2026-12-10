<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content\Markdown;

/**
 * Where a top-level block of the document sits in the rendered markdown.
 */
final class BlockSpan
{
	/**
	 * @param int $index position of the block in `doc.content`
	 * @param int $start byte offset of the first byte of the block in the markdown
	 * @param int $end byte offset after the last byte of the block (the blocks are separated by a blank line)
	 * @param bool $lossless the markdown of the block stands for its content: nothing outside the core,
	 *        no attribute the markdown form drops, no text the parser reads as another construct
	 *        (the reasons are in the {@see OpaqueBlock} of the same index)
	 */
	public function __construct(
		public readonly int $index,
		public readonly string $nodeType,
		public readonly int $start,
		public readonly int $end,
		public readonly bool $lossless,
	)
	{
	}
}
