/**
 * @module utils/dismiss/src/dismiss-store
 */
jn.define('utils/dismiss/src/dismiss-store', (require, exports, module) => {
	// Mirrors the server rule of Bitrix\Mobile\Internal\Dismiss\DismissCode: a code rejected
	// here would be rejected by the action anyway.
	const CODE_PATTERN = /^[\w-]{1,50}$/;
	// The backend keeps the same limit, so both sides evict the same code.
	const MAX_CODES = 200;
	const DismissPendingKind = {
		LOCAL: 'local',
		REMOTE: 'remote',
		CONFIRMED: 'confirmed',
	};

	/**
	 * @param {string} code
	 * @return {string|null} null when the code cannot be stored
	 */
	const normalizeCode = (code) => (CODE_PATTERN.test(code) ? code.toLowerCase() : null);

	const getDismissIdentity = () => {
		const domain = globalThis.currentDomain;
		const userId = Number(globalThis.env?.userId);

		return typeof domain === 'string' && domain !== '' && Number.isInteger(userId) && userId > 0
			? `${domain}:${userId}`
			: null
		;
	};

	const states = new Map();
	const buildCodes = (state) => [...new Set([...state.serverCodes, ...state.optimistic.keys()])].slice(-MAX_CODES);

	const getState = () => {
		const identity = getDismissIdentity();
		if (identity === null)
		{
			return null;
		}

		if (!states.has(identity))
		{
			states.set(identity, { codes: [], serverCodes: [], optimistic: new Map(), revision: 0, loaded: false });
		}

		return states.get(identity);
	};

	class DismissStore
	{
		/**
		 * @param {string[]} nextCodes
		 */
		static setCodes(nextCodes, revision = 0)
		{
			const state = getState();
			if (state === null || revision < state.revision)
			{
				return;
			}

			const normalizedCodes = nextCodes.map((code) => normalizeCode(code)).filter((code) => code !== null);
			state.revision = revision;
			state.serverCodes = normalizedCodes;
			for (const [code, pending] of state.optimistic)
			{
				if (
					normalizedCodes.includes(code)
					|| (pending.kind === DismissPendingKind.CONFIRMED && revision > pending.revision)
				)
				{
					state.optimistic.delete(code);
				}
			}
			state.codes = buildCodes(state);
			state.loaded = true;
		}

		static confirmCode(code, revision)
		{
			const normalized = normalizeCode(code);
			const state = getState();
			if (normalized === null || state === null || !Number.isInteger(revision) || revision < 0)
			{
				return;
			}

			const pending = state.optimistic.get(normalized);
			if (pending?.kind !== DismissPendingKind.REMOTE && pending?.kind !== DismissPendingKind.CONFIRMED)
			{
				return;
			}

			if (state.revision > revision && !state.serverCodes.includes(normalized))
			{
				state.optimistic.delete(normalized);
				state.codes = buildCodes(state);
			}
			else
			{
				state.optimistic.set(normalized, { kind: DismissPendingKind.CONFIRMED, revision });
			}
		}

		/**
		 * Forgets a dismissal of another context whose request failed; what this context closed itself
		 * and what the server confirmed stay.
		 *
		 * @param {string} code
		 */
		static dropRemote(code)
		{
			const normalized = normalizeCode(code);
			const state = getState();
			if (normalized === null || state?.optimistic.get(normalized)?.kind !== DismissPendingKind.REMOTE)
			{
				return;
			}

			state.optimistic.delete(normalized);
			state.codes = buildCodes(state);
		}

		/**
		 * @param {string} code
		 * @return {boolean} false when the code has not passed validation
		 */
		static addCode(code, source = DismissPendingKind.LOCAL)
		{
			const normalized = normalizeCode(code);
			const state = getState();

			if (normalized === null || state === null)
			{
				return false;
			}

			if (!state.codes.includes(normalized))
			{
				state.codes.push(normalized);
			}

			if (state.optimistic.get(normalized) === undefined || source === DismissPendingKind.LOCAL)
			{
				state.optimistic.set(normalized, { kind: source });
			}

			if (state.codes.length > MAX_CODES)
			{
				state.codes = state.codes.slice(-MAX_CODES);
				for (const pendingCode of state.optimistic.keys())
				{
					if (!state.codes.includes(pendingCode))
					{
						state.optimistic.delete(pendingCode);
					}
				}
			}

			return true;
		}

		/**
		 * @param {string} code
		 * @return {boolean}
		 */
		static hasCode(code)
		{
			const normalized = normalizeCode(code);

			return normalized !== null && (getState()?.codes.includes(normalized) ?? false);
		}

		/**
		 * @return {string[]}
		 */
		static getCodes()
		{
			return [...(getState()?.codes ?? [])];
		}

		/**
		 * @return {boolean}
		 */
		static isLoaded()
		{
			return getState()?.loaded ?? false;
		}

		static reset()
		{
			states.clear();
		}
	}

	module.exports = { DismissStore, DismissPendingKind, MAX_CODES, normalizeCode, getDismissIdentity };
});
