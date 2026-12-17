import { type Scheduler } from '../../lib/scheduler/scheduler';

export type SavedRevision = {
	id: number,
	contentUrl: string,
	downloadUrl: string,
};

/** The result of one write of the text: the revision it made, or the refusal of the server as it is. */
export type WriteOutcome = {
	success: true,
	revision: SavedRevision,
} | {
	success: false,
	code: string,
	// the ru-text of the server; empty for a failure of the network
	message: string,
};

export type SaveState = 'autosave' | 'saving' | 'saved' | 'failed';

/** The status the header shows (`SaveStatus` of `disk.document-header`). */
export type SaveStatus = {
	state: SaveState,
	// filled only when state === 'failed'
	errorMessage?: string,
	// the code of the failed write, for the page to choose its own text for the network
	errorCode?: string,
};

export type FlushResult = 'saved' | 'clean' | 'failed';

export type AutosaveOptions = {
	getText: () => string,
	write: (text: string) => Promise<WriteOutcome>,
	scheduler: Scheduler,
	delayMs?: number,
	maxWaitMs?: number,
	onStatus: (status: SaveStatus) => void,
};

const DefaultDelayMs = 5000;
// below the liveness of the session (60 s): a continuous input keeps the session by its writes
const DefaultMaxWaitMs = 30000;

/**
 * Writes the text of the editor some time after the last change of it (AC-019, 049). The text is dirty
 * only while it differs from the last written one (AC-050); one write at a time, the changes made during
 * it go to the next one (AC-053). A continuous input is written anyway once the first unsaved change of it
 * has waited the longest time. A failed write stops the autosave until the user asks to save (AC-026).
 */
export class Autosave
{
	#getText: () => string;
	#write: (text: string) => Promise<WriteOutcome>;
	#scheduler: Scheduler;
	#delayMs: number;
	#maxWaitMs: number;
	#onStatus: (status: SaveStatus) => void;

	#lastSavedText: string = '';
	#hasSaved: boolean = false;
	#isStarted: boolean = false;
	#isStopped: boolean = false;
	#isDisposed: boolean = false;
	#timerId: number | null = null;
	#maxWaitTimerId: number | null = null;
	#inFlight: Promise<boolean> | null = null;
	#isWriteDue: boolean = false;
	#status: SaveStatus = { state: 'autosave' };

	constructor(options: AutosaveOptions)
	{
		this.#getText = options.getText;
		this.#write = options.write;
		this.#scheduler = options.scheduler;
		this.#delayMs = options.delayMs ?? DefaultDelayMs;
		this.#maxWaitMs = options.maxWaitMs ?? DefaultMaxWaitMs;
		this.#onStatus = options.onStatus;
	}

	start(savedText: string): void
	{
		this.#cancelTimers();
		this.#lastSavedText = savedText;
		this.#hasSaved = false;
		this.#isStarted = true;
		this.#isStopped = false;
		this.#isDisposed = false;
		this.#isWriteDue = false;
		this.#setStatus({ state: 'autosave' });
	}

	/**
	 * The text may have changed: the write waits for the quiet time after the last change, but no longer
	 * than the longest wait after the first change not written yet.
	 */
	notifyChange(): void
	{
		if (!this.#isActive() || this.#isStopped)
		{
			return;
		}

		this.#cancelTimer();
		this.#timerId = this.#scheduler.setTimeout(() => {
			this.#timerId = null;
			this.#onTimer();
		}, this.#delayMs);

		this.#maxWaitTimerId ??= this.#scheduler.setTimeout(() => {
			this.#maxWaitTimerId = null;
			this.#cancelTimer();
			this.#onTimer();
		}, this.#maxWaitMs);

		if (this.#inFlight === null && this.#status.state !== 'autosave')
		{
			this.#setStatus({ state: 'autosave' });
		}
	}

	/** Writes the text right away (Mod-s, the retry, the view): waits for the write in flight first. */
	async flush(): Promise<FlushResult>
	{
		if (!this.#isActive())
		{
			return 'clean';
		}

		this.#cancelTimers();
		while (this.#inFlight !== null)
		{
			// eslint-disable-next-line no-await-in-loop
			const isWritten = await this.#inFlight;
			if (!isWritten)
			{
				return 'failed';
			}
		}

		if (!this.#isActive())
		{
			return 'clean';
		}

		if (this.#getText() === this.#lastSavedText)
		{
			this.#isStopped = false;
			// the text came back to the written one: the failure told before is no longer true
			if (this.#status.state === 'failed')
			{
				this.#setStatus({ state: 'saved' });
			}

			return 'clean';
		}

		return await this.#runWrite() ? 'saved' : 'failed';
	}

	/** The session is lost (AC-033): no more writes by itself, the reason of the server is shown. */
	stop(message: string, code: string = ''): void
	{
		if (!this.#isActive())
		{
			return;
		}

		this.#isStopped = true;
		this.#isWriteDue = false;
		this.#cancelTimers();
		this.#setStatus({ state: 'failed', errorMessage: message, errorCode: code });
	}

	hasUnsavedChanges(): boolean
	{
		if (!this.#isActive())
		{
			return false;
		}

		return this.#inFlight !== null || this.#getText() !== this.#lastSavedText;
	}

	isStopped(): boolean
	{
		return this.#isStopped;
	}

	getStatus(): SaveStatus
	{
		return this.#status;
	}

	dispose(): void
	{
		this.#cancelTimers();
		this.#isDisposed = true;
		this.#isWriteDue = false;
	}

	#onTimer(): void
	{
		if (this.#inFlight !== null)
		{
			this.#isWriteDue = true;

			return;
		}

		void this.#writeIfDirty();
	}

	async #writeIfDirty(): Promise<void>
	{
		if (!this.#isActive() || this.#isStopped)
		{
			return;
		}

		if (this.#getText() === this.#lastSavedText)
		{
			this.#cancelMaxWaitTimer();
			this.#setStatus({ state: this.#hasSaved ? 'saved' : 'autosave' });

			return;
		}

		await this.#runWrite();
	}

	#runWrite(): Promise<boolean>
	{
		const text = this.#getText();
		this.#isWriteDue = false;
		// the changes made from now on count their longest wait anew
		this.#cancelMaxWaitTimer();
		this.#setStatus({ state: 'saving' });

		const inFlight = this.#performWrite(text);
		this.#inFlight = inFlight;
		void inFlight.then(() => {
			if (this.#inFlight === inFlight)
			{
				this.#inFlight = null;
			}

			this.#afterWrite();
		});

		return inFlight;
	}

	async #performWrite(text: string): Promise<boolean>
	{
		let outcome: WriteOutcome = { success: false, code: 'network', message: '' };
		try
		{
			outcome = await this.#write(text);
		}
		catch
		{
			// the writer never rejects by contract; a broken one is a failed write
		}

		if (!this.#isActive())
		{
			return outcome.success;
		}

		if (outcome.success)
		{
			this.#lastSavedText = text;
			this.#hasSaved = true;
			this.#isStopped = false;
			// a change made during the write waits for its own quiet time
			this.#setStatus({ state: this.#timerId === null ? 'saved' : 'autosave' });

			return true;
		}

		this.stop(outcome.message, outcome.code);

		return false;
	}

	#afterWrite(): void
	{
		if (!this.#isActive() || this.#isStopped || this.#inFlight !== null)
		{
			return;
		}

		if (this.#isWriteDue)
		{
			void this.#writeIfDirty();
		}
	}

	#isActive(): boolean
	{
		return this.#isStarted && !this.#isDisposed;
	}

	#cancelTimer(): void
	{
		if (this.#timerId !== null)
		{
			this.#scheduler.clearTimeout(this.#timerId);
			this.#timerId = null;
		}
	}

	#cancelMaxWaitTimer(): void
	{
		if (this.#maxWaitTimerId !== null)
		{
			this.#scheduler.clearTimeout(this.#maxWaitTimerId);
			this.#maxWaitTimerId = null;
		}
	}

	#cancelTimers(): void
	{
		this.#cancelTimer();
		this.#cancelMaxWaitTimer();
	}

	#setStatus(status: SaveStatus): void
	{
		this.#status = status;
		this.#onStatus(status);
	}
}
