/**
 * The reorder of the lanes of a pool: a lane goes to another place in its pool with what stands in it.
 *
 * The records change places whole - id, title and list - each carrying the height it is drawn with, so
 * the pool keeps its place and size and the lanes follow one another from its top with no gap. What
 * stands in a lane by its centre moves by as much as the top of the lane moved: an activity, listed or
 * not, hanging over an edge, standing in the header or under the last lane, by the rule of an insert and
 * a deletion, and a frame as well, by its own centre. The lists go with the lanes and are reconciled with
 * where the activities end up.
 * The slot a dragged lane is inserted at is decided here as well, from the pool alone. Nothing here
 * writes, reads the store or the DOM.
 */

import { BLOCK_TYPES } from '../../../shared/constants';
import { type Block, type BlockId } from '../../../shared/types';
import { insertLineY, laneHeights, lanesWithHeights } from './pool-geometry';
import { hasReadableLanes, poolComposition } from './pool-composition.ts';
import { laneHasUnsupportedContent, withReconciledLanes } from './pool-lane-content';
import { containsPoint, laneTargetAt } from './pool-lane-membership.ts';

export type LaneMoveChanges = { pool: Block, updates: Array<Block> };

/**
 * Why the lanes of the pool cannot be reordered, or null when they can: lanes that cannot be read, a
 * list of a malformed shape or listing a frame or a pool, or the centre of another pool standing in this
 * one - the composition of a pool inside a pool is not defined, wherever the inner one is in block order.
 */
export function laneMoveRefusal(pool: Block, blocks: Array<Block>): 'unreadable' | null
{
	if (!hasReadableLanes(pool))
	{
		return 'unreadable';
	}

	const blocksById = new Map(blocks.map((block) => [block.id, block]));
	if (pool.node.poolLanes.some((lane) => laneHasUnsupportedContent(lane, blocksById)))
	{
		return 'unreadable';
	}

	const holdsPool = blocks.some((block) => {
		if (block.id === pool.id || block.type !== BLOCK_TYPES.POOL)
		{
			return false;
		}

		const x = block.position.x + (block.dimensions.width / 2);
		const y = block.position.y + (block.dimensions.height / 2);

		return containsPoint(pool, x, y);
	});

	return holdsPool ? 'unreadable' : null;
}

/** The items moved from the place `from` to the place `to`, in a new array. */
function reordered<T>(items: Array<T>, from: number, to: number): Array<T>
{
	const result = [...items];
	const [item] = result.splice(from, 1);
	result.splice(to, 0, item);

	return result;
}

/** Lane by lane, in the order of the pool: the activities standing in the lane and the frames whose centre is in it. */
function riderIdsByLane(pool: Block, blocks: Array<Block>): Array<Array<BlockId>>
{
	const ids = poolComposition(pool, blocks).map((lane) => [...lane.standing]);

	for (const block of blocks)
	{
		if (block.type !== BLOCK_TYPES.FRAME)
		{
			continue;
		}

		const target = laneTargetAt(blocks, { ...block.position, ...block.dimensions });
		if (target?.blockId === pool.id)
		{
			ids[target.index].push(block.id);
		}
	}

	return ids;
}

/**
 * The lane at `from` moved to `to`: the pool with its lists reconciled and the blocks that moved with the
 * lanes, or 'unchanged' when there is nothing to move, or 'unreadable' when the pool refuses a reorder
 * (`laneMoveRefusal`). Lanes that cannot be read refuse first; a pool of one lane is left alone without
 * its lists being read. A block whose lane did not move is not among the updates.
 */
export function laneMoveChanges(
	pool: Block,
	from: number,
	to: number,
	blocks: Array<Block>,
): LaneMoveChanges | 'unchanged' | 'unreadable'
{
	if (!hasReadableLanes(pool))
	{
		return 'unreadable';
	}

	if (pool.node.poolLanes.length < 2 || from === to)
	{
		return 'unchanged';
	}

	if (laneMoveRefusal(pool, blocks) !== null)
	{
		return 'unreadable';
	}

	// Every record takes the height it is drawn with: saved heights that do not add up to the pool part
	// with the picture, and the difference would pass to whichever lane comes last.
	const nextPool = {
		...pool,
		node: { ...pool.node, poolLanes: reordered(lanesWithHeights(pool), from, to) },
	};
	const oldIndexes = reordered(pool.node.poolLanes.map((lane, index) => index), from, to);
	const riderIds = riderIdsByLane(pool, blocks);
	const blocksById = new Map(blocks.map((block) => [block.id, block]));
	const updates = [];

	for (const [index, oldIndex] of oldIndexes.entries())
	{
		const deltaY = insertLineY(nextPool, index) - insertLineY(pool, oldIndex);
		if (deltaY === 0)
		{
			continue;
		}

		for (const id of riderIds[oldIndex])
		{
			const block = blocksById.get(id);
			updates.push({ ...block, position: { ...block.position, y: block.position.y + deltaY } });
		}
	}

	return { pool: withReconciledLanes(nextPool, blocks, updates), updates };
}

/**
 * The slot under the point: the number of lanes whose middle is above it, from 0 to the number of lanes,
 * or null for a point outside the pool. The header belongs to the pool and gives the slot 0.
 */
export function reorderSlotAt(pool: Block, point: { x: number, y: number }): ?number
{
	if (!containsPoint(pool, point.x, point.y))
	{
		return null;
	}

	let laneTop = insertLineY(pool, 0);
	let slot = 0;
	for (const height of laneHeights(pool))
	{
		if (laneTop + (height / 2) < point.y)
		{
			slot++;
		}

		laneTop += height;
	}

	return slot;
}

/**
 * The place the lane at `from` goes to when dropped into `slot`, or null when it stays: the slots right
 * above and right below the lane are its own place.
 */
export function slotTargetIndex(from: number, slot: ?number): ?number
{
	if (slot === null || slot === undefined || slot === from || slot === from + 1)
	{
		return null;
	}

	return slot < from ? slot : slot - 1;
}
