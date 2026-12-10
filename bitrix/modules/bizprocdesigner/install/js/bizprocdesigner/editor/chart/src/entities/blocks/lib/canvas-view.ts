/**
 * The model of the store and the view of the canvas.
 *
 * The store keeps the blocks as they are saved; the canvas draws them lower by the offset the store
 * computes when a scheme is loaded, and none inside the area of a template block. Data handed to the
 * engine goes to the view, rects and points the engine reports come back to the model; only y moves.
 * A zero offset returns the very same array or object: callers tell a new set of blocks from the
 * store's own by reference. The rule of the offset itself lives in the store and is not repeated here.
 * Nothing here reads the store or the DOM.
 */

import { toRaw } from 'ui.vue3';

// A view copy -> the block of the model it was made of: whoever gets a block from the canvas can
// reach the very node of the store behind it (see modelBlockOf).
const viewSources = new WeakMap();

/**
 * @typedef {{ x: number, y: number }} CanvasPoint
 * @typedef {{ x: number, y: number, width: number, height: number }} CanvasRect
 */

/**
 * @param {{ templateBlockScope: mixed, canvasBlockOffsetY?: number }} store
 * @returns {number}
 */
export function canvasViewOffsetY(store)
{
	return store.templateBlockScope ? 0 : (store.canvasBlockOffsetY ?? 0);
}

/**
 * @param {Block} block
 * @param {number} deltaY
 * @returns {Block}
 */
function blockShifted(block, deltaY)
{
	return {
		...block,
		position: {
			...block.position,
			y: block.position.y + deltaY,
		},
	};
}

/**
 * @param {Array<Block>} blocks
 * @param {number} deltaY
 * @returns {Array<Block>}
 */
function blocksShifted(blocks, deltaY)
{
	if (deltaY === 0)
	{
		return blocks;
	}

	return blocks.map((block) => blockShifted(block, deltaY));
}

/**
 * Whether a view copy still holds what the block of the model it was made of holds: the same fields,
 * and the position of the model lowered by the offset. The engine moves a block in place while it is
 * dragged and builds a new object once the move is done, so both read as touched.
 *
 * @param {Block} viewBlock
 * @param {Block} modelBlock
 * @param {number} offsetY
 * @returns {boolean}
 */
function isUntouchedView(viewBlock, modelBlock, offsetY)
{
	const view = toRaw(viewBlock);
	const viewKeys = Object.keys(view);
	const viewPosition = toRaw(view.position);
	const modelPosition = toRaw(modelBlock.position);
	const positionKeys = Object.keys(viewPosition);

	return viewKeys.length === Object.keys(modelBlock).length
		&& viewKeys.every((key) => key === 'position' || toRaw(view[key]) === toRaw(modelBlock[key]))
		&& positionKeys.length === Object.keys(modelPosition).length
		&& positionKeys.every((key) => (
			key === 'y' ? viewPosition.y === modelPosition.y + offsetY : viewPosition[key] === modelPosition[key]
		))
	;
}

/**
 * @param {Array<Block>} blocks
 * @param {number} offsetY
 * @returns {Array<Block>}
 */
export function blocksToView(blocks, offsetY)
{
	const viewBlocks = blocksShifted(blocks, offsetY);
	if (viewBlocks !== blocks)
	{
		viewBlocks.forEach((viewBlock, index) => viewSources.set(viewBlock, toRaw(blocks[index])));
	}

	return viewBlocks;
}

/**
 * The block of the model a view copy was made of, or the block itself when it is not a view copy.
 * The copy keeps pointing at the object it was made of: a node replaced in the store since is not
 * swapped for its replacement.
 *
 * @param {Block} block
 * @returns {Block}
 */
export function modelBlockOf(block)
{
	return viewSources.get(toRaw(block)) ?? block;
}

/**
 * @param {Array<Block>} blocks
 * @param {number} offsetY
 * @returns {Array<Block>}
 */
export function blocksToModel(blocks, offsetY)
{
	if (offsetY === 0)
	{
		return blocks;
	}

	// A block the engine left as it was handed goes back as the very block of the model, as under a zero
	// offset: the forms that keep it by reference still find their node.
	return blocks.map((block) => {
		const modelBlock = modelBlockOf(block);

		return modelBlock !== block && isUntouchedView(block, modelBlock, offsetY)
			? modelBlock
			: blockShifted(block, -offsetY)
		;
	});
}

/**
 * @param {CanvasPoint} point
 * @param {number} offsetY
 * @returns {CanvasPoint}
 */
export function pointToView(point, offsetY)
{
	return offsetY === 0 ? point : { ...point, y: point.y + offsetY };
}

/**
 * @param {CanvasPoint} point
 * @param {number} offsetY
 * @returns {CanvasPoint}
 */
export function pointToModel(point, offsetY)
{
	return offsetY === 0 ? point : { ...point, y: point.y - offsetY };
}

/**
 * @param {CanvasRect} rect
 * @param {number} offsetY
 * @returns {CanvasRect}
 */
export function rectToModel(rect, offsetY)
{
	return offsetY === 0 ? rect : { ...rect, y: rect.y - offsetY };
}
