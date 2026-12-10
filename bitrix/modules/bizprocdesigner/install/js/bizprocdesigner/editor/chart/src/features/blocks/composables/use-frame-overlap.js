import { BLOCK_INDEXES, layerSlotZIndex, rectsOverlap, useBlockDiagram } from 'bizprocdesigner.block-diagram';
import { computed, toValue, type ComputedRef } from 'ui.vue3';

import { frameZIndex, readFrameState } from '../../../entities/blocks';
import { useFrameOwnership } from '../../../entities/blocks/composables/use-frame-ownership';
import { BLOCK_TYPES, isBackdropBlockType } from '../../../shared/constants';
import { type Block } from '../../../shared/types';

type Rect = { x: number, y: number, width: number, height: number };

/**
 * How far a window in the body of a see-through frame reaches past the box of a node: the ports stand
 * up to 22px out of the sides and the bottom, the menu of the node 27px above it.
 */
export const FRAME_BODY_HOLE_MARGIN: { +top: number, +right: number, +bottom: number, +left: number } = Object.freeze({
	top: 28,
	right: 24,
	bottom: 24,
	left: 24,
});

const NEIGHBOUR_SEARCH_MARGIN = Math.max(...Object.values(FRAME_BODY_HOLE_MARGIN));

function blockRect(block: Block): Rect
{
	return {
		x: block.position.x,
		y: block.position.y,
		width: block.dimensions.width,
		height: block.dimensions.height,
	};
}

/**
 * The resting step of a block the way the canvas stacks it: a frame by its saved order in its layer
 * slot, any other backdrop below the connections, a node at its standing step in the slot of its owner
 * or in the common layer when it is free.
 */
export function restingZIndexOf(block: Block, slotOf: Map<string, number> = new Map()): number
{
	const slot = slotOf.get(block.id) ?? null;
	if (block.type === BLOCK_TYPES.FRAME)
	{
		return frameZIndex(readFrameState(block.node).zOrder, slot);
	}

	if (isBackdropBlockType(block.type))
	{
		return BLOCK_INDEXES.BACKDROP;
	}

	const container = layerSlotZIndex(slot);

	return container === null ? BLOCK_INDEXES.STANDING : container + 1 + BLOCK_INDEXES.STANDING;
}

/**
 * Whether the frame covers a block resting below it: a lower frame, a node of a lower layer slot, a
 * free node for a frame raised above the nodes. The nodes the frame owns stand above it. A collapsed
 * plate is too small to hide anything. The candidates are expected to be visible; the frame itself
 * among them is skipped.
 */
export function isFrameOverlapping(
	frame: Block,
	candidates: Array<Block>,
	frameZIndexOf: (block: Block) => number,
): boolean
{
	if (readFrameState(frame.node).collapsed)
	{
		return false;
	}

	const frameZIndexValue = frameZIndexOf(frame);
	const frameRect = blockRect(frame);

	return candidates.some((candidate: Block): boolean => (
		candidate.id !== frame.id
		&& frameZIndexOf(candidate) < frameZIndexValue
		&& rectsOverlap(frameRect, blockRect(candidate))
	));
}

function rectsTouch(first: Rect, second: Rect): boolean
{
	return first.x <= second.x + second.width
		&& first.x + first.width >= second.x
		&& first.y <= second.y + second.height
		&& first.y + first.height >= second.y;
}

function unionRect(first: Rect, second: Rect): Rect
{
	const x = Math.min(first.x, second.x);
	const y = Math.min(first.y, second.y);

	return {
		x,
		y,
		width: Math.max(first.x + first.width, second.x + second.width) - x,
		height: Math.max(first.y + first.height, second.y + second.height) - y,
	};
}

// The even-odd fill closes the common part of two crossing windows again, so crossing windows become
// one covering both.
function mergeTouchingRects(rects: Array<Rect>): Array<Rect>
{
	const merged = [...rects];
	let index = 0;
	while (index < merged.length)
	{
		let other = merged.length - 1;
		while (other >= 0 && (other === index || !rectsTouch(merged[other], merged[index])))
		{
			other -= 1;
		}

		if (other === -1)
		{
			index += 1;
		}
		else
		{
			merged[index] = unionRect(merged[index], merged[other]);
			merged.splice(other, 1);
			index = 0;
		}
	}

	return merged;
}

/**
 * Windows the body of a see-through frame leaves open to the nodes below it, in the units of the frame
 * box and relative to its corner: there a press belongs to the node, its ports and its menu, the rest
 * of the body takes the press for the frame. Frames and other backdrops below give no window: they are
 * reached outside the frame, while a window over a whole backdrop would take the body away.
 */
export function frameBodyHoles(
	frame: Block,
	candidates: Array<Block>,
	frameZIndexOf: (block: Block) => number,
): Array<Rect>
{
	if (!isFrameOverlapping(frame, candidates, frameZIndexOf))
	{
		return [];
	}

	const frameZIndexValue = frameZIndexOf(frame);
	const { x: frameX, y: frameY, width: frameWidth, height: frameHeight } = blockRect(frame);
	const margin = FRAME_BODY_HOLE_MARGIN;
	const holes = [];

	candidates.forEach((candidate: Block): void => {
		if (
			candidate.id === frame.id
			|| isBackdropBlockType(candidate.type)
			|| frameZIndexOf(candidate) >= frameZIndexValue
		)
		{
			return;
		}

		const rect = blockRect(candidate);
		const left = Math.max(rect.x - margin.left - frameX, 0);
		const top = Math.max(rect.y - margin.top - frameY, 0);
		const right = Math.min(rect.x + rect.width + margin.right - frameX, frameWidth);
		const bottom = Math.min(rect.y + rect.height + margin.bottom - frameY, frameHeight);
		if (left < right && top < bottom)
		{
			holes.push({ x: left, y: top, width: right - left, height: bottom - top });
		}
	});

	return mergeTouchingRects(holes);
}

/**
 * The clip of the layer that takes the press on the body: the whole box with every window cut out by
 * the even-odd fill. Each window is drawn from the corner of the box and back, so one polygon holds all.
 */
export function frameBodyClipPath(holes: Array<Rect>): string | null
{
	if (holes.length === 0)
	{
		return null;
	}

	const windows = holes.map(({ x, y, width, height }: Rect): string => {
		const right = x + width;
		const bottom = y + height;

		return `${x}px ${y}px, ${right}px ${y}px, ${right}px ${bottom}px, ${x}px ${bottom}px, ${x}px ${y}px, 0 0`;
	});

	return `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${windows.join(', ')})`;
}

type FrameCover = {
	isOverlapping: ComputedRef<boolean>,
	bodyHoles: ComputedRef<Array<Rect>>,
};

/**
 * The see-through state of a frame on the canvas and the windows of its body over the nodes below.
 * The steps of the blocks follow the layer slots of the ownership the canvas holds.
 * The index of the canvas finds the neighbours; the blocks of the model are read so that every
 * replacement of a block, a move or a new order, renews the answer after the index has taken it.
 * The search reaches past the frame by the window margin: a node beside the frame may put its ports
 * over the frame body.
 */
export function useFrameCover(block: Block | () => Block): FrameCover
{
	const { blocks, blockIntersections, isBlockHidden } = useBlockDiagram();
	const frameOwnership = useFrameOwnership();
	const zIndexOfBlock = computed((): (item: Block) => number => {
		const slotOf = toValue(frameOwnership)?.slotOf ?? new Map();

		return (item: Block): number => restingZIndexOf(item, slotOf);
	});

	const neighbours = computed((): { frame: Block, candidates: Array<Block> } | null => {
		const frame = toValue(block);
		if (!frame?.position || !frame?.dimensions)
		{
			return null;
		}

		// Reading every block of the model subscribes to each replacement of one; the index keeps
		// copies, so the candidates are taken back from the model.
		const modelBlocks = new Map((toValue(blocks) ?? []).map((item: Block) => [item.id, item]));

		const { x, y } = frame.position;
		const { width, height } = frame.dimensions;
		const candidates = blockIntersections
			.search({
				minX: x - NEIGHBOUR_SEARCH_MARGIN,
				minY: y - NEIGHBOUR_SEARCH_MARGIN,
				maxX: x + width + NEIGHBOUR_SEARCH_MARGIN,
				maxY: y + height + NEIGHBOUR_SEARCH_MARGIN,
			})
			.map((found: Block): Block | null => modelBlocks.get(toValue(found).id) ?? null)
			.filter((candidate: Block | null): boolean => candidate !== null && !isBlockHidden(candidate.id));

		return { frame, candidates };
	});

	return {
		isOverlapping: computed((): boolean => {
			const found = neighbours.value;

			return found !== null && isFrameOverlapping(found.frame, found.candidates, zIndexOfBlock.value);
		}),
		bodyHoles: computed((): Array<Rect> => {
			const found = neighbours.value;

			return found === null ? [] : frameBodyHoles(found.frame, found.candidates, zIndexOfBlock.value);
		}),
	};
}

/**
 * The see-through state of a frame on the canvas. The index of the canvas finds the neighbours; the
 * blocks of the model are read so that every replacement of a block, a move or a new order, renews
 * the answer after the index has taken it.
 */
export function useFrameOverlap(block: Block | () => Block): ComputedRef<boolean>
{
	return useFrameCover(block).isOverlapping;
}
