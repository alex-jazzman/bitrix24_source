declare module 'call/calls/layout/ranker' {
	export as namespace CallCallsLayoutRanker;

	/**
	 * Ranking regime. The grid algorithm (groups 1-4) is implemented by `rank`;
	 * `pin`/`screenshare` lente order is a separate pure function (ALG-07).
	 */
	export type RankMode = 'grid' | 'pin' | 'screenshare';

	/**
	 * Flat, displayed projection of a `UserModel` (self at index 0). Carries only
	 * the fields the ranker reads; no `state` field — the input list is already the
	 * displayed set (state in {Connected, Connecting}), so "still connected" is
	 * encoded by presence in `work`.
	 */
	export type Participant = {
		/** user id */
		id: number;
		/** durable position at flush entry (informational; the flush reads live positions from `work`) */
		index: number;
		/** join order (secondary/tiebreak criterion) */
		order: number;
		/** camera on */
		cameraState: boolean;
		/** confirmed talking flag (post-transition) */
		talking: boolean;
		/** local participant (always index 0) */
		localUser: boolean;
		/** monotonic tick of the cameraState false->true transition; null until observed */
		videoOnAt: number | null;
		/** monotonic tick of the talking false->true transition; null while not talking */
		talkingStart: number | null;
	};

	/** Accumulated transitions of the batch, one id list per group (1->4). */
	export type Delta = {
		startedTalking: number[];
		stoppedTalking: number[];
		videoOn: number[];
		videoOff: number[];
	};

	/** Exchange of positions `a` and `b` in the displayed `work` array (self@0 never moves). */
	export type Swap = [number, number];

	/** Eviction pair (D5): `talkerId` displaced `evictedId` off the first page. */
	export type RestorePair = {
		talkerId: number;
		evictedId: number;
	};

	/** Relevant state slice; for `grid` both are nullish. */
	export type RankerState = {
		pinnedUserId: number;
		activeScreenId: number | null;
	};

	export type RankerInput = {
		/** displayed participants in durable order, `users[0]` = self */
		users: Participant[];
		/** accumulated transitions of the batch */
		delta: Delta;
		mode: RankMode;
		state: RankerState;
		/** input restore list */
		restoreList: RestorePair[];
	};

	export type RankerOutput = {
		/** permutations in application order */
		permutations: Swap[];
		/** updated restore list */
		restoreList: RestorePair[];
	};

	/**
	 * Pure, deterministic ranker: applies groups 1-4 (MAP-01) over the durable order.
	 */
	export function rank(input: RankerInput): RankerOutput;

	/**
	 * V1 resting-order specification (ALG-02): video block by `videoOnAt` asc
	 * (fallback `order`), then no-video block by `order` asc. `rest` excludes self.
	 */
	export function V1_order(rest: Participant[]): Participant[];
}
