import { Text, Type } from 'main.core';

import {
	BizProcService,
	type BizProcTarget,
	type BizProcValidationError,
} from 'disk.docked-uploader.internal.infrastructure.service.bizproc-service';
import {
	BizProcParamsStore,
	normalizeSet,
	type StoredParameterSet,
} from 'disk.docked-uploader.internal.infrastructure.service.bizproc-params-store';
import { getSharedBroadcast, type Broadcast } from 'disk.docked-uploader.internal.lib.broadcast';
import { getTabId } from 'disk.docked-uploader.internal.lib.tab-id';
import { useQueueStore } from 'disk.docked-uploader.internal.model';

export type BizProcScenario = 'create' | 'edit';

/**
 * Opens the legacy collection UI (bizproc.workflow.starter, AC-050) and resolves the
 * collected raw parameter set, or null when the user cancels. Injected by the commit
 * trigger so this use-case stays UI-agnostic and testable - the production collector
 * wires the legacy starter with the Disk workflow document descriptor.
 */
export type BizProcCollector = () => Promise<Record<string, unknown> | null>;

/**
 * An active parameter set of one pair and the version it carries (AC-078). The version is
 * client-only: the server neither stores nor checks it. Its single job is to say WHICH set
 * a fixation applied, so a set changed mid-upload reaches exactly the files fixed after the
 * change and never re-runs a workflow that already started (AC-049).
 */
export type BizProcParameterSet = {
	parameters: Record<string, unknown>;
	version: number;
};

export type BizProcCollectResult =
	| { status: 'valid'; parameters: Record<string, unknown>; version: number }
	| { status: 'invalid'; errors: BizProcValidationError[] }
	| { status: 'cancelled' };

/** Sets of the session travelling between the tabs of one browser (P8.T3, AC-095). */
export type BizProcParamsMessage =
	| { type: 'bizproc-params'; tabId: string; sessionId: string; sets: StoredParameterSet[] }
	| { type: 'bizproc-params-reset'; tabId: string };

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
class BizProcParamsManager
{
	#byPair: Map<string, BizProcParameterSet> = new Map();
	// Sets read from the persisted session or heard from a neighbour tab. They are NOT
	// active: each one becomes active only through a fresh server verdict.
	#restored: Map<string, StoredParameterSet> = new Map();
	#sessionId: string | null = null;
	// The store session generation and openness as last observed, so a boundary is noticed
	// once - and so the very first observation of a page adopts the session instead of
	// mistaking it for a new one (that is what hydrate is for).
	#observedSeq: number | null = null;
	#observedOpen: boolean = false;
	// The session queue list as last persisted: the envelope is rewritten when the session
	// takes in a queue, so a reload after that still recognizes the record as its own.
	#persistedQueues: string = '';
	#broadcast: Broadcast<BizProcParamsMessage> | null = null;
	#resetListeners: Set<Listener> = new Set();
	#restoredListeners: Set<Listener> = new Set();

	/** Fires after the session boundary cleared everything (the gate drops its caches too). */
	subscribeReset(listener: Listener): void
	{
		this.#resetListeners.add(listener);
	}

	/** Fires when sets arrived from storage or a neighbour tab and await re-validation. */
	subscribeRestored(listener: Listener): void
	{
		this.#restoredListeners.add(listener);
	}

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
	syncSession(): void
	{
		const store = useQueueStore();
		const seq = store.sessionSeq;
		const open = store.sessionOpen;
		if (this.#observedSeq === null)
		{
			this.#observedSeq = seq;
			this.#observedOpen = open;

			return;
		}

		const attached = this.#observedOpen || this.#byPair.size > 0 || this.#restored.size > 0;
		const crossed = attached && (seq !== this.#observedSeq || (this.#observedOpen && !open));
		this.#observedSeq = seq;
		this.#observedOpen = open;
		if (crossed)
		{
			this.reset();

			return;
		}

		this.#persistQueues();
	}

	/** A valid set already collected for the pair (AC-078), or null if none yet. */
	getCollected(storageId: number, scenario: BizProcScenario): Record<string, unknown> | null
	{
		return this.getActive(storageId, scenario)?.parameters ?? null;
	}

	/** The active set of the pair with its version - what a fixation happening now applies. */
	getActive(storageId: number, scenario: BizProcScenario): BizProcParameterSet | null
	{
		return this.#byPair.get(this.#key(storageId, scenario)) ?? null;
	}

	/** Version of the pair's active set; 0 when it has none. */
	getVersion(storageId: number, scenario: BizProcScenario): number
	{
		return this.getActive(storageId, scenario)?.version ?? 0;
	}

	/** Whether any pair of the session has a checked set - the `Change parameters` state. */
	hasActive(): boolean
	{
		return this.#byPair.size > 0;
	}

	/** Sets awaiting re-validation, in the order they were adopted. */
	getRestoredSets(): StoredParameterSet[]
	{
		return [...this.#restored.values()];
	}

	/**
	 * Collects (once per pair) and validates the parameter set. A cached valid set is
	 * reused without asking again; a cancelled collection yields `cancelled`.
	 *
	 * `target` only travels to the server, which authorizes the request by it. The set stays
	 * keyed by the pair alone: one set serves every target of its pair, and that is the whole
	 * point of collecting once per pair (AC-078).
	 */
	async collect(
		storageId: number,
		scenario: BizProcScenario,
		required: string[],
		collector: BizProcCollector,
		target?: BizProcTarget,
	): Promise<BizProcCollectResult>
	{
		const active = this.getActive(storageId, scenario);
		if (active !== null)
		{
			return { status: 'valid', parameters: active.parameters, version: active.version };
		}

		const parameters = await collector();
		if (parameters === null)
		{
			return { status: 'cancelled' };
		}

		return this.validate(storageId, scenario, parameters, required, target);
	}

	/**
	 * Validates a collected set against the server (API-03) and, when the verdict is valid,
	 * makes it the active set of the pair under the NEXT version - a successful save is what
	 * moves the version, and it moves the version of that pair alone (AC-078). The set is
	 * persisted and broadcast so a reload and the neighbour tabs of this browser find it.
	 */
	async validate(
		storageId: number,
		scenario: BizProcScenario,
		parameters: Record<string, unknown>,
		required: string[],
		target?: BizProcTarget,
	): Promise<BizProcCollectResult>
	{
		const [error, result] = await BizProcService.validateParameters({
			storageId,
			scenario,
			parameters,
			required,
			target,
		});
		if (error !== null || result === null)
		{
			return { status: 'invalid', errors: [{ paramId: '', message: error ? error.message : '' }] };
		}

		if (!result.valid)
		{
			return { status: 'invalid', errors: result.errors };
		}

		const key = this.#key(storageId, scenario);
		const version = (this.#byPair.get(key)?.version ?? 0) + 1;
		this.#byPair.set(key, { parameters, version });
		this.#restored.delete(key);
		this.#persist();
		this.#post({
			type: 'bizproc-params',
			tabId: getTabId(),
			sessionId: this.#sessionId ?? '',
			sets: this.#activeSets(),
		});

		return { status: 'valid', parameters, version };
	}

	/**
	 * Puts a restored set through validateParameters again (AC-095) and, on a valid verdict,
	 * activates it under the version it was saved with - it is the same set, not a new save,
	 * so the version does not move. A refused set stops waiting here and stays in the shared
	 * record: only the queues of ITS pair go on waiting, which is the caller's business (the
	 * gate), not this one's.
	 */
	async revalidateRestored(
		storageId: number,
		scenario: BizProcScenario,
		required: string[],
		target?: BizProcTarget,
	): Promise<boolean>
	{
		const key = this.#key(storageId, scenario);
		const restored = this.#restored.get(key);
		if (restored === undefined)
		{
			return false;
		}

		const [error, result] = await BizProcService.validateParameters({
			storageId,
			scenario,
			parameters: restored.parameters,
			required,
			target,
		});
		this.#restored.delete(key);
		if (error !== null || result === null || !result.valid)
		{
			// The set stops waiting HERE, and the shared record keeps it: the verdict was
			// given for this tab's target - often the storage root, as a re-validation outside
			// an element flow has none, and the rights in Disk are per object - so it says
			// nothing for a tab holding a real one. The next load asks the server about the set
			// again, and until then only the queues of its pair wait here (AC-095).
			this.#persist();

			return false;
		}

		this.#byPair.set(key, { parameters: restored.parameters, version: restored.version });
		this.#persist();

		return true;
	}

	/**
	 * Adopts the persisted sets of the session at widget start (AC-095). The record is taken
	 * only when it names a queue this session still holds: that intersection is what tells a
	 * reload INSIDE a session from a fresh session that found leftovers of an old one (a tab
	 * killed exactly on the boundary), and the second must determine its parameters afresh.
	 * Nothing adopted is active - {@see revalidateRestored} is the only way in.
	 */
	hydrate(): void
	{
		const store = useQueueStore();
		this.#observedSeq = store.sessionSeq;
		this.#observedOpen = store.sessionOpen;

		const stored = BizProcParamsStore.read();
		if (stored === null)
		{
			return;
		}

		const live = new Set(store.sessionQueueIds);
		if (!stored.queueIds.some((queueId) => live.has(queueId)))
		{
			BizProcParamsStore.clear();

			return;
		}

		this.#sessionId = stored.sessionId;
		this.#persistedQueues = stored.queueIds.join(',');
		stored.sets.forEach((set) => {
			this.#restored.set(this.#key(set.storageId, set.scenario as BizProcScenario), set);
		});
		this.#channel();
		this.#notify(this.#restoredListeners);
	}

	/**
	 * Ends the session state (AC-093): sets, versions, the adopted records and the persisted
	 * envelope all go, and the subscribers (the gate's descriptor cache) go with them, so the
	 * next session asks the server afresh instead of inheriting a stale picture.
	 */
	reset(): void
	{
		this.#byPair.clear();
		this.#restored.clear();
		this.#sessionId = null;
		this.#persistedQueues = '';
		BizProcParamsStore.clear();
		this.#post({ type: 'bizproc-params-reset', tabId: getTabId() });
		this.#notify(this.#resetListeners);
	}

	// Rewrites the envelope when the session has taken in a queue since the last write: a
	// reload is recognized by the queues the record names, so a record naming only the first
	// queue of a session would be dropped after that queue is gone.
	#persistQueues(): void
	{
		if (this.#byPair.size === 0)
		{
			return;
		}

		const signature = useQueueStore().sessionQueueIds.join(',');
		if (signature !== this.#persistedQueues)
		{
			this.#persist();
		}
	}

	#persist(): void
	{
		if (this.#byPair.size === 0)
		{
			// The record is one per user and shared by every tab of the browser, so a tab with
			// no sets of its own has nothing to state about it and may not take it away from a
			// neighbour. Dropping it belongs to the session boundary alone {@see reset}.
			this.#persistedQueues = '';

			return;
		}

		if (this.#sessionId === null)
		{
			this.#sessionId = `bps-${Text.getRandom(20)}`;
		}

		const queueIds = [...useQueueStore().sessionQueueIds];
		BizProcParamsStore.write({ sessionId: this.#sessionId, queueIds, sets: this.#activeSets() });
		this.#persistedQueues = queueIds.join(',');
	}

	#activeSets(): StoredParameterSet[]
	{
		const sets: StoredParameterSet[] = [];
		this.#byPair.forEach((set, key) => {
			const [storageId, scenario] = key.split(':');
			sets.push({
				storageId: Number(storageId),
				scenario,
				parameters: set.parameters,
				version: set.version,
			});
		});

		return sets;
	}

	#post(message: BizProcParamsMessage): void
	{
		this.#channel().post(message);
	}

	// The channel is shared with ownership (P8.T3): one instance per tab, subscribed on
	// first use so merely importing this feature opens nothing.
	#channel(): Broadcast<BizProcParamsMessage>
	{
		if (this.#broadcast === null)
		{
			this.#broadcast = getSharedBroadcast<BizProcParamsMessage>();
			this.#broadcast.subscribe(this.#onMessage);
		}

		return this.#broadcast;
	}

	/**
	 * A neighbour tab of this browser saved or dropped the sets. A newer set does NOT replace
	 * the active one on arrival - it is adopted for re-validation like a restored one, so the
	 * fixations running here keep applying the version they already have until the server has
	 * confirmed the new one. A reset means the session ended; its state goes here as well.
	 */
	#onMessage = (message: BizProcParamsMessage): void => {
		if (!Type.isPlainObject(message) || !Type.isStringFilled(message.tabId) || message.tabId === getTabId())
		{
			return;
		}

		if (message.type === 'bizproc-params-reset')
		{
			// AC-095 makes the sets common to every tab, so one tab's "the session is over" is
			// not the browser's: a tab whose own session is still running would lose sets it is
			// about to commit with, and the next fixation would go out without bizProcParameters
			// at all. It answers by restating the record the sender has just cleared - its own
			// sets, its own identity, its own queues. No agreement protocol is needed for that,
			// because the tabs are not disagreeing about a value: the leaving one knows only
			// that IT is done.
			if (useQueueStore().sessionOpen)
			{
				this.#persist();

				return;
			}

			this.#byPair.clear();
			this.#restored.clear();
			// The identity and the envelope belong to the session that has just ended: keeping
			// them would make the next persist of this tab write under a dead session.
			this.#sessionId = null;
			this.#persistedQueues = '';
			this.#notify(this.#resetListeners);

			return;
		}

		if (message.type !== 'bizproc-params' || !Array.isArray(message.sets))
		{
			return;
		}

		let adopted = false;
		this.#sessionId = Type.isStringFilled(message.sessionId) ? message.sessionId : this.#sessionId;
		message.sets.forEach((raw) => {
			// What a neighbour tab sends is narrowed exactly like what storage returns: it was
			// written by another tab, possibly of another release, and one malformed record
			// would otherwise reach validateParameters under a key naming no real pair.
			const set = normalizeSet(raw);
			if (set === null)
			{
				return;
			}

			const key = this.#key(set.storageId, set.scenario as BizProcScenario);
			if ((this.#byPair.get(key)?.version ?? 0) >= set.version)
			{
				return;
			}

			this.#restored.set(key, set);
			adopted = true;
		});

		if (adopted)
		{
			this.#notify(this.#restoredListeners);
		}
	};

	#notify(listeners: Set<Listener>): void
	{
		listeners.forEach((listener) => listener());
	}

	#key(storageId: number, scenario: BizProcScenario): string
	{
		return `${storageId}:${scenario}`;
	}
}

export const BizProcParams = new BizProcParamsManager();
