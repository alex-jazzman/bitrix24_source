// Plain state holder for the current run, not a Vue reactive store — the class instance itself
// lives as a field on `DuplicateSearch` (ADR: Vue's proxy breaks access to private class fields),
// so components read it through the listener callback instead of injecting the instance directly.
import { ActiveRunStates, FinalRunStates } from '../../const/run-state';
import type { PhaseTiming, RunSnapshotOrNone } from '../../types';
import type { RunFields } from './types';

export type RunListener = (fields: RunFields) => void;

// Whether the last few state polls succeeded. Not a wire field — three consecutive failed
// requests turn it false, the next successful one turns it back. Kept on its own channel rather
// than folded into `RunFields`/`RunListener` so the existing wire field contract stays
// untouched.
export type AvailabilityListener = (isStateAvailable: boolean) => void;

const EMPTY_FIELDS: RunFields = Object.freeze({
	runId: null,
	state: null,
	processedItems: 0,
	totalItems: 0,
	totalEntities: null,
	processedEntities: null,
	resultIncomplete: false,
	incompleteBuckets: 0,
	foundGroups: 0,
	skippedBuckets: 0,
	updatedAt: '',
	isStalled: false,
	isAgentAlive: false,
	errorCode: null,
	phaseTimings: [],
});

export class Run
{
	#fields: RunFields = { ...EMPTY_FIELDS };

	#isStateAvailable: boolean = true;

	#listeners: Set<RunListener> = new Set();

	#availabilityListeners: Set<AvailabilityListener> = new Set();

	get runId(): number | null
	{
		return this.#fields.runId;
	}

	get state(): RunFields['state']
	{
		return this.#fields.state;
	}

	get processedItems(): number
	{
		return this.#fields.processedItems;
	}

	get totalItems(): number
	{
		return this.#fields.totalItems;
	}

	get totalEntities(): number | null
	{
		return this.#fields.totalEntities;
	}

	get processedEntities(): number | null
	{
		return this.#fields.processedEntities;
	}

	get resultIncomplete(): boolean
	{
		return this.#fields.resultIncomplete;
	}

	get incompleteBuckets(): number
	{
		return this.#fields.incompleteBuckets;
	}

	get foundGroups(): number
	{
		return this.#fields.foundGroups;
	}

	get skippedBuckets(): number
	{
		return this.#fields.skippedBuckets;
	}

	get updatedAt(): string
	{
		return this.#fields.updatedAt;
	}

	get isStalled(): boolean
	{
		return this.#fields.isStalled;
	}

	get isAgentAlive(): boolean
	{
		return this.#fields.isAgentAlive;
	}

	get errorCode(): string | null
	{
		return this.#fields.errorCode;
	}

	get phaseTimings(): PhaseTiming[]
	{
		return this.#fields.phaseTimings;
	}

	get isStateAvailable(): boolean
	{
		return this.#isStateAvailable;
	}

	isActive(): boolean
	{
		return this.#fields.state !== null && ActiveRunStates.includes(this.#fields.state);
	}

	isFinal(): boolean
	{
		return this.#fields.state !== null && FinalRunStates.includes(this.#fields.state);
	}

	update(snapshot: RunSnapshotOrNone): void
	{
		this.#fields = snapshot.runId === null
			? { ...EMPTY_FIELDS }
			: {
				runId: snapshot.runId,
				state: snapshot.state,
				processedItems: snapshot.processedItems,
				totalItems: snapshot.totalItems,
				totalEntities: snapshot.totalEntities,
				processedEntities: snapshot.processedEntities ?? null,
				resultIncomplete: snapshot.resultIncomplete ?? snapshot.skippedBuckets > 0,
				incompleteBuckets: snapshot.incompleteBuckets ?? 0,
				foundGroups: snapshot.foundGroups,
				skippedBuckets: snapshot.skippedBuckets,
				updatedAt: snapshot.updatedAt,
				isStalled: snapshot.isStalled,
				isAgentAlive: snapshot.isAgentAlive,
				errorCode: snapshot.errorCode,
				phaseTimings: snapshot.phaseTimings ?? [],
			}
		;

		if (snapshot.runId === null)
		{
			this.setStateAvailable(true);
		}

		this.#notify();
	}

	/** Flips on three consecutive polling failures, off on the next success. Does not by
	 * itself mean the run failed — the run keeps going on the server regardless of whether polls
	 * reach it. */
	setStateAvailable(isStateAvailable: boolean): void
	{
		if (this.#isStateAvailable === isStateAvailable)
		{
			return;
		}

		this.#isStateAvailable = isStateAvailable;
		this.#notifyAvailability();
	}

	subscribe(listener: RunListener): () => void
	{
		this.#listeners.add(listener);

		return (): void => {
			this.#listeners.delete(listener);
		};
	}

	subscribeAvailability(listener: AvailabilityListener): () => void
	{
		this.#availabilityListeners.add(listener);

		return (): void => {
			this.#availabilityListeners.delete(listener);
		};
	}

	#notify(): void
	{
		for (const listener of this.#listeners)
		{
			listener(this.#fields);
		}
	}

	#notifyAvailability(): void
	{
		for (const listener of this.#availabilityListeners)
		{
			listener(this.#isStateAvailable);
		}
	}
}
