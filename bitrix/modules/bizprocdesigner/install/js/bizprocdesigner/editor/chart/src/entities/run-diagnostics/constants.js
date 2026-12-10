import { Outline } from 'ui.icon-set.api.vue';

import { type NodeState } from './types';

export type RunDiagnosticsStateMarker = {
	icon: string,
	phrase: string,
	modifier: string,
};

/**
 * Markers of the states of a production run on the canvas. Completed, error, running and skipped look like the
 * markers of the test run; waiting has a look of its own. A block without data has no marker.
 */
export const RUN_DIAGNOSTICS_STATE_MARKERS: { [NodeState]: RunDiagnosticsStateMarker } = Object.freeze({
	completed: {
		icon: Outline.CIRCLE_CHECK,
		phrase: 'BIZPROCDESIGNER_EDITOR_RUN_DIAGNOSTICS_NODE_STATE_COMPLETED_ARIA',
		modifier: '--passed',
	},
	running: {
		icon: Outline.HOURGLASS,
		phrase: 'BIZPROCDESIGNER_EDITOR_RUN_DIAGNOSTICS_NODE_STATE_RUNNING_ARIA',
		modifier: '--running',
	},
	waiting: {
		icon: Outline.CLOCK,
		phrase: 'BIZPROCDESIGNER_EDITOR_RUN_DIAGNOSTICS_NODE_STATE_WAITING_ARIA',
		modifier: '--waiting',
	},
	skipped: {
		icon: Outline.CIRCLE_MINUS,
		phrase: 'BIZPROCDESIGNER_EDITOR_RUN_DIAGNOSTICS_NODE_STATE_SKIPPED_ARIA',
		modifier: '--skipped',
	},
	error: {
		icon: Outline.ALERT,
		phrase: 'BIZPROCDESIGNER_EDITOR_RUN_DIAGNOSTICS_NODE_STATE_ERROR_ARIA',
		modifier: '--error',
	},
});

export const RUN_DIAGNOSTICS_STOP_POINT_MARKER: RunDiagnosticsStateMarker = Object.freeze({
	icon: Outline.FLAG,
	phrase: 'BIZPROCDESIGNER_EDITOR_RUN_DIAGNOSTICS_NODE_STATE_STOP_POINT_ARIA',
	modifier: '--stop-point',
});
