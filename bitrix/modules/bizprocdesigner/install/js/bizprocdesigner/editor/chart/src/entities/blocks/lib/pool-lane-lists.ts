/**
 * The lane lists of pools, rewritten when the blocks they name are deleted, renamed or copied.
 *
 * A pool whose lists change is replaced by a new object down to its lanes and lists, so an object a
 * history snapshot may still hold is never written; a pool that does not change stays the same object.
 * A missing list stays missing, and a list of a malformed shape is never rewritten.
 */

import { Type } from 'main.core';

import { BLOCK_TYPES } from '../../../shared/constants';

/**
 * @param {mixed} ids
 * @returns {boolean}
 */
function isWellFormedList(ids)
{
	return Array.isArray(ids) && ids.every((id) => Type.isStringFilled(id));
}

/**
 * @param {Block} block
 * @returns {Array<PoolLaneModel>}
 */
function poolLanesOf(block)
{
	const lanes = block?.type === BLOCK_TYPES.POOL ? block.node?.poolLanes : null;

	return Array.isArray(lanes) ? lanes : [];
}

/**
 * @param {Block} block
 * @param {(id: BlockId) => boolean} keep
 * @returns {Block}
 */
function poolWithListsFiltered(block, keep)
{
	const lanes = poolLanesOf(block);
	const isChanged = lanes.some((lane) => (
		isWellFormedList(lane.activityIds) && lane.activityIds.some((id) => !keep(id))
	));
	if (!isChanged)
	{
		return block;
	}

	const poolLanes = lanes.map((lane) => (
		isWellFormedList(lane.activityIds)
			? { ...lane, activityIds: lane.activityIds.filter((id) => keep(id)) }
			: { ...lane }
	));

	return { ...block, node: { ...block.node, poolLanes } };
}

/**
 * @param {Array<Block>} blocks
 * @param {(id: BlockId) => boolean} keep
 * @returns {Array<Block>}
 */
function withListsFiltered(blocks, keep)
{
	const nextBlocks = blocks.map((block) => poolWithListsFiltered(block, keep));

	return nextBlocks.some((block, index) => block !== blocks[index]) ? nextBlocks : blocks;
}

/**
 * @param {Array<Block>} blocks
 * @param {Set<BlockId>} ids
 * @returns {Array<Block>}
 */
export function withoutLaneActivities(blocks, ids)
{
	return withListsFiltered(blocks, (id) => !ids.has(id));
}

/**
 * @param {Array<Block>} blocks
 * @param {Set<BlockId>} keptIds
 * @returns {Array<Block>}
 */
export function withLaneActivitiesKept(blocks, keptIds)
{
	return withListsFiltered(blocks, (id) => keptIds.has(id));
}

/**
 * The only edit of the lists in place: the store renames the block and its connections in place too.
 *
 * @param {Array<Block>} blocks
 * @param {BlockId} oldId
 * @param {BlockId} newId
 * @returns {boolean}
 */
export function renameLaneActivityInPlace(blocks, oldId, newId, guard = null)
{
	if (oldId === newId)
	{
		return false;
	}

	let isRenamed = false;

	for (const lane of blocks.flatMap((block) => poolLanesOf(block)))
	{
		const ids = lane.activityIds;
		if (!isWellFormedList(ids) || !ids.includes(oldId))
		{
			continue;
		}

		const renamedIndex = ids.includes(newId) ? -1 : ids.indexOf(oldId);
		for (let index = ids.length - 1; index >= 0; index--)
		{
			if (index === renamedIndex)
			{
				guard?.();
				ids[index] = newId;
			}
			else if (ids[index] === oldId)
			{
				guard?.();
				ids.splice(index, 1);
			}
		}
		isRenamed = true;
	}

	return isRenamed;
}
