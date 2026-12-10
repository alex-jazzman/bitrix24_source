<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Access\Service;

/**
 * One walk of an audience, carried by whoever walks it: the ACL of the collections it reads and the
 * foreign recalculations it is allowed to pay for.
 *
 * The walk is the unit both are counted over. A reader of thousands of candidates takes them in
 * chunks, so a per-call budget would multiply by the number of chunks and a per-call ACL read would
 * be repeated by every one of them; while a per-process count would carry from one walk into the
 * next - \CAgent::ExecuteAgents runs many delivery ticks in one process, and every tick walks its
 * audience anew.
 *
 * Passing it explicitly is what says where a walk begins and ends. A caller that does not pass one
 * gets a fresh walk of its own ({@see CollectionAccessService::getUsersAccessSnapshots()}), which is
 * the right answer for a single read and never a share of somebody else's budget.
 */
final class CollectionAccessWalk
{
	/** @var array<int, array<string, int>> ACL of a collection, read once per walk */
	private array $aclByCollection = [];

	private int $recalculations = 0;

	public function __construct(
		private readonly int $recalculationBudget = CollectionAccessService::MAX_PENDING_RECALCULATIONS,
	)
	{
	}

	/**
	 * @param callable(): array<string, int> $read called once per collection of this walk
	 * @return array<string, int>
	 */
	public function aclMap(int $collectionId, callable $read): array
	{
		return $this->aclByCollection[$collectionId] ??= $read();
	}

	/**
	 * Whether this walk may still recalculate somebody's pending relations, booking one when it may.
	 */
	public function claimRecalculation(): bool
	{
		if ($this->recalculations >= $this->recalculationBudget)
		{
			return false;
		}

		$this->recalculations++;

		return true;
	}
}
