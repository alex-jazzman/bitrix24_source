<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content\Markdown;

/**
 * Markdown of a document and the map of its top-level blocks.
 *
 * The verdict about a block comes in two steps: the renderer notes what it can see in the tree (nodes outside
 * the core, attributes the markdown drops, text the parser reads as another construct), and a check that
 * parses the markdown back refines it with {@see withBlockLossless()}.
 */
final class RenderResult
{
	/**
	 * @param string $markdown what `editor.getMarkdown()` returns for the document
	 * @param list<BlockSpan> $blocks one span per element of `doc.content`
	 * @param bool $lossless every block is lossless
	 * @param list<OpaqueBlock> $opaqueBlocks the blocks that are not, in the order of the document
	 */
	public function __construct(
		public readonly string $markdown,
		public readonly array $blocks,
		public readonly bool $lossless,
		public readonly array $opaqueBlocks,
	)
	{
	}

	/**
	 * The result with another verdict about one block. `false` adds the reasons to those the block already has;
	 * `true` takes the block out of the opaque ones with all its reasons. Nothing else changes.
	 *
	 * @param int $index position of the block in `doc.content`
	 * @param list<string> $reasons why the block is not lossless, at least one when `$lossless` is false
	 * @throws \OutOfRangeException there is no such block
	 * @throws \InvalidArgumentException a block is declared lossy without a reason
	 */
	public function withBlockLossless(int $index, bool $lossless, array $reasons = []): self
	{
		if (!isset($this->blocks[$index]))
		{
			throw new \OutOfRangeException("No block {$index}");
		}
		if (!$lossless && $reasons === [])
		{
			throw new \InvalidArgumentException('A block that is not lossless needs a reason');
		}

		return $this->withBlockVerdicts([$index => $lossless ? [] : $reasons]);
	}

	/**
	 * The result with other verdicts about several blocks, the same as {@see withBlockLossless()} for each of them
	 * but in one pass over the blocks.
	 *
	 * @param array<int, list<string>> $verdicts the reasons a block is not lossless by its position, none for a block
	 *        that is lossless
	 * @throws \OutOfRangeException there is no such block
	 */
	public function withBlockVerdicts(array $verdicts): self
	{
		$blocks = $this->blocks;
		foreach ($verdicts as $index => $reasons)
		{
			$span = $blocks[$index] ?? null;
			if ($span === null)
			{
				throw new \OutOfRangeException("No block {$index}");
			}
			$blocks[$index] = new BlockSpan($span->index, $span->nodeType, $span->start, $span->end, $reasons === []);
		}

		$opaque = [];
		foreach ($this->opaqueBlocks as $block)
		{
			$reasons = $verdicts[$block->index] ?? null;
			if ($reasons === null)
			{
				$opaque[$block->index] = $block;
			}
			elseif ($reasons !== [])
			{
				$opaque[$block->index] = new OpaqueBlock(
					$block->index,
					$block->nodeType,
					array_values(array_unique(array_merge($block->reasons, $reasons))),
				);
			}
		}
		$known = array_column($this->opaqueBlocks, 'index', 'index');
		foreach ($verdicts as $index => $reasons)
		{
			if ($reasons !== [] && !isset($known[$index]))
			{
				$opaque[$index] = new OpaqueBlock(
					$index,
					$blocks[$index]->nodeType,
					array_values(array_unique($reasons)),
				);
			}
		}
		ksort($opaque);
		$opaque = array_values($opaque);

		return new self($this->markdown, $blocks, $opaque === [], $opaque);
	}
}
