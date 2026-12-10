import { Type } from 'main.core';

import {
	NetworkErrorCode,
	type ReadinessModel,
	type ServiceResult,
} from '../../infrastructure/service/markdown-editor/types';
import { type Scheduler } from '../../lib/scheduler/scheduler';
import { type EditRefusal } from '../../model/page-state/types';

export const BusyRefusalCode = 'session_busy';

// The session is asked about a moment after it is due, so the server surely finds it out.
const AfterExpiryMs = 1000;

export type UnlockWaitOptions = {
	scheduler: Scheduler,
	// PULL-01 object of the page; null - the page hears no pull (a guest) and relies on the timer alone
	objectId: number | null,
	check: () => Promise<ServiceResult<ReadinessModel>>,
	// a lost connection is asked about again after this long
	retryMs: number,
	// the file is free, or the server told the reason anew; the wait is over either way
	onReadiness: (readiness: ReadinessModel) => void,
};

const waits: Set<UnlockWait> = new Set();

/**
 * The md session of the file was let go of (pull `disk`/`markdownEditorReleased`): every page waiting for the
 * object shows "Edit" again. Whether the file may really be taken is decided by `acquire` on the press.
 */
export function notifyEditReleased(objectId: number): void
{
	[...waits].forEach((wait: UnlockWait) => {
		wait.applyReleased(objectId);
	});
}

/**
 * A page refused the editing because somebody else holds the file waits for it to be free: the release
 * reaches it by pull, and a tab killed without its beacon is found out once its session is due to go out
 * by itself - by one read-only question at that moment, repeated only while the file stays busy.
 */
export class UnlockWait
{
	#options: UnlockWaitOptions;
	#timer: number | null = null;
	#isWaiting: boolean = false;
	#generation: number = 0;

	constructor(options: UnlockWaitOptions)
	{
		this.#options = options;
	}

	/** Any refusal but the busy file stops the wait: nothing of it changes by itself. */
	wait(refusal: EditRefusal | null): void
	{
		this.stop();
		if (refusal?.code !== BusyRefusalCode)
		{
			return;
		}

		this.#isWaiting = true;
		waits.add(this);

		const expiresIn = refusal.customData?.expiresIn;
		if (Type.isInteger(expiresIn) && expiresIn >= 0)
		{
			this.#schedule(expiresIn * 1000 + AfterExpiryMs);
		}
	}

	stop(): void
	{
		this.#isWaiting = false;
		this.#generation += 1;
		waits.delete(this);
		if (this.#timer !== null)
		{
			this.#options.scheduler.clearTimeout(this.#timer);
			this.#timer = null;
		}
	}

	isWaiting(): boolean
	{
		return this.#isWaiting;
	}

	applyReleased(objectId: number): void
	{
		if (!this.#isWaiting || this.#options.objectId === null || objectId !== this.#options.objectId)
		{
			return;
		}

		this.stop();
		this.#options.onReadiness({ canEdit: true, refusal: null });
	}

	#schedule(delayMs: number): void
	{
		this.#timer = this.#options.scheduler.setTimeout(() => {
			this.#timer = null;
			void this.#check();
		}, delayMs);
	}

	async #check(): Promise<void>
	{
		const generation = this.#generation;
		const result = await this.#options.check();
		if (generation !== this.#generation)
		{
			// stopped meanwhile: the page left, entered editing or heard of the release
			return;
		}

		if (result.success)
		{
			this.stop();
			this.#options.onReadiness(result.data);

			return;
		}

		if (result.error.code === NetworkErrorCode)
		{
			this.#schedule(this.#options.retryMs);

			return;
		}

		// the page itself may be gone for the viewer: the reason shown stays, nobody is asked any more
		this.stop();
	}
}
