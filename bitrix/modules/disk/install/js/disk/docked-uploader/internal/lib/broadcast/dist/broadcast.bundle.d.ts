/* eslint-disable */
type BroadcastListener<T> = (message: T) => void;

/** The shape every message on the shared channel has: who sent it and what it is. */
type SharedMessage = {
	type: string;
	tabId: string;
};

declare namespace BX.Disk.DockedUploaderInternal.Lib {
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
	class Broadcast<T> {
		constructor(name: string);
		post(message: T): void;
		subscribe(listener: BroadcastListener<T>): void;
		unsubscribe(listener: BroadcastListener<T>): void;
		getName(): string;
		destroy(): void;
	}

	/**
	 * The single shared channel instance of this tab. One instance and not one per consumer:
	 * two BroadcastChannel objects of the same name in the SAME document do hear each other,
	 * which would break the "a tab never hears itself" assumption both consumers are written
	 * against (and which the localStorage fallback has by construction).
	 *
	 * The type parameter is the caller's own view of the traffic - it still receives every
	 * message of the channel and must ignore the ones that are not its own (by `type`).
	 */
	function getSharedBroadcast<T extends SharedMessage>(): Broadcast<T>;
}
