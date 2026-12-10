/**
 * Projects the layout snapshot onto the content of one frame.
 *
 * The frame is an annotation drawn over a region of the canvas, so its content is arranged on its
 * own: every inner block travels alone, and the frame itself stays where the author put it. The
 * whole scheme groups a frame with its content into one rigid group, which is exactly the opposite
 * of what this projection needs, so the groups are rebuilt rather than filtered.
 *
 * The module is pure: it reads a snapshot the builder has already validated and derives nothing the
 * arrangement core cannot read. Edges leaving the frame carry no order inside it and are dropped.
 */

import { type ArrangeEdge, type ArrangeSnapshot } from 'bizprocdesigner.block-diagram';

import { type BlockId } from '../../../shared/types';
import { type LayoutBlock, type LayoutRect, type LayoutSnapshot, type PlacementGroup } from '../model/types';

export const FRAME_CONTENT_STATUS = Object.freeze({ ok: 'ok', empty: 'empty' });

export type FrameContentProjection =
	| {
		+status: 'ok',
		+snapshot: ArrangeSnapshot,
		/** Union of the rectangles of the content as it stands before the arrangement. */
		+contentBounds: LayoutRect,
	}
	| { +status: 'empty' };

type ContentGroups = {
	+groups: PlacementGroup[],
	+groupByNodeId: Map<BlockId, PlacementGroup>,
	+nodeById: Map<BlockId, LayoutBlock>,
};

export function projectFrameContentSnapshot(snapshot: LayoutSnapshot, frameId: BlockId): FrameContentProjection
{
	const { groups, groupByNodeId, nodeById } = collectContentGroups(snapshot, frameId);

	if (groups.length === 0)
	{
		return Object.freeze({ status: FRAME_CONTENT_STATUS.empty });
	}

	const projected: ArrangeSnapshot = {
		nodeById,
		groups: Object.freeze(groups),
		groupByNodeId,
		primaryEdges: Object.freeze(keepInnerEdges(snapshot.primaryEdges, nodeById)),
		auxEdges: Object.freeze(keepInnerEdges(snapshot.auxEdges, nodeById)),
	};

	return Object.freeze({
		status: FRAME_CONTENT_STATUS.ok,
		snapshot: Object.freeze(projected),
		contentBounds: unionBounds(groups),
	});
}

/**
 * One group per member of the frame, in the model order of the members. A frame inside the frame
 * keeps its own content and travels as one rigid group, the way it does in the whole scheme;
 * everything else becomes a free group of one block.
 */
function collectContentGroups(snapshot: LayoutSnapshot, frameId: BlockId): ContentGroups
{
	const groups: PlacementGroup[] = [];
	const groupByNodeId: Map<BlockId, PlacementGroup> = new Map();
	const nodeById: Map<BlockId, LayoutBlock> = new Map();

	for (const block of snapshot.blocks)
	{
		if (block.frameId !== frameId || groupByNodeId.has(block.id))
		{
			continue;
		}

		const nested = block.isFrame ? snapshot.groupByNodeId.get(block.id) : null;
		const nodeIds = nested ? [...nested.nodeIds] : [block.id];
		const group: PlacementGroup = {
			index: groups.length,
			isRigid: nested !== null,
			nodeIds,
			bounds: nested ? nested.bounds : block.rect,
		};
		groups.push(group);

		for (const nodeId of nodeIds)
		{
			nodeById.set(nodeId, snapshot.nodeById.get(nodeId));
			groupByNodeId.set(nodeId, group);
		}
	}

	return { groups, groupByNodeId, nodeById };
}

function keepInnerEdges(edges: $ReadOnlyArray<ArrangeEdge>, nodeById: Map<BlockId, LayoutBlock>): ArrangeEdge[]
{
	return edges.filter((edge) => nodeById.has(edge.sourceNodeId) && nodeById.has(edge.targetNodeId));
}

function unionBounds(groups: $ReadOnlyArray<PlacementGroup>): LayoutRect
{
	let minX = Number.POSITIVE_INFINITY;
	let minY = Number.POSITIVE_INFINITY;
	let maxX = Number.NEGATIVE_INFINITY;
	let maxY = Number.NEGATIVE_INFINITY;

	for (const { bounds } of groups)
	{
		minX = Math.min(minX, bounds.x);
		minY = Math.min(minY, bounds.y);
		maxX = Math.max(maxX, bounds.x + bounds.width);
		maxY = Math.max(maxY, bounds.y + bounds.height);
	}

	return Object.freeze({ x: minX, y: minY, width: maxX - minX, height: maxY - minY });
}
