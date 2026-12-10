/**
 * @module call/calls/layout/ranker
 */
jn.define('call/calls/layout/ranker', (require, exports, module) => {
	/**
	 * Size of the first page (mirrors GridUserCount.fullFirstPageCount = 8). Kept as a
	 * local constant so the ranker stays dependency-free and unit-testable in isolation.
	 * "First page" = displayed slots 0..7; slot 0 is always self.
	 * @type {number}
	 */
	const FULL_FIRST_PAGE_COUNT = 8;

	// Dev-only invariant guard (INV-01). Ships OFF: the `false` const turns the assert
	// call in `rank` into a dead branch with zero production cost. Flip to true locally while
	// debugging ranking to surface invariant violations as console warnings. The ranker stays
	// dependency-free, so this is a module-local const rather than a shared settings gate.
	const DEV_ASSERTS = false;

	// region pure helpers

	/**
	 * Shallow-copies the array and each participant so the ranker never mutates its input.
	 * @param {Participant[]} users
	 * @return {Participant[]}
	 */
	function cloneUsers(users)
	{
		return (users || []).map((u) => ({ ...u }));
	}

	/**
	 * @param {Delta} delta
	 * @return {Delta}
	 */
	function normalizeDelta(delta)
	{
		const d = delta || {};

		return {
			startedTalking: d.startedTalking || [],
			stoppedTalking: d.stoppedTalking || [],
			videoOn: d.videoOn || [],
			videoOff: d.videoOff || [],
		};
	}

	/**
	 * @param {Participant[]} work
	 * @param {number} id
	 * @return {number} current index in work, or -1
	 */
	function posOf(work, id)
	{
		return work.findIndex((u) => u.id === id);
	}

	/**
	 * @param {number} pos
	 * @return {boolean}
	 */
	function isFirstPage(pos)
	{
		return pos >= 0 && pos < FULL_FIRST_PAGE_COUNT;
	}

	/**
	 * Positions of non-self participants (1..len-1) in ascending order.
	 * @param {Participant[]} work
	 * @return {number[]}
	 */
	function restPositions(work)
	{
		const result = [];
		for (let i = 1; i < work.length; i++)
		{
			result.push(i);
		}

		return result;
	}

	/**
	 * @param {Participant[]} work
	 * @return {number[]} positions of camera-on participants (excl. self), ascending
	 */
	function videoPositions(work)
	{
		return restPositions(work).filter((i) => work[i].cameraState);
	}

	/**
	 * @param {Participant[]} work
	 * @return {number[]} positions of camera-off participants (excl. self), ascending
	 */
	function noVideoPositions(work)
	{
		return restPositions(work).filter((i) => !work[i].cameraState);
	}

	/**
	 * @param {Participant[]} work
	 * @param {number[]} positions
	 * @return {number[]} subset whose participant is not talking
	 */
	function nonSpeaking(work, positions)
	{
		return positions.filter((i) => !work[i].talking);
	}

	/**
	 * @param {number[]} positions
	 * @return {number[]} subset located on the first page
	 */
	function onFirstPage(positions)
	{
		return positions.filter((i) => isFirstPage(i));
	}

	/**
	 * @param {number[]} positions
	 * @return {number|null} first (min) position or null
	 */
	function first(positions)
	{
		return positions.length > 0 ? positions[0] : null;
	}

	/**
	 * @param {number[]} positions
	 * @return {number|null} last (max) position or null
	 */
	function last(positions)
	{
		return positions.length > 0 ? positions[positions.length - 1] : null;
	}

	/**
	 * Exchanges positions a and b in work and records the swap. No-op when a === b.
	 * @param {Participant[]} work
	 * @param {number} a
	 * @param {number} b
	 * @param {Swap[]} perms
	 */
	function swap(work, a, b, perms)
	{
		if (a === b || a < 0 || b < 0)
		{
			return;
		}

		const tmp = work[a];
		work[a] = work[b];
		work[b] = tmp;
		perms.push([a, b]);
	}

	/**
	 * Realizes a closed positional permutation described as a list of moves and records the
	 * minimal swaps. Each move `[elemId, refId]` means "elemId goes to the position currently
	 * held by refId" (positions read from the current work before any move). The set of moved
	 * elements must equal the set of reference elements (a closed cycle over the involved
	 * positions), so the arrangement is achieved by selection swaps without disturbing settled
	 * slots.
	 * @param {Participant[]} work
	 * @param {Array<[number, number]>} moves elemId -> refId
	 * @param {Swap[]} perms
	 */
	function permuteByMoves(work, moves, perms)
	{
		const desired = new Map();
		for (const [elemId, refId] of moves)
		{
			const refPos = posOf(work, refId);
			// Defense-in-depth: a reference that left the displayed set (posOf === -1) describes an
			// open cycle; skip that move rather than indexing work[-1] below. Valid MAP-01 branches
			// only ever pass closed cycles (every refId present in work), so this is a no-op there —
			// it merely hardens the function against a stale ref slipping through (see 2.B.1.c gard).
			if (refPos !== -1)
			{
				desired.set(refPos, elemId);
			}
		}

		const positions = [...desired.keys()].sort((a, b) => a - b);
		for (const pos of positions)
		{
			const wantId = desired.get(pos);
			if (work[pos].id !== wantId)
			{
				swap(work, pos, posOf(work, wantId), perms);
			}
		}
	}

	/**
	 * @param {RestorePair[]} restore
	 * @param {number} talkerId
	 * @param {number} evictedId
	 */
	function pushRestore(restore, talkerId, evictedId)
	{
		restore.push({ talkerId, evictedId });
	}

	/**
	 * Picks the restore entry to consume for a stopped talker: prefer the one whose talker
	 * is S, else the first entry.
	 * @param {RestorePair[]} restore
	 * @param {number} talkerId
	 * @return {RestorePair|null}
	 */
	function pickRestoreEntry(restore, talkerId)
	{
		if (restore.length === 0)
		{
			return null;
		}

		return restore.find((e) => e.talkerId === talkerId) || restore[0];
	}

	/**
	 * @param {RestorePair[]} restore
	 * @param {RestorePair} entry
	 */
	function removeRestore(restore, entry)
	{
		const idx = restore.indexOf(entry);
		if (idx !== -1)
		{
			restore.splice(idx, 1);
		}
	}

	// endregion

	// region ALG-02 — V1 resting order

	/**
	 * @param {Participant} a
	 * @param {Participant} b
	 * @return {number}
	 */
	function compareVideoOnAt(a, b)
	{
		// D3 fallback: participants whose camera was on before observation (videoOnAt == null)
		// are treated as earliest and ordered among themselves by join `order`.
		if (a.videoOnAt === null && b.videoOnAt === null)
		{
			return a.order - b.order;
		}
		if (a.videoOnAt === null)
		{
			return -1;
		}
		if (b.videoOnAt === null)
		{
			return 1;
		}
		if (a.videoOnAt !== b.videoOnAt)
		{
			return a.videoOnAt - b.videoOnAt;
		}

		return a.order - b.order;
	}

	/**
	 * V1 resting-order specification (ALG-02, spec rule 1): video block by `videoOnAt` asc
	 * (fallback `order`), then no-video block by `order` asc. `rest` excludes self.
	 * @param {Participant[]} rest
	 * @return {Participant[]}
	 */
	function V1_order(rest)
	{
		const videoBlock = rest.filter((u) => u.cameraState).sort(compareVideoOnAt);
		const noVideoBlock = rest.filter((u) => !u.cameraState).sort((a, b) => a.order - b.order);

		return [...videoBlock, ...noVideoBlock];
	}

	// endregion

	// region shared pickers

	/**
	 * Paired stopped-talker on the first page for a starting talker S (group 1, 1.A):
	 * min current position among `delta.stoppedTalking` on the first page (tie: order).
	 * @param {Participant[]} work
	 * @param {Delta} delta
	 * @return {number} position or -1
	 */
	function pickPairedStopper(work, delta)
	{
		let best = -1;
		for (const id of delta.stoppedTalking)
		{
			const pos = posOf(work, id);
			if (pos > 0 && isFirstPage(pos))
			{
				if (best === -1
					|| pos < best
					|| (pos === best && work[pos].order < work[best].order))
				{
					best = pos;
				}
			}
		}

		return best;
	}

	/**
	 * Speaking user on another page (group 2.A / 4.A): min position among talkers with
	 * pos >= 8; positions are unique so min position is the deterministic pick (rule-3 tiebreak
	 * degenerate). `optCameraState` filters camera on/off/any.
	 * @param {Participant[]} work
	 * @param {boolean|null} optCameraState
	 * @return {number} position or -1
	 */
	function pickSpeakerOtherPage(work, optCameraState = null)
	{
		for (let i = FULL_FIRST_PAGE_COUNT; i < work.length; i++)
		{
			if (work[i].talking && (optCameraState === null || work[i].cameraState === optCameraState))
			{
				return i;
			}
		}

		return -1;
	}

	/**
	 * First camera-off user on another page (group 3.B.1.c / 3.B.2.b).
	 * @param {Participant[]} work
	 * @return {number} position or -1
	 */
	function pickFirstNoVideoOtherPage(work)
	{
		for (let i = FULL_FIRST_PAGE_COUNT; i < work.length; i++)
		{
			if (!work[i].cameraState)
			{
				return i;
			}
		}

		return -1;
	}

	// endregion

	// region MAP-01 group 1 — started talking

	/**
	 * @param {Participant[]} work
	 * @param {Participant} s
	 * @param {RankerContext} ctx
	 */
	function applyStartedTalking(work, s, ctx)
	{
		const sPos = posOf(work, s.id);
		if (isFirstPage(sPos)) // 1.0
		{
			return;
		}

		const tPos = pickPairedStopper(work, ctx.delta);
		if (tPos !== -1)
		{
			applyStartedWithPairedStopper(work, s, tPos, ctx);

			return;
		}

		if (s.cameraState)
		{
			applyStartedVideoNoPair(work, s, ctx); // 1.B
		}
		else
		{
			applyStartedNoVideoNoPair(work, s, ctx); // 1.C
		}
	}

	/**
	 * Group 1.A — S from another page, paired stopped-talker T on the first page.
	 * @param {Participant[]} work
	 * @param {Participant} s
	 * @param {number} tPos
	 * @param {RankerContext} ctx
	 */
	function applyStartedWithPairedStopper(work, s, tPos, ctx)
	{
		const sPos = posOf(work, s.id);
		const t = work[tPos];
		const perms = ctx.perms;

		if (s.cameraState === t.cameraState) // 1.A.1
		{
			swap(work, sPos, tPos, perms);

			return;
		}

		if (!s.cameraState && t.cameraState) // S no video, T video
		{
			const nsNv = onFirstPage(nonSpeaking(work, noVideoPositions(work)));
			if (nsNv.length > 0) // 1.A.2.a — evict last non-speaking NV (resting)
			{
				const evPos = last(nsNv);
				const evicted = work[evPos];
				swap(work, sPos, evPos, perms);
				pushRestore(ctx.restore, s.id, evicted.id);

				return;
			}

			const lastV = last(videoPositions(work));
			if (lastV === tPos) // 1.A.2.b — T was last in V
			{
				swap(work, sPos, tPos, perms);
				pushRestore(ctx.restore, s.id, t.id);

				return;
			}

			// 1.A.2.c — T not last in V
			permuteByMoves(work, [
				[work[lastV].id, t.id],
				[s.id, work[lastV].id],
				[t.id, s.id],
			], perms);
			pushRestore(ctx.restore, s.id, t.id);

			return;
		}

		// S video, T no video
		const firstNv = first(noVideoPositions(work));
		if (firstNv === tPos) // 1.A.3.a — T first in NV
		{
			swap(work, sPos, tPos, perms);

			return;
		}

		// 1.A.3.b
		permuteByMoves(work, [
			[s.id, work[firstNv].id],
			[work[firstNv].id, t.id],
			[t.id, s.id],
		], perms);
	}

	/**
	 * Group 1.B — S from another page with video, no paired stopped-talker.
	 * @param {Participant[]} work
	 * @param {Participant} s
	 * @param {RankerContext} ctx
	 */
	function applyStartedVideoNoPair(work, s, ctx)
	{
		const sPos = posOf(work, s.id);
		const perms = ctx.perms;
		const nsNvFp = onFirstPage(nonSpeaking(work, noVideoPositions(work)));

		// MAP-01 1.B.1 and 1.B.3 both key off "non-speaking camera-off users on the first page";
		// as written 1.B.1 would shadow 1.B.3. Faithful deterministic split: when the first NV is
		// itself non-speaking the plain swap is safe (1.B.1 / 1.B.3.a); when the first NV speaks a
		// reposition preserves the NV block boundary (1.B.3.b). 1.B.2 applies only without any
		// non-speaking camera-off on the first page.
		if (nsNvFp.length > 0)
		{
			const firstNv = first(noVideoPositions(work));
			if (!work[firstNv].talking) // 1.B.1 / 1.B.3.a
			{
				const evicted = work[firstNv];
				swap(work, sPos, firstNv, perms);
				pushRestore(ctx.restore, s.id, evicted.id);

				return;
			}

			// 1.B.3.b — first in NV speaks
			const nonSpeakerNv = first(nsNvFp);
			const evicted = work[nonSpeakerNv];
			permuteByMoves(work, [
				[work[firstNv].id, evicted.id],
				[s.id, work[firstNv].id],
				[evicted.id, s.id],
			], perms);
			pushRestore(ctx.restore, s.id, evicted.id);

			return;
		}

		const nsVFp = onFirstPage(nonSpeaking(work, videoPositions(work)));
		if (nsVFp.length > 0) // 1.B.2 — last non-speaking V
		{
			const evPos = last(nsVFp);
			const evicted = work[evPos];
			swap(work, sPos, evPos, perms);
			pushRestore(ctx.restore, s.id, evicted.id);
		}
	}

	/**
	 * Group 1.C — S from another page without video, no paired stopped-talker.
	 * @param {Participant[]} work
	 * @param {Participant} s
	 * @param {RankerContext} ctx
	 */
	function applyStartedNoVideoNoPair(work, s, ctx)
	{
		const sPos = posOf(work, s.id);
		const perms = ctx.perms;

		const nsNvFp = onFirstPage(nonSpeaking(work, noVideoPositions(work)));
		if (nsNvFp.length > 0) // 1.C.1
		{
			const evPos = last(nsNvFp);
			const evicted = work[evPos];
			swap(work, sPos, evPos, perms);
			pushRestore(ctx.restore, s.id, evicted.id);

			return;
		}

		const nsVFp = onFirstPage(nonSpeaking(work, videoPositions(work)));
		if (nsVFp.length > 0) // 1.C.2
		{
			const evPos = last(nsVFp);
			const evicted = work[evPos];
			swap(work, sPos, evPos, perms);
			pushRestore(ctx.restore, s.id, evicted.id);
		}
	}

	// endregion

	// region MAP-01 group 2 — stopped talking

	/**
	 * @param {Participant[]} work
	 * @param {Participant} s
	 * @param {RankerContext} ctx
	 */
	function applyStoppedTalking(work, s, ctx)
	{
		const sPos = posOf(work, s.id);
		if (!isFirstPage(sPos)) // 2.D — S from another page
		{
			return;
		}

		const tPos = pickSpeakerOtherPage(work);
		if (tPos !== -1) // 2.A — speaking user on another page
		{
			applyStoppedWithSpeaker(work, s, tPos, ctx);

			return;
		}

		if (s.cameraState) // 2.C — S with video, no speaker on another page
		{
			return;
		}

		// 2.B — S without video, no speaker on another page
		if (ctx.restore.length > 0) // 2.B.1 — return list
		{
			applyStoppedRestore(work, s, ctx);

			return;
		}

		applyStoppedPullVideo(work, s, ctx); // 2.B.2 / 2.B.3
	}

	/**
	 * Group 2.A — S on the first page, speaking T on another page.
	 * @param {Participant[]} work
	 * @param {Participant} s
	 * @param {number} tPos
	 * @param {RankerContext} ctx
	 */
	function applyStoppedWithSpeaker(work, s, tPos, ctx)
	{
		const sPos = posOf(work, s.id);
		const t = work[tPos];
		const perms = ctx.perms;

		if (s.cameraState === t.cameraState) // 2.A.1
		{
			swap(work, sPos, tPos, perms);

			return;
		}

		if (s.cameraState && !t.cameraState) // T no video, S video
		{
			const lastV = last(videoPositions(work));
			if (lastV === sPos) // 2.A.2.a — S last in V
			{
				swap(work, sPos, tPos, perms);

				return;
			}

			// 2.A.2.b
			permuteByMoves(work, [
				[t.id, work[lastV].id],
				[work[lastV].id, s.id],
				[s.id, t.id],
			], perms);

			return;
		}

		// T video, S no video
		const firstNv = first(noVideoPositions(work));
		if (firstNv === sPos) // 2.A.3.a — S first in NV
		{
			swap(work, sPos, tPos, perms);

			return;
		}

		// 2.A.3.b
		permuteByMoves(work, [
			[t.id, work[firstNv].id],
			[work[firstNv].id, s.id],
			[s.id, t.id],
		], perms);
	}

	/**
	 * Group 2.B.1 — consume the return list for a stopped, video-off S.
	 * @param {Participant[]} work
	 * @param {Participant} s
	 * @param {RankerContext} ctx
	 */
	function applyStoppedRestore(work, s, ctx)
	{
		const perms = ctx.perms;
		const entry = pickRestoreEntry(ctx.restore, s.id);
		const rPos = posOf(work, entry.evictedId);

		// D7 gard: R already on the first page or left the call -> clean pair, no swap.
		if (rPos === -1 || isFirstPage(rPos))
		{
			removeRestore(ctx.restore, entry);

			return;
		}

		const sPos = posOf(work, s.id);
		const nvPositions = noVideoPositions(work);
		const firstNv = first(nvPositions);
		const sIsHeadOfNv = nvPositions.length === 1 || firstNv === sPos;
		const hasOthers = ctx.restore.length > 1;

		if (sIsHeadOfNv && !hasOthers) // 2.B.1.a
		{
			swap(work, sPos, rPos, perms);
			removeRestore(ctx.restore, entry);

			return;
		}

		// 2.B.1.c pairs last(restore)'s evicted participant up into R's freed slot, so it needs a
		// second reference (lastEntry.evictedId). Guard that reference the SAME way the D7 gard
		// above guards R: if it left the displayed set (posOf === -1) or already returned to the
		// first page, the paired pull is impossible and the branch degrades to the single-pull
		// 2.B.1.b cycle. Without this guard, a stale restore-list pair — an evicted user no
		// longer displayed — fed posOf === -1 into permuteByMoves -> work[-1].id -> TypeError,
		// crashing the whole flush; degenerate instead of indexing a missing ref.
		const lastEntry = hasOthers
			? (ctx.restore[ctx.restore.length - 1] === entry
				? ctx.restore[ctx.restore.length - 2]
				: ctx.restore[ctx.restore.length - 1])
			: null;
		const lastRPos = lastEntry ? posOf(work, lastEntry.evictedId) : -1;
		const lastRefStale = lastRPos === -1 || isFirstPage(lastRPos);

		// 2.B.1.b — S mid-NV with a single/last-position R, or degraded 2.B.1.c (paired ref stale).
		if (!hasOthers || rPos === work.length - 1 || lastRefStale)
		{
			// R -> firstNV, firstNV -> S, S -> R (S descends to R's freed slot on the other page).
			permuteByMoves(work, [
				[entry.evictedId, work[firstNv].id],
				[work[firstNv].id, s.id],
				[s.id, entry.evictedId],
			], perms);
			removeRestore(ctx.restore, entry);

			return;
		}

		// 2.B.1.c — S mid-NV, other entries present, paired last-restore ref still off-page.
		permuteByMoves(work, [
			[entry.evictedId, work[firstNv].id],
			[lastEntry.evictedId, entry.evictedId],
			[work[firstNv].id, s.id],
			[s.id, lastEntry.evictedId],
		], perms);
		removeRestore(ctx.restore, entry);
	}

	/**
	 * Group 2.B.2 / 2.B.3 — no return list; pull a video user from another page.
	 * @param {Participant[]} work
	 * @param {Participant} s
	 * @param {RankerContext} ctx
	 */
	function applyStoppedPullVideo(work, s, ctx)
	{
		const perms = ctx.perms;
		// Any camera-on user on another page is a candidate (G8); pick the last one.
		const videoOther = videoPositions(work).filter((i) => !isFirstPage(i));
		if (videoOther.length === 0) // 2.B.3 — nothing to do
		{
			return;
		}

		const inclPos = last(videoOther);
		const sPos = posOf(work, s.id);
		const nvPositions = noVideoPositions(work);
		const firstNv = first(nvPositions);
		const sIsHeadOfNv = nvPositions.length === 1 || firstNv === sPos;

		if (sIsHeadOfNv) // 2.B.2.a
		{
			swap(work, sPos, inclPos, perms);

			return;
		}

		// 2.B.2.b
		permuteByMoves(work, [
			[work[inclPos].id, work[firstNv].id],
			[work[firstNv].id, s.id],
			[s.id, work[inclPos].id],
		], perms);
	}

	// endregion

	// region MAP-01 group 3 — turned video on

	/**
	 * @param {Participant[]} work
	 * @param {Participant} s
	 * @param {RankerContext} ctx
	 */
	function applyVideoOn(work, s, ctx)
	{
		const sPos = posOf(work, s.id);

		if (isFirstPage(sPos)) // 3.A
		{
			if (s.talking && promoteOverSpeakingNoVideo(work, s, ctx)) // 3.A.1.b path guard
			{
				return;
			}

			placeVideoOnAgainstNv(work, s, ctx); // 3.A.1.a / 3.A.2.a

			return;
		}

		// 3.B — S not on the first page
		if (placeVideoOnAgainstNv(work, s, ctx)) // 3.A.*.a-style NV handling (3.B.1.a / 3.B.2.a)
		{
			return;
		}

		if (s.talking) // 3.B.1
		{
			if (placeVideoOnAgainstV(work, s, ctx)) // 3.B.1.b
			{
				return;
			}

			// 3.B.1.c
			const target = pickFirstNoVideoOtherPage(work);
			// Video-first on page 2: only swap when it lifts S up to the boundary. The talker
			// exception is first-page-only, so a page-2 talker must not sink below a no-video tile.
			if (target !== -1 && target < posOf(work, s.id))
			{
				swap(work, posOf(work, s.id), target, ctx.perms);
			}

			return;
		}

		// 3.B.2.b
		const target = pickFirstNoVideoOtherPage(work);
		// Video-first: only swap when it lifts the just-enabled-video S up to the boundary; if S is
		// already above the first no-video tile, the raw spec swap would sink video below no-video.
		if (target !== -1 && target < posOf(work, s.id))
		{
			swap(work, posOf(work, s.id), target, ctx.perms);
		}
	}

	/**
	 * Places a just-enabled-video S against non-speaking NV users on the first page
	 * (3.A.1.a / 3.A.2.a / 3.B.1.a / 3.B.2.a).
	 * @param {Participant[]} work
	 * @param {Participant} s
	 * @param {RankerContext} ctx
	 * @return {boolean} whether a placement happened
	 */
	function placeVideoOnAgainstNv(work, s, ctx)
	{
		const perms = ctx.perms;
		const nsNvFp = onFirstPage(nonSpeaking(work, noVideoPositions(work)));
		if (nsNvFp.length === 0)
		{
			return false;
		}

		const sPos = posOf(work, s.id);
		const firstNv = first(noVideoPositions(work));

		if (firstNv !== null && !work[firstNv].talking) // *.a.i — first in NV is non-speaking
		{
			// Video-first: a non-speaking S already sitting above the no-video block must not be
			// sunk below it. The first-page exception (video under no-video) holds only when S
			// itself speaks; a non-speaking, already-placed S is a no-op.
			if (!s.talking && sPos < firstNv)
			{
				return true;
			}

			swap(work, sPos, firstNv, perms);

			return true;
		}

		// *.a.ii — first in NV speaks; reposition around the first non-speaking NV
		const nonSpeakerNv = first(nsNvFp);
		permuteByMoves(work, [
			[s.id, work[firstNv].id],
			[work[firstNv].id, work[nonSpeakerNv].id],
			[work[nonSpeakerNv].id, s.id],
		], perms);

		return true;
	}

	/**
	 * 3.A.1.b — S on the first page and speaking: no non-speaking NV, but there are speaking
	 * camera-off users on the first page. Swap S with the first of them.
	 * @param {Participant[]} work
	 * @param {Participant} s
	 * @param {RankerContext} ctx
	 * @return {boolean} whether a placement happened
	 */
	function promoteOverSpeakingNoVideo(work, s, ctx)
	{
		const nsNvFp = onFirstPage(nonSpeaking(work, noVideoPositions(work)));
		if (nsNvFp.length > 0)
		{
			return false; // NV non-speaking present -> handled by placeVideoOnAgainstNv
		}

		const speakingNoVideoFp = onFirstPage(noVideoPositions(work)).filter((i) => work[i].talking && work[i].id !== s.id);
		if (speakingNoVideoFp.length === 0)
		{
			return false;
		}

		swap(work, posOf(work, s.id), first(speakingNoVideoFp), ctx.perms);

		return true;
	}

	/**
	 * 3.B.1.b — S not on the first page and speaking: no non-speaking NV on the first page,
	 * but there are non-speaking camera-on users there.
	 * @param {Participant[]} work
	 * @param {Participant} s
	 * @param {RankerContext} ctx
	 * @return {boolean} whether a placement happened
	 */
	function placeVideoOnAgainstV(work, s, ctx)
	{
		const perms = ctx.perms;
		const nsVFp = onFirstPage(nonSpeaking(work, videoPositions(work)));
		if (nsVFp.length === 0)
		{
			return false;
		}

		const sPos = posOf(work, s.id);
		const firstV = first(videoPositions(work));

		if (firstV !== null && !work[firstV].talking) // 3.B.1.b.i — first in V is non-speaking
		{
			swap(work, sPos, firstV, perms);

			return true;
		}

		// 3.B.1.b.ii — reposition against the first-page video-block boundary
		const nonSpeakerV = first(nsVFp);
		const lastV = last(onFirstPage(videoPositions(work)));
		permuteByMoves(work, [
			[s.id, work[lastV].id],
			[work[lastV].id, work[nonSpeakerV].id],
			[work[nonSpeakerV].id, s.id],
		], perms);

		return true;
	}

	// endregion

	// region MAP-01 group 4 — turned video off

	/**
	 * @param {Participant[]} work
	 * @param {Participant} s
	 * @param {RankerContext} ctx
	 */
	function applyVideoOff(work, s, ctx)
	{
		const sPos = posOf(work, s.id);
		const perms = ctx.perms;

		if (!isFirstPage(sPos)) // 4.B — S from another page
		{
			// Swap S with the last video tile only while S still sits ABOVE that boundary
			// (a video tile remains below S) — the swap sinks S to the video/no-video border.
			// If S is already at/below the video block (e.g. S was the last video tile), the
			// swap would lift a no-video tile above a video one and break the "video first,
			// then no-video" invariant that §4 exists to preserve, so it is a no-op.
			const lastV = last(videoPositions(work));
			if (lastV !== null && sPos < lastV)
			{
				swap(work, sPos, lastV, perms);
			}

			return;
		}

		// 4.A — S on the first page
		if (s.talking) // 4.A.1 — S speaks, others with video on the first page
		{
			const videoFp = onFirstPage(videoPositions(work)).filter((i) => i !== sPos);
			if (videoFp.length > 0)
			{
				swap(work, sPos, last(videoFp), perms);
			}

			return;
		}

		// 4.A.2 — speaking camera-on user on another page (guard keyed off the speaker's position)
		const speakerVideo = pickSpeakerOtherPage(work, true);
		if (speakerVideo !== -1)
		{
			applyVideoOffPullVideoSpeaker(work, s, speakerVideo, ctx);

			return;
		}

		// 4.A.3 — speaking camera-off user on another page (guard keyed off S's position)
		const speakerNoVideo = pickSpeakerOtherPage(work, false);
		if (speakerNoVideo !== -1)
		{
			applyVideoOffPullNoVideoSpeaker(work, s, speakerNoVideo, ctx);

			return;
		}

		// 4.A.4 — non-speaking camera-on user on another page
		const videoOther = videoPositions(work).filter((i) => !isFirstPage(i));
		if (videoOther.length > 0)
		{
			swap(work, sPos, last(videoPositions(work)), perms);

			return;
		}

		// 4.A.5 (BRIEF D8) — no candidate on any page. The V1 base owns the placement of
		// non-speaking participants (4.A.1 already returned for a speaker), so camera off means the
		// no-video block: one swap lands S exactly on the video/no-video border. Same guard as 4.B —
		// once S sits at/below that border the swap would lift a no-video tile above a video one.
		const lastVideo = last(videoPositions(work));
		if (lastVideo !== null && sPos < lastVideo)
		{
			swap(work, sPos, lastVideo, perms);
		}
	}

	/**
	 * Group 4.A.2 — pull a speaking camera-on user from another page. Simple swap when the
	 * speaker is alone in the video block or at its last position, else a 3-cycle.
	 * @param {Participant[]} work
	 * @param {Participant} s
	 * @param {number} speakerPos
	 * @param {RankerContext} ctx
	 */
	function applyVideoOffPullVideoSpeaker(work, s, speakerPos, ctx)
	{
		const perms = ctx.perms;
		const sPos = posOf(work, s.id);
		const speaker = work[speakerPos];
		const videoFp = videoPositions(work);
		const lastV = last(videoFp);

		if (videoFp.length <= 1 || speakerPos === lastV) // 4.A.2.a
		{
			swap(work, sPos, speakerPos, perms);

			return;
		}

		// 4.A.2.b — speaker -> S, S -> last(V), last(V) -> speaker
		permuteByMoves(work, [
			[speaker.id, s.id],
			[s.id, work[lastV].id],
			[work[lastV].id, speaker.id],
		], perms);
	}

	/**
	 * Group 4.A.3 — pull a speaking camera-off user from another page. Simple swap when S is
	 * alone at the last position of the video block, else a 3-cycle.
	 * @param {Participant[]} work
	 * @param {Participant} s
	 * @param {number} speakerPos
	 * @param {RankerContext} ctx
	 */
	function applyVideoOffPullNoVideoSpeaker(work, s, speakerPos, ctx)
	{
		const perms = ctx.perms;
		const sPos = posOf(work, s.id);
		const speaker = work[speakerPos];
		const lastV = last(videoPositions(work));

		if (lastV === null || lastV < sPos) // 4.A.3.a — S at/after the video-block boundary
		{
			swap(work, sPos, speakerPos, perms);

			return;
		}

		// 4.A.3.b — last(V) -> S, S -> speaker, speaker -> last(V)
		permuteByMoves(work, [
			[work[lastV].id, s.id],
			[s.id, speaker.id],
			[speaker.id, work[lastV].id],
		], perms);
	}

	// endregion

	// region ALG-03 — group driver

	/**
	 * @typedef {object} RankerContext
	 * @property {Delta} delta
	 * @property {RankerState} state
	 * @property {Swap[]} perms
	 * @property {RestorePair[]} restore
	 */

	const GROUPS = [
		['startedTalking', applyStartedTalking],
		['stoppedTalking', applyStoppedTalking],
		['videoOn', applyVideoOn],
		['videoOff', applyVideoOff],
	];

	/**
	 * Sequentially drives groups 1->4 over the durable work order. Within a group the affected
	 * participant is chosen by ascending current position (tie: order), positions re-read after
	 * every permutation (G7). The intermediate order is frozen after each group.
	 * @param {RankerInput} input
	 * @return {RankerOutput}
	 */
	function applyGroups(input)
	{
		const work = cloneUsers(input.users);
		const perms = [];
		const restore = (input.restoreList || []).map((e) => ({ talkerId: e.talkerId, evictedId: e.evictedId }));
		/** @type {RankerContext} */
		const ctx = {
			delta: normalizeDelta(input.delta),
			state: input.state || { pinnedUserId: 0, activeScreenId: null },
			perms,
			restore,
		};

		for (const [key, handler] of GROUPS)
		{
			// Affected = delta ids still present as displayed non-self participants (Q-1 per-flush filter).
			const pending = ctx.delta[key].filter((id) => posOf(work, id) > 0);

			while (pending.length > 0)
			{
				pending.sort((a, b) => {
					const pa = posOf(work, a);
					const pb = posOf(work, b);
					if (pa !== pb)
					{
						return pa - pb;
					}

					return work[pa].order - work[pb].order;
				});

				const sId = pending.shift();
				handler(work, work[posOf(work, sId)], ctx);
			}
		}

		return { permutations: perms, restoreList: restore };
	}

	// endregion

	/**
	 * Dev-only invariant guard (INV-01). Warns — never throws — when the ranker's own
	 * output would break a solution invariant: a permutation touching self@0, a swap index out of
	 * range, a resulting order that is not a bijection of the input ids (a malformed cycle), or a
	 * non-empty permutation list on an empty delta (a promotion with nothing to promote). Called
	 * only under DEV_ASSERTS so it is a dead branch in production; exported so the unit harness can
	 * drive it against valid outputs (silent) and crafted violations (warns).
	 * @param {Participant[]} users the ranker input order (self@0)
	 * @param {Swap[]} permutations the emitted swaps
	 * @param {Delta} delta the batch delta
	 */
	function assertRankInvariants(users, permutations, delta)
	{
		const len = users.length;
		const perms = permutations || [];
		const work = users.map((u) => u.id);

		for (const [a, b] of perms)
		{
			if (a === 0 || b === 0)
			{
				console.warn(`[ranker INV-01] permutation moves self@0: [${a}, ${b}]`);
			}

			if (a < 0 || b < 0 || a >= len || b >= len)
			{
				console.warn(`[ranker INV-01] permutation index out of range: [${a}, ${b}] (len ${len})`);

				continue;
			}

			const tmp = work[a];
			work[a] = work[b];
			work[b] = tmp;
		}

		if (new Set(work).size !== len)
		{
			console.warn(`[ranker INV-01] resulting order is not a bijection of ids: ${JSON.stringify(work)}`);
		}

		const d = normalizeDelta(delta);
		const totalDelta = d.startedTalking.length + d.stoppedTalking.length
			+ d.videoOn.length + d.videoOff.length;
		if (totalDelta === 0 && perms.length > 0)
		{
			console.warn(`[ranker INV-01] empty delta produced ${perms.length} permutation(s)`);
		}
	}

	/**
	 * Pure, deterministic ranker (ALG-02 + ALG-03 + MAP-01 + ALG-04). Runs the grid algorithm
	 * over the durable order; pin/screenshare lente order is a separate function.
	 * @param {RankerInput} input
	 * @return {RankerOutput}
	 */
	function rank(input)
	{
		if (!input || !Array.isArray(input.users) || input.users.length === 0)
		{
			return { permutations: [], restoreList: input && input.restoreList ? input.restoreList.slice() : [] };
		}

		const output = applyGroups(input);

		if (DEV_ASSERTS)
		{
			assertRankInvariants(input.users, output.permutations, input.delta);
		}

		return output;
	}

	module.exports = { rank, V1_order, assertRankInvariants };
});
