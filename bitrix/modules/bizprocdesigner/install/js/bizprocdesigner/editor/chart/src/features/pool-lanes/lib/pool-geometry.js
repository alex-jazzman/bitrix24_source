/**
 * Geometry of the lanes of a pool.
 *
 * A lane carries its own height in the model, and every answer here is derived from the pool block
 * alone: its saved heights reconciled with the height of the block itself. Nothing reads the
 * rendered canvas, the store or the clock, so a menu builder, the resize floor and a test all get
 * the same number with no diagram around them.
 */

import { type Block } from '../../../shared/types';
import { CHROME_BOTTOM, CHROME_TOP, LANE_MIN, POOL_MIN_HEIGHT } from '../constants';
import { type PoolLaneModel } from './create-lane-id';

/** A pool saved before the lanes existed comes back without them. */
export function laneCount(pool: Block): number
{
	return pool.node?.poolLanes?.length ?? 0;
}

/** The strip the lanes share: the pool without its service zones. */
function bodyHeight(pool: Block): number
{
	return pool.dimensions.height - CHROME_TOP - CHROME_BOTTOM;
}

/** The saved heights, and nothing at all unless every lane carries a usable one. */
function savedHeights(lanes: Array<PoolLaneModel>): ?Array<number>
{
	const heights = [];

	for (const lane of lanes)
	{
		if (!Number.isFinite(lane?.height) || lane.height <= 0)
		{
			return null;
		}

		heights.push(Math.round(lane.height));
	}

	return heights;
}

/** The body shared equally, halves rounded up, the remainder of the division left to the last lane. */
function equalHeights(pool: Block, count: number): Array<number>
{
	const share = Math.round(bodyHeight(pool) / count);
	const heights = Array.from({ length: count }, () => share);
	heights[count - 1] = bodyHeight(pool) - (share * (count - 1));

	return heights;
}

/**
 * Heights of the lanes, in whole model pixels - the only way to read them.
 *
 * Never read `lane.height` itself: the saved heights need not add up to the height of the block - a lane
 * saved without one, a pool resized before its edges wrote the lanes or while they could not be read -
 * and then part with the picture on the screen until the next write. What is saved is the intention,
 * what is returned here is the picture. The difference goes to the last
 * lane, and whatever would push it under `LANE_MIN` is lifted to the lane above it.
 */
export function laneHeights(pool: Block): Array<number>
{
	const lanes = pool.node?.poolLanes ?? [];
	if (lanes.length === 0)
	{
		return [];
	}

	const heights = savedHeights(lanes) ?? equalHeights(pool, lanes.length);

	let rest = bodyHeight(pool) - heights.reduce((total, height) => total + height, 0);
	for (let index = heights.length - 1; index >= 0 && rest !== 0; index--)
	{
		const height = heights[index] + rest;
		// The first lane keeps whatever is left: there is no lane above to lift it to.
		heights[index] = height < LANE_MIN && index > 0 ? LANE_MIN : height;
		rest = height - heights[index];
	}

	return heights;
}

/** Copies of the lane records carrying their reconciled heights: what a write to the model is built of. */
export function lanesWithHeights(pool: Block): Array<PoolLaneModel>
{
	const heights = laneHeights(pool);

	return (pool.node?.poolLanes ?? []).map((lane, index) => ({ ...lane, height: heights[index] }));
}

/**
 * Height a lane inserted at `insertIndex` is born with: the height of the lane standing there now,
 * and of the last lane when the insert goes to the end. A pool with no lane list has no lane to
 * measure - its first lane takes the body already there.
 */
export function newLaneHeight(pool: Block, insertIndex: number): number
{
	const heights = laneHeights(pool);

	return heights.length === 0 ? 0 : heights[Math.min(insertIndex, heights.length - 1)];
}

/** Height the pool grows to when a lane is inserted into it; its top edge stays where it is. */
export function poolHeightAfterInsert(pool: Block, insertIndex: number): number
{
	return pool.dimensions.height + newLaneHeight(pool, insertIndex);
}

/** A deletion respects the remaining lanes' floor without enlarging an undersized legacy pool. */
export function poolHeightAfterDelete(pool: Block, laneIndex: number): number
{
	const height = pool.dimensions.height;

	return Math.min(
		height,
		Math.max(minPoolHeight(laneCount(pool) - 1), height - laneHeights(pool)[laneIndex]),
	);
}

/**
 * Model y of the boundary above the lane at `index` - the line an insert happens at. An `index`
 * equal to the number of lanes gives the bottom edge of the body.
 */
export function insertLineY(pool: Block, index: number): number
{
	const above = laneHeights(pool)
		.slice(0, index)
		.reduce((total, height) => total + height, 0)
	;

	return pool.position.y + CHROME_TOP + above;
}

/**
 * The floor of the resize for a pool holding this many lanes: five lanes in the floor of one collapse
 * into unreadable strips. A pool with no lane list counts as a pool with one, so the floor a pool was
 * born with is kept. The floor applies to the resize gesture alone - a pool that arrives shorter is
 * not resized behind the user's back.
 */
export function minPoolHeight(count: number): number
{
	return Math.max(POOL_MIN_HEIGHT, CHROME_TOP + CHROME_BOTTOM + (Math.max(1, count) * LANE_MIN));
}
