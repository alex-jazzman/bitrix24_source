import {
	BizProcService,
	type AutoStartParameters,
	type BizProcTarget,
	type BizProcValidationError,
} from 'disk.docked-uploader.internal.infrastructure.service.bizproc-service';
import {
	BizProcParams,
	type BizProcCollectResult,
	type BizProcScenario,
} from 'disk.docked-uploader.internal.feature.bizproc-params';
import { DisplayStatus } from 'disk.docked-uploader.internal.const.status';
import { ItemType, useQueueStore, type ItemView, type QueueView } from 'disk.docked-uploader.internal.model';

/**
 * Structural handle over the collection drawer, injected as a factory so the feature stays
 * free of the component layer (the application wires the real bizproc-drawer). Mirrors
 * BizProcDrawerHandle of the component one-to-one.
 */
export type BizProcDrawerHandle = {
	waitForContinue: () => Promise<Record<string, unknown> | null>;
	showErrors: (errors: BizProcValidationError[]) => void;
	close: () => void;
};

/**
 * Opens the drawer for a pair. `values` prefills it with the set in force right now, which
 * is what makes `Change parameters` open the same drawer with the current values (AC-078)
 * instead of an empty form.
 */
export type OpenBizProcDrawer = (
	descriptors: AutoStartParameters,
	values?: Record<string, unknown>,
) => BizProcDrawerHandle;

/**
 * Outcome of the gate: `collected` when a server-valid set is in force for the pair (freshly
 * collected, reused or restored and re-validated), `cancelled` when the user closed the
 * drawer without one, `not-required` when no collection was due (no storage, no autostart
 * parameters, or a fetch failure). Callers that drive a transfer after the gate act on
 * everything but `cancelled` - a declined collection starts nothing (AC-096).
 */
export type BizProcGateOutcome = 'collected' | 'cancelled' | 'not-required';

/** Outcome of `Change parameters`: `saved` when a new version became active (AC-078). */
export type BizProcChangeOutcome = 'saved' | 'cancelled' | 'not-required';

// Item statuses that keep no pair of their own any more: whatever their pair waits for, a
// finished element is not waiting for it.
const TERMINAL_ITEM_STATUSES = new Set<string>([DisplayStatus.Success, DisplayStatus.Cancelled]);

// Both published lists are built in queue order, so equality is positional.
function sameList(current: string[], next: string[]): boolean
{
	return current.length === next.length && current.every((queueId, index) => queueId === next[index]);
}

/**
 * The autostart scenario of the enqueue commit: a freshly enqueued element always creates
 * a new file (the docked enqueue never carries a targetFileId), so it is `create`. The
 * `edit` scenario is reached only through a resolved replace / a version element - derived
 * per element by {@see bizProcScenarioForItem}.
 */
export function bizProcScenario(): BizProcScenario
{
	return 'create';
}

/**
 * The autostart scenario of a specific element's deferred commit: `edit` when it commits a
 * new version onto an existing file (a resolved replace / direct version upload - it carries
 * a targetFileId), `create` otherwise. The byte-less retry re-commit reads this so a version
 * row failed for missing parameters is re-committed with the Edit-event set, not the Create
 * one (SC-012 #1) - the two live under different (storage, scenario) pair keys.
 */
export function bizProcScenarioForItem(item: { targetFileId?: number | null }): BizProcScenario
{
	return (item.targetFileId ?? 0) > 0 ? 'edit' : 'create';
}

/**
 * The target of an element's own commit, as the server needs it to authorize the parameter
 * calls: the folder a new file lands in, the file a version is written onto. Both are handed
 * over as the element carries them - an element awaiting a manual Replace has only the folder
 * its name collides in, and the server answers that one by the folder.
 */
export function bizProcTargetForItem(
	item: { targetFolderId?: number | null; targetFileId?: number | null },
): BizProcTarget
{
	return { targetFolderId: item.targetFolderId ?? 0, targetFileId: item.targetFileId ?? 0 };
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
class BizProcGateManager
{
	// Keyed by the pair AND the target, because the target is what authorizes the API-05 call:
	// the server answers the descriptors of the pair only to a caller who may write the object
	// named, so an answer earned by one target is not an answer for another. The sets and the
	// waits below stay keyed by the pair alone - one set serves every target of its pair.
	#descriptorsByTarget: Map<string, AutoStartParameters> = new Map();
	// Pairs with no set in force: a declined collection, or a restored set the server refused.
	// Only the queues holding an element of such a pair wait (AC-051/063/095).
	#waitingPairs: Set<string> = new Set();
	// Collections in flight, one per pair. The page under the drawer stays interactive, so a
	// second pick into the SAME pair happens routinely - and it must not open a second drawer:
	// the slider manager refuses a second slider of the same url and registers no events for
	// it, so the second caller would wait for a close that never fires. One drawer decides for
	// both callers - the pair is one and the set is one. This holds for two picks aimed at
	// DIFFERENT folders of one storage as well: the target decides who may ask, never what is
	// asked for, so the round already running answers the second caller too.
	#collectingByPair: Map<string, Promise<BizProcGateOutcome>> = new Map();

	constructor()
	{
		// The session boundary clears the sets; the descriptor cache of API-05 must go with
		// them, or the new session would inherit a stale picture of what is even required.
		BizProcParams.subscribeReset(() => {
			this.reset();
		});
		// Sets adopted from the persisted session or from a neighbour tab are re-validated
		// here, because the waiting they lift is this feature's bookkeeping.
		BizProcParams.subscribeRestored(() => {
			void this.adoptRestored();
		});
	}

	async ensureCollected(
		storageId: number | null,
		scenario: BizProcScenario,
		openDrawer: OpenBizProcDrawer,
		target?: BizProcTarget,
	): Promise<BizProcGateOutcome>
	{
		if (storageId === null || storageId <= 0)
		{
			return 'not-required';
		}

		const key = this.#key(storageId, scenario);
		const running = this.#collectingByPair.get(key);
		if (running !== undefined)
		{
			return running;
		}

		const collection = this.#collect(storageId, scenario, openDrawer, target).finally(() => {
			this.#collectingByPair.delete(key);
		});
		this.#collectingByPair.set(key, collection);

		return collection;
	}

	/**
	 * `Change parameters` (AC-078): the same drawer, opened with the values in force, and a
	 * save that makes a NEW version active. It applies to every file of its pair fixed after
	 * the save - including the ones already transferring, because the set is read at fixation
	 * - and touches no other pair. Declining changes nothing: the previous version stays
	 * active and no error is created (AC-096).
	 */
	async changeParameters(
		storageId: number | null,
		scenario: BizProcScenario,
		openDrawer: OpenBizProcDrawer,
		target?: BizProcTarget,
	): Promise<BizProcChangeOutcome>
	{
		if (storageId === null || storageId <= 0)
		{
			return 'not-required';
		}

		BizProcParams.syncSession();
		const descriptors = await this.#fetchDescriptors(storageId, scenario, target);
		if (descriptors === null || !descriptors.hasParameters || descriptors.required.length === 0)
		{
			return 'not-required';
		}

		const current = BizProcParams.getActive(storageId, scenario);
		const outcome = await this.#runDrawer(
			storageId,
			scenario,
			descriptors,
			openDrawer,
			target,
			current?.parameters ?? {},
		);
		if (outcome === 'cancelled')
		{
			return 'cancelled';
		}

		this.#stopWaiting(storageId, scenario);

		return 'saved';
	}

	/**
	 * Adopts the sets the browser kept for this session at widget start (AC-095). Until the
	 * server has confirmed one, the queues of its pair wait - and a set it refuses leaves
	 * exactly those queues waiting, with everything else working on.
	 */
	async hydrate(): Promise<void>
	{
		BizProcParams.hydrate();
		await this.adoptRestored();
	}

	/**
	 * Re-validates every set awaiting a verdict (restored from storage or heard from a
	 * neighbour tab). The pairs wait while their verdict is out, so nothing commits with a
	 * set the server has not confirmed in this session.
	 */
	async adoptRestored(): Promise<void>
	{
		const pending = BizProcParams.getRestoredSets();
		if (pending.length === 0)
		{
			return;
		}

		pending.forEach((set) => {
			this.#waitingPairs.add(this.#key(set.storageId, set.scenario as BizProcScenario));
		});
		this.publishQueueState();

		for (const set of pending)
		{
			const scenario = set.scenario as BizProcScenario;
			// The required list is the server's to know (it never trusts the client's), so a
			// re-validation outside a drawer flow asks with none. The target it does have to
			// name is taken off a live element of the very pair: the set is about to serve
			// that element's commit, so its object is the one to be authorized against.
			// eslint-disable-next-line no-await-in-loop
			const valid = await BizProcParams.revalidateRestored(
				set.storageId,
				scenario,
				[],
				this.#targetOfPair(set.storageId, scenario),
			);
			// A refused set holds the pair back only if the pair has nothing else to commit
			// with: when a set of an earlier version is still in force (a neighbour saved a
			// newer one and the server turned it down), the queues are blocked by nothing and
			// must not be shown the `Fill in parameters` button.
			if (valid || BizProcParams.getActive(set.storageId, scenario) !== null)
			{
				this.#waitingPairs.delete(this.#key(set.storageId, scenario));
			}
		}

		this.publishQueueState();
	}

	/** Whether the pair has no set in force and its queues are therefore held back. */
	isWaiting(storageId: number | null, scenario: BizProcScenario): boolean
	{
		return storageId !== null && this.#waitingPairs.has(this.#key(storageId, scenario));
	}

	/** Follows the session boundary without a collection of its own (the widget watcher). */
	syncSession(): void
	{
		BizProcParams.syncSession();
	}

	/**
	 * Publishes what the banner reads: the queues held back for a set that is not ready and
	 * the queues whose pairs already have one. Kept in the store because the banner has to
	 * react to it; the pair bookkeeping itself never leaves this feature.
	 */
	publishQueueState(): void
	{
		const store = useQueueStore();
		const waiting: string[] = [];
		const active: string[] = [];
		store.queueList.forEach((queue: QueueView) => {
			let queueWaits = false;
			let queueHasActive = false;
			queue.itemIds.forEach((itemId: string) => {
				const item = store.getItem(itemId);
				if (item === undefined || item.type !== ItemType.File || TERMINAL_ITEM_STATUSES.has(item.displayStatus))
				{
					return;
				}

				const storageId = item.storageId ?? store.context.storageId;
				if (storageId === null)
				{
					return;
				}

				const scenario = bizProcScenarioForItem(item);
				if (this.isWaiting(storageId, scenario))
				{
					queueWaits = true;
				}
				else if (BizProcParams.getActive(storageId, scenario) !== null)
				{
					queueHasActive = true;
				}
			});

			if (queueWaits)
			{
				waiting.push(queue.queueId);
			}
			else if (queueHasActive)
			{
				active.push(queue.queueId);
			}
		});

		// Both lists are read reactively by the panel, so a write of the same content would
		// repaint it for nothing - and the common case here is exactly that (two empty lists
		// that were already empty).
		if (sameList(store.bizProcWaitingQueueIds, waiting) && sameList(store.bizProcActiveQueueIds, active))
		{
			return;
		}

		store.setBizProcQueueState(waiting, active);
	}

	/**
	 * The (storage, scenario) pairs of a queue's live elements, each listed once, and for each
	 * one the target of the first element that named it - what a call for that pair is
	 * authorized against.
	 */
	pairsOfQueue(queueId: string): Array<{ storageId: number; scenario: BizProcScenario; target: BizProcTarget }>
	{
		const store = useQueueStore();
		const queue = store.getQueue(queueId);
		if (queue === undefined)
		{
			return [];
		}

		const pairs: Map<string, { storageId: number; scenario: BizProcScenario; target: BizProcTarget }> = new Map();
		queue.itemIds.forEach((itemId: string) => {
			const item = store.getItem(itemId);
			if (item === undefined || item.type !== ItemType.File)
			{
				return;
			}

			const storageId = item.storageId ?? store.context.storageId;
			if (storageId === null)
			{
				return;
			}

			const scenario = bizProcScenarioForItem(item);
			const key = this.#key(storageId, scenario);
			if (!pairs.has(key))
			{
				pairs.set(key, { storageId, scenario, target: bizProcTargetForItem(item) });
			}
		});

		return [...pairs.values()];
	}

	/** Clears the per-session descriptor cache and the waits (a new session asks afresh). */
	reset(): void
	{
		this.#descriptorsByTarget.clear();
		this.#waitingPairs.clear();
		// The banner reads the published lists, so they must not outlive the waits they name.
		this.publishQueueState();
	}

	// One round of collection for a pair, run under the in-flight entry of `ensureCollected`.
	async #collect(
		storageId: number,
		scenario: BizProcScenario,
		openDrawer: OpenBizProcDrawer,
		target?: BizProcTarget,
	): Promise<BizProcGateOutcome>
	{
		BizProcParams.syncSession();
		// Already in force for this pair this session - reuse it, never ask twice (AC-078).
		if (BizProcParams.getActive(storageId, scenario) !== null)
		{
			this.#stopWaiting(storageId, scenario);

			return 'collected';
		}

		const descriptors = await this.#fetchDescriptors(storageId, scenario, target);
		// A disabled/absent BizProc or a fetch failure leaves the commit unblocked: the
		// dependency is optional, and the server enforcement is the backstop either way.
		if (descriptors === null || !descriptors.hasParameters || descriptors.required.length === 0)
		{
			this.#stopWaiting(storageId, scenario);

			return 'not-required';
		}

		// A set the browser kept from before the reload is not trusted on sight: the server
		// re-validates it, and only its verdict lets the transfer through (AC-095).
		if (await BizProcParams.revalidateRestored(storageId, scenario, descriptors.required, target))
		{
			this.#stopWaiting(storageId, scenario);

			return 'collected';
		}

		const outcome = await this.#runDrawer(storageId, scenario, descriptors, openDrawer, target);
		if (outcome === 'cancelled')
		{
			this.#startWaiting(storageId, scenario);

			return 'cancelled';
		}

		this.#stopWaiting(storageId, scenario);

		return 'collected';
	}

	// Drives the drawer until the server accepts the set or the user declines it. `values`
	// prefills the form and marks the round a CHANGE: a first collection goes through the
	// cache-aware use-case, while a change starts with a set already in force and must not be
	// answered back with it - it validates what the user typed.
	async #runDrawer(
		storageId: number,
		scenario: BizProcScenario,
		descriptors: AutoStartParameters,
		openDrawer: OpenBizProcDrawer,
		target?: BizProcTarget,
		values?: Record<string, unknown>,
	): Promise<'collected' | 'cancelled'>
	{
		const drawer = openDrawer(descriptors, values);
		const collector = (): Promise<Record<string, unknown> | null> => drawer.waitForContinue();
		const submit = (): Promise<BizProcCollectResult> => (values === undefined
			? BizProcParams.collect(storageId, scenario, descriptors.required, collector, target)
			: this.#submitChange(storageId, scenario, descriptors.required, collector, target));

		try
		{
			let outcome = await submit();
			while (outcome.status === 'invalid')
			{
				drawer.showErrors(outcome.errors);
				// eslint-disable-next-line no-await-in-loop
				outcome = await submit();
			}

			return outcome.status === 'valid' ? 'collected' : 'cancelled';
		}
		finally
		{
			drawer.close();
		}
	}

	// One round of a change: what the user typed, judged by the server, saved as the next
	// version of the pair.
	async #submitChange(
		storageId: number,
		scenario: BizProcScenario,
		required: string[],
		collector: () => Promise<Record<string, unknown> | null>,
		target?: BizProcTarget,
	): Promise<BizProcCollectResult>
	{
		const parameters = await collector();
		if (parameters === null)
		{
			return { status: 'cancelled' };
		}

		return BizProcParams.validate(storageId, scenario, parameters, required, target);
	}

	#startWaiting(storageId: number, scenario: BizProcScenario): void
	{
		this.#waitingPairs.add(this.#key(storageId, scenario));
		this.publishQueueState();
	}

	#stopWaiting(storageId: number, scenario: BizProcScenario): void
	{
		this.#waitingPairs.delete(this.#key(storageId, scenario));
		this.publishQueueState();
	}

	// One API-05 request per (storage, scenario, target) per session: the descriptors belong to
	// the pair, but the answer was earned by the target that asked for it, so another target of
	// the same pair asks on its own behalf. null on a service error - a refused target among
	// them, which leaves the gate open for that call and nothing cached.
	async #fetchDescriptors(
		storageId: number,
		scenario: BizProcScenario,
		target?: BizProcTarget,
	): Promise<AutoStartParameters | null>
	{
		const key = this.#targetKey(storageId, scenario, target);
		const cached = this.#descriptorsByTarget.get(key);
		if (cached !== undefined)
		{
			return cached;
		}

		const [error, result] = await BizProcService.getAutoStartParameters({ storageId, scenario, target });
		if (error !== null || result === null)
		{
			return null;
		}

		this.#descriptorsByTarget.set(key, result);

		return result;
	}

	// The target of a live element of the pair, for a call made outside any element's flow
	// (the re-validation of a restored set, AC-095). Nothing live left - the pair has nothing
	// to commit either, and the server falls back to the storage root.
	#targetOfPair(storageId: number, scenario: BizProcScenario): BizProcTarget | undefined
	{
		const store = useQueueStore();
		const item = store.queueList
			.flatMap((queue: QueueView) => queue.itemIds.map((itemId: string) => store.getItem(itemId)))
			.find((candidate: ItemView | undefined): candidate is ItemView => (
				candidate !== undefined
				&& candidate.type === ItemType.File
				&& !TERMINAL_ITEM_STATUSES.has(candidate.displayStatus)
				&& (candidate.storageId ?? store.context.storageId) === storageId
				&& bizProcScenarioForItem(candidate) === scenario
			))
		;

		return item === undefined ? undefined : bizProcTargetForItem(item);
	}

	#key(storageId: number, scenario: BizProcScenario): string
	{
		return `${storageId}:${scenario}`;
	}

	#targetKey(storageId: number, scenario: BizProcScenario, target?: BizProcTarget): string
	{
		return `${this.#key(storageId, scenario)}:${target?.targetFolderId ?? 0}:${target?.targetFileId ?? 0}`;
	}
}

export const BizProcGate = new BizProcGateManager();
