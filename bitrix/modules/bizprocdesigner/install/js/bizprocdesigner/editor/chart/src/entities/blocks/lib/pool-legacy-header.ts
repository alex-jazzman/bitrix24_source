/**
 * Pools saved while a header with the title stood inside the block, over the first lane.
 *
 * Their lanes began 43 below the top of the block, and 42 in the first layout with saved heights. Now the
 * title stands above the block and the lanes begin under the border and the padding alone (`CHROME_TOP`
 * of the pool-lanes feature), while the saved heights still add up to the body of those days. Read as
 * they are, the difference would go to the last lane and every boundary between lanes would rise by the
 * header, the blocks inside keeping their places: one standing low in a lane would be drawn in the next,
 * and the next move of the pool would rewrite its lane by that picture. The strip of the header is given
 * to the first lane instead, so every boundary stays where it was saved.
 *
 * Applied to a loaded graph alone: the canvas never holds a pool of an old layout, and an outer resize
 * by the height of a header is not taken for one. A pool whose lanes carry no heights is left as it is: the lanes
 * the external agent adds come without them too, and nothing tells the two apart.
 */

import { BLOCK_TYPES } from '../../../shared/constants';

/**
 * The header of an old layout by the service zones of the pool: the block less the sum of its lanes. Below
 * the lanes both layouts had the padding 6 and the border 1, as the current one has.
 *
 * @type {Map<number, number>}
 */
const LEGACY_HEADERS = new Map([
	// Above the lanes: the border 1, the header 36 (padding 4, title floor 28, padding 4) and the padding 6.
	[50, 36],
	// Above the lanes: the border 1, the header 35 (padding 6, title floor 28, margin 1) and the padding 6.
	[49, 35],
]);

/**
 * @param {Array<PoolLaneModel>} lanes
 * @returns {?number}
 */
function savedHeightsSum(lanes)
{
	let sum = 0;
	for (const lane of lanes)
	{
		if (!Number.isFinite(lane?.height) || lane.height <= 0)
		{
			return null;
		}

		sum += Math.round(lane.height);
	}

	return sum;
}

/**
 * @param {Block} block
 * @returns {Block}
 */
function poolWithHeaderAdopted(block)
{
	const lanes = block?.type === BLOCK_TYPES.POOL ? block.node?.poolLanes : null;
	if (!Array.isArray(lanes) || lanes.length === 0)
	{
		return block;
	}

	const sum = savedHeightsSum(lanes);
	const height = block.dimensions?.height;
	const header = sum === null || !Number.isFinite(height) ? null : LEGACY_HEADERS.get(height - sum);
	if (!header)
	{
		return block;
	}

	const poolLanes = lanes.map((lane, index) => (
		index === 0 ? { ...lane, height: Math.round(lane.height) + header } : { ...lane }
	));

	return { ...block, node: { ...block.node, poolLanes } };
}

/**
 * A graph with no pool of an old layout comes back as the same array.
 *
 * @param {?Array<Block>} blocks
 * @returns {?Array<Block>}
 */
export function withLegacyPoolHeaderAdopted(blocks)
{
	if (!Array.isArray(blocks))
	{
		return blocks;
	}

	const nextBlocks = blocks.map((block) => poolWithHeaderAdopted(block));

	return nextBlocks.some((block, index) => block !== blocks[index]) ? nextBlocks : blocks;
}
