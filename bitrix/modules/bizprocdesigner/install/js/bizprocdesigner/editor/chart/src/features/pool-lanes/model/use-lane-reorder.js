/**
 * The gesture that carries a lane to another place in its pool by the caption.
 *
 * A press on the caption is a click, a double click or the start of a rename until the pointer has
 * travelled past the threshold, so nothing is decided and nothing is told before that. Past it the pool
 * is re-read from the model and the gesture either opens or closes: a pool of one lane has nowhere to
 * carry it, and a pool whose lanes cannot be read is refused with a notification. While the gesture
 * lasts only the slot under the pointer is published, for the pool to draw the line of the place; the
 * model is written once, on the release, by `moveLane`, so the history takes one step for the whole
 * gesture, and Escape, a lost focus or a release away from the pool leave no trace at all.
 *
 * This is no gesture of the engine: the drop target of an activity and the participants of a gesture
 * stay as they are, and the canvas does not pan under the pointer.
 */

import { isSelectionModifier, useBlockDiagram } from 'bizprocdesigner.block-diagram';
import { onBeforeUnmount, ref, type Ref, toValue } from 'ui.vue3';

import { type Block, type BlockId } from '../../../shared/types';
import { BLOCK_TYPES } from '../../../shared/constants';
import { LANE_REORDER_THRESHOLD } from '../constants';
import { laneMoveRefusal, reorderSlotAt, slotTargetIndex } from '../lib/pool-lane-move';
import { bindWindowGesture, claimEscapeWhenFree } from '../lib/window-gesture';
import { canEditPoolLanes } from './can-edit-pool-lanes';
import { notifyLaneMoveRefused } from './notify-lane-move-refused';
import { usePoolLanes } from './use-pool-lanes';

export type ReorderPreview = {
	blockId: BlockId,
	laneId: string,
	slot: number,
};

export type UseLaneReorder = {
	+reorderPreview: Ref<?ReorderPreview>,
	+startReorder: (event: MouseEvent, pool: Block, laneId: string) => void,
};

// One gesture at a time on the canvas: the caption starts it, the pool draws its line, neither owns it.
const reorderPreview: Ref<?ReorderPreview> = ref(null);
let active = null;

/** The end of the gesture, whatever path got here: the subscriptions and the key go too. */
function finishGesture(): void
{
	if (active === null)
	{
		return;
	}

	const { detach } = active;
	active = null;
	detach();
	reorderPreview.value = null;
}

/** The pool as the model holds it now, and the place of the carried lane in it. */
function placeOf(blocks: Array<Block>, gesture: Object): ?{ pool: Block, from: number }
{
	const pool = blocks.find((block) => block.id === gesture.poolId);
	if (pool?.type !== BLOCK_TYPES.POOL)
	{
		return null;
	}

	const from = (pool.node?.poolLanes ?? []).findIndex((lane) => lane.id === gesture.laneId);

	return from === -1 ? null : { pool, from };
}

/**
 * The slot is published only when it changes: the pool redraws its line on every write of it. The own
 * place of the lane is shown too - the line says the lane is carried and where it would stay; outside
 * the pool there is no slot and no line.
 */
function showSlot(gesture: Object, slot: ?number): void
{
	const shown = reorderPreview.value;
	if (slot === null || slot === undefined)
	{
		if (shown !== null)
		{
			reorderPreview.value = null;
		}

		return;
	}

	if (shown?.blockId !== gesture.poolId || shown.laneId !== gesture.laneId || shown.slot !== slot)
	{
		reorderPreview.value = { blockId: gesture.poolId, laneId: gesture.laneId, slot };
	}
}

export function useLaneReorder(): UseLaneReorder
{
	const { blocks, inputState, transformMouseEventToPoint } = useBlockDiagram();
	const { moveLane } = usePoolLanes();
	// The composable answers in every pool, so the gesture remembers the call that started it: a pool
	// unmounted elsewhere must not end somebody else's drag.
	const owner = {};
	const modelBlocks = (): Array<Block> => toValue(blocks) ?? [];

	/**
	 * The threshold is passed: the press was no click. The pool is read anew - the press saw it before
	 * any of the checks below could matter - and the refusal is told once, then the gesture is gone.
	 */
	function open(): boolean
	{
		const place = placeOf(modelBlocks(), active);
		if (!place || !canEditPoolLanes() || (place.pool.node?.poolLanes?.length ?? 0) < 2)
		{
			finishGesture();

			return false;
		}

		if (laneMoveRefusal(place.pool, modelBlocks()) !== null)
		{
			finishGesture();
			notifyLaneMoveRefused();

			return false;
		}

		active.isOpen = true;
		active.releaseEscape = claimEscapeWhenFree(inputState, finishGesture);

		return true;
	}

	function onMouseMove(event: MouseEvent): void
	{
		if (!active.isOpen)
		{
			const travelled = Math.hypot(event.clientX - active.startX, event.clientY - active.startY);
			if (travelled <= LANE_REORDER_THRESHOLD || !open())
			{
				return;
			}
		}

		const place = placeOf(modelBlocks(), active);
		showSlot(active, place ? reorderSlotAt(place.pool, transformMouseEventToPoint(event)) : null);
	}

	/**
	 * The release writes the move, the place counted anew against the pool as the model holds it: over
	 * the gesture the pool may have changed, and a place taken from the press would land elsewhere. A
	 * release on the own place of the lane or away from the pool writes nothing.
	 */
	function onMouseUp(event: MouseEvent): void
	{
		const gesture = active;
		finishGesture();

		const place = gesture?.isOpen ? placeOf(modelBlocks(), gesture) : null;
		if (!place)
		{
			return;
		}

		const to = slotTargetIndex(place.from, reorderSlotAt(place.pool, transformMouseEventToPoint(event)));
		if (to !== null && to !== undefined)
		{
			void moveLane(place.pool, place.from, to);
		}
	}

	function startReorder(event: MouseEvent, pool: Block, laneId: string): void
	{
		if (event.button !== 0 || isSelectionModifier(event) || !canEditPoolLanes())
		{
			return;
		}

		// A gesture whose release never arrived is still open when this press comes, and taking it down
		// here is the only way left: a refusal instead would lock the captions of every pool.
		finishGesture();

		// The press goes on bubbling: it selects the pool, and the pool itself refuses to move by it.
		const unbindHandlers = bindWindowGesture(onMouseMove, onMouseUp, finishGesture);
		const gesture = {
			owner,
			poolId: pool.id,
			laneId,
			startX: event.clientX,
			startY: event.clientY,
			isOpen: false,
			// Set once the threshold is passed; it drops the claim or the frame still waiting for the key.
			releaseEscape: null,
			detach: (): void => {
				unbindHandlers();
				gesture.releaseEscape?.();
			},
		};

		active = gesture;
	}

	// A gesture torn down with its own pool would leave the line drawn and the window subscribed; a
	// gesture held by another call is none of this one's business.
	onBeforeUnmount(() => {
		if (active?.owner === owner)
		{
			finishGesture();
		}
	});

	return { reorderPreview, startReorder };
}
