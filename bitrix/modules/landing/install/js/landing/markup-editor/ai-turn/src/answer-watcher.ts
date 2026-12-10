import { ajax, Type } from 'main.core';

export type AnswerStatus = 'pending' | 'completed' | 'failed' | 'stopped';

export type FinalAnswerStatus = Exclude<AnswerStatus, 'pending'>;

export type RunAction = (
	action: string,
	config: { data: { landingId: number, questionId: number } },
) => Promise<unknown>;

export type AnswerWatcherOptions = {
	landingId: number,
	action: string,
	runAction?: RunAction,
	isPullConnected?: () => boolean,
	intervals?: { pull: number, noPull: number },
};

type Watch = {
	questionId: number,
	onFinal: (status: FinalAnswerStatus) => void,
};

const DEFAULT_INTERVALS = { pull: 30000, noPull: 10000 };
const NUDGE_THROTTLE = 1000;
const ERROR_ACCESS_DENIED = 'access-denied';
const FINAL_STATUSES: Set<string> = new Set(['completed', 'failed', 'stopped']);

type PullClient = { isConnected?: () => boolean };

const isPullConnectedByDefault = (): boolean => {
	try
	{
		const pull = (globalThis as { BX?: { PULL?: PullClient } }).BX?.PULL;

		return Type.isFunction(pull?.isConnected) ? Boolean(pull.isConnected()) : false;
	}
	catch
	{
		return false;
	}
};

const readStatus = (response: unknown): string | null => {
	const status = (response as { data?: { status?: unknown } } | null)?.data?.status;

	return Type.isString(status) ? status : null;
};

const hasErrorCode = (reason: unknown, code: string): boolean => {
	const errors = (reason as { errors?: unknown } | null)?.errors;

	return Type.isArray(errors) && errors.some((error) => (error as { code?: unknown } | null)?.code === code);
};

/**
 * Waits for the final status of the agent answer to the question of the turn.
 *
 * The status is polled through the landing action: rarely while Pull is connected, since the messenger store
 * signals through nudge(), and more often without it. Only the latest question is awaited: a response to
 * a replaced question is dropped, and the final status is reported once.
 */
export class AnswerWatcher
{
	#landingId: number;
	#action: string;
	#runAction: RunAction;
	#isPullConnected: () => boolean;
	#intervals: { pull: number, noPull: number };

	#watch: Watch | null = null;
	#timer: ReturnType<typeof setTimeout> | null = null;
	#inFlight: boolean = false;
	#nudged: boolean = false;
	#lastPollAt: number = -Infinity;

	constructor(options: AnswerWatcherOptions)
	{
		this.#landingId = options.landingId;
		this.#action = options.action;
		this.#runAction = options.runAction ?? ((action, config) => ajax.runAction(action, config));
		this.#isPullConnected = options.isPullConnected ?? isPullConnectedByDefault;
		this.#intervals = options.intervals ?? DEFAULT_INTERVALS;
	}

	watch(questionId: number, onFinal: (status: FinalAnswerStatus) => void): void
	{
		this.stop();
		this.#watch = { questionId, onFinal };
		this.#schedule(this.#getInterval());
	}

	nudge(): void
	{
		if (this.#watch === null)
		{
			return;
		}

		if (this.#inFlight)
		{
			this.#nudged = true;

			return;
		}

		this.#schedule(this.#getThrottleDelay());
	}

	stop(): void
	{
		this.#clearTimer();
		this.#watch = null;
		this.#inFlight = false;
		this.#nudged = false;
	}

	#poll(): void
	{
		const watch = this.#watch;
		if (watch === null)
		{
			return;
		}

		this.#clearTimer();
		this.#inFlight = true;
		this.#nudged = false;
		this.#lastPollAt = Date.now();

		let request: Promise<unknown> | null = null;
		try
		{
			request = Promise.resolve(this.#runAction(this.#action, {
				data: { landingId: this.#landingId, questionId: watch.questionId },
			}));
		}
		catch (error)
		{
			request = Promise.reject(error);
		}

		request
			.then(
				(response) => readStatus(response),
				(reason) => (hasErrorCode(reason, ERROR_ACCESS_DENIED) ? 'failed' : null),
			)
			.then((status) => this.#handleResponse(watch, status))
			// A failure of the final callback leaves the watch already stopped, so this only keeps polling alive.
			.catch(() => this.#handleResponse(watch, null))
		;
	}

	#handleResponse(watch: Watch, status: string | null): void
	{
		if (this.#watch !== watch)
		{
			return;
		}

		this.#inFlight = false;
		if (status !== null && FINAL_STATUSES.has(status))
		{
			this.stop();
			watch.onFinal(status as FinalAnswerStatus);

			return;
		}

		this.#schedule(this.#nudged ? this.#getThrottleDelay() : this.#getInterval());
	}

	#schedule(delay: number): void
	{
		this.#clearTimer();
		if (delay <= 0)
		{
			this.#poll();

			return;
		}

		this.#timer = setTimeout(() => {
			this.#timer = null;
			this.#poll();
		}, delay);
	}

	#clearTimer(): void
	{
		if (this.#timer !== null)
		{
			clearTimeout(this.#timer);
			this.#timer = null;
		}
	}

	#getInterval(): number
	{
		return this.#isPullConnected() ? this.#intervals.pull : this.#intervals.noPull;
	}

	#getThrottleDelay(): number
	{
		return Math.max(0, this.#lastPollAt + NUDGE_THROTTLE - Date.now());
	}
}
