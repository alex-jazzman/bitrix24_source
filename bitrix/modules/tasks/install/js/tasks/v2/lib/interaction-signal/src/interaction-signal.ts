import { Extension } from 'main.core';
import { EventEmitter, type BaseEvent } from 'main.core.events';

import { EventName, Endpoint } from 'tasks.v2.const';
import { apiClient } from 'tasks.v2.lib.api-client';
import { idUtils, type TaskId } from 'tasks.v2.lib.id-utils';

const ExtensionName = 'tasks.v2.lib.interaction-signal';
const DefaultThresholdSeconds = 15;
// Same bounds the backend applies, re-checked here: a stale or broken value must
// not arm a timer that fires immediately.
const MinThresholdSeconds = 1;
const MaxThresholdSeconds = 3600;

// Read lazily: the setting comes from the server and may not be there yet when
// this module is evaluated.
function getEngagementThreshold(): number
{
	const configured = Number(Extension.getSettings(ExtensionName).get('engagementThreshold'));
	if (!Number.isFinite(configured))
	{
		return DefaultThresholdSeconds * 1000;
	}

	return Math.min(Math.max(configured, MinThresholdSeconds), MaxThresholdSeconds) * 1000;
}

function isRankingEnabled(): boolean
{
	return Extension.getSettings(ExtensionName).get('rankingEnabled', false) === true;
}

type TimerState = {
	timerId: number | null,
	remaining: number,
	startedAt: number,
};

/**
 * Reports an "open" signal once a task card has stayed open in the foreground for
 * the engagement threshold. Time spent while the tab is hidden or the window is
 * not focused does not count. The registry is keyed by task and shared across the
 * compact and full surfaces, so a compact -> full escalation still produces one
 * signal; card sessions end on `CardClosed` / `FullCardClosed`.
 */
class InteractionSignal
{
	#timers: Map<TaskId, TimerState> = new Map();
	#signaled: Set<TaskId> = new Set();

	constructor()
	{
		EventEmitter.subscribe(EventName.FullCardClosed, this.#handleClose);
		EventEmitter.subscribe(EventName.CardClosed, this.#handleClose);
		document.addEventListener('visibilitychange', this.#handleActivityChange);
		window.addEventListener('focus', this.#handleActivityChange);
		window.addEventListener('blur', this.#handleActivityChange);
	}

	start(taskId: TaskId): void
	{
		if (!isRankingEnabled())
		{
			return;
		}

		if (idUtils.isTemplate(taskId) || !idUtils.isReal(taskId))
		{
			return;
		}

		if (this.#signaled.has(taskId) || this.#timers.has(taskId))
		{
			return;
		}

		this.#timers.set(taskId, { timerId: null, remaining: getEngagementThreshold(), startedAt: 0 });

		if (this.#isActive())
		{
			this.#resume(taskId);
		}
	}

	stop(taskId: TaskId): void
	{
		const state = this.#timers.get(taskId);
		if (state && state.timerId !== null)
		{
			clearTimeout(state.timerId);
		}
		this.#timers.delete(taskId);

		this.#signaled.delete(taskId);
	}

	#isActive(): boolean
	{
		return document.visibilityState === 'visible' && document.hasFocus();
	}

	#resume(taskId: TaskId): void
	{
		const state = this.#timers.get(taskId);
		if (!state || state.timerId !== null)
		{
			return;
		}

		if (state.remaining <= 0)
		{
			this.#send(taskId);

			return;
		}

		state.startedAt = Date.now();
		state.timerId = setTimeout(() => this.#send(taskId), state.remaining);
	}

	#pause(taskId: TaskId): void
	{
		const state = this.#timers.get(taskId);
		if (!state || state.timerId === null)
		{
			return;
		}

		clearTimeout(state.timerId);
		state.timerId = null;
		state.remaining -= Date.now() - state.startedAt;
	}

	#send(taskId: TaskId): void
	{
		const state = this.#timers.get(taskId);
		if (!state)
		{
			return;
		}

		if (!this.#isActive())
		{
			// Never signal while the page is inactive - defer to the next activation.
			state.timerId = null;
			state.remaining = 0;

			return;
		}

		this.#timers.delete(taskId);
		this.#signaled.add(taskId);

		void apiClient.post(Endpoint.TaskInteractionOpen, { taskId }).catch(() => {});
	}

	#handleActivityChange = (): void => {
		const active = this.#isActive();
		for (const taskId of this.#timers.keys())
		{
			if (active)
			{
				this.#resume(taskId);
			}
			else
			{
				this.#pause(taskId);
			}
		}
	};

	#handleClose = (event: BaseEvent): void => {
		const taskId = event.getData()?.taskId;
		if (taskId !== undefined)
		{
			this.stop(taskId);
		}
	};
}

export const interactionSignal = new InteractionSignal();
