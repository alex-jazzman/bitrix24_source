/* eslint-disable */
/**
 * Everything one uploader session persists: its own identity, the queues known to it and
 * its sets. The queue ids are what tells a reload of a LIVE session from a fresh session
 * that merely found leftovers - see {@see BizProcParamsStoreService.read}.
 */
type StoredSession = {
	sessionId: string;
	queueIds: string[];
	sets: StoredParameterSet[];
};

/**
 * One stored parameter set: the (storage, scenario) pair it belongs to, its values and its
 * version. The pair travels inside the record rather than in a composite key, so nothing
 * downstream has to parse a key back into its members.
 */
type StoredParameterSet = {
	storageId: number;
	scenario: string;
	parameters: Record<string, unknown>;
	version: number;
};

declare namespace BX.Disk.DockedUploaderInternal.Infrastructure.Service {
	const BizProcParamsStore: BizProcParamsStoreService;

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
	class BizProcParamsStoreService {
		read(): StoredSession | null;
		/**
		 * Writes what THIS tab knows into the record it shares with every other tab of the browser
		 * (AC-095). One user has one record, so a write may not deny what a neighbour put there: it
		 * is merged, not replaced. Sets are merged by their pair - the higher version wins, and an
		 * equal one goes to the writer, whose set the server has just confirmed - and the queue ids
		 * are unioned, so the record keeps naming the queues of every live tab and a reload still
		 * recognizes it as its own.
		 */
		write(session: StoredSession): void;
		clear(): void;
	}

	/**
	 * Narrows one set field by field, dropping anything that does not match. Exported because
	 * the sets also arrive over the cross-tab channel, and a record written by another release
	 * of another tab deserves the same narrowing there as one read back from storage.
	 */
	function normalizeSet(raw: unknown): StoredParameterSet | null;
}
