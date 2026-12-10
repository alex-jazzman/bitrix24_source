import { type TourInterface } from './tour.js';

type EntryState = 'deferred' | 'queued' | 'shown';

export class Entry
{
	tour: TourInterface;
	state: EntryState = 'deferred';
	#onDone: ?Function = null;

	constructor(tour: TourInterface)
	{
		this.tour = tour;
	}

	holdSlot(onDone: Function): void
	{
		this.#onDone = onDone;
	}

	releaseSlot(): void
	{
		const onDone = this.#onDone;
		this.#onDone = null;
		onDone?.();
	}
}
