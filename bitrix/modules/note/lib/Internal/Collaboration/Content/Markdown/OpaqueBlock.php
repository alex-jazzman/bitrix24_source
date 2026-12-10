<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content\Markdown;

/**
 * A block whose markdown does not stand for its content. An edit that goes through the markdown
 * must leave such a block alone.
 */
final class OpaqueBlock
{
	/**
	 * @param int $index position of the block in `doc.content`
	 * @param list<string> $reasons why the block is not lossless: codes of {@see LossReason} with an optional
	 *        detail, `NODE_OUTSIDE_CORE:image`, `LOSSY_ATTR:textAlign`, `AMBIGUOUS_TEXT:heading_marker`...
	 */
	public function __construct(
		public readonly int $index,
		public readonly string $nodeType,
		public readonly array $reasons,
	)
	{
	}
}
