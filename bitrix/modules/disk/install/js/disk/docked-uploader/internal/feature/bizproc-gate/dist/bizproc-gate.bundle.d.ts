/* eslint-disable */
declare global {
	namespace BX.Disk.DockedUploaderInternal.Feature {
		/**
		 * Opens the drawer for a pair. `values` prefills it with the set in force right now, which
		 * is what makes `Change parameters` open the same drawer with the current values (AC-078)
		 * instead of an empty form.
		 */
		type OpenBizProcDrawer = (descriptors: BX.Disk.DockedUploaderInternal.Infrastructure.Service.AutoStartParameters, values?: Record<string, unknown>) => BizProcDrawerHandle;

		/**
		 * Structural handle over the collection drawer, injected as a factory so the feature stays
		 * free of the component layer (the application wires the real bizproc-drawer). Mirrors
		 * BizProcDrawerHandle of the component one-to-one.
		 */
		type BizProcDrawerHandle = {
			waitForContinue: () => Promise<Record<string, unknown> | null>;
			showErrors: (errors: BX.Disk.DockedUploaderInternal.Infrastructure.Service.BizProcValidationError[]) => void;
			close: () => void;
		};

		/**
		 * Outcome of the gate: `collected` when a server-valid set is in force for the pair (freshly
		 * collected, reused or restored and re-validated), `cancelled` when the user closed the
		 * drawer without one, `not-required` when no collection was due (no storage, no autostart
		 * parameters, or a fetch failure). Callers that drive a transfer after the gate act on
		 * everything but `cancelled` - a declined collection starts nothing (AC-096).
		 */
		type BizProcGateOutcome = 'collected' | 'cancelled' | 'not-required';

		/** Outcome of `Change parameters`: `saved` when a new version became active (AC-078). */
		type BizProcChangeOutcome = 'saved' | 'cancelled' | 'not-required';

		const BizProcGate: BizProcGateManager;

		/**
		 * The autostart scenario of the enqueue commit: a freshly enqueued element always creates
		 * a new file (the docked enqueue never carries a targetFileId), so it is `create`. The
		 * `edit` scenario is reached only through a resolved replace / a version element - derived
		 * per element by {@see bizProcScenarioForItem}.
		 */
		function bizProcScenario(): BX.Disk.DockedUploaderInternal.Feature.BizProcScenario;

		/**
		 * The autostart scenario of a specific element's deferred commit: `edit` when it commits a
		 * new version onto an existing file (a resolved replace / direct version upload - it carries
		 * a targetFileId), `create` otherwise. The byte-less retry re-commit reads this so a version
		 * row failed for missing parameters is re-committed with the Edit-event set, not the Create
		 * one (SC-012 #1) - the two live under different (storage, scenario) pair keys.
		 */
		function bizProcScenarioForItem(item: {
			targetFileId?: number | null;
		}): BX.Disk.DockedUploaderInternal.Feature.BizProcScenario;

		/**
		 * The target of an element's own commit, as the server needs it to authorize the parameter
		 * calls: the folder a new file lands in, the file a version is written onto. Both are handed
		 * over as the element carries them - an element awaiting a manual Replace has only the folder
		 * its name collides in, and the server answers that one by the folder.
		 */
		function bizProcTargetForItem(item: {
			targetFolderId?: number | null;
			targetFileId?: number | null;
		}): BX.Disk.DockedUploaderInternal.Infrastructure.Service.BizProcTarget;
	}
}

/**
 * Blocking BizProc parameter gate on the enqueue path (P3.T4 / P8, SC-012). Before the
 * transport starts, for the (storage, scenario) pair it asks the server whether any autostart
 * template requires parameters (API-05, cached once per pair and target per session) and, if
 * so, blocks on the own drawer until the user fills a server-valid set or declines.
 *
 * Every call carries the target of the commit it is preparing, because that is what the server
 * authorizes both parameter actions by. It decides who may ask and never what is asked for:
 * the descriptors and the set belong to the pair.
 *
 * Declining is not an error and never was the user's fault (AC-096): nothing is cached, the
 * transfer does not start, no element is failed and the queues of THAT pair alone go on
 * waiting with the button still there - the queues whose sets are ready keep working
 * (AC-051/063). The wait ends only when the user fills the set, cancels the queue, or the
 * 24 h cleanup takes it; the client arms no deadline of its own.
 *
 * The verdict on a set is always the server's (API-03): Continue always submits, an invalid
 * set keeps the drawer open with the errors highlighted, and a set restored from the browser
 * or heard from a neighbour tab is re-validated before it may be used (AC-095).
 */
declare class BizProcGateManager {
	constructor();
	ensureCollected(storageId: number | null, scenario: BX.Disk.DockedUploaderInternal.Feature.BizProcScenario, openDrawer: BX.Disk.DockedUploaderInternal.Feature.OpenBizProcDrawer, target?: BX.Disk.DockedUploaderInternal.Infrastructure.Service.BizProcTarget): Promise<BX.Disk.DockedUploaderInternal.Feature.BizProcGateOutcome>;
	/**
	 * `Change parameters` (AC-078): the same drawer, opened with the values in force, and a
	 * save that makes a NEW version active. It applies to every file of its pair fixed after
	 * the save - including the ones already transferring, because the set is read at fixation
	 * - and touches no other pair. Declining changes nothing: the previous version stays
	 * active and no error is created (AC-096).
	 */
	changeParameters(storageId: number | null, scenario: BX.Disk.DockedUploaderInternal.Feature.BizProcScenario, openDrawer: BX.Disk.DockedUploaderInternal.Feature.OpenBizProcDrawer, target?: BX.Disk.DockedUploaderInternal.Infrastructure.Service.BizProcTarget): Promise<BX.Disk.DockedUploaderInternal.Feature.BizProcChangeOutcome>;
	/**
	 * Adopts the sets the browser kept for this session at widget start (AC-095). Until the
	 * server has confirmed one, the queues of its pair wait - and a set it refuses leaves
	 * exactly those queues waiting, with everything else working on.
	 */
	hydrate(): Promise<void>;
	/**
	 * Re-validates every set awaiting a verdict (restored from storage or heard from a
	 * neighbour tab). The pairs wait while their verdict is out, so nothing commits with a
	 * set the server has not confirmed in this session.
	 */
	adoptRestored(): Promise<void>;
	/** Whether the pair has no set in force and its queues are therefore held back. */
	isWaiting(storageId: number | null, scenario: BX.Disk.DockedUploaderInternal.Feature.BizProcScenario): boolean;
	/** Follows the session boundary without a collection of its own (the widget watcher). */
	syncSession(): void;
	/**
	 * Publishes what the banner reads: the queues held back for a set that is not ready and
	 * the queues whose pairs already have one. Kept in the store because the banner has to
	 * react to it; the pair bookkeeping itself never leaves this feature.
	 */
	publishQueueState(): void;
	/**
	 * The (storage, scenario) pairs of a queue's live elements, each listed once, and for each
	 * one the target of the first element that named it - what a call for that pair is
	 * authorized against.
	 */
	pairsOfQueue(queueId: string): Array<{
		storageId: number;
		scenario: BX.Disk.DockedUploaderInternal.Feature.BizProcScenario;
		target: BX.Disk.DockedUploaderInternal.Infrastructure.Service.BizProcTarget;
	}>;
	/** Clears the per-session descriptor cache and the waits (a new session asks afresh). */
	reset(): void;
}

export {};
