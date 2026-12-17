import { type EmbeddedCallKey, type EmbeddedChatHost } from 'call.lib.embedded-chat-host';

export const EMBEDDED_CHAT_WAIT_MS = 10000;

export type RoutedCall = {
	key: EmbeddedCallKey;
	dialogId: string;
	instance: unknown;
};

export type EmbeddedCallLifecycleHandlers = {
	onJoin: () => void;
	onEnd: () => void;
};

export type EmbeddedCallSource = {
	getDialogCall(dialogId: string): RoutedCall | null;
	onCallCreated(listener: (call: RoutedCall) => void): () => void;
	onCallStartFailed(listener: () => void): () => void;
	onCallLifecycle(call: RoutedCall, handlers: EmbeddedCallLifecycleHandlers): () => void;
};

export type EmbeddedChatRouterDeps = {
	getHost(): EmbeddedChatHost | null;
	calls: EmbeddedCallSource;
	isCallWindowFull(): boolean;
	isCallWindowFolded(): boolean;
	isJoined(uuid: string): boolean;
	setTimer(ms: number, callback: () => void): () => void;
};

type Wait = {
	readonly dialogId: string;
	readonly host: EmbeddedChatHost;
	getKey(): EmbeddedCallKey | null;
	// stops whatever was kept until the key
	setKey(key: EmbeddedCallKey): void;
	hasClock(): boolean;
	markClock(): void;
	addStop(stop: () => void): void;
	addStopUntilKey(stop: () => void): void;
	stop(): void;
};

function runStops(stops: Array<() => void>): void
{
	stops.forEach((stop) => stop());
}

function createWait(dialogId: string, host: EmbeddedChatHost): Wait
{
	let key: EmbeddedCallKey | null = null;
	let hasClock = false;
	let stops: Array<() => void> = [];
	let stopsUntilKey: Array<() => void> = [];

	return {
		dialogId,
		host,
		getKey: (): EmbeddedCallKey | null => key,
		setKey: (callKey: EmbeddedCallKey): void => {
			key = callKey;
			const current = stopsUntilKey;
			stopsUntilKey = [];
			runStops(current);
		},
		hasClock: (): boolean => hasClock,
		markClock: (): void => {
			hasClock = true;
		},
		addStop: (stop: () => void): void => {
			stops.push(stop);
		},
		addStopUntilKey: (stop: () => void): void => {
			stopsUntilKey.push(stop);
		},
		stop: (): void => {
			const current = [...stopsUntilKey, ...stops];
			stopsUntilKey = [];
			stops = [];
			runStops(current);
		},
	};
}

function sameKey(left: EmbeddedCallKey, right: EmbeddedCallKey): boolean
{
	if (left.uuid !== null && right.uuid !== null)
	{
		return left.uuid === right.uuid;
	}

	if (left.id !== null && right.id !== null)
	{
		return left.id === right.id;
	}

	return false;
}

/**
 * Keeps the chat of a call in the embedded chat of the page instead of the messenger slider.
 * A call taken here never opens the slider later: a wait that ends without a row ends silently.
 * While a slider covers the page, the column under it is out of sight: "Chat" of a full window and the switch
 * to the group call under a folded window are left to the slider. A start, a join and an answer come before
 * the window is full or folded and still go to the column.
 */
export class EmbeddedChatRouter
{
	#deps: EmbeddedChatRouterDeps;
	#wait: Wait | null = null;

	constructor(deps: EmbeddedChatRouterDeps)
	{
		this.#deps = deps;
	}

	/**
	 * Returns true when the call is taken and the messenger slider must stay closed.
	 */
	route(dialogId: string): boolean
	{
		const host = this.#deps.getHost();
		if (!host)
		{
			return false;
		}

		const isWindowFull = this.#deps.isCallWindowFull();
		const isWindowFolded = this.#deps.isCallWindowFolded();
		if ((isWindowFull || isWindowFolded) && !host.isEmbeddedChatVisible())
		{
			this.#endWaitOfDialogCall(dialogId);

			return false;
		}

		if (host.getEmbeddedDialogId() === dialogId)
		{
			return true;
		}

		if (isWindowFull)
		{
			return this.#showAtOnce(host, dialogId);
		}

		this.#startWait(host, dialogId);

		return true;
	}

	#showAtOnce(host: EmbeddedChatHost, dialogId: string): boolean
	{
		const call = this.#endWaitOfDialogCall(dialogId);

		return call !== null && host.showCall(call.key);
	}

	// "Chat" decides about the call of its dialog at once, so a later row must not move the column.
	#endWaitOfDialogCall(dialogId: string): RoutedCall | null
	{
		const call = this.#deps.calls.getDialogCall(dialogId);
		if (this.#isWaitOf(dialogId, call))
		{
			this.#endWait(this.#wait);
		}

		return call;
	}

	#isWaitOf(dialogId: string, call: RoutedCall | null): boolean
	{
		const wait = this.#wait;
		if (!wait)
		{
			return false;
		}

		const key = wait.getKey();
		if (key !== null && call !== null)
		{
			return sameKey(key, call.key);
		}

		return wait.dialogId === dialogId;
	}

	#startWait(host: EmbeddedChatHost, dialogId: string): void
	{
		this.#endWait(this.#wait);

		const wait = createWait(dialogId, host);
		this.#wait = wait;

		this.#keep(wait, this.#deps.calls.onCallStartFailed(() => this.#endWait(wait)));

		const call = this.#deps.calls.getDialogCall(dialogId);
		if (call)
		{
			this.#watch(wait, call);

			return;
		}

		this.#waitForKey(wait);
	}

	// Until callCreated the wait has the clock of route(), and the reader may move the choice: a watch of a key
	// of no call is refused then.
	#waitForKey(wait: Wait): void
	{
		this.#keepUntilKey(wait, this.#deps.setTimer(EMBEDDED_CHAT_WAIT_MS, () => this.#endWait(wait)));
		this.#keepUntilKey(wait, wait.host.watchCall({ uuid: null, id: null }, () => this.#endWait(wait)));
		this.#keepUntilKey(wait, this.#deps.calls.onCallCreated((created: RoutedCall) => {
			if (this.#wait === wait && wait.getKey() === null && created.dialogId === wait.dialogId)
			{
				this.#watch(wait, created);
			}
		}));
	}

	#watch(wait: Wait, call: RoutedCall): void
	{
		if (this.#deps.getHost() !== wait.host)
		{
			this.#endWait(wait);

			return;
		}

		wait.setKey(call.key);
		this.#keep(wait, this.#deps.calls.onCallLifecycle(call, {
			onJoin: () => this.#startClock(wait),
			onEnd: () => this.#endWait(wait),
		}));

		if (call.key.uuid !== null && this.#deps.isJoined(call.key.uuid))
		{
			this.#startClock(wait);
		}

		if (this.#wait !== wait)
		{
			return;
		}

		if (wait.host.showCall(call.key))
		{
			this.#endWait(wait);

			return;
		}

		this.#keep(wait, wait.host.watchCall(call.key, () => this.#endWait(wait)));
	}

	#startClock(wait: Wait): void
	{
		if (this.#wait !== wait || wait.hasClock())
		{
			return;
		}

		wait.markClock();
		this.#keep(wait, this.#deps.setTimer(EMBEDDED_CHAT_WAIT_MS, () => this.#endWait(wait)));
	}

	// A stop may come back after its wait has already ended: an outcome or an end can be reported
	// synchronously from inside the subscription that returns it.
	#keep(wait: Wait, stop: () => void): void
	{
		if (this.#wait === wait)
		{
			wait.addStop(stop);

			return;
		}

		stop();
	}

	#keepUntilKey(wait: Wait, stop: () => void): void
	{
		if (this.#wait === wait && wait.getKey() === null)
		{
			wait.addStopUntilKey(stop);

			return;
		}

		stop();
	}

	#endWait(wait: Wait | null): void
	{
		if (wait === null || this.#wait !== wait)
		{
			return;
		}

		this.#wait = null;
		wait.stop();
	}
}
