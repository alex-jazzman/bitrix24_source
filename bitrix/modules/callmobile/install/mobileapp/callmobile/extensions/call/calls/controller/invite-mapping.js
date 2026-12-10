/**
 * @module call/calls/controller/invite-mapping
 */
jn.define('call/calls/controller/invite-mapping', (require, exports, module) => {
	/**
	 * Normalizes a raw participant id (a selector entity id or a call user-state key)
	 * to a positive integer, or null when it is not a usable user id. The transport
	 * layer expects numeric ids (`bitrix-jwt` does `parseInt` on every element), so the
	 * mapping is normalized to numbers up front.
	 *
	 * @param {number|string} rawId
	 * @return {number|null}
	 */
	function toUserId(rawId)
	{
		const id = parseInt(rawId, 10);

		return Number.isInteger(id) && id > 0 ? id : null;
	}

	/**
	 * Maps the `SocialNetworkUserSelector` `onClose(selectedEntity)` result — an array
	 * of `{ id, ... }` entities — to the numeric user ids to invite into the active call
	 * (AC-011 multiselect). Ids are normalized to positive integers and de-duplicated,
	 * and every id present in `excludeIds` (participants already in the call plus self)
	 * is dropped so nobody is re-invited.
	 *
	 * Pure and non-mutating so the mapping stays unit-testable without the controller.
	 *
	 * @param {Array<{id: (number|string)}>} selectedEntity
	 * @param {Array<number|string>} [excludeIds]
	 * @return {number[]} distinct positive-integer user ids, in selection order
	 */
	function mapSelectedEntityToUserIds(selectedEntity, excludeIds = [])
	{
		if (!Array.isArray(selectedEntity))
		{
			return [];
		}

		const excluded = new Set();
		(Array.isArray(excludeIds) ? excludeIds : []).forEach((rawId) => {
			const id = toUserId(rawId);
			if (id !== null)
			{
				excluded.add(id);
			}
		});

		const seen = new Set();
		const result = [];
		selectedEntity.forEach((entity) => {
			const id = toUserId(entity && entity.id);
			if (id !== null && !excluded.has(id) && !seen.has(id))
			{
				seen.add(id);
				result.push(id);
			}
		});

		return result;
	}

	/**
	 * Best-effort detection for the "not everyone was added" hint (SC-003): returns the
	 * invited ids that are absent from the call composition `composedIds` once the
	 * invite has settled. Drives a non-blocking toast when a user we asked to add never
	 * made it into the call (e.g. the invite REST failed before the provider created the
	 * peer).
	 *
	 * Limitation: the provider adds invited peers optimistically, and the server reports
	 * `call.Call.invite` as `?bool` (silent truncation), so server-side capping is not
	 * observable here — that stays a server gap; `onUsersLimitExceeded` remains the
	 * primary "over the limit" signal.
	 *
	 * @param {Array<number|string>} invitedIds
	 * @param {Array<number|string>} composedIds
	 * @return {number[]} distinct invited ids not found in the composition
	 */
	function getMissingInvitedUsers(invitedIds, composedIds)
	{
		if (!Array.isArray(invitedIds) || invitedIds.length === 0)
		{
			return [];
		}

		const composed = new Set();
		(Array.isArray(composedIds) ? composedIds : []).forEach((rawId) => {
			const id = toUserId(rawId);
			if (id !== null)
			{
				composed.add(id);
			}
		});

		const seen = new Set();
		const missing = [];
		invitedIds.forEach((rawId) => {
			const id = toUserId(rawId);
			if (id !== null && !composed.has(id) && !seen.has(id))
			{
				seen.add(id);
				missing.push(id);
			}
		});

		return missing;
	}

	/**
	 * Where the profile of a participant that just started ringing has to come from.
	 */
	const DialingUserDataSource = Object.freeze({
		// The call layout already holds a usable profile — nothing to do.
		ready: 'ready',
		// The shared cache holds it — hand it to the layout without a request.
		cache: 'cache',
		// Nobody holds it — ask the server.
		fetch: 'fetch',
	});

	/**
	 * Picks where the profile of a participant that just started ringing comes from.
	 *
	 * The call layout keeps its own profile store, separate from the shared user cache: a
	 * participant row reads the name and the avatar from the user model, and only the layout store
	 * fills it. So "the shared cache knows this participant" is not enough — with the cache alone
	 * the row still renders nameless, and the decision has to be made on what the layout itself
	 * holds. Being known to the cache only means the profile can be handed over locally instead of
	 * being fetched again.
	 *
	 * Pure and non-mutating so the branch choice stays unit-testable without the controller.
	 *
	 * @param {{name?: string}} [layoutUserData] profile the call layout already holds
	 * @param {{name?: string}} [cachedUserData] profile from the shared user cache
	 * @return {string} one of DialingUserDataSource
	 */
	function resolveDialingUserDataSource(layoutUserData, cachedUserData)
	{
		if (layoutUserData && layoutUserData.name)
		{
			return DialingUserDataSource.ready;
		}

		if (cachedUserData && cachedUserData.name)
		{
			return DialingUserDataSource.cache;
		}

		return DialingUserDataSource.fetch;
	}

	module.exports = {
		mapSelectedEntityToUserIds,
		getMissingInvitedUsers,
		DialingUserDataSource,
		resolveDialingUserDataSource,
	};
});
