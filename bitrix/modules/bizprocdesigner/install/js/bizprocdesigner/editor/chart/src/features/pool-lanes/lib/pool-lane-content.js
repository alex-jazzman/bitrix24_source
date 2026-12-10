/**
 * What a lane holds, and what a deletion of one leaves behind.
 *
 * A deletion is judged by what stands in the lanes: an activity whose centre is in the lane refuses its
 * deletion, listed anywhere or nowhere, and the activities standing in the remaining lanes move with them.
 * An insert and a change of a lane height move by the same rule: what stands in the lanes below the line.
 * The pool shrinks by the deleted lane whatever its lists declare: what stands below moves with its lane.
 * An activity standing in the pool unlisted is never written into a list here.
 * The refusal to delete, the pool that remains and the moves of the activities are decided here, away
 * from the diagram, so a menu builder and a test get the same answer.
 * The composition is judged before the count of lanes: the only lane refuses by what stands in it as
 * any other lane does, and 'last-lane' means the only lane is empty - its deletion is left to the pool.
 */

import { Type } from 'main.core';

import { BLOCK_TYPES, isBackdropBlockType } from '../../../shared/constants';
import { type Block, type BlockId } from '../../../shared/types';
import { type PoolLaneModel } from './create-lane-id';
import { insertLineY, laneCount, lanesWithHeights, poolHeightAfterDelete } from './pool-geometry';
import { poolComposition } from './pool-composition.ts';
import { containsPoint, isLaneActivity, laneTargetAt, reconcileLaneLists } from './pool-lane-membership.ts';

export type LaneDeleteChanges = { pool: Block, updates: Array<Block> };

/** Activities whose centre lies in the pool - or in its lane `laneIndex` - and no lane of it lists. */
export function unlistedActivityIds(pool: Block, blocks: Array<Block>, laneIndex?: number): Array<BlockId>
{
	const listedIds = new Set((pool.node?.poolLanes ?? []).flatMap((lane) => [...laneActivityIds(lane)]));

	return blocks
		.filter((block) => {
			if (block.id === pool.id || !isLaneActivity(block) || listedIds.has(block.id))
			{
				return false;
			}

			const target = laneTargetAt([pool], { ...block.position, ...block.dimensions });

			return target !== null && (laneIndex === undefined || target.index === laneIndex);
		})
		.map((block) => block.id)
	;
}

export function laneActivityIds(lane: PoolLaneModel): Set<BlockId>
{
	if (!Array.isArray(lane.activityIds))
	{
		return new Set();
	}

	return new Set(lane.activityIds.filter((id) => Type.isStringFilled(id)));
}

/**
 * The activities whose centre stands in the lanes `fromLaneIndex` and below, listed or not, one
 * hanging over the bottom edge of the pool included: they move with the bottom of the pool.
 */
export function standingIdsFrom(pool: Block, fromLaneIndex: number, blocks: Array<Block>): Set<BlockId>
{
	return new Set(
		poolComposition(pool, blocks)
			.filter((lane) => lane.index >= fromLaneIndex)
			.flatMap((lane) => lane.standing),
	);
}

/** The lane addressed by its place, looked up by its id in the pool as it stands now. */
export function currentLane(blocks: Array<Block>, pool: Block, laneIndex: number): ?{ pool: Block, index: number }
{
	const laneId = pool.node?.poolLanes?.[laneIndex]?.id;
	const currentPool = blocks.find((block) => block.id === pool.id);
	if (!laneId || currentPool?.type !== BLOCK_TYPES.POOL)
	{
		return null;
	}

	const index = (currentPool.node?.poolLanes ?? []).findIndex((lane) => lane.id === laneId);

	return index === -1 ? null : { pool: currentPool, index };
}

export function laneHasUnsupportedContent(lane: PoolLaneModel, blocksById: Map<BlockId, Block>): boolean
{
	if (lane.activityIds !== undefined && (!Array.isArray(lane.activityIds)
		|| lane.activityIds.some((id) => !Type.isStringFilled(id))))
	{
		return true;
	}

	return [...laneActivityIds(lane)].some((id) => {
		const block = blocksById.get(id);

		return block && isBackdropBlockType(block.type);
	});
}

/** The activities standing in the remaining lanes, each moved by as much as the top of its lane moved. */
function blocksAfterLaneDelete(
	oldPool: Block,
	nextPool: Block,
	composition: Array<{ laneId: string, standing: Array<BlockId> }>,
	blocksById: Map<BlockId, Block>,
): Array<Block>
{
	const updates = [];
	for (const [index, lane] of nextPool.node.poolLanes.entries())
	{
		const oldIndex = oldPool.node.poolLanes.findIndex((item) => item.id === lane.id);
		const deltaY = insertLineY(nextPool, index) - insertLineY(oldPool, oldIndex);
		if (deltaY === 0)
		{
			continue;
		}

		for (const id of composition[oldIndex].standing)
		{
			const block = blocksById.get(id);
			updates.push({ ...block, position: { ...block.position, y: block.position.y + deltaY } });
		}
	}

	return updates;
}

/**
 * How far each moved block went, for the measured geometry to follow it: a connection is drawn from
 * the measured rects of the ports, and the model write alone leaves its ends where the block stood.
 */
export function moveOffsets(blocks: Array<Block>, updates: Array<Block>): Map<BlockId, { x: number, y: number }>
{
	const blocksById = new Map(blocks.map((block) => [block.id, block]));
	const offsets = new Map();
	for (const block of updates)
	{
		const before = blocksById.get(block.id);
		if (before)
		{
			offsets.set(block.id, { x: block.position.x - before.position.x, y: block.position.y - before.position.y });
		}
	}

	return offsets;
}

/**
 * The pool as written by an operation on its lanes, its lists reconciled with where the blocks stand
 * once the moves are applied: a record follows the centre of its activity to another lane of the same
 * pool, and nothing gets listed that was not listed before.
 */
export function withReconciledLanes(pool: Block, blocks: Array<Block>, updates: Array<Block>): Block
{
	const written = new Map([pool, ...updates].map((block) => [block.id, block]));
	const reconciled = reconcileLaneLists(blocks.map((block) => written.get(block.id) ?? block), new Set([pool.id]));

	return reconciled.find((block) => block.id === pool.id) ?? pool;
}

/**
 * The remaining pool reconciled with where the blocks stand after the moves. The records of the deleted
 * lane are handed to the lanes their activities stand in, so that the reconciliation keeps them.
 */
function reconciledPoolAfterLaneDelete(
	oldPool: Block,
	laneIndex: number,
	nextPool: Block,
	blocks: Array<Block>,
	updates: Array<Block>,
): Block
{
	const updatesById = new Map(updates.map((block) => [block.id, block]));
	const blocksAfter = blocks.map((block) => (block.id === oldPool.id ? nextPool : updatesById.get(block.id) ?? block));
	const blocksAfterById = new Map(blocksAfter.map((block) => [block.id, block]));
	const lanes = [...nextPool.node.poolLanes];

	for (const id of laneActivityIds(oldPool.node.poolLanes[laneIndex]))
	{
		const activity = blocksAfterById.get(id);
		const target = activity && isLaneActivity(activity)
			? laneTargetAt(blocksAfter, { ...activity.position, ...activity.dimensions })
			: null;
		const ids = target?.blockId === oldPool.id ? (lanes[target.index].activityIds ?? []) : null;
		if (ids && !ids.includes(id))
		{
			lanes[target.index] = { ...lanes[target.index], activityIds: [...ids, id] };
		}
	}

	return withReconciledLanes({ ...nextPool, node: { ...nextPool.node, poolLanes: lanes } }, blocks, updates);
}

/**
 * The cross of the lane deletes the pool itself: the lane is the only one and holds nothing, the very
 * verdict 'last-lane' of `laneDeleteChanges`. The cross is named by what it takes away, and the name
 * is asked on every change of the scheme, so the verdict is read in one pass over the blocks rather
 * than through `poolComposition`, which looks for the pool of every activity anew.
 *
 * An activity stands in the only lane when its centre is in the pool and in no pool with lanes drawn
 * over it, later in block order - the rule `laneTargetAt` reads the lane by. A pool missing from the
 * blocks holds nothing, as the composition sees it.
 */
export function laneDeleteTakesPool(pool: Block, blocks: Array<Block>): boolean
{
	const lanes = pool.node?.poolLanes ?? [];
	if (lanes.length !== 1)
	{
		return false;
	}

	const blocksById = new Map(blocks.map((block) => [block.id, block]));
	if (laneHasUnsupportedContent(lanes[0], blocksById))
	{
		return false;
	}

	const poolIndex = blocks.findIndex((block) => block.id === pool.id);
	if (poolIndex === -1)
	{
		return true;
	}

	// The geometry is the one of the scheme, as `laneTargetAt` reads it, not of the copy handed in.
	const drawn = blocks[poolIndex];
	const poolsOver = blocks
		.slice(poolIndex + 1)
		.filter((block) => block.type === BLOCK_TYPES.POOL && laneCount(block) > 0)
	;

	return !blocks.some((block) => {
		if (block.id === pool.id || !isLaneActivity(block))
		{
			return false;
		}

		const x = block.position.x + (block.dimensions.width / 2);
		const y = block.position.y + (block.dimensions.height / 2);

		return containsPoint(drawn, x, y) && !poolsOver.some((over) => containsPoint(over, x, y));
	});
}

export function laneDeleteChanges(
	oldPool: Block,
	laneIndex: number,
	blocks: Array<Block>,
): LaneDeleteChanges | 'last-lane' | 'not-empty'
{
	const lanes = oldPool.node.poolLanes;
	const blocksById = new Map(blocks.map((block) => [block.id, block]));
	const composition = poolComposition(oldPool, blocks);
	if (composition[laneIndex].standing.length > 0 || lanes.some((lane) => laneHasUnsupportedContent(lane, blocksById)))
	{
		return 'not-empty';
	}

	if (lanes.length === 1)
	{
		return 'last-lane';
	}

	const remaining = oldPool.node.poolLanes.filter((lane, index) => index !== laneIndex);
	const shrunk = {
		...oldPool,
		dimensions: { ...oldPool.dimensions, height: poolHeightAfterDelete(oldPool, laneIndex) },
		node: { ...oldPool.node, poolLanes: remaining },
	};
	// Heights are reconciled against the pool as it will be, not the one the deletion starts from: a
	// shrink the floor refuses leaves the body as tall as it was, and the heights of the previous state
	// no longer add up to it. A pool that never saved heights would come back divided by the lane count
	// it no longer has.
	const nextPool = { ...shrunk, node: { ...shrunk.node, poolLanes: lanesWithHeights(shrunk) } };
	const updates = blocksAfterLaneDelete(oldPool, nextPool, composition, blocksById);

	return { pool: reconciledPoolAfterLaneDelete(oldPool, laneIndex, nextPool, blocks, updates), updates };
}
