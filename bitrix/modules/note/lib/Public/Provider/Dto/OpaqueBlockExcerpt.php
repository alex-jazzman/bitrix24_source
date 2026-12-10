<?php

declare(strict_types=1);

namespace Bitrix\Note\Public\Provider\Dto;

use Bitrix\Note\Internal\Collaboration\Content\Markdown\RenderResult;

/**
 * A top-level block whose markdown does not stand for its content, with the start of that markdown.
 */
final class OpaqueBlockExcerpt
{
	public const EXCERPT_LENGTH = 200;

	/**
	 * @param list<string> $reasons why the block is not lossless, `NODE_OUTSIDE_CORE:image`, `LOSSY_ATTR:textAlign`...
	 */
	public function __construct(
		public readonly int $index,
		public readonly string $nodeType,
		public readonly string $excerpt,
		public readonly array $reasons,
	)
	{
	}

	/**
	 * Every block of the rendered document that is not lossless, with the start of its markdown, whitespace
	 * collapsed.
	 *
	 * @return list<self>
	 */
	public static function listOf(RenderResult $rendered): array
	{
		$result = [];
		foreach ($rendered->opaqueBlocks as $block)
		{
			$span = $rendered->blocks[$block->index] ?? null;
			$text = $span === null ? '' : substr($rendered->markdown, $span->start, $span->end - $span->start);
			$text = trim((string)preg_replace('/\s+/u', ' ', $text));

			$result[] = new self(
				$block->index,
				$block->nodeType,
				mb_substr($text, 0, self::EXCERPT_LENGTH),
				$block->reasons,
			);
		}

		return $result;
	}
}
