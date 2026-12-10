/**
 * Domain contract of the automatic layout: the snapshot the editor builds and the result it reports.
 *
 * The outcome codes and the numeric rules belong to `runGraphArrange` and are re-exported from
 * `bizprocdesigner.block-diagram` rather than declared again: a second copy would silently diverge from the core
 * that produces them. The editor's own codes are the two the core cannot know about: `model-changed`,
 * seen by the coordinator when the model moves away under a run, and `frame-content-overflow`, seen
 * by the frame scenario when the arranged content no longer fits its frame.
 */

import {
	ARRANGE_REJECTED_REASON,
	ARRANGE_STATUS,
	ARRANGE_UNCHANGED_REASON,
	type ArrangeEdge,
	type ArrangeRect,
	type ArrangeUnchangedReason,
} from 'bizprocdesigner.block-diagram';

import { type BlockId, type BlockPosition, type BlockType } from '../../../shared/types';

export {
	POSITION_EPSILON,
	MAX_SAFE_ARRANGE_VALUE,
	isSafeArrangeValue,
	normalizeCoordinate,
} from 'bizprocdesigner.block-diagram';

/** `ok` belongs to the snapshot builder; the rest are the outcomes of the arrangement itself. */
export const LAYOUT_STATUS = Object.freeze({ ok: 'ok', ...ARRANGE_STATUS });

export const LAYOUT_UNCHANGED_REASON = ARRANGE_UNCHANGED_REASON;

export const LAYOUT_REJECTED_REASON = Object.freeze({
	...ARRANGE_REJECTED_REASON,
	modelChanged: 'model-changed',
	/** The content of a frame, arranged, no longer fits the frame it was arranged in. */
	frameContentOverflow: 'frame-content-overflow',
});

export type LayoutUnchangedReason = ArrangeUnchangedReason;
export type LayoutRejectedReason = $Values<typeof LAYOUT_REJECTED_REASON>;

export type LayoutRect = ArrangeRect;

/** One entry of the canvas `blocksRectMap`. Untrusted: any field may be missing or not a number. */
export type MeasuredRect = {
	+x?: number,
	+y?: number,
	+width?: number,
	+height?: number,
};

/** The canvas `blocksRectMap` as it comes from the diagram composable. */
export type MeasuredBlocksGeometry = { +[blockId: string]: MeasuredRect | null | void };

/** An `ArrangeNode` with the domain fields the arrangement core never reads. */
export type LayoutBlock = {
	+id: BlockId,
	/** Position in the model order of `blocks`; the tiebreaker of every deterministic pass. */
	+index: number,
	+type: BlockType,
	/** Only the frame: the projection on the content of a frame reads it. */
	+isFrame: boolean,
	/** Owning frame; null for a container itself and for a block outside every frame. */
	+frameId: BlockId | null,
	/** A frame or a pool: the head of a rigid group. */
	+isContainer: boolean,
	/** Owning container, a frame or a pool; null for a container itself and for a free block. */
	+containerId: BlockId | null,
	/** Exact model position, never the stored `x`/`y` of a measurement. */
	+position: BlockPosition,
	/** Visual rectangle on the canvas: model position plus the resolved size. */
	+rect: LayoutRect,
};

/**
 * A container - a frame or a pool - with its members, or a single free block. Members keep their
 * relative positions, so a layout moves the whole group by one delta. A container makes the group rigid.
 */
export type PlacementGroup = {
	+index: number,
	+isRigid: boolean,
	/** Container first (when the group has one), then members in model order. */
	+nodeIds: $ReadOnlyArray<BlockId>,
	/** Union of the member rectangles. */
	+bounds: LayoutRect,
};

/** A validated connection reduced to its ends: neither the ports nor `connection.id` mean anything. */
export type LayoutEdge = ArrangeEdge;

export type LayoutSnapshot = {
	+blocks: $ReadOnlyArray<LayoutBlock>,
	+nodeById: $ReadOnlyMap<BlockId, LayoutBlock>,
	+groups: $ReadOnlyArray<PlacementGroup>,
	+groupByNodeId: $ReadOnlyMap<BlockId, PlacementGroup>,
	/** Every validated connection, auxiliary and non-flow ones included. */
	+edges: $ReadOnlyArray<LayoutEdge>,
	/** Active main-flow subset without loops: ranking reads these. */
	+primaryEdges: $ReadOnlyArray<LayoutEdge>,
	/** Active tool attachments, oriented from the owner (`aux` port) to the tool (`topAux` one). */
	+auxEdges: $ReadOnlyArray<LayoutEdge>,
};

export type LayoutAppliedResult = {
	+status: typeof LAYOUT_STATUS.applied,
	+positions: $ReadOnlyMap<BlockId, BlockPosition>,
};

export type LayoutUnchangedResult = {
	+status: typeof LAYOUT_STATUS.unchanged,
	+reason: LayoutUnchangedReason,
};

export type LayoutRejectedResult = {
	+status: typeof LAYOUT_STATUS.rejected,
	+reason: LayoutRejectedReason,
};

export type LayoutResult = LayoutAppliedResult | LayoutUnchangedResult | LayoutRejectedResult;

export type LayoutSnapshotResult =
	| { +status: typeof LAYOUT_STATUS.ok, +snapshot: LayoutSnapshot }
	| LayoutRejectedResult;

export function layoutUnchanged(reason: LayoutUnchangedReason): LayoutUnchangedResult
{
	return Object.freeze({ status: LAYOUT_STATUS.unchanged, reason });
}

export function layoutRejected(reason: LayoutRejectedReason): LayoutRejectedResult
{
	return Object.freeze({ status: LAYOUT_STATUS.rejected, reason });
}
