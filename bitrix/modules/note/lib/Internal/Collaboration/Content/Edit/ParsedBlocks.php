<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content\Edit;

/**
 * The blocks of the markdown of one edit and what was done to the text to get them.
 */
final class ParsedBlocks
{
	/**
	 * @param list<array<string, mixed>> $blocks ProseMirror JSON of the top level blocks
	 * @param list<EditWarning> $warnings one per code: what happened to the text, not where
	 */
	public function __construct(
		public readonly array $blocks,
		public readonly array $warnings = [],
	)
	{
	}
}
