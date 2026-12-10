jn.define('src/comparators', (require, exports, module) => {
	// Participant states mirrored from `BX.Call.UserState` (call/calls/engine). Spelled out here so
	// the list predicates below stay pure — no BX global, no provider import — and unit-testable.
	const ParticipantState = Object.freeze({
		calling: 'Calling',
		connected: 'Connected',
	});

	// Call roles mirrored from `CCallUtil` (call/calls/engine), which keeps them private. Spelled out
	// here for the same reason as the states above — the moderator predicate below must not reach for
	// the global CallUtil.
	const ParticipantRole = Object.freeze({
		admin: 'ADMIN',
		manager: 'MANAGER',
		user: 'USER',
	});

	const USER_DATA_BAKED_FIELDS = [
		'id',
		'name',
		'avatar',
		'state',
		'cameraState',
		'microphoneState',
		'screenState',
		'floorRequestState',
		'talking',
		// QoS antenna fields — baked into the GridView snapshot so the antenna reflects
		// server/local state and a QoS change triggers a tile re-render (set by CallLayout.setUserQosState).
		'qosState',
		'qosReason',
		'qosSource',
		'qosLabelExpanded',
	];

	function sameViewableIds(a, b)
	{
		if (a === b)
		{
			return true;
		}

		if (a == null && b == null)
		{
			return true;
		}

		if (a == null || b == null)
		{
			return false;
		}

		if (a.length !== b.length)
		{
			return false;
		}

		const set = new Set(a);
		return b.every((id) => set.has(id));
	}

	// True when both lists carry the same user ids in the same positions. A ranker reorder keeps
	// the set of users but permutes their positions; this returns false so the grid can push a
	// post-move `updateRows` (native moves a tile's cell by key without re-running renderItem, so a
	// promoted tile keeps its off-screen avatar until its props are re-pushed). See gridview-grid
	// `update()`.
	function sameUsersOrder(a, b)
	{
		if (a === b)
		{
			return true;
		}

		if (a == null || b == null || a.length !== b.length)
		{
			return false;
		}

		for (let i = 0; i < a.length; i++)
		{
			if (a[i]?.data?.id !== b[i]?.data?.id)
			{
				return false;
			}
		}

		return true;
	}

	function computeStreamSig(streams)
	{
		if (streams == null)
		{
			return '';
		}

		return Object.keys(streams).sort().join(',');
	}

	// Includes the reaction id: the same author switching to another reaction must repaint.
	function computeReactionBadgeSig(badges)
	{
		if (badges == null)
		{
			return '';
		}

		return Object.keys(badges)
			.sort()
			.map((userId) => `${userId}:${badges[userId]?.reactionId}`)
			.join(',');
	}

	// ASM-01 (NORMATIVE): index-based comparison is only correct while the order of
	// userRegistry.users is stable. Sorting happens in _sort() on push only (by `order`).
	// A dynamic re-sort of the same user set returns false — an overestimate, not a bug
	// (one extra render). See SDD §ASM-01.
	//
	// `snapshotArr` is the previous immutable snapshot of `USER_DATA_BAKED_FIELDS`
	// (see `snapshotUsersContent`), not a live `UserModel`. Live `UserModel.data` is
	// mutated in place, so a live↔live comparison reports equality even after real field
	// changes and skips the render. The snapshot pins the values as of the previous
	// `update()`.
	function sameUsersContent(newUsers, snapshotArr)
	{
		if (newUsers == null || snapshotArr == null || newUsers.length !== snapshotArr.length)
		{
			return false;
		}

		for (let i = 0; i < newUsers.length; i++)
		{
			const newData = newUsers[i].data;
			const snap = snapshotArr[i];
			for (const field of USER_DATA_BAKED_FIELDS)
			{
				if (newData[field] !== snap[field])
				{
					return false;
				}
			}
		}

		return true;
	}

	function snapshotUsersContent(users)
	{
		const result = new Array(users.length);
		for (let i = 0; i < users.length; i++)
		{
			const src = users[i].data;
			const snap = {};
			for (const field of USER_DATA_BAKED_FIELDS)
			{
				snap[field] = src[field];
			}
			result[i] = snap;
		}
		return result;
	}

	function normalizeSearchQuery(query)
	{
		return typeof query === 'string' ? query.trim().toLowerCase() : '';
	}

	/**
	 * Client-side filter of the "Participants" tab by participant name (AC-007).
	 * Case-insensitive substring match; an empty/blank query keeps the whole list.
	 * Pure and non-mutating — used for the live search over the call's own userList.
	 *
	 * @param {Array<{name?: string}>} userList
	 * @param {string} query
	 * @return {Array<{name?: string}>}
	 */
	function filterParticipantsByName(userList, query)
	{
		if (!Array.isArray(userList))
		{
			return [];
		}

		const normalized = normalizeSearchQuery(query);
		if (normalized === '')
		{
			return userList;
		}

		return userList.filter((user) => String(user.name || '').toLowerCase().includes(normalized));
	}

	/**
	 * Owner/moderator test behind the ordering of the "Participants" tab (AC-005). Mirrors the web canon
	 * `BitrixCall#isPrivilegedUser` (call/install/js/call/core/src/engine/bitrix_call.js) step by
	 * step: the call initiator, the chat owner and the chat managers count as moderators. Those chat
	 * roles travel with the call in `associatedEntity.ownerId` / `associatedEntity.managerIds`, filled
	 * server-side by `call\Integration\Chat::toArray()`.
	 *
	 * Ids are compared numerically: the same participant arrives as a number from the call engine and
	 * as a string from the chat payload. An id that is not a positive number identifies nobody and is
	 * rejected up front.
	 *
	 * `resolveUserRole` (in production `CallUtil.getUserRoleByUserId`) is asked LAST and only as a
	 * fallback. What it can answer depends on the kind of call: `CCallUtil.updateUserData` fills the
	 * per-user role from `call.CallManager.getUsers`, which a legacy call does reach, while a JWT
	 * call never calls it and the cache stays empty there — so in a JWT call the chat roles above
	 * decide. Kept last for that reason, so the ordering does not change shape once signaling starts
	 * delivering roles of its own (the `got this from signaling in future` TODO in call/calls/engine).
	 *
	 * Injected dependencies only: no CallUtil, no BX, no provider import.
	 *
	 * @param {number|string} userId
	 * @param {?{
	 *     initiatorId: (number|string|undefined),
	 *     associatedEntity: ({ownerId: (number|string|undefined), managerIds: (Array|undefined)}|undefined),
	 * }} [call] the call this participant belongs to
	 * @param {?function(number): (string|undefined)} [resolveUserRole] per-user call role resolver
	 * @return {boolean}
	 */
	function isModeratorParticipant(userId, call, resolveUserRole)
	{
		const id = Number(userId);
		if (!Number.isFinite(id) || id <= 0)
		{
			return false;
		}

		const initiatorId = Number(call?.initiatorId) || 0;
		if (initiatorId > 0 && id === initiatorId)
		{
			return true;
		}

		const associatedEntity = call?.associatedEntity;
		const ownerId = Number(associatedEntity?.ownerId) || 0;
		if (ownerId > 0 && id === ownerId)
		{
			return true;
		}

		if (Array.isArray(associatedEntity?.managerIds)
			&& associatedEntity.managerIds.some((managerId) => Number(managerId) === id))
		{
			return true;
		}

		const role = typeof resolveUserRole === 'function' ? resolveUserRole(id) : undefined;

		return role === ParticipantRole.admin || role === ParticipantRole.manager;
	}

	/**
	 * Chat-moderator test behind the "Allow" button of the floor-request sheet. Deliberately narrower
	 * than `isModeratorParticipant`: only the chat owner (`associatedEntity.ownerId`) and the chat
	 * managers (`associatedEntity.managerIds`) count, the call initiator does not. The media server
	 * hands out the right to speak by the roles of the call token, and `JwtCall::getUserRoles()`
	 * (call/lib/JwtCall.php) builds those from the chat author and `getManagerList()` alone, the same
	 * rule as `Call::getUserRoles()`. An initiator who is neither owner nor manager therefore holds
	 * no right to speak of their own and still needs the button.
	 *
	 * Ids are compared numerically for the reason given in `isModeratorParticipant`: the same
	 * participant arrives as a number from the call engine and as a string from the chat payload.
	 *
	 * `resolveUserRole` (in production `CallUtil.getUserRoleByUserId`) is asked LAST and only as a
	 * fallback: in a legacy call the per-user role does reach the client, while in a JWT call (the
	 * only kind that has raised hands at all) nothing fills that cache and the chat fields decide.
	 *
	 * Injected dependencies only: no CallUtil, no BX, no provider import.
	 *
	 * @param {number|string} userId
	 * @param {?{
	 *     associatedEntity: ({ownerId: (number|string|undefined), managerIds: (Array|undefined)}|undefined),
	 * }} [call] the call this participant belongs to
	 * @param {?function(number): (string|undefined)} [resolveUserRole] per-user call role resolver
	 * @return {boolean}
	 */
	function isChatModeratorParticipant(userId, call, resolveUserRole)
	{
		const id = Number(userId);
		if (!Number.isFinite(id) || id <= 0)
		{
			return false;
		}

		const associatedEntity = call?.associatedEntity;
		const ownerId = Number(associatedEntity?.ownerId) || 0;
		if (ownerId > 0 && id === ownerId)
		{
			return true;
		}

		if (Array.isArray(associatedEntity?.managerIds)
			&& associatedEntity.managerIds.some((managerId) => Number(managerId) === id))
		{
			return true;
		}

		const role = typeof resolveUserRole === 'function' ? resolveUserRole(id) : undefined;

		return role === ParticipantRole.admin || role === ParticipantRole.manager;
	}

	/**
	 * Ordering for the "Participants" tab (AC-005): owner and moderators (ADMIN/MANAGER,
	 * i.e. `!isRegularUser`) go on top, everyone else follows alphabetically by name.
	 *
	 * The moderator test is injected so the ordering stays a pure, unit-testable
	 * function with no dependency on the global CallUtil. This is the list ordering
	 * only — the video-grid sort (`sortAllUsers`/`rankUsers`) is unrelated and untouched.
	 *
	 * Returns a new array; the input is not mutated. Ties are broken by the original
	 * index to keep the order stable across engines.
	 *
	 * @param {Array<{id: (number|string), name?: string}>} userList
	 * @param {(userId: (number|string)) => boolean} isModerator
	 * @return {Array<{id: (number|string), name?: string}>}
	 */
	function sortParticipantsForList(userList, isModerator)
	{
		if (!Array.isArray(userList))
		{
			return [];
		}

		const isModeratorFn = typeof isModerator === 'function' ? isModerator : () => false;

		return userList
			.map((user, index) => ({ user, index }))
			.sort((a, b) => {
				const aRank = isModeratorFn(a.user.id) ? 0 : 1;
				const bRank = isModeratorFn(b.user.id) ? 0 : 1;
				if (aRank !== bRank)
				{
					return aRank - bRank;
				}

				const byName = String(a.user.name || '').localeCompare(String(b.user.name || ''));
				if (byName !== 0)
				{
					return byName;
				}

				return a.index - b.index;
			})
			.map((entry) => entry.user);
	}

	/**
	 * A participant that has been invited and is still being dialed (AC-010).
	 *
	 * `Calling` is the only unambiguous dialing state: a provider peer reports it from the moment
	 * the invite goes out until the invitee answers, declines, is busy or stops responding.
	 * `Idle` and `Ready` deliberately do NOT count — a provider reuses both for a participant on
	 * the way out (a lost endpoint reports `Ready` for the connection-restore window and settles
	 * at `Idle`), so treating them as dialing would keep someone who already left in the list.
	 *
	 * @param {string} state one of BX.Call.UserState
	 * @return {boolean}
	 */
	function isDialingParticipant(state)
	{
		return state === ParticipantState.calling;
	}

	/**
	 * Whether a state change has to create a row for a participant this device has no model for yet
	 * (AC-010). A participant invited from this device gets their peer created locally, so the invite
	 * event is never replayed back here and the dialing state change is the only signal about them.
	 *
	 * Both halves matter: a participant who already has a model must not be registered again, and any
	 * state other than dialing belongs to somebody who either never entered the composition or is on
	 * the way out (`isDialingParticipant` explains why `Idle`/`Ready` are not dialing) — there is
	 * nothing to show for them.
	 *
	 * @param {string} state one of BX.Call.UserState
	 * @param {boolean} isKnownParticipant whether a model for this participant already exists
	 * @return {boolean}
	 */
	function shouldRegisterDialingParticipant(state, isKnownParticipant)
	{
		return !isKnownParticipant && isDialingParticipant(state);
	}

	/**
	 * Membership rule of the "N of M" indicator on the call screen: participants actually in the call
	 * plus the local one. Deliberately narrower than `isListedParticipant` — someone who is still
	 * being dialed has a row in the list but is not present in the call and must not be counted.
	 *
	 * @param {{state?: string, localUser?: boolean}} userModel
	 * @return {boolean}
	 */
	function isCountedParticipant(userModel)
	{
		if (!userModel)
		{
			return false;
		}

		return userModel.state === ParticipantState.connected || Boolean(userModel.localUser);
	}

	/**
	 * Membership rule of the "Participants" list: everyone counted as present, plus everyone still being
	 * dialed (AC-010). The video grid keeps its own rule (`connected`/`connecting`) and is not
	 * affected by this one.
	 *
	 * @param {{state?: string, localUser?: boolean}} userModel
	 * @return {boolean}
	 */
	function isListedParticipant(userModel)
	{
		if (!userModel)
		{
			return false;
		}

		return isCountedParticipant(userModel) || isDialingParticipant(userModel.state);
	}

	/**
	 * Composition behind the "N of M" indicator on the call screen.
	 *
	 * @param {Array<{state?: string, localUser?: boolean}>} userModels
	 * @return {Array<{state?: string, localUser?: boolean}>}
	 */
	function selectCountedParticipants(userModels)
	{
		return Array.isArray(userModels) ? userModels.filter(isCountedParticipant) : [];
	}

	/**
	 * Composition behind the "Participants" sheet.
	 *
	 * @param {Array<{state?: string, localUser?: boolean}>} userModels
	 * @return {Array<{state?: string, localUser?: boolean}>}
	 */
	function selectListedParticipants(userModels)
	{
		return Array.isArray(userModels) ? userModels.filter(isListedParticipant) : [];
	}

	/**
	 * Whether an open participants sheet has to be re-fed after a media-state update (AC-008). The
	 * sheet keeps its own copy of the list, so its indicators only need feeding when the state behind
	 * them actually changed; plain stream churn (renegotiation, resubscription) re-reports the same
	 * state and must not cost a re-render. A transition from or to an unknown state counts as a
	 * change — the row has nothing to show until the first report arrives.
	 *
	 * @param {*} previousState media state before the update
	 * @param {*} nextState media state after the update
	 * @return {boolean}
	 */
	function shouldRefreshParticipantsList(previousState, nextState)
	{
		return previousState !== nextState;
	}

	module.exports = {
		USER_DATA_BAKED_FIELDS,
		ParticipantState,
		ParticipantRole,
		sameViewableIds,
		sameUsersOrder,
		computeStreamSig,
		computeReactionBadgeSig,
		sameUsersContent,
		snapshotUsersContent,
		filterParticipantsByName,
		isModeratorParticipant,
		isChatModeratorParticipant,
		sortParticipantsForList,
		isDialingParticipant,
		shouldRegisterDialingParticipant,
		isCountedParticipant,
		isListedParticipant,
		selectCountedParticipants,
		selectListedParticipants,
		shouldRefreshParticipantsList,
	};
});
