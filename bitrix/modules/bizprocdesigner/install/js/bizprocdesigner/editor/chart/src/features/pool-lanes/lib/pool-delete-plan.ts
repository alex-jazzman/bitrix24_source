/**
 * What a deletion of pools takes along: the activities listed in their lanes.
 * Nothing here writes, reads the store, the DOM or the flag.
 */

import { BLOCK_TYPES } from '../../../shared/constants';
import { hasReadableLanes, poolMemberIds } from './pool-composition.ts';

/**
 * @typedef {{
 *   poolIds: Array<BlockId>,
 *   memberIds: Array<BlockId>,
 *   deleteIds: Array<BlockId>,
 *   count: number,
 *   soloPoolId: BlockId | null,
 * }} PoolDeletePlan
 */

/**
 * The plan of deleting `ids`, a pool or a selection: `poolIds` - the pools among them with readable lanes
 * and a non-empty set of members, `memberIds` - the distinct members of those pools in pool order,
 * `deleteIds` - `ids` as they came joined with the members, without repeats, `count` - the number of
 * the members, `soloPoolId` - the pool, when it is the only one and everything else in `ids` is its
 * member. A selected member is counted once; a selected activity outside the members is deleted but not
 * counted. With the flag off nothing is taken along and `ids` are deleted as they are.
 *
 * @param {Array<BlockId>} ids
 * @param {Array<Block>} blocks one snapshot of the blocks
 * @param {boolean} isPoolNodeOn
 * @returns {PoolDeletePlan}
 */
export function poolDeletePlan(ids, blocks, isPoolNodeOn)
{
	if (!isPoolNodeOn)
	{
		return { poolIds: [], memberIds: [], deleteIds: [...ids], count: 0, soloPoolId: null };
	}

	const blockById = new Map(blocks.map((block) => [block.id, block]));
	const poolIds = [];
	const memberIds = new Set();

	for (const id of new Set(ids))
	{
		const block = blockById.get(id);
		if (block?.type !== BLOCK_TYPES.POOL || !hasReadableLanes(block))
		{
			continue;
		}

		const members = poolMemberIds(block, blocks);
		if (members.length === 0)
		{
			continue;
		}

		poolIds.push(id);
		members.forEach((memberId) => memberIds.add(memberId));
	}

	const isSolo = poolIds.length === 1 && ids.every((id) => id === poolIds[0] || memberIds.has(id));

	return {
		poolIds,
		memberIds: [...memberIds],
		deleteIds: [...new Set([...ids, ...memberIds])],
		count: memberIds.size,
		soloPoolId: isSolo ? poolIds[0] : null,
	};
}
