import { type RefreshPlanner } from './refresh-planner';

let lastHoldNumber = 0;

/**
 * One piece of work that holds the rereading of the list back - one call of a decision, one offer of
 * similar tasks. Two pieces of the same kind going on together are two blockers: the one that ends
 * first lets go of its own hold only, while the other keeps waiting.
 */
export class RefreshHold
{
	#planner: RefreshPlanner;
	#name: string;

	constructor(planner: RefreshPlanner, kind: string)
	{
		lastHoldNumber += 1;
		this.#planner = planner;
		this.#name = `${kind}:${lastHoldNumber}`;
		this.#planner.block(this.#name);
	}

	/** Takes hold again after a release, the work having come back. */
	hold(): void
	{
		this.#planner.block(this.#name);
	}

	release(): void
	{
		this.#planner.unblock(this.#name);
	}
}
