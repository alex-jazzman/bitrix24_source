// Use-case: decide whether to show the "run is not moving" message. Stall detection itself
// happens on the server (`isStalled`, `isAgentAlive` in the API-02 response): this file only
// reads those two server-fed signals, it never measures time or holds a threshold of its own
// (BRIEF 21 — the browser cannot know whether an agent is queued on the portal at all).
import { ActiveRunStates, RunState } from '../../const/run-state';
import type { RunStateValue } from '../../const/run-state';

export type StallMessage = {
	show: boolean,
	messageKey: string | null,
};

const HIDDEN: StallMessage = Object.freeze({ show: false, messageKey: null });

export function getStallMessage(state: RunStateValue, isStalled: boolean, isAgentAlive: boolean): StallMessage
{
	if (!ActiveRunStates.includes(state))
	{
		return HIDDEN;
	}

	if (!isStalled && isAgentAlive)
	{
		return HIDDEN;
	}

	return {
		show: true,
		messageKey: state === RunState.Stopping
			? 'CRM_DUPLICATE_SEARCH_PROGRESS_STALLED_ALERT_STOPPING'
			: 'CRM_DUPLICATE_SEARCH_PROGRESS_STALLED_ALERT',
	};
}
