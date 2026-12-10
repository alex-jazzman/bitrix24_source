/**
 * Automatic layout of the content of one frame.
 *
 * The scheme-wide command moves a frame with its content as one rigid group; this one arranges the
 * blocks inside a single frame and leaves the frame itself, and everything outside it, alone. Both
 * read the same snapshot, so which block belongs to which frame is decided once, by the ownership rule
 * the canvas and the server share: the content is the nodes the frame owns, and the nodes of another
 * frame lying inside it stay where they are. A frame raised above the nodes owns nothing, so the
 * command is not available for it.
 *
 * The frame is drawn to a size the author chose, and the arrangement knows nothing about it, so the
 * result is measured against the frame before anything is written. An arrangement no larger than the
 * frame is moved inside it as a whole; a larger one is refused whole rather than left hanging over
 * the border of its own frame.
 *
 * The arrangement sees only the content of the frame, so a block outside it that reaches into the
 * frame with its edge is checked here: an overlap with it the arrangement created is refused too.
 */

import { nextTick, toValue } from 'ui.vue3';
import { runGraphArrange, useBlockDiagram, useHistory } from 'bizprocdesigner.block-diagram';

import { blocksToView, canvasViewOffsetY, diagramStore as useDiagramStore } from '../../../entities/blocks';
import { useFrameOwnership } from '../../../entities/blocks/composables/use-frame-ownership';
import { readFrameState } from '../../../entities/blocks/utils/frame-state';
import { type Block, type BlockId, type BlockPosition } from '../../../shared/types';
import { buildLayoutSnapshot, withHiddenBlocksFollowing } from '../lib/build-layout-snapshot';
import { FRAME_CONTENT_STATUS, projectFrameContentSnapshot } from '../lib/frame-content-snapshot';
import {
	LAYOUT_REJECTED_REASON,
	LAYOUT_STATUS,
	LAYOUT_UNCHANGED_REASON,
	POSITION_EPSILON,
	layoutRejected,
	layoutUnchanged,
	type LayoutAppliedResult, type LayoutBlock, type LayoutRect,
	type LayoutRejectedReason, type LayoutResult, type LayoutSnapshot,
} from './types';
import { type LayoutNoticeReason } from './use-diagram-layout';

export type UseFrameContentLayoutOptions = {
	/** Receives the reason code of a run the user has to learn about; the text is the caller's. */
	+notify?: (reason: LayoutNoticeReason) => void,
};

export type UseFrameContentLayout = {
	/** True while the frame holds at least one block the command has something to do with. */
	+hasContent: (frameId: BlockId) => boolean,
	+run: (frameId: BlockId) => Promise<LayoutResult>,
};

function isEditorDisabled(diagram: Object, store: Object): boolean
{
	return toValue(diagram.isDisabledBlockDiagram) || store.isTemplateNotFound || store.isWriteLocked;
}

function isRaisedFrame(frameId: BlockId, blocks: $ReadOnlyArray<Block>): boolean
{
	const frame = blocks.find((block) => block.id === frameId);

	return Boolean(frame) && readFrameState(frame.node).zOrder > 0;
}

function buildSnapshot(store: Object, diagram: Object, frameOwnership: Object)
{
	return buildLayoutSnapshot(
		store.blocks,
		store.connections,
		toValue(diagram.blocksRectMap),
		toValue(frameOwnership).ownerOf,
	);
}

export function useFrameContentLayout(options: UseFrameContentLayoutOptions = {}): UseFrameContentLayout
{
	const diagram = useBlockDiagram();
	const history = useHistory();
	const store = useDiagramStore();
	// The ownership the canvas shows: a node carried in with its frame is laid out with that frame.
	const frameOwnership = useFrameOwnership();
	const notify = options.notify ?? ((): void => undefined);

	function isAvailable(frameId: BlockId): boolean
	{
		return !isEditorDisabled(diagram, store)
			&& Array.isArray(store.blocks)
			&& Array.isArray(store.connections)
			&& !isRaisedFrame(frameId, store.blocks);
	}

	function hasContent(frameId: BlockId): boolean
	{
		if (!isAvailable(frameId))
		{
			return false;
		}

		const built = buildSnapshot(store, diagram, frameOwnership);

		return built.status === LAYOUT_STATUS.ok
			&& projectFrameContentSnapshot(built.snapshot, frameId).status === FRAME_CONTENT_STATUS.ok;
	}

	async function run(frameId: BlockId): Promise<LayoutResult>
	{
		// A disabled editor and a raised frame are unreachable through the menu, so this outcome stays
		// silent; every outcome of a real run is answered with a notice, `alreadyArranged` aside.
		if (!isAvailable(frameId))
		{
			return layoutUnchanged(LAYOUT_UNCHANGED_REASON.degenerateInput);
		}

		const blocks = store.blocks;
		const connections = store.connections;

		const snapshot = buildSnapshot(store, diagram, frameOwnership);
		if (snapshot.status === LAYOUT_STATUS.rejected)
		{
			notify(snapshot.reason);

			return snapshot;
		}

		const projection = projectFrameContentSnapshot(snapshot.snapshot, frameId);
		if (projection.status === FRAME_CONTENT_STATUS.empty)
		{
			notify(LAYOUT_UNCHANGED_REASON.degenerateInput);

			return layoutUnchanged(LAYOUT_UNCHANGED_REASON.degenerateInput);
		}

		const result = runGraphArrange(projection.snapshot);
		if (result.status === LAYOUT_STATUS.rejected)
		{
			notify(result.reason);

			return result;
		}

		if (result.status === LAYOUT_STATUS.unchanged)
		{
			if (result.reason !== LAYOUT_UNCHANGED_REASON.alreadyArranged)
			{
				notify(result.reason);
			}

			return result;
		}

		// The frame is in the snapshot whenever the projection found content of it, and the projection
		// is what brought the run this far.
		const frameRect = snapshot.snapshot.nodeById.get(frameId).rect;
		const nodes = projection.snapshot.nodeById;

		const placed = moveIntoFrame(frameRect, nodes, result.positions);
		if (!fitsIntoFrame(frameRect, nodes, placed))
		{
			notify(LAYOUT_REJECTED_REASON.frameContentOverflow);

			return layoutRejected(LAYOUT_REJECTED_REASON.frameContentOverflow);
		}

		const overlapReason = findCreatedOutsideOverlap(snapshot.snapshot, frameId, nodes, placed);
		if (overlapReason !== null)
		{
			notify(overlapReason);

			return layoutRejected(overlapReason);
		}

		// Moving the arrangement inside the frame may bring every block back to where it stood.
		if (placed.size === 0)
		{
			return layoutUnchanged(LAYOUT_UNCHANGED_REASON.alreadyArranged);
		}

		// The computation is synchronous, so the model can only have moved under a reentrant
		// command; the references are compared anyway, because a stale write is unrecoverable.
		if (isEditorDisabled(diagram, store) || store.blocks !== blocks || store.connections !== connections)
		{
			notify(LAYOUT_REJECTED_REASON.modelChanged);

			return layoutRejected(LAYOUT_REJECTED_REASON.modelChanged);
		}

		applyPositions(diagram, store, blocks, withHiddenBlocksFollowing(blocks, placed));
		await nextTick();
		await history.makeSnapshot();

		const applied: LayoutAppliedResult = Object.freeze({ status: LAYOUT_STATUS.applied, positions: placed });

		return applied;
	}

	return {
		hasContent,
		run,
	};
}

/**
 * Where every block of the content ends up once the arrangement, as a whole, is moved inside the
 * frame. The core anchors the result at the corner of the content as it stood, so content that grows
 * to the right or down may cross the border of a frame that would hold it with room to spare. The
 * move is one offset for all the blocks, so the arrangement itself is kept; along an axis where the
 * arrangement is larger than the frame nothing is moved, and the overflow check refuses it. Only the
 * blocks whose position differs from the model are returned, as the core does.
 */
function moveIntoFrame(
	frameRect: LayoutRect,
	nodes: $ReadOnlyMap<BlockId, LayoutBlock>,
	positions: $ReadOnlyMap<BlockId, BlockPosition>,
): Map<BlockId, BlockPosition>
{
	let minX = Number.POSITIVE_INFINITY;
	let minY = Number.POSITIVE_INFINITY;
	let maxX = Number.NEGATIVE_INFINITY;
	let maxY = Number.NEGATIVE_INFINITY;

	for (const [nodeId, node] of nodes)
	{
		const rect = shiftedRect(node, positions.get(nodeId) ?? node.position);

		minX = Math.min(minX, rect.x);
		minY = Math.min(minY, rect.y);
		maxX = Math.max(maxX, rect.x + rect.width);
		maxY = Math.max(maxY, rect.y + rect.height);
	}

	const dx = offsetIntoRange(minX, maxX, frameRect.x, frameRect.x + frameRect.width);
	const dy = offsetIntoRange(minY, maxY, frameRect.y, frameRect.y + frameRect.height);

	const placed: Map<BlockId, BlockPosition> = new Map();

	for (const [nodeId, node] of nodes)
	{
		const position = positions.get(nodeId) ?? node.position;
		const next = { x: position.x + dx, y: position.y + dy };

		const moved = Math.abs(next.x - node.position.x) > POSITION_EPSILON
			|| Math.abs(next.y - node.position.y) > POSITION_EPSILON;

		if (moved)
		{
			placed.set(nodeId, next);
		}
	}

	return placed;
}

/** The smallest offset that brings a span inside a range, or none when the span is the wider one. */
function offsetIntoRange(start: number, end: number, rangeStart: number, rangeEnd: number): number
{
	if (end - start > rangeEnd - rangeStart)
	{
		return 0;
	}

	if (start < rangeStart)
	{
		return rangeStart - start;
	}

	if (end > rangeEnd)
	{
		return rangeEnd - end;
	}

	return 0;
}

/**
 * The first overlap the arrangement created between a moved block of the content and a block the
 * projection left out: one whose center lies outside the frame but whose edge reaches into it. The
 * frame itself and the frames holding it contain the content by definition and are skipped; a pair
 * that already overlapped before the run is left alone, the way the core leaves it. The reason is
 * the core's own: a container - a frame or a pool - or a block of one makes the overlap a rigid group
 * overlap.
 */
function findCreatedOutsideOverlap(
	snapshot: LayoutSnapshot,
	frameId: BlockId,
	nodes: $ReadOnlyMap<BlockId, LayoutBlock>,
	placed: $ReadOnlyMap<BlockId, BlockPosition>,
): LayoutRejectedReason | null
{
	const frameRect = snapshot.nodeById.get(frameId).rect;
	const outside = snapshot.blocks.filter((block) => (
		block.id !== frameId
		&& !nodes.has(block.id)
		&& !(block.isFrame && contains(block.rect, frameRect))
	));

	for (const [nodeId, position] of placed)
	{
		const node = nodes.get(nodeId);
		const rect = shiftedRect(node, position);

		for (const other of outside)
		{
			if (overlaps(rect, other.rect) && !overlaps(node.rect, other.rect))
			{
				return other.isContainer || other.containerId !== null
					? LAYOUT_REJECTED_REASON.rigidGroupOverlap
					: LAYOUT_REJECTED_REASON.groupOverlap;
			}
		}
	}

	return null;
}

function shiftedRect(node: LayoutBlock, position: BlockPosition): LayoutRect
{
	return {
		x: node.rect.x + position.x - node.position.x,
		y: node.rect.y + position.y - node.position.y,
		width: node.rect.width,
		height: node.rect.height,
	};
}

/** Touching along a border is allowed; only an intersection wider than the epsilon counts. */
function overlaps(first: LayoutRect, second: LayoutRect): boolean
{
	const width = Math.min(first.x + first.width, second.x + second.width) - Math.max(first.x, second.x);
	const height = Math.min(first.y + first.height, second.y + second.height) - Math.max(first.y, second.y);

	return width > POSITION_EPSILON && height > POSITION_EPSILON;
}

function contains(outer: LayoutRect, inner: LayoutRect): boolean
{
	return inner.x >= outer.x
		&& inner.y >= outer.y
		&& inner.x + inner.width <= outer.x + outer.width
		&& inner.y + inner.height <= outer.y + outer.height;
}

/**
 * Every block of the content, where the arrangement puts it, against the box of its frame. A block
 * the arrangement left alone is measured too: the frame may have been resized under content that
 * already hung over its border, and half of such a content inside the frame is no better than none.
 */
function fitsIntoFrame(
	frameRect: LayoutRect,
	nodes: $ReadOnlyMap<BlockId, LayoutBlock>,
	positions: $ReadOnlyMap<BlockId, BlockPosition>,
): boolean
{
	for (const [nodeId, node] of nodes)
	{
		if (!contains(frameRect, shiftedRect(node, positions.get(nodeId) ?? node.position)))
		{
			return false;
		}
	}

	return true;
}

/**
 * One replacement of the whole list in its original order, with a new object only for the blocks
 * that moved. The measured geometry follows the same offsets by arithmetic: undo derives its own
 * offsets from the model, so geometry left behind here would drift by one move on every cycle.
 */
function applyPositions(
	diagram: Object,
	store: Object,
	blocks: $ReadOnlyArray<Block>,
	positions: $ReadOnlyMap<BlockId, BlockPosition>,
): void
{
	const offsets: Map<BlockId, BlockPosition> = new Map();

	const nextBlocks = blocks.map((block) => {
		const position = positions.get(block.id);

		if (!position)
		{
			return block;
		}

		offsets.set(block.id, { x: position.x - block.position.x, y: position.y - block.position.y });

		return { ...block, position: { x: position.x, y: position.y } };
	});

	diagram.replaceBlocks(blocksToView(nextBlocks, canvasViewOffsetY(store)));
	diagram.translateBlocksGeometry(offsets);
}
