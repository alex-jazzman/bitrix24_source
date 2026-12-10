import { Event } from 'main.core';
import { type CallAttempt } from './state';

const MIN_STATUS_CHECK_INTERVAL = 5000;
const STATUS_POLL_INTERVAL = 5000;

export const StatusCheckReason = Object.freeze({
	StatusPoll: 'statusPoll',
	VisibilityChange: 'visibilityChange',
	ExpiryBoundary: 'expiryBoundary',
});

export type StatusCheckReason = (typeof StatusCheckReason)[keyof typeof StatusCheckReason];

export type StatusCoordinatorOptions = {
	onStatusCheck: (reason: StatusCheckReason) => void,
	getCurrentTime?: () => number,
};

/** Polls the authoritative call status while the confirmation screen is active. */
export class StatusCoordinator
{
	#onStatusCheck: (reason: StatusCheckReason) => void;
	#getCurrentTime: () => number;
	#isStarted: boolean = false;
	#expiryTimeoutId: ReturnType<typeof setTimeout> | null = null;
	#statusPollTimeoutId: ReturnType<typeof setTimeout> | null = null;
	#lastVisibilityCheckAt: number | null = null;

	constructor(options: StatusCoordinatorOptions)
	{
		this.#onStatusCheck = options.onStatusCheck;
		this.#getCurrentTime = options.getCurrentTime ?? (() => Date.now());
	}

	isActive(): boolean
	{
		return this.#isStarted;
	}

	start(attempt: CallAttempt): boolean
	{
		if (this.isActive())
		{
			return false;
		}

		this.#isStarted = true;
		Event.bind(document, 'visibilitychange', this.#handleVisibilityChange);
		this.#scheduleStatusPoll();
		this.#scheduleExpiryCheck(attempt.expiresAt);

		return true;
	}

	stop(): void
	{
		this.#isStarted = false;
		Event.unbind(document, 'visibilitychange', this.#handleVisibilityChange);

		if (this.#expiryTimeoutId !== null)
		{
			clearTimeout(this.#expiryTimeoutId);
			this.#expiryTimeoutId = null;
		}

		if (this.#statusPollTimeoutId !== null)
		{
			clearTimeout(this.#statusPollTimeoutId);
			this.#statusPollTimeoutId = null;
		}

		this.#lastVisibilityCheckAt = null;
	}

	#handleVisibilityChange = (): void => {
		if (document.visibilityState !== 'visible')
		{
			return;
		}

		const now = this.#getCurrentTime();
		if (
			this.#lastVisibilityCheckAt !== null
			&& now - this.#lastVisibilityCheckAt < MIN_STATUS_CHECK_INTERVAL
		)
		{
			return;
		}

		this.#lastVisibilityCheckAt = now;
		this.#onStatusCheck(StatusCheckReason.VisibilityChange);
	};

	#scheduleExpiryCheck(expiresAtInSeconds: number): void
	{
		const delay = Math.max(0, expiresAtInSeconds * 1000 - this.#getCurrentTime());

		this.#expiryTimeoutId = setTimeout(() => {
			this.#expiryTimeoutId = null;
			this.#onStatusCheck(StatusCheckReason.ExpiryBoundary);
		}, delay);
	}

	#scheduleStatusPoll(): void
	{
		this.#statusPollTimeoutId = setTimeout(() => {
			this.#statusPollTimeoutId = null;
			if (!this.#isStarted)
			{
				return;
			}

			if (document.visibilityState === 'visible')
			{
				this.#onStatusCheck(StatusCheckReason.StatusPoll);
			}

			if (this.#isStarted)
			{
				this.#scheduleStatusPoll();
			}
		}, STATUS_POLL_INTERVAL);
	}
}
