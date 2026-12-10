import { Loc, Type } from 'main.core';

const KEY_PREFIX = 'bx-disk-docked-uploader-bizproc-params:';

/**
 * One stored parameter set: the (storage, scenario) pair it belongs to, its values and its
 * version. The pair travels inside the record rather than in a composite key, so nothing
 * downstream has to parse a key back into its members.
 */
export type StoredParameterSet = {
	storageId: number;
	scenario: string;
	parameters: Record<string, unknown>;
	version: number;
};

/**
 * Everything one uploader session persists: its own identity, the queues known to it and
 * its sets. The queue ids are what tells a reload of a LIVE session from a fresh session
 * that merely found leftovers - see {@see BizProcParamsStoreService.read}.
 */
export type StoredSession = {
	sessionId: string;
	queueIds: string[];
	sets: StoredParameterSet[];
};

/**
 * Narrows one set field by field, dropping anything that does not match. Exported because
 * the sets also arrive over the cross-tab channel, and a record written by another release
 * of another tab deserves the same narrowing there as one read back from storage.
 */
export function normalizeSet(raw: unknown): StoredParameterSet | null
{
	const candidate = (raw ?? {}) as Partial<StoredParameterSet>;
	if (!Type.isNumber(candidate.storageId) || !Type.isStringFilled(candidate.scenario))
	{
		return null;
	}

	if (!Type.isPlainObject(candidate.parameters) || !Type.isNumber(candidate.version))
	{
		return null;
	}

	return {
		storageId: candidate.storageId,
		scenario: candidate.scenario,
		parameters: candidate.parameters,
		version: candidate.version,
	};
}

// The identity of a set inside the record: the pair it belongs to, spelled exactly as the
// feature layer keys its own map by.
function pairKey(set: StoredParameterSet): string
{
	return `${set.storageId}:${set.scenario}`;
}

// Anything read back was written by another tab (or another release), so it is narrowed
// field by field and a record that does not match is dropped rather than trusted.
function normalize(raw: unknown): StoredSession | null
{
	const candidate = (raw ?? {}) as Partial<StoredSession>;
	if (!Type.isStringFilled(candidate.sessionId))
	{
		return null;
	}

	const sets: StoredParameterSet[] = [];
	(Array.isArray(candidate.sets) ? candidate.sets : []).forEach((rawSet) => {
		const set = normalizeSet(rawSet);
		if (set !== null)
		{
			sets.push(set);
		}
	});

	return {
		sessionId: candidate.sessionId,
		queueIds: Array.isArray(candidate.queueIds)
			? candidate.queueIds.filter((queueId): queueId is string => Type.isStringFilled(queueId))
			: [],
		sets,
	};
}

/**
 * Client-side persistence of the BizProc parameter sets of the current uploader session
 * (P8.T3, AC-095). The values live in the browser of the user and nowhere else: the server
 * stores no parameter values (ADR 26-08-03) and stays the arbiter through validateParameters,
 * which every restored set passes again before it may be applied.
 *
 * localStorage is origin-scoped, so a foreign portal never sees these records; the user is
 * named in the key on top of that, so two accounts on one browser do not share sets. Every
 * operation is best-effort - private mode, a full storage or a corrupted record degrade to
 * "nothing restored", which only means the user fills the parameters again.
 */
class BizProcParamsStoreService
{
	read(): StoredSession | null
	{
		try
		{
			const raw = window.localStorage.getItem(this.#key());

			return raw === null ? null : normalize(JSON.parse(raw));
		}
		catch
		{
			return null;
		}
	}

	/**
	 * Writes what THIS tab knows into the record it shares with every other tab of the browser
	 * (AC-095). One user has one record, so a write may not deny what a neighbour put there: it
	 * is merged, not replaced. Sets are merged by their pair - the higher version wins, and an
	 * equal one goes to the writer, whose set the server has just confirmed - and the queue ids
	 * are unioned, so the record keeps naming the queues of every live tab and a reload still
	 * recognizes it as its own.
	 */
	write(session: StoredSession): void
	{
		try
		{
			window.localStorage.setItem(this.#key(), JSON.stringify(this.#merge(session)));
		}
		catch
		{
			// A blocked or full storage costs the reload-survival of the sets, nothing else.
		}
	}

	clear(): void
	{
		try
		{
			window.localStorage.removeItem(this.#key());
		}
		catch
		{
			// Same as above: a record left behind is dropped on the next read anyway, because
			// its queues no longer belong to any live session.
		}
	}

	// The record as it will stand after this write. A record that cannot be read back is not a
	// record: nothing survives the narrowing, so the incoming session is written as it is. The
	// identity stays the writer's, as it was before the merge - the tabs of one session settle
	// on one identity over the channel anyway.
	#merge(session: StoredSession): StoredSession
	{
		const stored = this.read();
		if (stored === null)
		{
			return session;
		}

		const sets: Map<string, StoredParameterSet> = new Map();
		stored.sets.forEach((set) => sets.set(pairKey(set), set));
		session.sets.forEach((set) => {
			const kept = sets.get(pairKey(set));
			if (kept === undefined || set.version >= kept.version)
			{
				sets.set(pairKey(set), set);
			}
		});

		return {
			sessionId: session.sessionId,
			queueIds: [...new Set([...stored.queueIds, ...session.queueIds])],
			sets: [...sets.values()],
		};
	}

	#key(): string
	{
		return `${KEY_PREFIX}${Loc.getMessage('USER_ID') ?? '0'}`;
	}
}

export const BizProcParamsStore = new BizProcParamsStoreService();
