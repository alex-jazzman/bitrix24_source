/**
 * @module call/testing/fixtures/ranker
 */
jn.define('call/testing/fixtures/ranker', (require, exports, module) => {
	const SELF = 1;

	// Participant `state` markers for leave fixtures (ALG-08). getDisplayedUsers keeps
	// Connected + Connecting displayed; only Connected is eligible to be pulled up (Q-1).
	const UserState = {
		CONNECTED: 'connected',
		CONNECTING: 'connecting',
	};

	/**
	 * @param {number} id
	 * @param {object} [opts]
	 * @return {object}
	 */
	function u(id, opts = {})
	{
		return {
			id,
			index: opts.index === undefined ? id : opts.index,
			order: opts.order === undefined ? id : opts.order,
			cameraState: Boolean(opts.cameraState),
			talking: Boolean(opts.talking),
			localUser: Boolean(opts.localUser),
			videoOnAt: opts.videoOnAt === undefined ? null : opts.videoOnAt,
			talkingStart: opts.talkingStart === undefined ? null : opts.talkingStart,
		};
	}

	function self(opts = {})
	{
		return u(SELF, { localUser: true, order: 0, ...opts });
	}

	/**
	 * Displayed participant for leave fixtures (ALG-08): the V1_order shape plus a `state`
	 * (default Connected). A Connecting candidate stays displayed but is not pull-eligible (Q-1).
	 * @param {number} id
	 * @param {object} [opts]
	 * @return {object}
	 */
	function lu(id, opts = {})
	{
		return { ...u(id, opts), state: opts.state || UserState.CONNECTED };
	}

	/**
	 * @param {object} [opts]
	 * @return {object}
	 */
	function lself(opts = {})
	{
		return { ...self(opts), state: UserState.CONNECTED };
	}

	/**
	 * @param {object[]} users
	 * @param {object} [delta]
	 * @param {object[]} [restoreList]
	 * @return {object}
	 */
	function grid(users, delta = {}, restoreList = [])
	{
		return {
			users,
			delta: {
				startedTalking: delta.startedTalking || [],
				stoppedTalking: delta.stoppedTalking || [],
				videoOn: delta.videoOn || [],
				videoOff: delta.videoOff || [],
			},
			mode: 'grid',
			state: { pinnedUserId: 0, activeScreenId: null },
			restoreList,
		};
	}

	// region V1 resting-order cases (ALG-02) — validated directly against V1_order

	const v1Fixtures = [
		{
			name: 'empty rest',
			rest: [],
			expected: [],
		},
		{
			name: 'single camera-on participant',
			rest: [u(2, { cameraState: true, videoOnAt: 1 })],
			expected: [2],
		},
		{
			name: 'video block ordered by videoOnAt asc',
			rest: [
				u(2, { cameraState: true, videoOnAt: 3 }),
				u(3, { cameraState: true, videoOnAt: 1 }),
				u(4, { cameraState: true, videoOnAt: 2 }),
			],
			expected: [3, 4, 2],
		},
		{
			name: 'video block fallback: null videoOnAt first, by order',
			rest: [
				u(2, { cameraState: true, videoOnAt: 5 }),
				u(3, { cameraState: true, videoOnAt: null, order: 3 }),
				u(4, { cameraState: true, videoOnAt: null, order: 2 }),
			],
			expected: [4, 3, 2],
		},
		{
			name: 'no-video block ordered by order asc',
			rest: [
				u(4, { order: 4 }),
				u(2, { order: 2 }),
				u(3, { order: 3 }),
			],
			expected: [2, 3, 4],
		},
		{
			name: 'mixed: video block before no-video block',
			rest: [
				u(5, { cameraState: false, order: 5 }),
				u(2, { cameraState: true, videoOnAt: 2 }),
				u(6, { cameraState: false, order: 1 }),
				u(3, { cameraState: true, videoOnAt: 1 }),
			],
			expected: [3, 2, 6, 5],
		},
	];

	// endregion

	// region core / edge cases

	const coreFixtures = [
		{
			branch: 'core',
			name: 'empty call (self only) is a no-op',
			input: grid([self()]),
			expectedOrder: [1],
			expectedRestore: [],
			maxSwaps: 0,
		},
		{
			branch: 'core',
			name: 'single remote at rest is a no-op',
			input: grid([self(), u(2, { cameraState: true, videoOnAt: 1 })]),
			expectedOrder: [1, 2],
			expectedRestore: [],
			maxSwaps: 0,
		},
		{
			branch: 'core',
			name: 'durable order already correct, empty delta -> 0 permutations',
			input: grid([
				self(),
				u(2, { cameraState: true, videoOnAt: 1 }),
				u(3, { cameraState: true, videoOnAt: 2 }),
				u(4, { cameraState: false, order: 4 }),
				u(5, { cameraState: false, order: 5 }),
			]),
			expectedOrder: [1, 2, 3, 4, 5],
			expectedRestore: [],
			maxSwaps: 0,
		},
		{
			branch: 'core',
			name: 'exactly 8 displayed: speech on first page does not reorder',
			input: grid(
				[
					self(),
					u(2, { cameraState: true, videoOnAt: 1 }),
					u(3, { cameraState: true, videoOnAt: 2 }),
					u(4), u(5), u(6), u(7),
					u(8, { talking: true }),
				],
				{ startedTalking: [8] },
			),
			expectedOrder: [1, 2, 3, 4, 5, 6, 7, 8],
			expectedRestore: [],
			maxSwaps: 0,
		},
		{
			branch: 'core',
			name: 'exactly 9 displayed: speaker at pos 8 promoted onto first page',
			// 1.C.1: S (id9, no video) starts, evicts last non-speaking NV on first page (id8@pos7).
			input: grid(
				[
					self(),
					u(2, { cameraState: true, videoOnAt: 1 }),
					u(3, { cameraState: true, videoOnAt: 2 }),
					u(4), u(5), u(6), u(7), u(8),
					u(9, { talking: true }),
				],
				{ startedTalking: [9] },
			),
			expectedOrder: [1, 2, 3, 4, 5, 6, 7, 9, 8],
			expectedRestore: [{ talkerId: 9, evictedId: 8 }],
			maxSwaps: 1,
		},
	];

	// endregion

	// region group 1 — started talking (MAP-01)
	// 10 displayed: self@0, first page = pos 1..7, other page = pos 8..9.

	const group1Fixtures = [
		{
			branch: '1.0',
			name: 'S already on the first page -> no operation',
			input: grid(
				[self(), u(2, { talking: true }), u(3), u(4)],
				{ startedTalking: [2] },
			),
			expectedOrder: [1, 2, 3, 4],
			expectedRestore: [],
			maxSwaps: 0,
		},
		{
			branch: '1.A.1',
			name: 'S other page + paired stopper T on first page, both with camera -> swap',
			input: grid(
				[
					self(),
					u(2, { cameraState: true }),
					u(3, { cameraState: true }), u(4, { cameraState: true }),
					u(5, { cameraState: true }), u(6, { cameraState: true }),
					u(7, { cameraState: true }), u(8, { cameraState: true }),
					u(9, { cameraState: true }),
					u(10, { cameraState: true, talking: true }),
				],
				{ startedTalking: [10], stoppedTalking: [2] },
			),
			expectedOrder: [1, 10, 3, 4, 5, 6, 7, 8, 9, 2],
			expectedRestore: [],
			maxSwaps: 1,
		},
		{
			branch: '1.A.2.a',
			name: 'S(no video) + T(video) on first, non-speaking NV exists -> swap S with last non-speaking NV',
			input: grid(
				[
					self(),
					u(2, { cameraState: true }),
					u(3, { cameraState: true }),
					u(4), u(5),
					u(6, { cameraState: true }), u(7, { cameraState: true }),
					u(8),
					u(9, { cameraState: true }),
					u(10, { talking: true }),
				],
				{ startedTalking: [10], stoppedTalking: [2] },
			),
			expectedOrder: [1, 2, 3, 4, 5, 6, 7, 10, 9, 8],
			expectedRestore: [{ talkerId: 10, evictedId: 8 }],
			maxSwaps: 1,
		},
		{
			branch: '1.A.2.b',
			name: 'S(no video) + T(video) last in V, no non-speaking NV on first -> swap S,T; restore (S,T)',
			input: grid(
				[
					self(),
					u(2, { cameraState: true }), u(3, { cameraState: true }),
					u(4, { cameraState: true }), u(5, { cameraState: true }),
					u(6, { cameraState: true }), u(7, { cameraState: true }),
					u(8, { cameraState: true }),
					u(9),
					u(10, { talking: true }),
				],
				{ startedTalking: [10], stoppedTalking: [8] },
			),
			expectedOrder: [1, 2, 3, 4, 5, 6, 7, 10, 9, 8],
			expectedRestore: [{ talkerId: 10, evictedId: 8 }],
			maxSwaps: 1,
		},
		{
			branch: '1.A.2.c',
			name: 'S(no video) + T(video) not last in V -> 3-cycle; restore (S,T)',
			input: grid(
				[
					self(),
					u(2, { cameraState: true }), u(3, { cameraState: true }),
					u(4, { cameraState: true }), u(5, { cameraState: true }),
					u(6, { cameraState: true }), u(7, { cameraState: true }),
					u(8, { cameraState: true }),
					u(9),
					u(10, { talking: true }),
				],
				{ startedTalking: [10], stoppedTalking: [2] },
			),
			expectedOrder: [1, 8, 3, 4, 5, 6, 7, 10, 9, 2],
			expectedRestore: [{ talkerId: 10, evictedId: 2 }],
			maxSwaps: 2,
		},
		{
			branch: '1.A.3.a',
			name: 'S(video) + T(no video) first in NV -> swap S,T',
			input: grid(
				[
					self(),
					u(2, { cameraState: true }), u(3, { cameraState: true }),
					u(4, { cameraState: true }),
					u(5), u(6), u(7), u(8),
					u(9, { cameraState: true }),
					u(10, { cameraState: true, talking: true }),
				],
				{ startedTalking: [10], stoppedTalking: [5] },
			),
			expectedOrder: [1, 2, 3, 4, 10, 6, 7, 8, 9, 5],
			expectedRestore: [],
			maxSwaps: 1,
		},
		{
			branch: '1.A.3.b',
			name: 'S(video) + T(no video) not first in NV -> 3-cycle',
			input: grid(
				[
					self(),
					u(2, { cameraState: true }), u(3, { cameraState: true }),
					u(4, { cameraState: true }),
					u(5), u(6), u(7), u(8),
					u(9, { cameraState: true }),
					u(10, { cameraState: true, talking: true }),
				],
				{ startedTalking: [10], stoppedTalking: [6] },
			),
			expectedOrder: [1, 2, 3, 4, 10, 5, 7, 8, 9, 6],
			expectedRestore: [],
			maxSwaps: 2,
		},
		{
			branch: '1.B.1',
			name: 'S(video), no pair, first NV non-speaking -> swap S with first NV',
			input: grid(
				[
					self(),
					u(2, { cameraState: true }),
					u(3), u(4),
					u(5, { cameraState: true }), u(6, { cameraState: true }),
					u(7, { cameraState: true }),
					u(8),
					u(9, { cameraState: true }),
					u(10, { cameraState: true, talking: true }),
				],
				{ startedTalking: [10] },
			),
			expectedOrder: [1, 2, 10, 4, 5, 6, 7, 8, 9, 3],
			expectedRestore: [{ talkerId: 10, evictedId: 3 }],
			maxSwaps: 1,
		},
		{
			branch: '1.B.2',
			name: 'S(video), no pair, no NV non-speaking on first, non-speaking V -> swap with last non-speaking V',
			input: grid(
				[
					self(),
					u(2, { cameraState: true }), u(3, { cameraState: true }),
					u(4, { cameraState: true }), u(5, { cameraState: true }),
					u(6, { cameraState: true }), u(7, { cameraState: true }),
					u(8, { cameraState: true }),
					u(9),
					u(10, { cameraState: true, talking: true }),
				],
				{ startedTalking: [10] },
			),
			expectedOrder: [1, 2, 3, 4, 5, 6, 7, 10, 9, 8],
			expectedRestore: [{ talkerId: 10, evictedId: 8 }],
			maxSwaps: 1,
		},
		{
			branch: '1.B.3.b',
			name: 'S(video), no pair, first NV speaks, later non-speaking NV -> 3-cycle',
			input: grid(
				[
					self(),
					u(2, { cameraState: true }),
					u(3, { talking: true }),
					u(4),
					u(5, { cameraState: true }), u(6, { cameraState: true }),
					u(7, { cameraState: true }), u(8, { cameraState: true }),
					u(9, { cameraState: true }),
					u(10, { cameraState: true, talking: true }),
				],
				{ startedTalking: [10] },
			),
			expectedOrder: [1, 2, 10, 3, 5, 6, 7, 8, 9, 4],
			expectedRestore: [{ talkerId: 10, evictedId: 4 }],
			maxSwaps: 2,
		},
		{
			branch: '1.C.1',
			name: 'S(no video), no pair, non-speaking NV on first -> swap with last non-speaking NV',
			input: grid(
				[
					self(),
					u(2, { cameraState: true }), u(3, { cameraState: true }),
					u(4), u(5), u(6), u(7), u(8),
					u(9, { cameraState: true }),
					u(10, { talking: true }),
				],
				{ startedTalking: [10] },
			),
			expectedOrder: [1, 2, 3, 4, 5, 6, 7, 10, 9, 8],
			expectedRestore: [{ talkerId: 10, evictedId: 8 }],
			maxSwaps: 1,
		},
		{
			branch: '1.C.2',
			name: 'S(no video), no pair, no NV non-speaking on first, non-speaking V -> swap with last non-speaking V',
			input: grid(
				[
					self(),
					u(2, { cameraState: true }), u(3, { cameraState: true }),
					u(4, { cameraState: true }), u(5, { cameraState: true }),
					u(6, { cameraState: true }), u(7, { cameraState: true }),
					u(8, { cameraState: true }),
					u(9),
					u(10, { talking: true }),
				],
				{ startedTalking: [10] },
			),
			expectedOrder: [1, 2, 3, 4, 5, 6, 7, 10, 9, 8],
			expectedRestore: [{ talkerId: 10, evictedId: 8 }],
			maxSwaps: 1,
		},
		{
			branch: '1.B.3.a',
			name: 'S(video), no pair, only boundary NV non-speaking -> swap with first NV',
			input: grid(
				[
					self(),
					u(2, { cameraState: true }),
					u(3),
					u(4, { cameraState: true }), u(5, { cameraState: true }),
					u(6, { cameraState: true }), u(7, { cameraState: true }),
					u(8, { cameraState: true }),
					u(9, { cameraState: true }),
					u(10, { cameraState: true, talking: true }),
				],
				{ startedTalking: [10] },
			),
			expectedOrder: [1, 2, 10, 4, 5, 6, 7, 8, 9, 3],
			expectedRestore: [{ talkerId: 10, evictedId: 3 }],
			maxSwaps: 1,
		},
	];

	// endregion

	// region group 2 — stopped talking (MAP-01)

	const group2Fixtures = [
		{
			branch: '2.A.1',
			name: 'S first page + speaker T other page, both with camera -> swap',
			input: grid(
				[
					self(),
					u(2, { cameraState: true }),
					u(3, { cameraState: true }), u(4, { cameraState: true }),
					u(5, { cameraState: true }), u(6, { cameraState: true }),
					u(7, { cameraState: true }), u(8, { cameraState: true }),
					u(9, { cameraState: true, talking: true }),
					u(10, { cameraState: true }),
				],
				{ stoppedTalking: [2] },
			),
			expectedOrder: [1, 9, 3, 4, 5, 6, 7, 8, 2, 10],
			expectedRestore: [],
			maxSwaps: 1,
		},
		{
			branch: '2.A.2.a',
			name: 'S(video) last in V + T(no video) speaker -> swap S,T',
			input: grid(
				[
					self(),
					u(2, { cameraState: true }), u(3, { cameraState: true }),
					u(4, { cameraState: true }), u(5, { cameraState: true }),
					u(6, { cameraState: true }), u(7, { cameraState: true }),
					u(8, { cameraState: true }),
					u(9, { talking: true }),
					u(10),
				],
				{ stoppedTalking: [8] },
			),
			expectedOrder: [1, 2, 3, 4, 5, 6, 7, 9, 8, 10],
			expectedRestore: [],
			maxSwaps: 1,
		},
		{
			branch: '2.A.2.b',
			name: 'S(video) not last in V + T(no video) speaker -> 3-cycle',
			input: grid(
				[
					self(),
					u(2, { cameraState: true }), u(3, { cameraState: true }),
					u(4, { cameraState: true }), u(5, { cameraState: true }),
					u(6, { cameraState: true }), u(7, { cameraState: true }),
					u(8, { cameraState: true }),
					u(9, { talking: true }),
					u(10),
				],
				{ stoppedTalking: [2] },
			),
			expectedOrder: [1, 8, 3, 4, 5, 6, 7, 9, 2, 10],
			expectedRestore: [],
			maxSwaps: 2,
		},
		{
			branch: '2.A.3.a',
			name: 'S(no video) first in NV + T(video) speaker -> swap S,T',
			input: grid(
				[
					self(),
					u(2, { cameraState: true }), u(3, { cameraState: true }),
					u(4, { cameraState: true }),
					u(5), u(6), u(7), u(8),
					u(9, { cameraState: true, talking: true }),
					u(10),
				],
				{ stoppedTalking: [5] },
			),
			expectedOrder: [1, 2, 3, 4, 9, 6, 7, 8, 5, 10],
			expectedRestore: [],
			maxSwaps: 1,
		},
		{
			branch: '2.A.3.b',
			name: 'S(no video) not first in NV + T(video) speaker -> 3-cycle',
			input: grid(
				[
					self(),
					u(2, { cameraState: true }), u(3, { cameraState: true }),
					u(4, { cameraState: true }),
					u(5), u(6), u(7), u(8),
					u(9, { cameraState: true, talking: true }),
					u(10),
				],
				{ stoppedTalking: [6] },
			),
			expectedOrder: [1, 2, 3, 4, 9, 5, 7, 8, 6, 10],
			expectedRestore: [],
			maxSwaps: 2,
		},
		{
			branch: '2.B.1.a',
			name: 'S(no video) head of NV, single restore entry -> swap S with R',
			input: grid(
				[
					self(),
					u(2),
					u(3, { cameraState: true }), u(4, { cameraState: true }),
					u(5, { cameraState: true }), u(6, { cameraState: true }),
					u(7, { cameraState: true }), u(8, { cameraState: true }),
					u(9, { cameraState: true }),
					u(10),
				],
				{ stoppedTalking: [2] },
				[{ talkerId: 2, evictedId: 10 }],
			),
			expectedOrder: [1, 10, 3, 4, 5, 6, 7, 8, 9, 2],
			expectedRestore: [],
			maxSwaps: 1,
		},
		{
			branch: '2.B.1.b',
			name: 'S(no video) mid-NV, single restore entry -> 3-cycle (R up, S down)',
			input: grid(
				[
					self(),
					u(2),
					u(3),
					u(4, { cameraState: true }), u(5, { cameraState: true }),
					u(6, { cameraState: true }), u(7, { cameraState: true }),
					u(8, { cameraState: true }),
					u(9, { cameraState: true }),
					u(10),
				],
				{ stoppedTalking: [3] },
				[{ talkerId: 3, evictedId: 10 }],
			),
			expectedOrder: [1, 10, 2, 4, 5, 6, 7, 8, 9, 3],
			expectedRestore: [],
			maxSwaps: 2,
		},
		{
			branch: '2.B.1.c',
			name: 'S(no video) mid-NV, extra restore entries -> 4-cycle',
			input: grid(
				[
					self(),
					u(2),
					u(3),
					u(4, { cameraState: true }), u(5, { cameraState: true }),
					u(6, { cameraState: true }), u(7, { cameraState: true }),
					u(8, { cameraState: true }),
					u(9, { cameraState: true }),
					u(10),
					u(11),
				],
				{ stoppedTalking: [3] },
				[{ talkerId: 3, evictedId: 10 }, { talkerId: 9, evictedId: 11 }],
			),
			expectedOrder: [1, 10, 2, 4, 5, 6, 7, 8, 9, 11, 3],
			expectedRestore: [{ talkerId: 9, evictedId: 11 }],
			maxSwaps: 3,
		},
		{
			branch: '2.B.1.c-stale',
			// RF-1 regression: the paired last-restore entry {50, 99} is stale — its
			// evicted id (99) is no longer displayed. The 4-cycle would feed posOf(99) === -1 into
			// permuteByMoves (work[-1].id -> TypeError) and crash the flush. Guarded like D7, the
			// branch degrades to the single-pull 2.B.1.b cycle: R(id9) up, first-NV(id2) down,
			// S(id3) into R's freed off-page slot. The consumed pair is removed; the stale pair
			// survives for reconnect-reconcile / leave cleanup.
			name: 'S(no video) mid-NV, paired last-restore ref left the call -> degrade to 2.B.1.b (RF-1)',
			input: grid(
				[
					self(),
					u(2),
					u(3),
					u(4, { cameraState: true }), u(5, { cameraState: true }),
					u(6, { cameraState: true }), u(7, { cameraState: true }),
					u(8, { cameraState: true }),
					u(9),
					u(10),
				],
				{ stoppedTalking: [3] },
				[{ talkerId: 3, evictedId: 9 }, { talkerId: 50, evictedId: 99 }],
			),
			expectedOrder: [1, 9, 2, 4, 5, 6, 7, 8, 3, 10],
			expectedRestore: [{ talkerId: 50, evictedId: 99 }],
			maxSwaps: 2,
		},
		{
			branch: '2.B.1-gard',
			name: 'D7 gard: chosen R already on first page -> clean pair, no swap',
			input: grid(
				[self(), u(2), u(3, { cameraState: true }), u(4), u(5)],
				{ stoppedTalking: [2] },
				[{ talkerId: 2, evictedId: 3 }],
			),
			expectedOrder: [1, 2, 3, 4, 5],
			expectedRestore: [],
			maxSwaps: 0,
		},
		{
			branch: '2.B.1-gard',
			name: 'D7 gard: chosen R left the call -> clean pair, no swap',
			input: grid(
				[self(), u(2), u(3, { cameraState: true }), u(4), u(5)],
				{ stoppedTalking: [2] },
				[{ talkerId: 2, evictedId: 999 }],
			),
			expectedOrder: [1, 2, 3, 4, 5],
			expectedRestore: [],
			maxSwaps: 0,
		},
		{
			branch: '2.B.2.a',
			name: 'S(no video) head of NV, no restore, camera-on user other page -> swap',
			input: grid(
				[
					self(),
					u(2),
					u(3, { cameraState: true }), u(4, { cameraState: true }),
					u(5, { cameraState: true }), u(6, { cameraState: true }),
					u(7, { cameraState: true }), u(8, { cameraState: true }),
					u(9, { cameraState: true }),
					u(10, { cameraState: true }),
				],
				{ stoppedTalking: [2] },
			),
			expectedOrder: [1, 10, 3, 4, 5, 6, 7, 8, 9, 2],
			expectedRestore: [],
			maxSwaps: 1,
		},
		{
			branch: '2.B.2.b',
			name: 'S(no video) mid-NV, no restore, camera-on user other page -> 3-cycle',
			input: grid(
				[
					self(),
					u(2),
					u(3),
					u(4, { cameraState: true }), u(5, { cameraState: true }),
					u(6, { cameraState: true }), u(7, { cameraState: true }),
					u(8, { cameraState: true }),
					u(9, { cameraState: true }),
					u(10, { cameraState: true }),
				],
				{ stoppedTalking: [3] },
			),
			expectedOrder: [1, 10, 2, 4, 5, 6, 7, 8, 9, 3],
			expectedRestore: [],
			maxSwaps: 2,
		},
		{
			branch: '2.B.3',
			name: 'S(no video), no restore, no camera-on other page -> no operation',
			input: grid(
				[
					self(),
					u(2),
					u(3, { cameraState: true }), u(4, { cameraState: true }),
					u(5, { cameraState: true }), u(6, { cameraState: true }),
					u(7, { cameraState: true }), u(8, { cameraState: true }),
					u(9),
					u(10),
				],
				{ stoppedTalking: [2] },
			),
			expectedOrder: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
			expectedRestore: [],
			maxSwaps: 0,
		},
		{
			branch: '2.C',
			name: 'S(video) first page, no speaker other page -> no operation',
			input: grid(
				[self(), u(2, { cameraState: true }), u(3), u(4), u(5)],
				{ stoppedTalking: [2] },
			),
			expectedOrder: [1, 2, 3, 4, 5],
			expectedRestore: [],
			maxSwaps: 0,
		},
		{
			branch: '2.D',
			name: 'S from another page -> no operation',
			input: grid(
				[
					self(),
					u(2, { cameraState: true }), u(3, { cameraState: true }),
					u(4), u(5), u(6), u(7), u(8),
					u(9),
				],
				{ stoppedTalking: [9] },
			),
			expectedOrder: [1, 2, 3, 4, 5, 6, 7, 8, 9],
			expectedRestore: [],
			maxSwaps: 0,
		},
	];

	// endregion

	// region group 3 — turned video on (MAP-01)

	const group3Fixtures = [
		{
			branch: '3.A.1.a.i',
			name: 'S first page talking, first NV non-speaking -> swap S,NV',
			input: grid(
				[self(), u(2, { cameraState: true, talking: true }), u(3), u(4, { cameraState: true }), u(5, { cameraState: true }), u(6, { cameraState: true }), u(7, { cameraState: true }), u(8, { cameraState: true })],
				{ videoOn: [2] },
			),
			expectedOrder: [1, 3, 2, 4, 5, 6, 7, 8],
			expectedRestore: [],
			maxSwaps: 1,
		},
		{
			branch: '3.A.1.a.ii',
			name: 'S first page talking, first NV speaks -> 3-cycle',
			input: grid(
				[self(), u(2, { cameraState: true, talking: true }), u(3, { talking: true }), u(4), u(5, { cameraState: true }), u(6, { cameraState: true }), u(7, { cameraState: true }), u(8, { cameraState: true })],
				{ videoOn: [2] },
			),
			expectedOrder: [1, 4, 2, 3, 5, 6, 7, 8],
			expectedRestore: [],
			maxSwaps: 2,
		},
		{
			branch: '3.A.1.b',
			name: 'S first page talking, no non-speaking NV, speaking no-video -> swap',
			input: grid(
				[self(), u(2, { cameraState: true, talking: true }), u(3, { talking: true }), u(4, { cameraState: true }), u(5, { cameraState: true }), u(6, { cameraState: true }), u(7, { cameraState: true }), u(8, { cameraState: true })],
				{ videoOn: [2] },
			),
			expectedOrder: [1, 3, 2, 4, 5, 6, 7, 8],
			expectedRestore: [],
			maxSwaps: 1,
		},
		{
			branch: '3.A.2.a.i',
			name: 'S first page not talking, already last video tile (NV below) -> no-op (video-first)',
			input: grid(
				[self(), u(2, { cameraState: true }), u(3, { cameraState: true }), u(4, { cameraState: true }), u(5, { cameraState: true }), u(6, { cameraState: true }), u(7, { cameraState: true }), u(8)],
				{ videoOn: [7] },
			),
			// S (id7) just enabled video while already above the only no-video tile (id8); the raw
			// spec swap S,NV would sink id7 below id8, so the guard (non-speaking S already above the
			// no-video block) makes it a no-op.
			expectedOrder: [1, 2, 3, 4, 5, 6, 7, 8],
			expectedRestore: [],
			maxSwaps: 0,
		},
		{
			branch: '3.A.2.a.ii',
			name: 'S first page not talking, first NV speaks -> 3-cycle',
			input: grid(
				[self(), u(2, { cameraState: true }), u(3, { talking: true }), u(4), u(5, { cameraState: true }), u(6, { cameraState: true }), u(7, { cameraState: true }), u(8, { cameraState: true })],
				{ videoOn: [2] },
			),
			expectedOrder: [1, 4, 2, 3, 5, 6, 7, 8],
			expectedRestore: [],
			maxSwaps: 2,
		},
		{
			branch: '3.B.1.a.i',
			name: 'S other page talking, first NV non-speaking -> swap S,NV',
			input: grid(
				[self(), u(2, { cameraState: true }), u(3), u(4, { cameraState: true }), u(5, { cameraState: true }), u(6, { cameraState: true }), u(7, { cameraState: true }), u(8, { cameraState: true }), u(9, { cameraState: true }), u(10, { cameraState: true, talking: true })],
				{ videoOn: [10] },
			),
			expectedOrder: [1, 2, 10, 4, 5, 6, 7, 8, 9, 3],
			expectedRestore: [],
			maxSwaps: 1,
		},
		{
			branch: '3.B.1.a.ii',
			name: 'S other page talking, first NV speaks -> 3-cycle',
			input: grid(
				[self(), u(2, { cameraState: true }), u(3, { talking: true }), u(4), u(5, { cameraState: true }), u(6, { cameraState: true }), u(7, { cameraState: true }), u(8, { cameraState: true }), u(9, { cameraState: true }), u(10, { cameraState: true, talking: true })],
				{ videoOn: [10] },
			),
			expectedOrder: [1, 2, 10, 3, 5, 6, 7, 8, 9, 4],
			expectedRestore: [],
			maxSwaps: 2,
		},
		{
			branch: '3.B.1.b.i',
			name: 'S other page talking, no NV non-speaking, first V non-speaking -> swap S,V',
			input: grid(
				[self(), u(2, { cameraState: true }), u(3, { cameraState: true }), u(4, { cameraState: true }), u(5, { cameraState: true }), u(6, { cameraState: true }), u(7, { cameraState: true }), u(8, { cameraState: true }), u(9, { cameraState: true }), u(10, { cameraState: true, talking: true })],
				{ videoOn: [10] },
			),
			expectedOrder: [1, 10, 3, 4, 5, 6, 7, 8, 9, 2],
			expectedRestore: [],
			maxSwaps: 1,
		},
		{
			branch: '3.B.1.b.ii',
			name: 'S other page talking, no NV non-speaking, first V speaks -> 3-cycle',
			input: grid(
				[self(), u(2, { cameraState: true, talking: true }), u(3, { cameraState: true }), u(4, { cameraState: true, talking: true }), u(5, { cameraState: true, talking: true }), u(6, { cameraState: true, talking: true }), u(7, { cameraState: true, talking: true }), u(8, { cameraState: true, talking: true }), u(9, { cameraState: true }), u(10, { cameraState: true, talking: true })],
				{ videoOn: [10] },
			),
			expectedOrder: [1, 2, 8, 4, 5, 6, 7, 10, 9, 3],
			expectedRestore: [],
			maxSwaps: 2,
		},
		{
			branch: '3.B.1.c',
			name: 'S other page talking, no non-speaking on first -> swap with first no-video other page',
			input: grid(
				[self(), u(2, { cameraState: true, talking: true }), u(3, { cameraState: true, talking: true }), u(4, { cameraState: true, talking: true }), u(5, { cameraState: true, talking: true }), u(6, { cameraState: true, talking: true }), u(7, { cameraState: true, talking: true }), u(8, { talking: true }), u(9), u(10, { cameraState: true, talking: true })],
				{ videoOn: [10] },
			),
			expectedOrder: [1, 2, 3, 4, 5, 6, 7, 8, 10, 9],
			expectedRestore: [],
			maxSwaps: 1,
		},
		{
			branch: '3.B.2.a',
			name: 'S other page not talking, first NV non-speaking -> swap S,NV',
			input: grid(
				[self(), u(2, { cameraState: true }), u(3), u(4, { cameraState: true }), u(5, { cameraState: true }), u(6, { cameraState: true }), u(7, { cameraState: true }), u(8, { cameraState: true }), u(9, { cameraState: true }), u(10, { cameraState: true })],
				{ videoOn: [10] },
			),
			expectedOrder: [1, 2, 10, 4, 5, 6, 7, 8, 9, 3],
			expectedRestore: [],
			maxSwaps: 1,
		},
		{
			branch: '3.B.2.b',
			name: 'S other page not talking, no NV non-speaking on first -> swap with first no-camera other page',
			input: grid(
				[self(), u(2, { cameraState: true }), u(3, { cameraState: true }), u(4, { cameraState: true }), u(5, { cameraState: true }), u(6, { cameraState: true }), u(7, { cameraState: true }), u(8, { cameraState: true }), u(9), u(10, { cameraState: true })],
				{ videoOn: [10] },
			),
			expectedOrder: [1, 2, 3, 4, 5, 6, 7, 8, 10, 9],
			expectedRestore: [],
			maxSwaps: 1,
		},
		{
			branch: '3.B.2.b',
			name: 'S other page not talking, already above first no-camera other page -> no-op (video-first)',
			input: grid(
				[self(), u(2, { cameraState: true }), u(3, { cameraState: true }), u(4, { cameraState: true }), u(5, { cameraState: true }), u(6, { cameraState: true }), u(7, { cameraState: true }), u(8, { cameraState: true }), u(9, { cameraState: true }), u(10)],
				{ videoOn: [9] },
			),
			// S (id9) enabled video while already above the first no-video tile on another page
			// (id10); the raw spec swap would sink id9 below id10, so the guard makes it a no-op.
			expectedOrder: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
			expectedRestore: [],
			maxSwaps: 0,
		},
	];

	// endregion

	// region group 4 — turned video off (MAP-01)

	const group4Fixtures = [
		{
			branch: '4.A.1',
			name: 'S first page talking, other video on first page -> swap with last video on first page',
			input: grid(
				[self(), u(2, { talking: true }), u(3, { cameraState: true }), u(4, { cameraState: true }), u(5, { cameraState: true }), u(6, { cameraState: true }), u(7, { cameraState: true }), u(8, { cameraState: true })],
				{ videoOff: [2] },
			),
			expectedOrder: [1, 8, 3, 4, 5, 6, 7, 2],
			expectedRestore: [],
			maxSwaps: 1,
		},
		{
			branch: '4.A.2.a',
			name: 'S first page not talking, speaker(video) last in V -> swap S,speaker',
			input: grid(
				[self(), u(2, { cameraState: true }), u(3, { cameraState: true }), u(4, { cameraState: true }), u(5, { cameraState: true }), u(6, { cameraState: true }), u(7, { cameraState: true }), u(8), u(9, { cameraState: true, talking: true }), u(10)],
				{ videoOff: [8] },
			),
			expectedOrder: [1, 2, 3, 4, 5, 6, 7, 9, 8, 10],
			expectedRestore: [],
			maxSwaps: 1,
		},
		{
			branch: '4.A.2.b',
			name: 'S first page not talking, speaker(video) not last in V -> 3-cycle',
			input: grid(
				[self(), u(2, { cameraState: true }), u(3, { cameraState: true }), u(4, { cameraState: true }), u(5, { cameraState: true }), u(6, { cameraState: true }), u(7, { cameraState: true }), u(8), u(9, { cameraState: true, talking: true }), u(10, { cameraState: true })],
				{ videoOff: [8] },
			),
			expectedOrder: [1, 2, 3, 4, 5, 6, 7, 9, 10, 8],
			expectedRestore: [],
			maxSwaps: 2,
		},
		{
			branch: '4.A.3.a',
			name: 'S first page not talking, speaker(no video), S at V boundary -> swap S,speaker',
			input: grid(
				[self(), u(2, { cameraState: true }), u(3, { cameraState: true }), u(4, { cameraState: true }), u(5, { cameraState: true }), u(6, { cameraState: true }), u(7, { cameraState: true }), u(8), u(9, { talking: true }), u(10)],
				{ videoOff: [8] },
			),
			expectedOrder: [1, 2, 3, 4, 5, 6, 7, 9, 8, 10],
			expectedRestore: [],
			maxSwaps: 1,
		},
		{
			branch: '4.A.3.b',
			name: 'S first page not talking, speaker(no video), S mid-V -> 3-cycle',
			input: grid(
				[self(), u(2, { cameraState: true }), u(3, { cameraState: true }), u(4, { cameraState: true }), u(5), u(6, { cameraState: true }), u(7, { cameraState: true }), u(8, { cameraState: true }), u(9, { talking: true }), u(10)],
				{ videoOff: [5] },
			),
			expectedOrder: [1, 2, 3, 4, 8, 6, 7, 9, 5, 10],
			expectedRestore: [],
			maxSwaps: 2,
		},
		{
			branch: '4.A.4',
			name: 'S first page not talking, no speaker, non-speaking video other page -> swap with last V',
			input: grid(
				[self(), u(2), u(3, { cameraState: true }), u(4, { cameraState: true }), u(5, { cameraState: true }), u(6, { cameraState: true }), u(7, { cameraState: true }), u(8, { cameraState: true }), u(9, { cameraState: true }), u(10)],
				{ videoOff: [2] },
			),
			expectedOrder: [1, 9, 3, 4, 5, 6, 7, 8, 2, 10],
			expectedRestore: [],
			maxSwaps: 1,
		},
		{
			branch: '4.B',
			name: 'S from another page already the last tile (at/below video boundary) -> no-op',
			input: grid(
				[self(), u(2, { cameraState: true }), u(3, { cameraState: true }), u(4, { cameraState: true }), u(5, { cameraState: true }), u(6, { cameraState: true }), u(7, { cameraState: true }), u(8, { cameraState: true }), u(9, { cameraState: true }), u(10)],
				{ videoOff: [10] },
			),
			// S (id10) was already the last tile, below the whole video block, so "video first,
			// then no-video" already holds. The §4 swap would lift a no-video tile above a video
			// one, so the guard (sPos < lastV) suppresses it.
			expectedOrder: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
			expectedRestore: [],
			maxSwaps: 0,
		},
		{
			branch: '4.B',
			name: 'S from another page above the video boundary -> sink to last V',
			input: grid(
				[self(), u(2, { cameraState: true }), u(3, { cameraState: true }), u(4, { cameraState: true }), u(5, { cameraState: true }), u(6, { cameraState: true }), u(7, { cameraState: true }), u(8, { cameraState: true }), u(9), u(10, { cameraState: true }), u(11, { cameraState: true })],
				{ videoOff: [9] },
			),
			// S (id9, idx8) turned video off while video tiles remain below it (id10, id11).
			// Swap with the last video tile (id11) sinks S to the boundary, keeping video first.
			expectedOrder: [1, 2, 3, 4, 5, 6, 7, 8, 11, 10, 9],
			expectedRestore: [],
			maxSwaps: 1,
		},
		{
			branch: '4.A.5 (D8)',
			name: 'S first page not talking, single-page call -> sink to the video boundary',
			input: grid(
				[self(), u(2), u(3, { cameraState: true }), u(4)],
				{ videoOff: [2] },
			),
			// No other page exists, so 4.A.2-4.A.4 are unreachable by construction. D8: the V1 base
			// places a non-speaking S, i.e. camera off moves it into the no-video block — one swap
			// with the last video tile (id3) puts S on the video/no-video border.
			expectedOrder: [1, 3, 2, 4],
			expectedRestore: [],
			maxSwaps: 1,
		},
		{
			branch: '4.A.5 (D8)',
			name: 'S first page not talking, camera off in the middle of the video block -> sink to the boundary',
			input: grid(
				[self(), u(2, { cameraState: true }), u(3), u(4, { cameraState: true }), u(5, { cameraState: true }), u(6), u(7)],
				{ videoOff: [3] },
			),
			// S (id3) sits between video tiles; the swap with the last video tile (id5) lands it at
			// the head of the no-video block (id3, id6, id7) and keeps the video block contiguous.
			expectedOrder: [1, 2, 5, 4, 3, 6, 7],
			expectedRestore: [],
			maxSwaps: 1,
		},
		{
			branch: '4.A.5 (D8)',
			name: 'S first page not talking, second page has no camera and no speaker -> sink to the video boundary',
			input: grid(
				[self(), u(2, { cameraState: true }), u(3, { cameraState: true }), u(4), u(5, { cameraState: true }), u(6, { cameraState: true }), u(7, { cameraState: true }), u(8, { cameraState: true }), u(9)],
				{ videoOff: [4] },
			),
			// The second page holds a single camera-off, silent participant, so no branch of
			// 4.A.2-4.A.4 finds a candidate. S (id4) swaps with the last video tile (id8) and lands
			// on the video/no-video border — the same slot the full V1 order would give it.
			expectedOrder: [1, 2, 3, 8, 5, 6, 7, 4, 9],
			expectedRestore: [],
			maxSwaps: 1,
		},
		{
			branch: '4.A.5 (D8)',
			name: 'S first page not talking, S was the last video tile -> no-op (guard sPos < lastV)',
			input: grid(
				[self(), u(2, { cameraState: true }), u(3, { cameraState: true }), u(4), u(5)],
				{ videoOff: [4] },
			),
			// "Video first, then no-video" already holds: no video tile is left below S. The swap
			// would lift a no-video tile above a video one, so the guard suppresses it.
			expectedOrder: [1, 2, 3, 4, 5],
			expectedRestore: [],
			maxSwaps: 0,
		},
		{
			branch: '4.A.1',
			name: 'same layout but S talks -> 4.A.1 promotion, not the D8 branch',
			input: grid(
				[self(), u(2, { cameraState: true }), u(3, { cameraState: true }), u(4, { talking: true }), u(5)],
				{ videoOff: [4] },
			),
			// Precedence control for 4.A.5: a speaking S never reaches the D8 branch. 4.A.1 swaps it
			// with the last video tile of the first page (id3), lifting S above the video block —
			// exactly what the guard of 4.A.5 forbids for a non-speaking S.
			expectedOrder: [1, 2, 4, 3, 5],
			expectedRestore: [],
			maxSwaps: 1,
		},
		{
			branch: '4.A.5 (D8)',
			name: 'two non-speakers turn video off in one batch -> one swap each, by ascending position',
			input: grid(
				[self(), u(2), u(3), u(4, { cameraState: true }), u(5, { cameraState: true }), u(6, { cameraState: true }), u(7, { cameraState: true }), u(8, { cameraState: true }), u(9)],
				{ videoOff: [2, 3] },
			),
			// Group driver order (ALG-03/G7): id2 (pos 1) first — swap with the last video tile
			// (id8) -> [1, 8, 3, 4, 5, 6, 7, 2, 9]; then id3, re-read at pos 2 — swap with the last
			// video tile of the new order (id7). Both land in the no-video block.
			expectedOrder: [1, 8, 7, 4, 5, 6, 3, 2, 9],
			expectedRestore: [],
			maxSwaps: 2,
		},
	];

	// endregion

	// region edge cases (core)

	const edgeFixtures = [
		{
			branch: 'edge',
			name: 'all speak at once: two remote no-video starters promoted deterministically',
			input: grid(
				[
					self(),
					u(2, { cameraState: true }), u(3, { cameraState: true }),
					u(4), u(5), u(6), u(7), u(8),
					u(9, { talking: true }),
					u(10, { talking: true }),
				],
				{ startedTalking: [9, 10] },
			),
			expectedOrder: [1, 2, 3, 4, 5, 6, 10, 9, 8, 7],
			expectedRestore: [{ talkerId: 9, evictedId: 8 }, { talkerId: 10, evictedId: 7 }],
			maxSwaps: 2,
		},
		{
			branch: 'edge',
			name: 'fast start/stop within batch on first page -> net no-op',
			input: grid(
				[self(), u(2), u(3, { cameraState: true }), u(4), u(5)],
				{ startedTalking: [2], stoppedTalking: [2] },
			),
			expectedOrder: [1, 2, 3, 4, 5],
			expectedRestore: [],
			maxSwaps: 0,
		},
		{
			branch: 'edge',
			name: 'speech + video on for one user: groups 1 then 3 applied in order',
			input: grid(
				[
					self(),
					u(2, { cameraState: true }),
					u(3), u(4),
					u(5, { cameraState: true }), u(6, { cameraState: true }),
					u(7, { cameraState: true }), u(8, { cameraState: true }),
					u(9, { cameraState: true }),
					u(10, { cameraState: true, talking: true }),
				],
				{ startedTalking: [10], videoOn: [10] },
			),
			expectedOrder: [1, 2, 4, 10, 5, 6, 7, 8, 9, 3],
			expectedRestore: [{ talkerId: 10, evictedId: 3 }],
			maxSwaps: 2,
		},
	];

	// endregion

	const fixtures = [
		...coreFixtures,
		...group1Fixtures,
		...group2Fixtures,
		...group3Fixtures,
		...group4Fixtures,
		...edgeFixtures,
	];

	// region pin/screenshare lente order (ALG-07)

	/**
	 * @param {object[]} users displayed participants, self@0
	 * @param {number} pinnedUserId
	 * @param {object[]} [restoreList]
	 * @return {object}
	 */
	function pin(users, pinnedUserId, restoreList = [])
	{
		return {
			users,
			delta: { startedTalking: [], stoppedTalking: [], videoOn: [], videoOff: [] },
			mode: 'pin',
			state: { pinnedUserId, activeScreenId: null },
			restoreList,
		};
	}

	/**
	 * @param {object[]} users displayed participants, self@0
	 * @param {number} activeScreenId sharer userId
	 * @param {object[]} [restoreList]
	 * @return {object}
	 */
	function screenshare(users, activeScreenId, restoreList = [])
	{
		return {
			users,
			delta: { startedTalking: [], stoppedTalking: [], videoOn: [], videoOff: [] },
			mode: 'screenshare',
			state: { pinnedUserId: 0, activeScreenId },
			restoreList,
		};
	}

	// pin lente: `self (if not pinned) → talkers earliest-first → the rest`; the pinned
	// participant is excluded from the lente (centre, not duplicated). Expected order — the full
	// displayed after the permutations: the lente in the leading slots, the pinned one pushed to the tail (filtered at render).
	const pinLenteFixtures = [
		{
			branch: 'pin: self not pinned',
			name: 'self first → the rest; pinned (rest) in the tail, not in the lente',
			// restoreList carried through unchanged (strip does not touch the grid restore list).
			input: pin([self(), u(2), u(3), u(4)], 3, [{ talkerId: 2, evictedId: 7 }]),
			expectedOrder: [1, 2, 4, 3],
		},
		{
			branch: 'pin: self pinned',
			name: 'self pinned → lente without self (self — centre, in the tail)',
			input: pin([self(), u(2), u(3)], 1),
			expectedOrder: [2, 3, 1],
		},
		{
			branch: 'pin: multiple talkers earliest-first',
			name: 'multiple talkers — earliest-first by talkingStart',
			input: pin(
				[
					self(),
					u(2, { talking: true, talkingStart: 3 }),
					u(3, { talking: true, talkingStart: 1 }),
					u(4, { talking: true, talkingStart: 2 }),
					u(5),
				],
				5,
			),
			expectedOrder: [1, 3, 4, 2, 5],
		},
		{
			branch: 'pin: pinned talker not duplicated',
			name: 'pinned participant talking → not duplicated in the lente',
			input: pin([self(), u(2, { talking: true, talkingStart: 1 }), u(3)], 2),
			expectedOrder: [1, 3, 2],
		},
		{
			branch: 'pin: talkingStart null fallback',
			name: 'joined already talking (talkingStart=null) → last among talkers, tiebreak order',
			input: pin(
				[
					self(),
					u(2, { talking: true, talkingStart: null, order: 2 }),
					u(3, { talking: true, talkingStart: 5, order: 3 }),
					u(4, { talking: true, talkingStart: null, order: 4 }),
					u(5),
				],
				5,
			),
			expectedOrder: [1, 3, 2, 4, 5],
		},
		{
			branch: 'pin: rest by rule 1',
			name: 'the rest by rule 1 — video by videoOnAt → no-video by order',
			input: pin(
				[
					self(),
					u(2, { order: 2 }),
					u(3, { cameraState: true, videoOnAt: 5, order: 3 }),
					u(4, { cameraState: true, videoOnAt: 1, order: 4 }),
					u(5),
				],
				5,
			),
			expectedOrder: [1, 4, 3, 2, 5],
		},
	];

	// screenshare lente: `self (always first) → talkers earliest-first → the sharer → the rest`;
	// the sharer (activeScreenId) is present in the lente.
	const screenshareLenteFixtures = [
		{
			branch: 'screenshare: sharer == self',
			name: 'self always first, even when sharing myself (no separate slot for the sharer)',
			input: screenshare([self(), u(2), u(3)], 1),
			expectedOrder: [1, 2, 3],
		},
		{
			branch: 'screenshare: talker slot 2, sharer slot 3',
			name: 'talker on slot 2, sharer shifts to slot 3',
			input: screenshare([self(), u(2), u(3, { talking: true, talkingStart: 1 }), u(4)], 4),
			expectedOrder: [1, 3, 4, 2],
		},
		{
			branch: 'screenshare: no talker, sharer slot 2',
			name: 'no talker, sharer on slot 2',
			input: screenshare([self(), u(2), u(3), u(4)], 3),
			expectedOrder: [1, 3, 2, 4],
		},
		{
			branch: 'screenshare: sharer == talker',
			name: 'sharer == talker → takes slot 2 alone',
			input: screenshare([self(), u(2), u(3, { talking: true, talkingStart: 1 })], 3),
			expectedOrder: [1, 3, 2],
		},
		{
			branch: 'screenshare: multiple talkers earliest-first before sharer',
			name: 'multiple talkers earliest-first before the sharer',
			input: screenshare(
				[
					self(),
					u(2, { talking: true, talkingStart: 3 }),
					u(3, { talking: true, talkingStart: 1 }),
					u(4),
					u(5, { talking: true, talkingStart: 2 }),
				],
				4,
			),
			expectedOrder: [1, 3, 5, 2, 4],
		},
		{
			branch: 'screenshare: rest by rule 1',
			name: 'the rest by rule 1 — video by videoOnAt → no-video by order',
			input: screenshare(
				[
					self(),
					u(2, { order: 2 }),
					u(3, { cameraState: true, videoOnAt: 5, order: 3 }),
					u(4, { cameraState: true, videoOnAt: 1, order: 4 }),
					u(5, { order: 5 }),
				],
				5,
			),
			expectedOrder: [1, 5, 4, 3, 2],
		},
		{
			branch: 'screenshare: sharer == self with a talker',
			name: 'self is the sharer with a talker → self first, talker on slot 2',
			input: screenshare([self(), u(2), u(3, { talking: true, talkingStart: 1 })], 1),
			expectedOrder: [1, 3, 2],
		},
		{
			branch: 'screenshare: activeScreenId is a userId, never a raw stream key',
			name: 'a numeric-STRING sharer id matches no participant (identity, ===) so the strip falls '
				+ 'back to rule 1 — contrast "no talker, sharer slot 2" above, same input with a numeric '
				+ 'id. This is why CallLayout normalises the screenshareStreams key before it gets here.',
			input: screenshare([self(), u(2), u(3), u(4)], '3'),
			expectedOrder: [1, 2, 3, 4],
		},
	];

	const lenteFixtures = [...pinLenteFixtures, ...screenshareLenteFixtures];

	// endregion

	// region leave — candidate pull + return-list cleanup (ALG-08)

	// Leave fixtures model `#captureLeaveContext` + `#handleLeave` (ALG-08): a participant leaves
	// the DISPLAYED set (Connected -> not Connected/Connecting); if a first-page slot (displayed
	// index < 8) freed, the best other-page candidate is pulled up by rule 3 (== head of V1_order
	// over the Connected candidates) with a single swap, and return-list pairs referencing the
	// leaver are dropped (D7). `expectedPulled` is the pulled candidate id (null when none),
	// `expectedOrder` is the resulting DISPLAYED order (leaver removed), `expectedRestore` the
	// cleaned return list. Rule 3 is delegated to the real V1_order in the test, not re-encoded.
	const leaveFixtures = [
		{
			branch: 'leave: rule 3 — video beats no-video',
			name: 'leaver frees a first-page slot -> camera-on candidate pulled over camera-off',
			displayed: [
				lself(),
				lu(2, { cameraState: true, videoOnAt: 1 }),
				lu(3, { cameraState: true, videoOnAt: 2 }),
				lu(4), lu(5), lu(6), lu(7),
				lu(8), // leaver @ slot 7 (first page)
				lu(9), // other page, no video
				lu(10, { cameraState: true, videoOnAt: 5 }), // other page, video
			],
			leaverId: 8,
			restoreList: [],
			expectedPulled: 10,
			expectedOrder: [1, 2, 3, 4, 5, 6, 7, 10, 9],
			expectedRestore: [],
		},
		{
			branch: 'leave: rule 3 — no-video candidates by order asc',
			name: 'no camera-on candidate -> earliest-order camera-off pulled',
			displayed: [
				lself(),
				lu(2, { cameraState: true, videoOnAt: 1 }),
				lu(3), lu(4), lu(5), lu(6), lu(7),
				lu(8), // leaver @ slot 7
				lu(9, { order: 9 }),
				lu(10, { order: 3 }),
			],
			leaverId: 8,
			restoreList: [],
			expectedPulled: 10,
			expectedOrder: [1, 2, 3, 4, 5, 6, 7, 10, 9],
			expectedRestore: [],
		},
		{
			branch: 'leave: rule 3 — video tie broken by order',
			name: 'camera-on candidates share videoOnAt -> lower order wins',
			displayed: [
				lself(),
				lu(2, { cameraState: true, videoOnAt: 1 }),
				lu(3), lu(4), lu(5), lu(6), lu(7),
				lu(8), // leaver @ slot 7
				lu(9, { cameraState: true, videoOnAt: 10, order: 9 }),
				lu(10, { cameraState: true, videoOnAt: 10, order: 4 }),
			],
			leaverId: 8,
			restoreList: [],
			expectedPulled: 10,
			expectedOrder: [1, 2, 3, 4, 5, 6, 7, 10, 9],
			expectedRestore: [],
		},
		{
			branch: 'leave: rule 3 — D3 fallback videoOnAt null',
			name: 'camera-on-before-observation (videoOnAt null) counts as earliest video',
			displayed: [
				lself(),
				lu(2, { cameraState: true, videoOnAt: 1 }),
				lu(3), lu(4), lu(5), lu(6), lu(7),
				lu(8), // leaver @ slot 7
				lu(9, { cameraState: true, videoOnAt: 5, order: 9 }),
				lu(10, { cameraState: true, videoOnAt: null, order: 8 }),
			],
			leaverId: 8,
			restoreList: [],
			expectedPulled: 10,
			expectedOrder: [1, 2, 3, 4, 5, 6, 7, 10, 9],
			expectedRestore: [],
		},
		{
			branch: 'leave: Q-1 — Connecting candidate not pulled',
			name: 'better (video) candidate is Connecting -> skipped; best Connected pulled',
			displayed: [
				lself(),
				lu(2, { cameraState: true, videoOnAt: 1 }),
				lu(3), lu(4), lu(5), lu(6), lu(7),
				lu(8), // leaver @ slot 7
				lu(9, { cameraState: true, videoOnAt: 1, state: UserState.CONNECTING }), // displayed, not pull-eligible
				lu(10, { order: 10 }),
			],
			leaverId: 8,
			restoreList: [],
			expectedPulled: 10,
			expectedOrder: [1, 2, 3, 4, 5, 6, 7, 10, 9],
			expectedRestore: [],
		},
		{
			branch: 'leave: no other-page candidate',
			name: 'first-page leaver but nothing on the other page -> no pull',
			displayed: [lself(), lu(2), lu(3), lu(4), lu(5), lu(6), lu(7), lu(8)],
			leaverId: 5, // slot 4, first page
			restoreList: [],
			expectedPulled: null,
			expectedOrder: [1, 2, 3, 4, 6, 7, 8],
			expectedRestore: [],
		},
		{
			branch: 'leave: leaver on another page',
			name: 'leaver already off the first page -> no pull, just removal',
			displayed: [lself(), lu(2), lu(3), lu(4), lu(5), lu(6), lu(7), lu(8), lu(9), lu(10)],
			leaverId: 9, // slot 8, other page
			restoreList: [],
			expectedPulled: null,
			expectedOrder: [1, 2, 3, 4, 5, 6, 7, 8, 10],
			expectedRestore: [],
		},
		{
			branch: 'leave: cleanup by talkerId (+ pull)',
			name: 'return-list pair whose talker is the leaver is dropped; unrelated pair kept',
			displayed: [
				lself(),
				lu(2, { cameraState: true, videoOnAt: 1 }),
				lu(3), lu(4), lu(5), lu(6), lu(7),
				lu(8), // leaver @ slot 7
				lu(9),
				lu(10, { cameraState: true, videoOnAt: 2 }),
			],
			leaverId: 8,
			restoreList: [{ talkerId: 8, evictedId: 20 }, { talkerId: 3, evictedId: 21 }],
			expectedPulled: 10,
			expectedOrder: [1, 2, 3, 4, 5, 6, 7, 10, 9],
			expectedRestore: [{ talkerId: 3, evictedId: 21 }],
		},
		{
			branch: 'leave: cleanup by evictedId (no pull)',
			name: 'return-list pair whose evicted is the leaver is dropped; unrelated pair kept',
			displayed: [lself(), lu(2), lu(3), lu(4), lu(5), lu(6), lu(7), lu(8), lu(9), lu(10)],
			leaverId: 9, // slot 8, other page (no pull)
			restoreList: [{ talkerId: 5, evictedId: 9 }, { talkerId: 6, evictedId: 22 }],
			expectedPulled: null,
			expectedOrder: [1, 2, 3, 4, 5, 6, 7, 8, 10],
			expectedRestore: [{ talkerId: 6, evictedId: 22 }],
		},
		{
			branch: 'leave: mid first-page (leave in the middle of a batch)',
			name: 'leaver in the middle of the first page -> candidate pulled into the freed slot',
			displayed: [
				lself(),
				lu(2, { cameraState: true, videoOnAt: 1 }),
				lu(3), // leaver @ slot 2 (mid first page)
				lu(4), lu(5), lu(6), lu(7), lu(8),
				lu(9),
				lu(10, { cameraState: true, videoOnAt: 2 }),
			],
			leaverId: 3,
			restoreList: [],
			expectedPulled: 10,
			expectedOrder: [1, 2, 10, 4, 5, 6, 7, 8, 9],
			expectedRestore: [],
		},
	];

	// endregion

	// region mode switch — order function follows the mode over the SAME displayed set

	// Mid-batch mode switch: the coordinator picks the order function by mode at
	// flush time (`rank` for grid, `LenteOrder.rank` for pin/screenshare). These fixtures feed one
	// displayed set through all three so a switch is exercised as a clean order-function swap while
	// self stays at index 0.
	const modeSwitchFixtures = [
		{
			name: 'grid keeps durable order (empty delta); pin/screenshare promote talkers',
			users: [
				self(),
				u(2, { cameraState: true, videoOnAt: 2 }),
				u(3, { talking: true, talkingStart: 1 }),
				u(4),
			],
			expectedGrid: [1, 2, 3, 4],
			pinnedUserId: 4,
			expectedPin: [1, 3, 2, 4],
			activeScreenId: 4,
			expectedScreenshare: [1, 3, 4, 2],
		},
	];

	// endregion

	module.exports = { fixtures, v1Fixtures, lenteFixtures, leaveFixtures, modeSwitchFixtures, UserState };
});
