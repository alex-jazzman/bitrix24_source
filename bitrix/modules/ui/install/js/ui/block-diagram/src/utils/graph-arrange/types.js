/**
 * Contract of the generic graph arrangement: its immutable snapshot and result shape.
 *
 * The epsilon, the coordinate normalization and the numeric bound live here rather than in the
 * arrangement passes: every pass has to agree on them, and two copies would silently diverge.
 */

import { Type } from 'main.core';

import { type Point } from '../../types';

export type ArrangeNodeId = string;

/** Positions closer than this are the same position for the arrangement. */
export const POSITION_EPSILON = 0.01;

/**
 * Upper bound for every input and derived coordinate, size and sum. A quarter of the safe integer
 * range leaves room for adding two rectangles and their gaps without losing precision.
 */
export const MAX_SAFE_ARRANGE_VALUE = Number.MAX_SAFE_INTEGER / 4;

export const ARRANGE_STATUS = Object.freeze({
	applied: 'applied',
	unchanged: 'unchanged',
	rejected: 'rejected',
});

export const ARRANGE_UNCHANGED_REASON = Object.freeze({
	degenerateInput: 'degenerate-input',
	alreadyArranged: 'already-arranged',
	singleRigidGroup: 'single-rigid-group',
});

export const ARRANGE_REJECTED_REASON = Object.freeze({
	invalidGraph: 'invalid-graph',
	unsafeGeometry: 'unsafe-geometry',
	rigidGroupOverlap: 'rigid-group-overlap',
	groupOverlap: 'group-overlap',
});

export type ArrangeUnchangedReason = $Values<typeof ARRANGE_UNCHANGED_REASON>;
export type ArrangeRejectedReason = $Values<typeof ARRANGE_REJECTED_REASON>;

export type ArrangeRect = {
	+x: number,
	+y: number,
	+width: number,
	+height: number,
};

export type ArrangeNode = {
	+id: ArrangeNodeId,
	/** Exact model position, never a measured one. */
	+position: Point,
};

/**
 * A set of nodes the arrangement moves as one - a frame with its content for a diagram editor - or
 * a single free node. Members keep their relative positions, so one group travels by one delta.
 */
export type ArrangeGroup = {
	/** Place of the group in `groups`; every pass addresses a group by it. */
	+index: number,
	/** A rigid group is never torn apart and never becomes a satellite of another one. */
	+isRigid: boolean,
	+nodeIds: $ReadOnlyArray<ArrangeNodeId>,
	/** Union of the member rectangles. */
	+bounds: ArrangeRect,
};

/** A connection reduced to its ends: neither ports nor its own identity mean anything here. */
export type ArrangeEdge = {
	+sourceNodeId: ArrangeNodeId,
	+targetNodeId: ArrangeNodeId,
};

export type ArrangeSnapshot = {
	+nodeById: $ReadOnlyMap<ArrangeNodeId, ArrangeNode>,
	+groups: $ReadOnlyArray<ArrangeGroup>,
	+groupByNodeId: $ReadOnlyMap<ArrangeNodeId, ArrangeGroup>,
	/** Main flow without loops: the ranking passes read these. */
	+primaryEdges: $ReadOnlyArray<ArrangeEdge>,
	/** Attachments of a satellite to its host, oriented from the host to the satellite. */
	+auxEdges: $ReadOnlyArray<ArrangeEdge>,
};

export type ArrangeAppliedResult = {
	+status: typeof ARRANGE_STATUS.applied,
	+positions: $ReadOnlyMap<ArrangeNodeId, Point>,
};

export type ArrangeUnchangedResult = {
	+status: typeof ARRANGE_STATUS.unchanged,
	+reason: ArrangeUnchangedReason,
};

export type ArrangeRejectedResult = {
	+status: typeof ARRANGE_STATUS.rejected,
	+reason: ArrangeRejectedReason,
};

export type ArrangeResult = ArrangeAppliedResult | ArrangeUnchangedResult | ArrangeRejectedResult;

export function arrangeApplied(positions: $ReadOnlyMap<ArrangeNodeId, Point>): ArrangeAppliedResult
{
	return Object.freeze({ status: ARRANGE_STATUS.applied, positions });
}

export function arrangeUnchanged(reason: ArrangeUnchangedReason): ArrangeUnchangedResult
{
	return Object.freeze({ status: ARRANGE_STATUS.unchanged, reason });
}

export function arrangeRejected(reason: ArrangeRejectedReason): ArrangeRejectedResult
{
	return Object.freeze({ status: ARRANGE_STATUS.rejected, reason });
}

/** Every number the arrangement stores has to pass this, input and derived alike. */
export function isSafeArrangeValue(value: mixed): boolean
{
	return Type.isNumber(value) && Number.isFinite(value) && Math.abs(value) <= MAX_SAFE_ARRANGE_VALUE;
}

/** Two hundredths of a canvas unit, with `-0` collapsed to `0` so results compare bitwise. */
export function normalizeCoordinate(value: number): number
{
	const normalized = Math.sign(value) * Math.round(Math.abs(value) * 100) / 100;

	return normalized === 0 ? 0 : normalized;
}
