/**
 * How far a pool and its lanes can be squeezed by what they hold, and the heights its lanes are left with
 * once an edge of the pool has moved.
 *
 * A lane gives way down to its minimum: `LANE_MIN` when it is empty, the span of its activities when it
 * holds some, and never more than the height it already has - a lane that came smaller is not grown by a
 * jump, it only refuses to shrink further. The bottom edge squeezes the lanes from the last one up, the
 * top edge from the first one down: an empty lane passes what it cannot take on to the next one, a lane
 * with activities stops the chain. An activity belongs to the lane of its centre (`standing` of
 * `poolComposition`), and only an activity counts (`isLaneActivity`).
 *
 * Every rect is in model pixels, `blocks` carry the pool itself. Nothing here reads the store or the DOM.
 *
 * The types are written as JSDoc: the entry point of this extension is a `.js` file, so a `.ts` source
 * goes to the bundler with no transform of its own.
 */

import { CHROME_BOTTOM, CHROME_TOP, LANE_INSET_X, LANE_MIN } from '../constants';
import { insertLineY, laneHeights } from './pool-geometry';
import { hasReadableLanes, poolComposition } from './pool-composition.ts';

/**
 * @typedef {'top' | 'bottom'} PoolEdge
 * @typedef {{ left?: number, top?: number, right?: number, bottom?: number }} PoolEdgeBounds
 * @typedef {{ position: { x: number, y: number }, dimensions: { width: number, height: number } }} GestureStart
 */

/**
 * The activities standing in each lane of the pool, in lane order.
 *
 * @param {Block} pool
 * @param {Array<Block>} blocks
 * @returns {Array<Array<Block>>}
 */
function laneActivities(pool, blocks)
{
	const blocksById = new Map(blocks.map((block) => [block.id, block]));

	return poolComposition(pool, blocks).map(({ standing }) => standing.map((id) => blocksById.get(id)));
}

/**
 * @param {Block} pool
 * @param {Array<number>} heights
 * @param {Array<Array<Block>>} activities
 * @param {PoolEdge} movingEdge
 * @returns {Array<number>}
 */
function minimumsOf(pool, heights, activities, movingEdge)
{
	let laneTop = pool.position.y + CHROME_TOP;

	return heights.map((height, index) => {
		const top = laneTop;
		laneTop += height;
		const lane = activities[index];
		if (lane.length === 0)
		{
			return Math.min(height, LANE_MIN);
		}

		const span = movingEdge === 'bottom'
			? Math.max(...lane.map((block) => block.position.y + block.dimensions.height)) - top
			: top + height - Math.min(...lane.map((block) => block.position.y))
		;

		return Math.min(height, Math.max(span, LANE_MIN));
	});
}

/**
 * The lanes an edge squeezes, in the order it reaches them.
 *
 * @param {number} count
 * @param {PoolEdge} movingEdge
 * @returns {Array<number>}
 */
function chainOf(count, movingEdge)
{
	const indexes = Array.from({ length: count }, (item, index) => index);

	return movingEdge === 'bottom' ? indexes.reverse() : indexes;
}

/**
 * How far the edge can move inwards: the room of the lanes of its chain down to the first one holding
 * activities, that one included.
 *
 * @param {Array<number>} heights
 * @param {Array<number>} minimums
 * @param {Array<Array<Block>>} activities
 * @param {PoolEdge} movingEdge
 * @returns {number}
 */
function chainRoom(heights, minimums, activities, movingEdge)
{
	let room = 0;

	for (const index of chainOf(heights.length, movingEdge))
	{
		room += heights[index] - minimums[index];
		if (activities[index].length > 0)
		{
			break;
		}
	}

	return room;
}

/**
 * The minimum of every lane of the pool, as the given edge squeezes it: from the top of the lane to the
 * bottom of its lowest activity for the bottom edge, from the top of its highest activity to the bottom
 * of the lane for the top one, never under `LANE_MIN` and never over the height the lane has.
 *
 * @param {Block} pool
 * @param {Array<Block>} blocks
 * @param {PoolEdge} movingEdge
 * @returns {Array<number>}
 */
export function laneMinimums(pool, blocks, movingEdge)
{
	if (!hasReadableLanes(pool))
	{
		return [];
	}

	return minimumsOf(pool, laneHeights(pool), laneActivities(pool, blocks), movingEdge);
}

/**
 * The model y the boundary above the lane `boundaryIndex` can be raised to: the top of the lane above it
 * plus that lane's minimum. Never below the boundary itself, so it never pushes the line down.
 *
 * @param {Block} pool
 * @param {Array<Block>} blocks
 * @param {number} boundaryIndex
 * @returns {number}
 */
export function laneBoundaryFloorY(pool, blocks, boundaryIndex)
{
	const minimum = laneMinimums(pool, blocks, 'bottom')[boundaryIndex - 1];
	if (minimum === undefined)
	{
		return insertLineY(pool, boundaryIndex);
	}

	return insertLineY(pool, boundaryIndex - 1) + minimum;
}

/**
 * Where each edge of the pool stops when it moves inwards, in model coordinates. The top and the bottom
 * edges stop where their chains run out of room; the side edges stop `LANE_INSET_X` off the outermost
 * activities of the pool, and a pool with no activities has no side bounds. A bound may lie outside the
 * edge when the content already reaches past it. A pool whose lanes cannot be read has no bounds.
 *
 * @param {Block} pool
 * @param {Array<Block>} blocks
 * @returns {PoolEdgeBounds}
 */
export function poolEdgeBounds(pool, blocks)
{
	if (!hasReadableLanes(pool))
	{
		return {};
	}

	const heights = laneHeights(pool);
	const activities = laneActivities(pool, blocks);
	const bottomRoom = chainRoom(heights, minimumsOf(pool, heights, activities, 'bottom'), activities, 'bottom');
	const topRoom = chainRoom(heights, minimumsOf(pool, heights, activities, 'top'), activities, 'top');
	const bounds = {
		top: pool.position.y + topRoom,
		bottom: pool.position.y + pool.dimensions.height - bottomRoom,
	};

	const all = activities.flat();
	if (all.length > 0)
	{
		bounds.left = Math.min(...all.map((block) => block.position.x)) - LANE_INSET_X;
		bounds.right = Math.max(...all.map((block) => block.position.x + block.dimensions.width)) + LANE_INSET_X;
	}

	return bounds;
}

/**
 * The heights once one edge of the lanes moved by `delta` - outwards when positive - and the lane that
 * takes what is left over. Growth goes whole to the outer lane of the edge. A squeeze goes down the chain,
 * each lane giving no more than its room. What the chain cannot take - the model changed over the gesture,
 * or the resizable block let the edge past the bounds, as bizprocdesigner.block-diagram without `resolveEdgeBounds`
 * does - is taken from the lane that stopped it and the lanes past it down to their floor, the content
 * no longer kept; the rest, if any, goes to the lane that stopped it, or to the last lane of a chain
 * with no stop.
 *
 * @param {Array<number>} heights
 * @param {Array<number>} minimums
 * @param {Array<Array<Block>>} activities
 * @param {PoolEdge} movingEdge
 * @param {number} delta
 * @returns {{ heights: Array<number>, remainderIndex: number }}
 */
function movedEdge(heights, minimums, activities, movingEdge, delta)
{
	const chain = chainOf(heights.length, movingEdge);
	const nextHeights = [...heights];
	if (delta >= 0)
	{
		nextHeights[chain[0]] += delta;

		return { heights: nextHeights, remainderIndex: chain[0] };
	}

	let squeeze = -delta;
	let stopIndex = chain[chain.length - 1];
	for (const index of chain)
	{
		const given = Math.min(squeeze, Math.max(0, nextHeights[index] - minimums[index]));
		nextHeights[index] -= given;
		squeeze -= given;
		if (activities[index].length > 0)
		{
			stopIndex = index;
			break;
		}
	}

	for (const index of chain.slice(chain.indexOf(stopIndex)))
	{
		const floor = Math.min(minimums[index], LANE_MIN);
		const given = Math.min(squeeze, Math.max(0, nextHeights[index] - floor));
		nextHeights[index] -= given;
		squeeze -= given;
	}

	nextHeights[stopIndex] -= squeeze;

	return { heights: nextHeights, remainderIndex: stopIndex };
}

/**
 * The heights of the lanes once the top edge of the pool went to `nextTop` and the bottom one to
 * `nextBottom`, the pool being as the gesture found it: the top edge first, then the bottom one. Whole
 * pixels summing up to the body between the new edges.
 *
 * @param {Block} pool
 * @param {Array<Block>} blocks
 * @returns {(nextTop: number, nextBottom: number) => Array<number>}
 */
export function createLaneHeightsAfterPoolResize(pool, blocks)
{
	const pressHeights = laneHeights(pool);
	if (pressHeights.length === 0)
	{
		return () => pressHeights;
	}

	const activities = laneActivities(pool, blocks);
	const topMinimums = minimumsOf(pool, pressHeights, activities, 'top');
	const bottomMinimums = minimumsOf(pool, pressHeights, activities, 'bottom');

	return (nextTop, nextBottom) => {
		const topDelta = pool.position.y - nextTop;
		const bottomDelta = nextBottom - (pool.position.y + pool.dimensions.height);

		let moved = { heights: pressHeights, remainderIndex: pressHeights.length - 1 };
		if (topDelta !== 0)
		{
			moved = movedEdge(moved.heights, topMinimums, activities, 'top', topDelta);
		}

		if (bottomDelta !== 0)
		{
			moved = movedEdge(moved.heights, bottomMinimums, activities, 'bottom', bottomDelta);
		}

		const { heights, remainderIndex } = moved;
		const rounded = heights.map((height) => Math.round(height));
		const body = Math.round(nextBottom - nextTop - CHROME_TOP - CHROME_BOTTOM);
		rounded[remainderIndex] += body - rounded.reduce((total, height) => total + height, 0);

		return rounded;
	};
}

/**
 * @param {Block} pool
 * @param {Array<Block>} blocks
 * @param {number} nextTop
 * @param {number} nextBottom
 * @returns {Array<number>}
 */
export function laneHeightsAfterPoolResize(pool, blocks, nextTop, nextBottom)
{
	return createLaneHeightsAfterPoolResize(pool, blocks)(nextTop, nextBottom);
}

/**
 * The blocks with the heights of the lanes written for every pool of the gesture whose height changed.
 * A pool is taken as the gesture found it - the record as it is now, the rect from `before` - and so are
 * the blocks around it; a pool gone over the gesture, one whose lanes cannot be read and one whose width
 * alone changed are left as they are.
 *
 * @param {Array<Block>} blocks
 * @param {Map<BlockId, GestureStart>} before the participants as the gesture opened
 * @returns {Array<Block>} the very same array when no height is written
 */
export function poolResizeLaneChanges(blocks, before)
{
	let nextBlocks = blocks;

	for (const [id, start] of before)
	{
		const index = blocks.findIndex((block) => block.id === id);
		const pool = blocks[index];
		if (!pool || !hasReadableLanes(pool) || pool.dimensions.height === start.dimensions?.height)
		{
			continue;
		}

		const pressed = { ...pool, position: { ...start.position }, dimensions: { ...start.dimensions } };
		const pressedBlocks = blocks.map((block) => (block.id === id ? pressed : block));
		const heights = laneHeightsAfterPoolResize(
			pressed,
			pressedBlocks,
			pool.position.y,
			pool.position.y + pool.dimensions.height,
		);
		const lanes = pool.node.poolLanes;
		if (lanes.every((lane, laneIndex) => lane.height === heights[laneIndex]))
		{
			continue;
		}

		if (nextBlocks === blocks)
		{
			nextBlocks = [...blocks];
		}

		nextBlocks[index] = {
			...pool,
			node: {
				...pool.node,
				poolLanes: lanes.map((lane, laneIndex) => ({ ...lane, height: heights[laneIndex] })),
			},
		};
	}

	return nextBlocks;
}
