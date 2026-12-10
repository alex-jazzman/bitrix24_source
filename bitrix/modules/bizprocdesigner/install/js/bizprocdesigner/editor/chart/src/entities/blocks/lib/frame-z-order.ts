/**
 * The stacking order of frames.
 *
 * Every frame stands in one common stack `[frames below the nodes..., node layer, frames above the
 * nodes...]`: a negative `frameZOrder` puts it below the nodes, a positive one above them, and frames
 * of an equal order follow the model, the later one on top. A step up or down passes the nearest
 * element of the stack the frame intersects - another frame, or the node layer when the frame covers
 * at least one node - and then the numbers of every frame are renumbered compactly: `-k..-1` below
 * the nodes and `1..m` above them.
 */

import { BLOCK_RESTING_BANDS, layerSlotZIndex } from 'bizprocdesigner.block-diagram';

import { BLOCK_TYPES, isBackdropBlockType } from '../../../shared/constants';
import { FRAME_Z_ORDER_LIMIT, readFrameState } from '../utils/frame-state';

export const FRAME_REORDER_DIRECTION = Object.freeze({
	UP: 'up',
	DOWN: 'down',
});

const NODE_LAYER = Symbol('node-layer');

/**
 * A frame below the nodes rests at the container step of its layer slot; without a slot the order is
 * the z-index itself. A frame above the nodes takes the overlay band whatever slot it is given.
 *
 * @param {number} zOrder
 * @param {number | null} slot
 * @returns {number}
 */
export function frameZIndex(zOrder, slot = null)
{
	if (zOrder > 0)
	{
		return BLOCK_RESTING_BANDS.OVERLAY.min + zOrder - 1;
	}

	return layerSlotZIndex(slot) ?? zOrder;
}

/**
 * @param {{ zOrder: number, index: number }} first
 * @param {{ zOrder: number, index: number }} second
 * @returns {number}
 */
function compareStackEntries(first, second)
{
	return first.zOrder - second.zOrder || first.index - second.index;
}

/**
 * The new orders of the frames the step changes, or null when there is no step: no intersecting
 * element in that direction, an unknown frame, or a band that would hold more frames than the limit.
 *
 * @param {Array<Block>} blocks
 * @param {BlockId} frameId
 * @param {'up' | 'down'} direction
 * @param {(first: Block, second: Block) => boolean} intersects
 * @returns {Map<BlockId, number> | null}
 */
export function computeFrameReorder(blocks, frameId, direction, intersects)
{
	const frames = [];
	const nodes = [];

	blocks.forEach((block, index) => {
		if (block.type === BLOCK_TYPES.FRAME)
		{
			frames.push({ block, index, zOrder: readFrameState(block.node).zOrder });
		}
		else if (!isBackdropBlockType(block.type))
		{
			nodes.push(block);
		}
	});

	const target = frames.find((entry) => entry.block.id === frameId);
	if (!target)
	{
		return null;
	}

	const stack = [
		...frames.filter((entry) => entry.zOrder < 0).sort(compareStackEntries),
		NODE_LAYER,
		...frames.filter((entry) => entry.zOrder > 0).sort(compareStackEntries),
	];

	const isIntersecting = (item) => (
		item === NODE_LAYER
			? nodes.some((nodeBlock) => intersects(target.block, nodeBlock))
			: intersects(target.block, item.block)
	);

	const from = stack.indexOf(target);
	const step = direction === FRAME_REORDER_DIRECTION.UP ? 1 : -1;
	let to = -1;
	for (let index = from + step; index >= 0 && index < stack.length; index += step)
	{
		if (isIntersecting(stack[index]))
		{
			to = index;
			break;
		}
	}

	if (to === -1)
	{
		return null;
	}

	// Taken out and put back at the same index: going up the passed element has shifted down by
	// one, so the frame lands right above it; going down it lands right below it.
	stack.splice(from, 1);
	stack.splice(to, 0, target);

	const layerIndex = stack.indexOf(NODE_LAYER);
	const below = stack.slice(0, layerIndex);
	const above = stack.slice(layerIndex + 1);
	if (below.length > FRAME_Z_ORDER_LIMIT || above.length > FRAME_Z_ORDER_LIMIT)
	{
		return null;
	}

	const reorder = new Map();
	const assign = (entry, zOrder) => {
		if (entry.zOrder !== zOrder)
		{
			reorder.set(entry.block.id, zOrder);
		}
	};
	below.forEach((entry, index) => assign(entry, index - below.length));
	above.forEach((entry, index) => assign(entry, index + 1));

	return reorder;
}
