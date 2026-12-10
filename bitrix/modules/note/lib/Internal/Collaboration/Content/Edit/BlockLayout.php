<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content\Edit;

use Bitrix\Note\Internal\Collaboration\Content\Markdown\BlockSpan;
use Bitrix\Note\Internal\Collaboration\Content\Markdown\RenderResult;

/**
 * Rendered markdown of a document together with the byte spans of its top-level blocks.
 * Blocks go in document order; the text between them is the separator, usually a blank line.
 */
final class BlockLayout
{
	private ?NormalizedText $normalized = null;

	/** @var array<int, bool> */
	private array $verified = [];

	/**
	 * @param list<BlockSpan> $blocks
	 * @param \Closure(int): bool|null $verifyBlock the final verdict about a block, the round trip included
	 *        ({@see \Bitrix\Note\Internal\Collaboration\Content\LosslessCheck::blockVerifier()}); asked only for
	 *        the blocks an edit touches, once per block. Without it the verdict of the renderer stands
	 * @throws \InvalidArgumentException when spans are out of order, out of bounds or not indexed by position
	 */
	public function __construct(
		public readonly string $markdown,
		public readonly array $blocks,
		private readonly ?\Closure $verifyBlock = null,
	)
	{
		$previousEnd = 0;
		foreach ($blocks as $position => $block)
		{
			if (
				$block->index !== $position
				|| $block->start < $previousEnd
				|| $block->end < $block->start
				|| $block->end > strlen($markdown)
			)
			{
				throw new \InvalidArgumentException("Block span {$position} is inconsistent with the markdown.");
			}
			$previousEnd = $block->end;
		}
	}

	/**
	 * Layout of the markdown the renderer produced for a document: the same spans, the same verdicts about
	 * which blocks are lossless.
	 *
	 * @param \Closure(int): bool|null $verifyBlock see the constructor
	 */
	public static function fromRenderResult(RenderResult $rendered, ?\Closure $verifyBlock = null): self
	{
		return new self($rendered->markdown, $rendered->blocks, $verifyBlock);
	}

	public function getBlockCount(): int
	{
		return count($this->blocks);
	}

	public function getNormalized(): NormalizedText
	{
		return $this->normalized ??= TextNormalizer::normalize($this->markdown);
	}

	/**
	 * Whether the markdown of the block stands for its content, so an edit may rewrite it.
	 */
	public function isLossless(int $index): bool
	{
		if ($this->verifyBlock === null)
		{
			return $this->blocks[$index]->lossless;
		}

		return $this->verified[$index] ??= ($this->verifyBlock)($index);
	}

	/**
	 * Markdown of the blocks [fromIndex, toIndex) including the separators between them.
	 */
	public function getBlocksMarkdown(int $fromIndex, int $toIndex): string
	{
		if ($toIndex <= $fromIndex)
		{
			return '';
		}

		$start = $this->blocks[$fromIndex]->start;

		return substr($this->markdown, $start, $this->blocks[$toIndex - 1]->end - $start);
	}

	/**
	 * Locates a byte offset among the blocks.
	 *
	 * @return array{0: ?int, 1: int, 2: int} index of the block that contains the offset (null when the offset
	 * is in a separator), index of the closest block before it (-1 if none) and of the closest block after it
	 * (block count if none)
	 */
	public function locate(int $offset): array
	{
		$low = 0;
		$high = count($this->blocks) - 1;
		$candidate = -1;
		while ($low <= $high)
		{
			$middle = intdiv($low + $high, 2);
			if ($this->blocks[$middle]->start <= $offset)
			{
				$candidate = $middle;
				$low = $middle + 1;
			}
			else
			{
				$high = $middle - 1;
			}
		}

		if ($candidate >= 0 && $offset < $this->blocks[$candidate]->end)
		{
			return [$candidate, $candidate - 1, $candidate + 1];
		}

		return [null, $candidate, $candidate + 1];
	}
}
