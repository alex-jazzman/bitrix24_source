import { Type } from 'main.core';
import { useBlockDiagram, useBlockPlacement, useHighlightedBlocks, useHistory } from 'bizprocdesigner.block-diagram';
import { toValue } from 'ui.vue3';

import {
	collectCollapseMembers,
	diagramStore as useDiagramStore,
	getFrameMinSize,
	readFrameState,
} from '../../../entities/blocks';
import { useFrameOwnership } from '../../../entities/blocks/composables/use-frame-ownership';
import { useFrameCollapseFeature } from '../../../shared/composables';
import { BLOCK_TYPES } from '../../../shared/constants';
import { type Block, type BlockId } from '../../../shared/types';

export const FRAME_PLATE_HEIGHT = 56;
export const FRAME_PLATE_MIN_WIDTH = 200;

// The plate holds the title, the counter of hidden blocks and the button: the title takes about one
// average character width per letter, the rest takes the fixed part.
const FRAME_PLATE_FIXED_WIDTH = 150;
const FRAME_PLATE_CHAR_WIDTH = 8;

export type UseFrameCollapse = {
	toggleFrameCollapsed: (frameId: BlockId) => void,
	canToggle: (frameId: BlockId) => boolean,
};

// A plate no wider than its frame stays within the rectangle the frame took, so it never lies over a block
// the frame did not, a pool included; the title is cut off with an ellipsis instead.
export function getFramePlateSize(title: ?string, frameWidth: ?number = null): { width: number, height: number }
{
	const length = Type.isString(title) ? title.length : 0;
	const width = Math.max(FRAME_PLATE_MIN_WIDTH, FRAME_PLATE_FIXED_WIDTH + length * FRAME_PLATE_CHAR_WIDTH);
	const maxWidth = Type.isNumber(frameWidth) && frameWidth > 0
		? Math.max(FRAME_PLATE_MIN_WIDTH, frameWidth)
		: Infinity;

	return {
		width: Math.min(width, maxWidth),
		height: FRAME_PLATE_HEIGHT,
	};
}

function toPlacementRect(block: Block): { id: BlockId, x: number, y: number, width: number, height: number }
{
	return {
		id: block.id,
		x: block.position.x,
		y: block.position.y,
		width: block.dimensions.width,
		height: block.dimensions.height,
	};
}

function shifted(block: Block, delta: { x: number, y: number }): Block
{
	return { ...block, position: { x: block.position.x + delta.x, y: block.position.y + delta.y } };
}

/**
 * Collapsing a frame into a plate and expanding it back. Either is one replacement of the blocks and one
 * history step; the canvas reports the replacement to the editor, which schedules the autosave. The
 * collapse is an action of the feature, so the flag closes it; a saved collapsed frame can always be
 * expanded. The write lock closes both.
 */
export function useFrameCollapse(): UseFrameCollapse
{
	const blockDiagram = useBlockDiagram();
	const history = useHistory();
	const highlightedBlocks = useHighlightedBlocks();
	const diagramStore = useDiagramStore();
	const { isAvailable } = useFrameCollapseFeature();
	const { resolvePlacementDelta } = useBlockPlacement();
	const frameOwnership = useFrameOwnership();

	const getBlocks = (): Array<Block> => toValue(blockDiagram.blocks) ?? [];

	const findFrame = (blocks: Array<Block>, frameId: BlockId): ?Block => (
		blocks.find((block) => block.id === frameId && block.type === BLOCK_TYPES.FRAME) ?? null
	);

	function canToggle(frameId: BlockId): boolean
	{
		if (diagramStore.isWriteLocked || toValue(blockDiagram.isDisabledBlockDiagram))
		{
			return false;
		}

		const frame = findFrame(getBlocks(), frameId);
		if (!frame)
		{
			return false;
		}

		return readFrameState(frame.node).collapsed || toValue(isAvailable);
	}

	function collapse(blocks: Array<Block>, frame: Block): Array<Block>
	{
		// The ownership the canvas shows: a node carried in with its frame goes with that frame.
		const members = collectCollapseMembers(blocks, frame.id, toValue(frameOwnership));
		const plate = {
			...frame,
			dimensions: getFramePlateSize(frame.activity?.Properties?.Title, frame.dimensions.width),
			node: {
				...frame.node,
				frameCollapsed: true,
				frameExpandedSize: { width: frame.dimensions.width, height: frame.dimensions.height },
				frameCollapsedMembers: members,
			},
		};

		// A hidden block is not the user's to act on, so it leaves the selection with the collapse.
		const selected = toValue(highlightedBlocks.highlitedBlockIds) ?? [];
		members.filter((id) => selected.includes(id)).forEach((id) => highlightedBlocks.remove(id));

		return blocks.map((block) => (block.id === frame.id ? plate : block));
	}

	function expand(blocks: Array<Block>, frame: Block): Array<Block>
	{
		const state = readFrameState(frame.node);
		const memberIds = new Set(state.collapsedMembers.filter((id) => id !== frame.id));
		const members = blocks.filter((block) => memberIds.has(block.id));
		const expandedFrame = {
			...frame,
			dimensions: state.expandedSize ?? getFrameMinSize(frame.node?.frameTextAlign),
			node: {
				...frame.node,
				frameCollapsed: false,
				frameExpandedSize: null,
				frameCollapsedMembers: [],
			},
		};

		// The frame with its members passes the rule as one group, as a pasted fragment does: the members
		// were no obstacle while hidden, so another block may have been put down where they stand.
		const frameIds = new Set(
			[expandedFrame, ...members].filter((block) => block.type === BLOCK_TYPES.FRAME).map((block) => block.id),
		);
		const delta = resolvePlacementDelta(
			[expandedFrame, ...members].map((block) => toPlacementRect(block)),
			{
				backdropIds: frameIds,
				overlappingIds: toValue(isAvailable) ? frameIds : null,
				includesHidden: true,
			},
		);
		const isShifted = delta !== null && (delta.x !== 0 || delta.y !== 0);

		return blocks.map((block) => {
			if (block.id === frame.id)
			{
				return isShifted ? shifted(expandedFrame, delta) : expandedFrame;
			}

			return isShifted && memberIds.has(block.id) ? shifted(block, delta) : block;
		});
	}

	function toggleFrameCollapsed(frameId: BlockId): void
	{
		if (!canToggle(frameId))
		{
			return;
		}

		const blocks = getBlocks();
		const frame = findFrame(blocks, frameId);
		const nextBlocks = readFrameState(frame.node).collapsed
			? expand(blocks, frame)
			: collapse(blocks, frame);

		blockDiagram.replaceBlocks(nextBlocks);
		history.makeSnapshot();
	}

	return {
		toggleFrameCollapsed,
		canToggle,
	};
}
