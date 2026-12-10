/**
 * The gesture that changes the height of a lane by dragging its boundary.
 *
 * The boundary above the lane `boundaryIndex` belongs to the lane above it: dragging it moves that
 * one edge, so the lane above takes the whole delta and the lanes below keep their heights. The pool
 * grows by the same delta and its top edge never moves - a pool growing upwards would push its own
 * neighbours around. The activities standing in the lanes below the boundary move with them, one
 * hanging over the bottom edge included, so a shrink never takes an activity out of the pool.
 *
 * Nothing is written while the drag lasts: the frames publish the line of the future boundary and
 * leave the model alone, so the history takes one step for the whole gesture and Escape leaves no
 * trace at all. On the release the pool is re-read from the model the way a deletion and a rename
 * re-read it: over a gesture it can be deleted, undone or reloaded from the draft, and a write built
 * on the copy taken at the press would overwrite that.
 */

import { useBlockDiagram, useCanvas, useHistory } from 'bizprocdesigner.block-diagram';
import { onBeforeUnmount, ref, type Ref, toValue } from 'ui.vue3';

import { canvasViewOffsetY, diagramStore as useDiagramStore } from '../../../entities/blocks';
import { type Block, type BlockId } from '../../../shared/types';
import { createAutoPan } from '../lib/auto-pan';
import { insertLineY, lanesWithHeights } from '../lib/pool-geometry';
import { currentLane, moveOffsets, standingIdsFrom, withReconciledLanes } from '../lib/pool-lane-content';
import { laneBoundaryFloorY } from '../lib/pool-size-limits.ts';
import { bindWindowGesture, claimEscapeWhenFree } from '../lib/window-gesture';
import { canEditPoolLanes } from './can-edit-pool-lanes';
import { publishPoolLaneLayout } from './pool-lane-layout-publication.ts';

// Shift asks for snapping, as in every gesture of the canvas, and the hold is read from the input
// state rather than off the event: a frame of the panning carries no event of its own, so a key
// pressed over a motionless pointer would go unnoticed. The engine keeps `useSnapModifier` to itself
// and `KEY_TOKEN` names only Space and Escape, so the token is spelled out here; it is the one
// block-diagram/src/composables/snap-modifier.js reads.
const SNAP_MODIFIER_TOKEN = 'shift';

export type ResizedBoundary = {
	blockId: BlockId,
	boundaryIndex: number,
};

export type UseLaneResize = {
	+previewY: Ref<?number>,
	+resizedBoundary: Ref<?ResizedBoundary>,
	+startResize: (event: MouseEvent, pool: Block, boundaryIndex: number) => void,
};

type LaneResizeChanges = {
	pool: Block,
	updates: Array<Block>,
};

// One gesture at a time on the canvas, so the line and the boundary it belongs to live beside the
// feature: the handle starts the gesture, the pool draws the line, and neither owns it.
const previewY: Ref<?number> = ref(null);
const resizedBoundary: Ref<?ResizedBoundary> = ref(null);
let active = null;

/** The end of the gesture, whatever path got here: the subscriptions, the key and the frames go too. */
function finishGesture(): void
{
	if (active === null)
	{
		return;
	}

	const { detach } = active;
	active = null;
	detach();
	previewY.value = null;
	resizedBoundary.value = null;
}

/**
 * What a finished gesture leaves in the model, decided away from the gesture itself: the pool with
 * the lane above the boundary grown by the delta, and the blocks the boundary took down with it.
 * A line standing exactly on the boundary changes nothing and is answered with nothing - and that is
 * decided before the floor is applied, so a press that never moved stays a press that wrote nothing
 * even over a lane already standing under the floor.
 *
 * The floor itself is read off the pool and the blocks the write goes to: the one the gesture measured
 * at the press belongs to a boundary that may have moved since, and a line left under the current
 * floor would write a lane shorter than its content. The floor never lies below the boundary, so the
 * lanes below never go down on a release that meant to shrink.
 */
function laneResizeChanges(
	pool: Block,
	boundaryIndex: number,
	blocks: Array<Block>,
	line: number,
): ?LaneResizeChanges
{
	const lineY = insertLineY(pool, boundaryIndex);
	const floorY = laneBoundaryFloorY(pool, blocks, boundaryIndex);
	const delta = line === lineY ? 0 : Math.max(line, floorY) - lineY;
	if (delta === 0)
	{
		return null;
	}

	const lanes = lanesWithHeights(pool);
	lanes[boundaryIndex - 1].height += delta;

	// Decided against the pool as it stands, not the resized one built below: an activity the change
	// only now puts under the boundary was never in the lanes below it and has nowhere to move from.
	const shifted = standingIdsFrom(pool, boundaryIndex, blocks);
	const updates = blocks
		.filter((block) => shifted.has(block.id))
		.map((block) => ({ ...block, position: { ...block.position, y: block.position.y + delta } }))
	;
	const resizedPool = {
		...pool,
		dimensions: { ...pool.dimensions, height: pool.dimensions.height + delta },
		node: { ...pool.node, poolLanes: lanes },
	};

	return { pool: withReconciledLanes(resizedPool, blocks, updates), updates };
}

/**
 * Publishes the layout of a released gesture against the current model of the store and answers the
 * offsets of the blocks it moved, or null when nothing was written.
 */
function publishLaneResize(
	store: Object,
	diagram: Object,
	gesture: Object,
	line: number,
): ?Map<BlockId, { x: number, y: number }>
{
	const currentBlocks = store.blocks;
	const current = currentLane(currentBlocks, gesture.pool, gesture.boundaryIndex);
	// The pool may be gone, and the lane the boundary belongs to may have become the first one:
	// there is no boundary above that one, so there is nothing to write.
	if (!current || current.index === 0)
	{
		return null;
	}

	// The line is drawn on the canvas, while the write is decided against the model of the store.
	const modelLine = line - canvasViewOffsetY(store);
	const changes = laneResizeChanges(current.pool, current.index, currentBlocks, modelLine);
	if (!changes)
	{
		return null;
	}

	const offsets = moveOffsets(currentBlocks, changes.updates);

	if (!publishPoolLaneLayout(store, current.pool, currentBlocks, changes.pool, changes.updates, diagram))
	{
		return null;
	}

	return offsets;
}

export function useLaneResize(): UseLaneResize
{
	const diagram = useBlockDiagram();
	const {
		blocks,
		canvasRef,
		inputState,
		snapValue,
		transformMouseEventToPoint,
		translateBlocksGeometry,
	} = diagram;
	const { panBy } = useCanvas();
	const { makeSnapshot } = useHistory();
	const store = useDiagramStore();
	// The composable answers in every handle and in the pool itself, so the gesture remembers the call
	// that started it: a handle unmounted by a change of the lane count must not end somebody's drag.
	const owner = {};

	// Derived anew from the last screen position of the pointer every time it is asked: the canvas
	// slides under a motionless cursor while the panning runs, and the line has to follow the cursor.
	function moveLine(): void
	{
		const point = transformMouseEventToPoint(active.event);
		const y = snapValue(Math.round(point.y), inputState.isPressed(SNAP_MODIFIER_TOKEN));

		previewY.value = Math.max(y, active.minY);
	}

	/**
	 * Publish the complete layout before translating measured geometry or taking its history step.
	 */
	async function commit(): Promise<void>
	{
		const gesture = active;
		const line = previewY.value;

		finishGesture();

		if (!gesture || line === null || !canEditPoolLanes())
		{
			return;
		}

		const offsets = publishLaneResize(store, diagram, gesture, line);
		if (!offsets)
		{
			return;
		}
		translateBlocksGeometry(offsets);

		makeSnapshot();

		await store.saveDraftWithStatus();
	}

	function startResize(event: MouseEvent, pool: Block, boundaryIndex: number): void
	{
		if (event.button !== 0 || !canEditPoolLanes())
		{
			return;
		}

		// A gesture whose release never arrived is still open when this press comes, and taking it down
		// here is the only way left: a refusal instead would lock every handle of the schema.
		finishGesture();

		// The press belongs to the gesture alone: reaching the pool it would start a drag of the
		// whole block under a cursor that means to move one boundary.
		event.stopPropagation();

		const autoPan = createAutoPan(
			(dxScreen: number, dyScreen: number): void => {
				panBy(dxScreen, dyScreen);
				moveLine();
			},
			(): ?DOMRect => toValue(canvasRef)?.getBoundingClientRect() ?? null,
		);

		const onMouseMove = (moveEvent: MouseEvent): void => {
			active.event = moveEvent;
			moveLine();
			autoPan.update(moveEvent);
		};

		const onMouseUp = (): void => {
			void commit();
		};

		const unbindHandlers = bindWindowGesture(onMouseMove, onMouseUp, finishGesture);

		const gesture = {
			owner,
			pool,
			boundaryIndex,
			event,
			// The floor of the line while the gesture lasts, read off the model of the press - the write
			// derives its own against the pool it goes to. Upwards the lane is free to grow and the pool
			// follows.
			minY: laneBoundaryFloorY(pool, toValue(blocks) ?? [], boundaryIndex),
			// Set once the claim is asked for; it drops the claim or the frame still waiting for the key.
			releaseEscape: null,
			detach: (): void => {
				unbindHandlers();
				gesture.releaseEscape?.();
				autoPan.stop();
			},
		};

		active = gesture;

		resizedBoundary.value = { blockId: pool.id, boundaryIndex };
		// The line opens on the boundary itself, so a press that never moved writes nothing.
		previewY.value = insertLineY(pool, boundaryIndex);
		autoPan.start(event);
		gesture.releaseEscape = claimEscapeWhenFree(inputState, finishGesture);
	}

	// A gesture torn down with its own handle would leave the line drawn and the state of the feature
	// locked; a gesture held by another one is none of this call's business.
	onBeforeUnmount(() => {
		if (active?.owner === owner)
		{
			finishGesture();
		}
	});

	return { previewY, resizedBoundary, startResize };
}
