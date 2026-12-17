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

	/**
	 * @param {unknown} term
	 * @return {number|null} Unix seconds of the term, null for a permanent dismissal
	 */
	const normalizeTerm = (term) => (Number.isInteger(term) && term > 0 ? term : null);

	/**
	 * PHP serializes an empty map as `[]` and a map whose codes are 0..n-1 alone as a list: the indexes are
	 * the codes. A term that is not positive whole seconds is dropped, so its code stays permanent: hiding an
	 * element longer is the safe side.
	 *
	 * @param {unknown} raw
	 * @return {Record<string, number>}
	 */
	const normalizeUntil = (raw) => {
		const until = {};
		if (raw === null || typeof raw !== 'object')
		{
			return until;
		}

		for (const [code, term] of Object.entries(raw))
		{
			const normalizedCode = normalizeCode(code);
			const normalizedTerm = normalizeTerm(term);
			if (normalizedCode !== null && normalizedTerm !== null)
			{
				until[normalizedCode] = normalizedTerm;
			}
		}

		return until;
	};

	/**
	 * @param {number|null} term
	 * @param {number} nowMs
	 * @return {boolean}
	 */
	const isInForce = (term, nowMs) => term === null || nowMs < term * 1000;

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
			states.set(identity, {
				codes: [],
				serverCodes: [],
				serverUntil: {},
				optimistic: new Map(),
				revision: 0,
				loaded: false,
			});
		}

		return states.get(identity);
	};

	// A pending dismissal is newer than the snapshot it stays next to, so its term wins.
	const getTerm = (state, code) => {
		const pending = state.optimistic.get(code);

		return pending === undefined ? (state.serverUntil[code] ?? null) : (pending.until ?? null);
	};

	class DismissStore
	{
		/**
		 * The terms of the server codes come from the snapshot as a whole: a newer revision wins.
		 *
		 * @param {string[]} nextCodes
		 * @param {number} [revision]
		 * @param {unknown} [until] terms of the dated codes, Unix seconds
		 */
		static setCodes(nextCodes, revision = 0, until = {})
		{
			const state = getState();
			if (state === null || revision < state.revision)
			{
				return;
			}

			const normalizedCodes = nextCodes.map((code) => normalizeCode(code)).filter((code) => code !== null);
			state.revision = revision;
			state.serverCodes = normalizedCodes;
			state.serverUntil = normalizeUntil(until);
			for (const [code, pending] of state.optimistic)
			{
				if (
					(pending.kind !== DismissPendingKind.LOCAL && normalizedCodes.includes(code))
					|| (pending.kind === DismissPendingKind.CONFIRMED && revision > pending.revision)
				)
				{
					state.optimistic.delete(code);
				}
			}
			state.codes = buildCodes(state);
			state.loaded = true;
		}

		/**
		 * @param {string} code
		 * @param {number} revision
		 * @param {number|null} [until]
		 * @param {symbol|null} [token] identity of the local write being acknowledged
		 */
		static confirmCode(code, revision, until = null, token = null)
		{
			const normalized = normalizeCode(code);
			const state = getState();
			if (normalized === null || state === null || !Number.isInteger(revision) || revision < 0)
			{
				return;
			}

			const pending = state.optimistic.get(normalized);
			const localConfirmed = pending?.kind === DismissPendingKind.LOCAL
				&& token !== null && pending.token === token;
			if (!localConfirmed
				&& pending?.kind !== DismissPendingKind.REMOTE && pending?.kind !== DismissPendingKind.CONFIRMED)
			{
				return;
			}

			if (state.revision > revision
				|| (localConfirmed && state.revision === revision && state.serverCodes.includes(normalized)))
			{
				state.optimistic.delete(normalized);
				state.codes = buildCodes(state);
			}
			else
			{
				state.optimistic.set(normalized, {
					kind: DismissPendingKind.CONFIRMED,
					revision,
					until: normalizeTerm(until),
				});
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
		 * A repeated code takes the term of the latest dismissal, permanent or dated.
		 *
		 * @param {string} code
		 * @param {string} [source]
		 * @param {number|null} [until]
		 * @param {symbol|null} [token] identity of the local write
		 * @return {boolean} false when the code has not passed validation
		 */
		static addCode(code, source = DismissPendingKind.LOCAL, until = null, token = null)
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

			const pending = state.optimistic.get(normalized);
			const term = normalizeTerm(until);
			if (pending === undefined || source === DismissPendingKind.LOCAL)
			{
				state.optimistic.set(normalized, { kind: source, until: term, token });
			}
			else if (pending.kind !== DismissPendingKind.LOCAL)
			{
				state.optimistic.set(normalized, { ...pending, until: term });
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
		 * An expired code stays in memory and is only hidden.
		 *
		 * @param {string} code
		 * @param {number} [nowMs] device clock
		 * @return {boolean}
		 */
		static hasCode(code, nowMs = Date.now())
		{
			const normalized = normalizeCode(code);
			const state = getState();

			return normalized !== null
				&& state !== null
				&& state.codes.includes(normalized)
				&& isInForce(getTerm(state, normalized), nowMs)
			;
		}

		/**
		 * @param {number} [nowMs] device clock
		 * @return {string[]} the codes in force
		 */
		static getCodes(nowMs = Date.now())
		{
			const state = getState();

			return state === null ? [] : state.codes.filter((code) => isInForce(getTerm(state, code), nowMs));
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

	module.exports = {
		DismissStore,
		DismissPendingKind,
		MAX_CODES,
		normalizeCode,
		normalizeTerm,
		normalizeUntil,
		getDismissIdentity,
	};
});
