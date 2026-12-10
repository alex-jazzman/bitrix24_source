/**
 * What a pool actually holds, lane by lane: the activities listed in it and the ones standing in it.
 * Nothing here writes, reads the store or the DOM.
 */

import { Type } from 'main.core';

import { BLOCK_TYPES } from '../../../shared/constants';
import { isLaneActivity, laneTargetAt, listedLaneIds, listedLaneIndex } from './pool-lane-membership.ts';

/**
 * @typedef {{ laneId: string, index: number, listed: Array<BlockId>, standing: Array<BlockId> }} LaneComposition
 */

/**
 * Per lane, in lane order: `listed` - activities listed in the pool and assigned to this lane,
 * `standing` - activities whose centre stands in this lane, listed anywhere or nowhere.
 *
 * @param {Block} pool
 * @param {Array<Block>} blocks
 * @returns {Array<LaneComposition>}
 */
export function poolComposition(pool, blocks)
{
	const composition = (pool.node?.poolLanes ?? []).map((lane, index) => ({
		laneId: lane.id,
		index,
		listed: [],
		standing: [],
	}));

	for (const block of blocks)
	{
		if (block.id === pool.id || !isLaneActivity(block))
		{
			continue;
		}

		const target = laneTargetAt(blocks, { ...block.position, ...block.dimensions });
		if (target?.blockId !== pool.id)
		{
			continue;
		}

		composition[target.index].standing.push(block.id);

		const listedIndex = listedLaneIndex(pool, blocks, block);
		if (listedIndex !== null)
		{
			composition[listedIndex].listed.push(block.id);
		}
	}

	return composition;
}

/**
 * The activities a pool carries when it moves: every `listed` of its composition, in lane order. An
 * activity standing in the pool without a record is not among them, and one listed in two lanes is
 * counted once, since the composition assigns it to one lane. Asked on the press of the pool, so the
 * `standing` half of the composition is not counted at all.
 *
 * @param {Block} pool
 * @param {Array<Block>} blocks
 * @returns {Array<BlockId>}
 */
export function poolMemberIds(pool, blocks)
{
	return listedLaneIds(pool, blocks).flat();
}

/**
 * Whether the lanes of a pool can be read at all: a non-empty list of records. A pool saved before the
 * lanes existed, or one an import broke, has none to read and stands for no lane.
 *
 * @param {Block} pool
 * @returns {boolean}
 */
export function hasReadableLanes(pool)
{
	const lanes = pool.node?.poolLanes;

	return Array.isArray(lanes) && lanes.length > 0 && lanes.every((lane) => Type.isPlainObject(lane));
}

/**
 * The pool every activity stands in, in one pass: the `standing` of `poolComposition` for all the pools
 * at once, without a composition per pool. Only the pools with readable lanes are asked, so a broken
 * one neither throws nor takes the activities standing on it.
 *
 * @param {Array<Block>} blocks
 * @returns {Map<BlockId, BlockId>} the id of the activity to the id of its pool
 */
export function standingPoolIds(blocks)
{
	const pools = blocks.filter((block) => block.type === BLOCK_TYPES.POOL && hasReadableLanes(block));
	const poolIdByActivityId = new Map();

	if (pools.length === 0)
	{
		return poolIdByActivityId;
	}

	for (const block of blocks)
	{
		if (!isLaneActivity(block))
		{
			continue;
		}

		const target = laneTargetAt(pools, { ...block.position, ...block.dimensions });
		if (target !== null)
		{
			poolIdByActivityId.set(block.id, target.blockId);
		}
	}

	return poolIdByActivityId;
}
