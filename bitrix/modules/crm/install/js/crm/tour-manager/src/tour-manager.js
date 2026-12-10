import { BannerDispatcher, Priority } from 'crm.integration.ui.banner-dispatcher';
import { Entry } from './entry.js';
import Queue from './queue.js';
import { type TourInterface } from './tour.js';

export class TourManager
{
	static TOUR_FINISH_EVENT = 'UI.Tour.Guide:onFinish';

	static instance: ?TourManager = null;
	#bannerDispatcher: BannerDispatcher;
	#entries: Map<string, Entry> = new Map();
	#dismissed: Set<string> = new Set();
	#pauseSources: Set<string> = new Set();
	#fallbackQueue: Queue = new Queue();
	#fallbackBusy: boolean = false;

	static getInstance(): TourManager
	{
		if (!TourManager.instance)
		{
			TourManager.instance = new TourManager();
		}

		return TourManager.instance;
	}

	constructor(bannerDispatcher: ?BannerDispatcher = null)
	{
		this.#bannerDispatcher = bannerDispatcher ?? new BannerDispatcher();
	}

	registerWithLaunch(tour: TourInterface): void
	{
		this.register(tour);
		this.launch();
	}

	launch(): void
	{
		if (!this.#isBannerDispatcherAvailable())
		{
			this.#pumpFallback();
		}
	}

	register(tour: TourInterface): void
	{
		const id = tour.getId();
		if (this.#dismissed.has(id) || this.#entries.has(id))
		{
			return;
		}

		if (!tour.canShow())
		{
			return;
		}

		this.#entries.set(id, new Entry(tour));
		if (!this.isPaused())
		{
			this.#enqueue(id);
		}
	}

	setPaused(sourceId: string, paused: boolean): void
	{
		const wasPaused = this.isPaused();
		if (paused)
		{
			this.#pauseSources.add(sourceId);
		}
		else
		{
			this.#pauseSources.delete(sourceId);
		}

		if (wasPaused === this.isPaused())
		{
			return;
		}

		if (this.isPaused())
		{
			this.#deferShownTours();
		}
		else
		{
			this.#enqueueDeferredTours();
		}
	}

	isPaused(): boolean
	{
		return this.#pauseSources.size > 0;
	}

	#deferShownTours(): void
	{
		for (const entry of this.#entries.values())
		{
			if (entry.state === 'shown')
			{
				// set before closing so that the finish event is ignored
				entry.state = 'deferred';
				entry.tour.closeWithoutSave();
				entry.releaseSlot();
			}
		}
	}

	#enqueueDeferredTours(): void
	{
		[...this.#entries.entries()]
			.filter(([, entry]) => entry.state === 'deferred')
			.forEach(([id]) => this.#enqueue(id))
		;
	}

	#enqueue(id: string): void
	{
		const entry = this.#entries.get(id);
		entry.state = 'queued';

		if (this.#isBannerDispatcherAvailable())
		{
			// The normal queue launches only its first item per hit, so a second or deferred tour would be dropped
			this.#bannerDispatcher.toQueue((onDone: Function) => this.#onSlot(id, onDone), Priority.HIGH);

			return;
		}

		this.#fallbackQueue.push(entry.tour);
		this.#pumpFallback();
	}

	#onSlot(id: string, onDone: Function): void
	{
		const entry = this.#entries.get(id);
		if (!entry || entry.state !== 'queued')
		{
			onDone();

			return;
		}

		if (this.isPaused())
		{
			entry.state = 'deferred';
			onDone();

			return;
		}

		if (!entry.tour.canShow())
		{
			this.#entries.delete(id);
			onDone();

			return;
		}

		entry.state = 'shown';
		entry.holdSlot(onDone);
		entry.tour.getGuide().subscribe(TourManager.TOUR_FINISH_EVENT, () => this.#onFinish(id, entry));
		entry.tour.show();

		if (!entry.tour.isShown())
		{
			this.#entries.delete(id);
			entry.releaseSlot();
		}
	}

	#onFinish(id: string, entry: Entry): void
	{
		if (this.#entries.get(id) !== entry || entry.state !== 'shown')
		{
			return;
		}

		this.#entries.delete(id);
		this.#dismissed.add(id);
		entry.releaseSlot();
	}

	#pumpFallback(): void
	{
		if (this.#fallbackBusy || this.isPaused())
		{
			return;
		}

		const tour = this.#fallbackQueue.peek();
		if (!tour)
		{
			return;
		}

		this.#fallbackBusy = true;
		this.#onSlot(tour.getId(), () => {
			this.#fallbackBusy = false;
			this.#pumpFallback();
		});
	}

	#isBannerDispatcherAvailable(): boolean
	{
		return this.#bannerDispatcher.isAvailable();
	}
}
