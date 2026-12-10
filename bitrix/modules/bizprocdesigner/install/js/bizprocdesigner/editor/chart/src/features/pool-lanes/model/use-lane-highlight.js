/**
 * The mark of a lane an insert has just added.
 *
 * It is not template data and never reaches the model: written there it would travel to the server,
 * land in the history snapshot and light up again after a reload. One mark at a time is enough - an
 * insert is a single action, and the next one moves the mark to the lane it added.
 */

import { ref, type Ref } from 'ui.vue3';

import { LANE_HIGHLIGHT_DURATION } from '../constants';

export type HighlightedLane = {
	blockId: string,
	laneId: string,
};

export type UseLaneHighlight = {
	+highlightedLane: Ref<?HighlightedLane>,
	+highlightLane: (blockId: string, laneId: string) => void,
	+dropLaneHighlight: (blockId: string) => void,
};

const highlightedLane: Ref<?HighlightedLane> = ref(null);
let removalTimer = null;

function stopTimer(): void
{
	if (removalTimer !== null)
	{
		clearTimeout(removalTimer);
		removalTimer = null;
	}
}

export function useLaneHighlight(): UseLaneHighlight
{
	const highlightLane = (blockId: string, laneId: string): void => {
		stopTimer();
		highlightedLane.value = { blockId, laneId };

		removalTimer = setTimeout(() => {
			removalTimer = null;
			highlightedLane.value = null;
		}, LANE_HIGHLIGHT_DURATION);
	};

	// Called by the pool leaving the canvas, so a mark set on another pool is left alone.
	const dropLaneHighlight = (blockId: string): void => {
		if (highlightedLane.value?.blockId !== blockId)
		{
			return;
		}

		stopTimer();
		highlightedLane.value = null;
	};

	return { highlightedLane, highlightLane, dropLaneHighlight };
}
