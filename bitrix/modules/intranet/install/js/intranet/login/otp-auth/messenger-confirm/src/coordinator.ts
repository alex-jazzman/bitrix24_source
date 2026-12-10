import { Event, Type } from 'main.core';

import { PullClient } from 'pull.client';

import { type PullConfig } from './state';

const PULL_MODULE_ID = 'security';
const PULL_COMMAND = 'messengerConfirmationStatus';

// The periodic check outlives the expiration a little: the server may confirm or expire the request late.
const POLL_EXPIRY_GRACE_SECONDS = 30;

export const StatusCheckReason = Object.freeze({
	PullSignal: 'pullSignal',
	PullRestored: 'pullRestored',
	VisibilityChange: 'visibilityChange',
	ExpiryBoundary: 'expiryBoundary',
	Poll: 'poll',
});

export type StatusCheckReason = (typeof StatusCheckReason)[keyof typeof StatusCheckReason];

export type CoordinatorTarget = {
	requestId: string,
	expiresAt: number,
	pollAfter: number,
	pullConfig: PullConfig | null,
};

export type CoordinatorOptions = {
	onStatusCheck: (reason: StatusCheckReason) => void,
};

/**
 * Owns every trigger to read the request status: the channel signal, a restored connection, a return
 * to the tab, the expiration border and the periodic check at the pace of the server. It decides
 * nothing: a signal is never a proof of a confirmation, so it only asks its owner to read the status.
 * One channel client serves every attempt: it is restarted with the config of the next one.
 */
export class MessengerConfirmCoordinator
{
	#onStatusCheck: (reason: StatusCheckReason) => void;

	#isActive: boolean = false;
	#requestId: string = '';
	#pollAfter: number = 0;
	#pollDeadline: number = 0;
	#pollTimeoutId: ReturnType<typeof setTimeout> | null = null;
	#expiryTimeoutId: ReturnType<typeof setTimeout> | null = null;
	#client: PullClient | null = null;
	#isClientRunning: boolean = false;
	#pendingClientStart: object | null = null;
	#unsubscribers: Array<() => void> = [];
	#isConnectionLost: boolean = false;

	constructor(options: CoordinatorOptions)
	{
		this.#onStatusCheck = options.onStatusCheck;
	}

	start(target: CoordinatorTarget): void
	{
		this.stop();

		this.#isActive = true;
		this.#requestId = target.requestId;
		this.#pollAfter = target.pollAfter;
		this.#pollDeadline = (target.expiresAt + POLL_EXPIRY_GRACE_SECONDS) * 1000;

		Event.bind(document, 'visibilitychange', this.#handleVisibilityChange);
		this.#scheduleExpiryCheck(target.expiresAt);
		this.#schedulePoll();

		if (target.pullConfig !== null)
		{
			this.#startPull(target.pullConfig);
		}
	}

	updatePollAfter(pollAfter: number): void
	{
		if (!this.#isActive)
		{
			return;
		}

		this.#pollAfter = pollAfter;
		this.#schedulePoll();
	}

	stop(): void
	{
		this.#isActive = false;

		Event.unbind(document, 'visibilitychange', this.#handleVisibilityChange);
		clearTimeout(this.#pollTimeoutId ?? undefined);
		this.#pollTimeoutId = null;
		clearTimeout(this.#expiryTimeoutId ?? undefined);
		this.#expiryTimeoutId = null;

		this.#unsubscribers.forEach((unsubscribe: () => void) => unsubscribe());
		this.#unsubscribers = [];
		this.#isConnectionLost = false;

		this.#stopClient();
	}

	#startPull(pullConfig: PullConfig): void
	{
		try
		{
			this.#client ??= new PullClient();
			const client = this.#client;

			this.#unsubscribers = [
				client.subscribe({
					moduleId: PULL_MODULE_ID,
					command: PULL_COMMAND,
					callback: (params: Record<string, unknown>) => this.#handlePullSignal(params),
				}) as () => void,
				client.subscribe({
					type: PullClient.SubscriptionType.Status,
					callback: (params: Record<string, unknown>) => this.#handleConnectionStatus(params.status),
				}) as () => void,
			];

			this.#isClientRunning = true;
			const clientStart = {};
			this.#pendingClientStart = clientStart;

			Promise.resolve(client.start(pullConfig as Parameters<PullClient['start']>[0]))
				.catch(() => {})
				.finally(() => {
					if (this.#pendingClientStart === clientStart)
					{
						this.#pendingClientStart = null;
					}
				});
		}
		catch
		{
			// The periodic check, the tab and the expiration border keep reading the status without a channel.
		}
	}

	#stopClient(): void
	{
		const client = this.#client;

		if (client === null || !this.#isClientRunning)
		{
			return;
		}

		this.#isClientRunning = false;

		if (this.#pendingClientStart !== null)
		{
			// A client stopped before it has connected never settles that start and ignores the next config.
			this.#client = null;
			this.#pendingClientStart = null;
		}

		try
		{
			client.stop();
		}
		catch
		{
			// A failing stop must not block the outcome that follows it.
		}
	}

	#handlePullSignal(params: Record<string, unknown>): void
	{
		if (Type.isStringFilled(params?.requestId) && params.requestId !== this.#requestId)
		{
			return;
		}

		this.#requestStatusCheck(StatusCheckReason.PullSignal);
	}

	#handleConnectionStatus(status: unknown): void
	{
		if (status === PullClient.PullStatus.Offline)
		{
			this.#isConnectionLost = true;

			return;
		}

		if (status === PullClient.PullStatus.Online && this.#isConnectionLost)
		{
			this.#isConnectionLost = false;
			this.#requestStatusCheck(StatusCheckReason.PullRestored);
		}
	}

	#handleVisibilityChange = (): void => {
		if (document.visibilityState === 'visible')
		{
			this.#requestStatusCheck(StatusCheckReason.VisibilityChange);
		}
	};

	#scheduleExpiryCheck(expiresAt: number): void
	{
		const delay = Math.max(0, expiresAt * 1000 - Date.now());

		this.#expiryTimeoutId = setTimeout(() => {
			this.#expiryTimeoutId = null;
			this.#requestStatusCheck(StatusCheckReason.ExpiryBoundary);
		}, delay);
	}

	#schedulePoll(): void
	{
		clearTimeout(this.#pollTimeoutId ?? undefined);
		this.#pollTimeoutId = null;

		const delay = this.#pollAfter * 1000;

		if (Date.now() + delay > this.#pollDeadline)
		{
			return;
		}

		this.#pollTimeoutId = setTimeout(() => {
			this.#schedulePoll();
			this.#requestStatusCheck(StatusCheckReason.Poll);
		}, this.#pollAfter * 1000);
	}

	#requestStatusCheck(reason: StatusCheckReason): void
	{
		if (this.#isActive)
		{
			this.#onStatusCheck(reason);
		}
	}
}
