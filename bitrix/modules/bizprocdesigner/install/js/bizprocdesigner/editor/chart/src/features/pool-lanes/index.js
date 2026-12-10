/** Public entry of the pool lanes feature. */

export {
	CHROME_BOTTOM,
	CHROME_TOP,
	LANE_ACTIONS_WIDTH,
	LANE_CAPTION_BOTTOM,
	LANE_CAPTION_GLYPH_WIDTH,
	LANE_CAPTION_PENCIL_WIDTH,
	LANE_HIGHLIGHT_DURATION,
	LANE_INSET_X,
	LANE_ROW_INSET_X,
	LANE_MIN,
	LANE_REORDER_THRESHOLD,
	MAX_POOL_LANES,
	POOL_MIN_HEIGHT,
} from './constants';
export {
	insertLineY,
	laneCount,
	laneHeights,
	lanesWithHeights,
	minPoolHeight,
	newLaneHeight,
	poolHeightAfterInsert,
} from './lib/pool-geometry';
export { hasReadableLanes, poolComposition, poolMemberIds, standingPoolIds } from './lib/pool-composition.ts';
export { poolDeletePlan } from './lib/pool-delete-plan.ts';
export { laneDeleteTakesPool } from './lib/pool-lane-content';
export { laneMoveChanges, laneMoveRefusal } from './lib/pool-lane-move';
export { createLaneHeightsAfterPoolResize, laneHeightsAfterPoolResize, poolEdgeBounds } from './lib/pool-size-limits.ts';
export { fragmentLaneLists, laneTargetAt, reconcileLaneLists } from './lib/pool-lane-membership.ts';
export { canEditPoolLanes } from './model/can-edit-pool-lanes';
export { registerPoolLaneLayoutPublication } from './model/pool-lane-layout-publication.ts';
export { useLaneHighlight } from './model/use-lane-highlight';
export { useActivePoolLane } from './model/use-active-pool-lane';
export { resolveCanvasEscape } from './model/resolve-canvas-escape';
export { useLaneDropTarget, useLaneMembership } from './model/use-lane-membership.ts';
export { useLaneReorder } from './model/use-lane-reorder';
export { useLaneResize } from './model/use-lane-resize';
export { usePoolLanes } from './model/use-pool-lanes';
export { PoolLaneResizeHandle } from './ui/lane-resize-handle/lane-resize-handle';
