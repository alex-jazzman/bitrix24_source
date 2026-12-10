<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Collaboration\Content\Edit;

/**
 * Normalized text plus the map back to the source bytes. The map is a list of runs: every run is
 * a stretch of source bytes copied verbatim, so an offset inside a run shifts by a constant.
 */
final class NormalizedText
{
	/**
	 * @param list<int> $runNormalizedStarts
	 * @param list<int> $runSourceStarts
	 */
	public function __construct(
		public readonly string $text,
		private readonly array $runNormalizedStarts,
		private readonly array $runSourceStarts,
		public readonly string $source,
	)
	{
	}

	/**
	 * Source byte offset of the normalized byte at the given offset.
	 */
	public function toSourceOffset(int $normalizedOffset): int
	{
		$low = 0;
		$high = count($this->runNormalizedStarts) - 1;
		if ($high < 0)
		{
			return 0;
		}

		while ($low < $high)
		{
			$middle = intdiv($low + $high + 1, 2);
			if ($this->runNormalizedStarts[$middle] <= $normalizedOffset)
			{
				$low = $middle;
			}
			else
			{
				$high = $middle - 1;
			}
		}

		return $this->runSourceStarts[$low] + $normalizedOffset - $this->runNormalizedStarts[$low];
	}

	/**
	 * Source offset right after the last byte of the normalized range that ends (exclusive) at the given offset.
	 */
	public function toSourceEndOffset(int $normalizedEnd): int
	{
		if ($normalizedEnd <= 0)
		{
			return 0;
		}

		return $this->toSourceOffset($normalizedEnd - 1) + 1;
	}
}
