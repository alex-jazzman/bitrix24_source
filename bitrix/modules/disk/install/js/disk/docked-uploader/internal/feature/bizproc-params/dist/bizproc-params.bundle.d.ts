/* eslint-disable */
declare global {
	namespace BX.Disk.DockedUploaderInternal.Feature {
		type BizProcScenario = 'create' | 'edit';

		/**
		 * An active parameter set of one pair and the version it carries (AC-078). The version is
		 * client-only: the server neither stores nor checks it. Its single job is to say WHICH set
		 * a fixation applied, so a set changed mid-upload reaches exactly the files fixed after the
		 * change and never re-runs a workflow that already started (AC-049).
		 */
		type BizProcParameterSet = {
			parameters: Record<string, unknown>;
			version: number;
		};

		/**
		 * Opens the legacy collection UI (bizproc.workflow.starter, AC-050) and resolves the
		 * collected raw parameter set, or null when the user cancels. Injected by the commit
		 * trigger so this use-case stays UI-agnostic and testable - the production collector
		 * wires the legacy starter with the Disk workflow document descriptor.
		 */
		type BizProcCollector = () => Promise<Record<string, unknown> | null>;

		type BizProcCollectResult = {
			status: 'valid';
			parameters: Record<string, unknown>;
			version: number;
		} | {
			status: 'invalid';
			errors: BX.Disk.DockedUploaderInternal.Infrastructure.Service.BizProcValidationError[];
		} | {
			status: 'cancelled';
		};

		/** Sets of the session travelling between the tabs of one browser (P8.T3, AC-095). */
		type BizProcParamsMessage = {
			type: 'bizproc-params';
			tabId: string;
			sessionId: string;
			sets: BX.Disk.DockedUploaderInternal.Infrastructure.Service.StoredParameterSet[];
		} | {
			type: 'bizproc-params-reset';
			tabId: string;
		};

		const BizProcParams: BizProcParamsManager;
	}
}

type Listener = () => void;

/**
 * BizProc parameter sets of the uploader session (P8, AC-049/078/093/095).
 *
 * A set belongs to a (storage, scenario) pair - different storages autostart different
 * templates with different parameters - and carries a monotonic version that grows with
 * every successful save of THAT pair. The set a file commits with is read at the moment of
 * fixation, so a change made mid-upload applies to everything fixed after it and to nothing
 * fixed before (AC-078); other pairs are untouched.
 *
 * The sets live in the browser of the user (ADR 26-08-03): they survive a reload and reach
 * the neighbour tabs over the shared channel, but nothing found in storage or heard from a
 * neighbour is active on its own - it waits in `#restored` until validateParameters (API-03)
 * confirms it. The server is the arbiter of validity throughout; the client never decides it.
 *
 * Everything here ends with the session (AC-093): its boundary is the store's, and crossing
 * it clears the sets, their versions and the persisted record, so the first queue of the
 * next session determines its parameters afresh.
 */
declare class BizProcParamsManager {
	/** Fires after the session boundary cleared everything (the gate drops its caches too). */
	subscribeReset(listener: Listener): void;
	/** Fires when sets arrived from storage or a neighbour tab and await re-validation. */
	subscribeRestored(listener: Listener): void;
	/**
	 * Follows the session boundary the store keeps (AC-093) and resets on it exactly once:
	 * when the session this tab was collecting for has closed, or when a new one has opened
	 * since the last look. The first observation of a page decides nothing - a reload lands
	 * mid-session and its sets are adopted by {@see hydrate}.
	 *
	 * A boundary is only this tab's to act on if the tab was attached to the session it is
	 * leaving - it held sets of that session, or it saw the session open. The widget becomes
	 * visible before any session exists (a dropped folder shows it while it is still being
	 * traversed), so its first observation is `seq=N, closed`; the queue that follows opens
	 * the FIRST session of this tab, which is a birth and not a crossing. Treating it as one
	 * used to reset the sets of every neighbour tab of the browser over the shared channel.
	 */
	syncSession(): void;
	/** A valid set already collected for the pair (AC-078), or null if none yet. */
	getCollected(storageId: number, scenario: BX.Disk.DockedUploaderInternal.Feature.BizProcScenario): Record<string, unknown> | null;
	/** The active set of the pair with its version - what a fixation happening now applies. */
	getActive(storageId: number, scenario: BX.Disk.DockedUploaderInternal.Feature.BizProcScenario): BX.Disk.DockedUploaderInternal.Feature.BizProcParameterSet | null;
	/** Version of the pair's active set; 0 when it has none. */
	getVersion(storageId: number, scenario: BX.Disk.DockedUploaderInternal.Feature.BizProcScenario): number;
	/** Whether any pair of the session has a checked set - the `Change parameters` state. */
	hasActive(): boolean;
	/** Sets awaiting re-validation, in the order they were adopted. */
	getRestoredSets(): BX.Disk.DockedUploaderInternal.Infrastructure.Service.StoredParameterSet[];
	/**
	 * Collects (once per pair) and validates the parameter set. A cached valid set is
	 * reused without asking again; a cancelled collection yields `cancelled`.
	 *
	 * `target` only travels to the server, which authorizes the request by it. The set stays
	 * keyed by the pair alone: one set serves every target of its pair, and that is the whole
	 * point of collecting once per pair (AC-078).
	 */
	collect(storageId: number, scenario: BX.Disk.DockedUploaderInternal.Feature.BizProcScenario, required: string[], collector: BX.Disk.DockedUploaderInternal.Feature.BizProcCollector, target?: BX.Disk.DockedUploaderInternal.Infrastructure.Service.BizProcTarget): Promise<BX.Disk.DockedUploaderInternal.Feature.BizProcCollectResult>;
	/**
	 * Validates a collected set against the server (API-03) and, when the verdict is valid,
	 * makes it the active set of the pair under the NEXT version - a successful save is what
	 * moves the version, and it moves the version of that pair alone (AC-078). The set is
	 * persisted and broadcast so a reload and the neighbour tabs of this browser find it.
	 */
	validate(storageId: number, scenario: BX.Disk.DockedUploaderInternal.Feature.BizProcScenario, parameters: Record<string, unknown>, required: string[], target?: BX.Disk.DockedUploaderInternal.Infrastructure.Service.BizProcTarget): Promise<BX.Disk.DockedUploaderInternal.Feature.BizProcCollectResult>;
	/**
	 * Puts a restored set through validateParameters again (AC-095) and, on a valid verdict,
	 * activates it under the version it was saved with - it is the same set, not a new save,
	 * so the version does not move. A refused set stops waiting here and stays in the shared
	 * record: only the queues of ITS pair go on waiting, which is the caller's business (the
	 * gate), not this one's.
	 */
	revalidateRestored(storageId: number, scenario: BX.Disk.DockedUploaderInternal.Feature.BizProcScenario, required: string[], target?: BX.Disk.DockedUploaderInternal.Infrastructure.Service.BizProcTarget): Promise<boolean>;
	/**
	 * Adopts the persisted sets of the session at widget start (AC-095). The record is taken
	 * only when it names a queue this session still holds: that intersection is what tells a
	 * reload INSIDE a session from a fresh session that found leftovers of an old one (a tab
	 * killed exactly on the boundary), and the second must determine its parameters afresh.
	 * Nothing adopted is active - {@see revalidateRestored} is the only way in.
	 */
	hydrate(): void;
	/**
	 * Ends the session state (AC-093): sets, versions, the adopted records and the persisted
	 * envelope all go, and the subscribers (the gate's descriptor cache) go with them, so the
	 * next session asks the server afresh instead of inheriting a stale picture.
	 */
	reset(): void;
}

export {};
