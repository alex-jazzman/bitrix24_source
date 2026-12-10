/**
 * @module call/calls/layout/lente-order
 */
jn.define('call/calls/layout/lente-order', (require, exports, module) => {
	const { V1_order } = require('call/calls/layout/ranker');

	// region pure helpers

	/**
	 * Shallow-copies the array and each participant so the lente order never mutates its input.
	 * @param {Participant[]} users
	 * @return {Participant[]}
	 */
	function cloneUsers(users)
	{
		return (users || []).map((u) => ({ ...u }));
	}

	/**
	 * earliest-first among talkers (ALG-07): ascending `talkingStart`, `null` (joined already
	 * talking — an early tick is not invented, D9 fallback) sorts last among talkers, tiebreak
	 * by `order`.
	 * @param {Participant} a
	 * @param {Participant} b
	 * @return {number}
	 */
	function compareTalkingStart(a, b)
	{
		if (a.talkingStart === null && b.talkingStart === null)
		{
			return a.order - b.order;
		}
		if (a.talkingStart === null)
		{
			return 1;
		}
		if (b.talkingStart === null)
		{
			return -1;
		}
		if (a.talkingStart !== b.talkingStart)
		{
			return a.talkingStart - b.talkingStart;
		}

		return a.order - b.order;
	}

	/**
	 * Displayed talkers excluding self, ordered earliest-first (ALG-07). Speech never promotes
	 * self (self owns slot 0) so it is filtered out here.
	 * @param {Participant[]} displayed
	 * @return {Participant[]}
	 */
	function talkersEarliestFirst(displayed)
	{
		return displayed
			.filter((u) => u.talking && !u.localUser)
			.sort(compareTalkingStart);
	}

	/**
	 * Minimal selection-sort swaps that arrange `lente` into the leading positions of the
	 * displayed self@0 array. Participants absent from `lente` (the pinned centre in pin mode)
	 * are pushed to the trailing slots — the pin strip filters them out at render, so their exact
	 * tail position is irrelevant. Each `[i, j]` swaps positions `i` and `j` in the displayed
	 * space (the same contract the ranker emits), so the flush applies pin/screenshare and grid
	 * permutations through one path.
	 * @param {Participant[]} users displayed participants, self@0
	 * @param {Participant[]} lente target strip order (a subset/permutation of `users`)
	 * @return {Array<[number, number]>}
	 */
	function toSwaps(users, lente)
	{
		const work = cloneUsers(users);
		const perms = [];
		for (let i = 0; i < lente.length; i++)
		{
			const wantId = lente[i].id;
			if (work[i].id !== wantId)
			{
				const j = work.findIndex((u) => u.id === wantId);
				if (j > i)
				{
					const tmp = work[i];
					work[i] = work[j];
					work[j] = tmp;
					perms.push([i, j]);
				}
			}
		}

		return perms;
	}

	// endregion

	// region ALG-07 — lente order

	/**
	 * pin strip: `self (if not pinned) → talkers earliest-first → the rest`. The pinned
	 * participant is excluded entirely (rendered as the fixed centre, never duplicated in the
	 * strip); when self is pinned the strip goes without self.
	 * @param {Participant|undefined} self
	 * @param {number} pinnedId
	 * @param {Participant[]} talkers earliest-first, excl. self
	 * @param {Participant[]} restBase V1 resting order of non-self participants (rule 1, G10)
	 * @return {Participant[]}
	 */
	function buildPinLente(self, pinnedId, talkers, restBase)
	{
		const lente = [];
		if (self && self.id !== pinnedId)
		{
			lente.push(self);
		}

		const placed = new Set(lente.map((u) => u.id));
		for (const talker of talkers)
		{
			if (talker.id !== pinnedId && !placed.has(talker.id))
			{
				lente.push(talker);
				placed.add(talker.id);
			}
		}

		for (const rest of restBase)
		{
			if (rest.id !== pinnedId && !placed.has(rest.id))
			{
				lente.push(rest);
				placed.add(rest.id);
			}
		}

		return lente;
	}

	/**
	 * screenshare strip: `self (always first, even when sharing myself) → talkers earliest-first →
	 * the sharer → the rest`. The sharer's camera stays in the strip; it takes its own slot after the
	 * talkers, unless it already occupies a talker slot (sharer == talker) or is self (sharer ==
	 * self → no extra slot, already at 0).
	 * @param {Participant|undefined} self
	 * @param {number|null} sharerId activeScreenId — the sharer's userId (ownerOf = identity)
	 * @param {Participant[]} talkers earliest-first, excl. self
	 * @param {Participant[]} restBase V1 resting order of non-self participants (rule 1, G10)
	 * @return {Participant[]}
	 */
	function buildScreenshareLente(self, sharerId, talkers, restBase)
	{
		const lente = [];
		const placed = new Set();
		if (self)
		{
			lente.push(self);
			placed.add(self.id);
		}

		for (const talker of talkers)
		{
			if (!placed.has(talker.id))
			{
				lente.push(talker);
				placed.add(talker.id);
			}
		}

		if (sharerId !== null && !placed.has(sharerId))
		{
			const sharer = restBase.find((u) => u.id === sharerId);
			if (sharer)
			{
				lente.push(sharer);
				placed.add(sharerId);
			}
		}

		for (const rest of restBase)
		{
			if (!placed.has(rest.id))
			{
				lente.push(rest);
				placed.add(rest.id);
			}
		}

		return lente;
	}

	// endregion

	/**
	 * Pure, deterministic lente (strip) order for pin/screenshare (ALG-07). Same SIG-01 contract
	 * as the grid ranker: returns positional `permutations` over the displayed self@0 space plus a
	 * pass-through `restoreList` (the strip does not touch the grid restore list). The centre is a
	 * projection (`pinnedUserId` / `activeScreenId`), never a registry move, so self stays at 0
	 * except when self is pinned.
	 * @param {RankerInput} input
	 * @return {RankerOutput}
	 */
	function rank(input)
	{
		const restoreList = input && input.restoreList ? input.restoreList.slice() : [];
		if (!input || !Array.isArray(input.users) || input.users.length === 0)
		{
			return { permutations: [], restoreList };
		}

		const displayed = cloneUsers(input.users);
		const self = displayed.find((u) => u.localUser);
		const talkers = talkersEarliestFirst(displayed);
		const restBase = V1_order(displayed.filter((u) => !u.localUser));
		const state = input.state || { pinnedUserId: 0, activeScreenId: null };

		const lente = input.mode === 'pin'
			? buildPinLente(self, state.pinnedUserId, talkers, restBase)
			: buildScreenshareLente(self, state.activeScreenId, talkers, restBase);

		return {
			permutations: toSwaps(input.users, lente),
			restoreList,
		};
	}

	module.exports = { rank };
});
