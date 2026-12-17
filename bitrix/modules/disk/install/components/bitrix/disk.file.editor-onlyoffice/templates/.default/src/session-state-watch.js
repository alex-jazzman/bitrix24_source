import { Type } from 'main.core';

const FIRST_READ_DELAY = 2000;
const RETRY_DELAY = 5000;
const CONFIRMATION_DELAY = 5000;
const READ_TIMEOUT = 10000;
const ATTEMPT_WINDOW = 60000;
const THROTTLE_INTERVAL = 30000;

export type SessionStateAnswer = {
	report: ?Object,
	contentStatus: number,
};

export type SessionStateTrigger = 'online' | 'editorDisconnected' | 'pullOnline' | 'visible';

/** Clock of the watch: the page leaves it to the timers of the window, a test replaces it. */
export type SessionStateTimers = {
	setTimeout: (handler: Function, delay: number) => any,
	clearTimeout: (timer: any) => void,
	now: () => number,
};

export type SessionStateWatchOptions = {
	read: () => Promise<?SessionStateAnswer>,
	onReport: (report: Object) => void,
	isActive: () => boolean,
	contentStatusAtOpen: ?number,
	timers: ?SessionStateTimers,
};

type Attempt = {
	// a return to the tab shows no sign of a breakdown, so it does not read again on its own
	retries: boolean,
	deadline: number,
};

type Flight = {
	attempt: Attempt,
	timer: any,
};

/**
 * Asks the portal what became of the session of this page when the page may have missed the message
 * of the channel. A report is given only for a status differing from the last one known and only after
 * a second read has repeated it: the lock it leads to cannot be taken back. Anything else - an error,
 * a timeout, a refusal, no record - means "unknown" and changes nothing.
 */
export default class SessionStateWatch
{
	#read: Function;
	#onReport: Function;
	#isActive: Function;
	#timers: SessionStateTimers = {
		setTimeout: (handler, delay) => window.setTimeout(handler, delay),
		clearTimeout: (timer) => window.clearTimeout(timer),
		now: () => Date.now(),
	};

	#knownStatus: ?number = null;
	// the status of an ended session one read has seen and the next read has to repeat
	#candidateStatus: ?number = null;
	#attempt: ?Attempt = null;
	#attemptStartedAt: ?number = null;
	#delayTimer: any = null;
	#flight: ?Flight = null;
	#isReadWaitingForFlight: boolean = false;
	#isStopped: boolean = false;

	constructor(options: SessionStateWatchOptions)
	{
		this.#read = options.read;
		this.#onReport = options.onReport;
		this.#isActive = options.isActive;
		this.#knownStatus = options.contentStatusAtOpen ?? null;

		if (options.timers)
		{
			this.#timers = options.timers;
		}
	}

	handleTrigger(kind: SessionStateTrigger): void
	{
		if (this.#isStopped || !this.#isActive())
		{
			return;
		}

		const isUrgent = kind === 'online' || kind === 'editorDisconnected';
		if (!isUrgent && (this.#attempt !== null || this.#isThrottled()))
		{
			return;
		}

		this.#startAttempt(kind !== 'visible');
	}

	noteStatus(status: number): void
	{
		if (!Type.isNumber(status))
		{
			return;
		}

		this.#knownStatus = status;
		this.#candidateStatus = null;
	}

	stop(): void
	{
		this.#isStopped = true;
		this.#finishAttempt();
		this.#dropFlight();
	}

	#isThrottled(): boolean
	{
		return this.#attemptStartedAt !== null
			&& this.#timers.now() - this.#attemptStartedAt < THROTTLE_INTERVAL
		;
	}

	#startAttempt(retries: boolean): void
	{
		this.#finishAttempt();

		const now = this.#timers.now();
		this.#attemptStartedAt = now;
		this.#attempt = { retries, deadline: now + ATTEMPT_WINDOW };

		this.#scheduleRead(this.#attempt, FIRST_READ_DELAY);
	}

	#finishAttempt(): void
	{
		this.#attempt = null;
		this.#candidateStatus = null;
		this.#isReadWaitingForFlight = false;

		if (this.#delayTimer !== null)
		{
			this.#timers.clearTimeout(this.#delayTimer);
			this.#delayTimer = null;
		}
	}

	#scheduleRead(attempt: Attempt, delay: number): void
	{
		if (this.#timers.now() + delay > attempt.deadline)
		{
			this.#finishAttempt();

			return;
		}

		this.#delayTimer = this.#timers.setTimeout(() => {
			this.#delayTimer = null;
			this.#startRead(attempt);
		}, delay);
	}

	#startRead(attempt: Attempt): void
	{
		if (!this.#isActive())
		{
			this.#finishAttempt();

			return;
		}

		// only a read of an abandoned attempt can still be on its way: it is either answered or timed out soon
		if (this.#flight !== null)
		{
			this.#isReadWaitingForFlight = true;

			return;
		}

		const flight: Flight = { attempt, timer: null };
		flight.timer = this.#timers.setTimeout(() => this.#land(flight, null), READ_TIMEOUT);
		this.#flight = flight;

		void this.#readInto(flight);
	}

	async #readInto(flight: Flight): Promise<void>
	{
		let answer = null;
		try
		{
			answer = await this.#read();
		}
		catch
		{
			// a read that failed tells nothing about the session
		}

		this.#land(flight, answer);
	}

	#land(flight: Flight, answer: ?SessionStateAnswer): void
	{
		// an answer after the timeout: the page has already taken that read for unknown
		if (flight !== this.#flight)
		{
			return;
		}

		this.#dropFlight();

		const attempt = this.#attempt;
		if (attempt === null)
		{
			return;
		}

		if (flight.attempt !== attempt)
		{
			if (this.#isReadWaitingForFlight)
			{
				this.#isReadWaitingForFlight = false;
				this.#startRead(attempt);
			}

			return;
		}

		if (this.#isActive())
		{
			this.#handleAnswer(attempt, answer);
		}
		else
		{
			this.#finishAttempt();
		}
	}

	#dropFlight(): void
	{
		if (this.#flight !== null)
		{
			this.#timers.clearTimeout(this.#flight.timer);
			this.#flight = null;
		}
	}

	#handleAnswer(attempt: Attempt, answer: ?SessionStateAnswer): void
	{
		if (!Type.isPlainObject(answer) || !Type.isNumber(answer.contentStatus))
		{
			this.#readAgainIfRetrying(attempt);

			return;
		}

		const { report, contentStatus } = answer;

		if (report && contentStatus !== this.#knownStatus)
		{
			if (this.#candidateStatus === contentStatus)
			{
				this.#knownStatus = contentStatus;
				this.#finishAttempt();
				this.#onReport(report);

				return;
			}

			// the status stays unknown until the second read: it would equal the known one otherwise
			this.#candidateStatus = contentStatus;
			this.#scheduleRead(attempt, CONFIRMATION_DELAY);

			return;
		}

		this.#candidateStatus = null;
		this.#knownStatus = contentStatus;
		this.#readAgainIfRetrying(attempt);
	}

	#readAgainIfRetrying(attempt: Attempt): void
	{
		if (attempt.retries)
		{
			this.#scheduleRead(attempt, RETRY_DELAY);
		}
		else
		{
			this.#finishAttempt();
		}
	}
}
