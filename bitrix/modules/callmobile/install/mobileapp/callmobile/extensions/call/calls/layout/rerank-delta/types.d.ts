declare module 'call/calls/layout/rerank-delta' {
	/**
	 * One of the four confirmed transition kinds tracked by the accumulator (ALG-05
	 * groups 1->4). Opposite pairs collapse: startedTalking<->stoppedTalking, videoOn<->videoOff.
	 */
	export type RerankTransitionKind = 'startedTalking' | 'stoppedTalking' | 'videoOn' | 'videoOff';

	/**
	 * Event accumulator (ALG-05): collects confirmed talking/camera transitions between
	 * flushes, collapses opposite pairs, drains a SIG-01 `Delta` snapshot atomically, and
	 * reconciles/resets entries for participants that are no longer `Connected`.
	 */
	export class RerankDelta {
		/** Records one confirmed transition; collapses the opposite pending transition of the same id. */
		record(kind: RerankTransitionKind, id: number): void;

		/** Returns a SIG-01 `Delta` snapshot and atomically clears the accumulator. */
		drain(): import('call/calls/layout/ranker').Delta;

		/** Drops a single id from every group (participant left `Connected`). */
		resetFor(id: number): void;

		/** Drops every id whose participant is no longer `Connected` (Q-1 reconcile). */
		reconcile(isConnected: (id: number) => boolean): void;

		/** Empties every group. */
		clear(): void;
	}
}
