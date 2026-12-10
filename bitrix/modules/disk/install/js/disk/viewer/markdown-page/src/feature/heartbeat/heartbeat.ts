import { type Scheduler } from '../../lib/scheduler/scheduler';
import { type PulseOutcome } from '../edit-session/edit-session';

export type HeartbeatOptions = {
	scheduler: Scheduler,
	intervalMs: number,
	getLastWriteAt: () => number | null,
	getIdleSeconds: () => number,
	send: (idleSeconds: number) => Promise<PulseOutcome>,
	// the session is lost to another editor or the file has changed (AC-033)
	onRefused: (message: string, code: string) => void,
	onExpired?: () => void,
};

// The answers which mean the session cannot be kept: the autosave stops with the message of the server.
const RefusingCodes: ReadonlySet<string> = new Set(['session_busy', 'content_changed']);

/**
 * Keeps the editing session alive: a pulse every interval for the whole edit mode, whatever the user
 * does; a write in the last interval is a pulse of its own, so that pulse is skipped. An expired session
 * is only marked: the next write takes it again (AC-058).
 */
export class Heartbeat
{
	#options: HeartbeatOptions;
	#timerId: number | null = null;
	#isRunning: boolean = false;
	#isSending: boolean = false;

	constructor(options: HeartbeatOptions)
	{
		this.#options = options;
	}

	start(): void
	{
		if (this.#isRunning)
		{
			return;
		}

		this.#isRunning = true;
		this.#schedule();
	}

	stop(): void
	{
		this.#isRunning = false;
		if (this.#timerId !== null)
		{
			this.#options.scheduler.clearTimeout(this.#timerId);
			this.#timerId = null;
		}
	}

	isRunning(): boolean
	{
		return this.#isRunning;
	}

	#schedule(): void
	{
		this.#timerId = this.#options.scheduler.setTimeout(() => {
			this.#timerId = null;
			this.#schedule();
			void this.#tick();
		}, this.#options.intervalMs);
	}

	async #tick(): Promise<void>
	{
		if (!this.#isRunning || this.#isSending || this.#wasWrittenRecently())
		{
			return;
		}

		this.#isSending = true;
		let outcome: PulseOutcome | null = null;
		try
		{
			outcome = await this.#options.send(this.#options.getIdleSeconds());
		}
		catch
		{
			// a failed pulse is retried by the next one
		}
		finally
		{
			this.#isSending = false;
		}

		if (!this.#isRunning || outcome === null)
		{
			return;
		}

		if (outcome.success)
		{
			if (outcome.isExpired)
			{
				this.#options.onExpired?.();
			}

			return;
		}

		if (RefusingCodes.has(outcome.code))
		{
			this.stop();
			this.#options.onRefused(outcome.message, outcome.code);
		}
	}

	#wasWrittenRecently(): boolean
	{
		const lastWriteAt = this.#options.getLastWriteAt();

		return lastWriteAt !== null && this.#options.scheduler.now() - lastWriteAt < this.#options.intervalMs;
	}
}
