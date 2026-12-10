<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content\Edit;

use Bitrix\Note\Internal\Collaboration\Content\Edit\Exception\UnsupportedBlockException;
use Bitrix\Note\Internal\Collaboration\Content\Markdown\BlockSpan;

final class BlockSnapper
{
	/**
	 * Expands a match to the top-level blocks that cover it. A boundary in a separator between blocks belongs
	 * to the neighbouring block that has content: the start to the next one, the end to the previous one.
	 * A boundary inside a block that cannot be rendered losslessly is refused; a match that covers such a block
	 * entirely is fine.
	 *
	 * @throws UnsupportedBlockException
	 */
	public static function snap(BlockLayout $layout, MatchRange $range): BlockRange
	{
		$count = $layout->getBlockCount();
		if ($count === 0 || $range->end <= $range->start)
		{
			throw new \InvalidArgumentException('A non-empty range and a layout with blocks are required.');
		}

		[$startBlock, , $nextBlock] = $layout->locate($range->start);
		$from = $startBlock ?? min($nextBlock, $count - 1);
		[$endBlock, $previousBlock] = $layout->locate($range->end - 1);
		$to = max($from, $endBlock ?? max($previousBlock, 0)) + 1;

		$first = $layout->blocks[$from];
		if ($range->start > $first->start && !$layout->isLossless($from))
		{
			throw UnsupportedBlockException::create($first->nodeType, $first->index);
		}

		$last = $layout->blocks[$to - 1];
		if ($range->end < self::getContentEnd($layout, $last) && !$layout->isLossless($to - 1))
		{
			throw UnsupportedBlockException::create($last->nodeType, $last->index);
		}

		return new BlockRange($from, $to);
	}

	/**
	 * End of the block without its trailing whitespace: a match never includes it, so it must not count
	 * as an uncovered part of the block.
	 */
	private static function getContentEnd(BlockLayout $layout, BlockSpan $block): int
	{
		$text = substr($layout->markdown, $block->start, $block->end - $block->start);

		return $block->start + strlen(rtrim($text, " \t\r\n"));
	}
}
