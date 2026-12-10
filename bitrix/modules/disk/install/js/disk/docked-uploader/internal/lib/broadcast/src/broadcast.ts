export type BroadcastListener<T> = (message: T) => void;

const STORAGE_PREFIX = 'bx-disk-docked-broadcast:';

/**
 * The one channel of the widget: ownership of the transfer and the BizProc parameter sets
 * of the session travel on it together (P4.T2, P8.T3). A second channel would mean a second
 * delivery order and a second point of divergence for state of the very same session, so
 * there is exactly one - and every consumer tells its own messages apart by `type`.
 */
const SHARED_CHANNEL_NAME = 'disk-docked-uploader-ownership';

/** The shape every message on the shared channel has: who sent it and what it is. */
export type SharedMessage = { type: string; tabId: string };

/**
 * Same-origin cross-tab message bus. Prefers BroadcastChannel and falls back to a
 * localStorage write + `storage` event when it is unavailable, so ownership heartbeat
 * and graceful-release messages reach the neighbour tabs of the same browser within
 * seconds without touching the server (P4.T2). Neither backend delivers a message to
 * its own sender - matching the ALG-F3 assumption that a tab never hears itself.
 *
 * The channel is same-origin by construction (BroadcastChannel and localStorage are
 * both origin-scoped), so there is no origin to check; consumers still validate the
 * message shape before acting on it (security.md: never trust a received structure).
 */
export class Broadcast<T>
{
	#name: string;
	#channel: BroadcastChannel | null = null;
	#listeners: Set<BroadcastListener<T>> = new Set();
	#storageKey: string;
	#storageHandler: ((event: StorageEvent) => void) | null = null;

	constructor(name: string)
	{
		this.#name = name;
		this.#storageKey = `${STORAGE_PREFIX}${name}`;

		if (typeof BroadcastChannel !== 'undefined')
		{
			this.#channel = new BroadcastChannel(name);
			this.#channel.onmessage = (event: MessageEvent): void => {
				this.#dispatch(event.data as T);
			};

			return;
		}

		// Fallback: a `storage` event fires only in OTHER tabs of the origin, never in
		// the writer - the same "no echo to self" semantics as BroadcastChannel.
		this.#storageHandler = (event: StorageEvent): void => {
			if (event.key !== this.#storageKey || event.newValue === null)
			{
				return;
			}

			try
			{
				this.#dispatch((JSON.parse(event.newValue) as { message: T }).message);
			}
			catch
			{
				// A malformed payload from another tab is ignored, never thrown.
			}
		};
		window.addEventListener('storage', this.#storageHandler);
	}

	post(message: T): void
	{
		if (this.#channel !== null)
		{
			this.#channel.postMessage(message);

			return;
		}

		try
		{
			// A nonce keeps every write distinct so an identical repeat still fires the event.
			const payload = JSON.stringify({ message, nonce: `${Date.now()}-${Math.random()}` });
			window.localStorage.setItem(this.#storageKey, payload);
		}
		catch
		{
			// Storage may be full or blocked (private mode); a dropped broadcast degrades
			// to convergence on restore, never an exception.
		}
	}

	subscribe(listener: BroadcastListener<T>): void
	{
		this.#listeners.add(listener);
	}

	unsubscribe(listener: BroadcastListener<T>): void
	{
		this.#listeners.delete(listener);
	}

	getName(): string
	{
		return this.#name;
	}

	destroy(): void
	{
		this.#listeners.clear();
		if (this.#channel !== null)
		{
			this.#channel.close();
			this.#channel = null;
		}

		if (this.#storageHandler !== null)
		{
			window.removeEventListener('storage', this.#storageHandler);
			this.#storageHandler = null;
		}
	}

	#dispatch(message: T): void
	{
		this.#listeners.forEach((listener) => listener(message));
	}
}

let shared: Broadcast<SharedMessage> | null = null;

/**
 * The single shared channel instance of this tab. One instance and not one per consumer:
 * two BroadcastChannel objects of the same name in the SAME document do hear each other,
 * which would break the "a tab never hears itself" assumption both consumers are written
 * against (and which the localStorage fallback has by construction).
 *
 * The type parameter is the caller's own view of the traffic - it still receives every
 * message of the channel and must ignore the ones that are not its own (by `type`).
 */
export function getSharedBroadcast<T extends SharedMessage>(): Broadcast<T>
{
	if (shared === null)
	{
		shared = new Broadcast<SharedMessage>(SHARED_CHANNEL_NAME);
	}

	return shared as unknown as Broadcast<T>;
}
