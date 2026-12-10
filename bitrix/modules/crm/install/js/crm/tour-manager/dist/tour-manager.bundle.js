/* eslint-disable */
this.BX = this.BX || {};
(function (exports, crm_integration_ui_bannerDispatcher) {
	'use strict';

	class Entry {
		state = 'deferred';
		#onDone = null;
		constructor(tour) {
			this.tour = tour;
		}
		holdSlot(onDone) {
			this.#onDone = onDone;
		}
		releaseSlot() {
			const onDone = this.#onDone;
			this.#onDone = null;
			onDone?.();
		}
	}

	class Queue {
		#stack = new Map();
		get(id) {
			return this.#stack.get(id) ?? null;
		}
		push(tour) {
			this.#stack.set(tour.getId(), tour);
		}
		pop() {
			const lastTour = [...this.#stack.values()].pop();
			if (!lastTour) {
				return null;
			}
			this.delete(lastTour.getId());
			return lastTour;
		}
		peek() {
			const [firstTour] = this.#stack.values();
			if (!firstTour) {
				return null;
			}
			this.delete(firstTour.getId());
			return firstTour;
		}
		delete(id) {
			return this.#stack.delete(id);
		}
		size() {
			return this.#stack.size;
		}
	}

	class TourManager {
		static TOUR_FINISH_EVENT = 'UI.Tour.Guide:onFinish';
		static instance = null;
		#bannerDispatcher;
		#entries = new Map();
		#dismissed = new Set();
		#pauseSources = new Set();
		#fallbackQueue = new Queue();
		#fallbackBusy = false;
		static getInstance() {
			if (!TourManager.instance) {
				TourManager.instance = new TourManager();
			}
			return TourManager.instance;
		}
		constructor(bannerDispatcher = null) {
			this.#bannerDispatcher = bannerDispatcher ?? new crm_integration_ui_bannerDispatcher.BannerDispatcher();
		}
		registerWithLaunch(tour) {
			this.register(tour);
			this.launch();
		}
		launch() {
			if (!this.#isBannerDispatcherAvailable()) {
				this.#pumpFallback();
			}
		}
		register(tour) {
			const id = tour.getId();
			if (this.#dismissed.has(id) || this.#entries.has(id)) {
				return;
			}
			if (!tour.canShow()) {
				return;
			}
			this.#entries.set(id, new Entry(tour));
			if (!this.isPaused()) {
				this.#enqueue(id);
			}
		}
		setPaused(sourceId, paused) {
			const wasPaused = this.isPaused();
			if (paused) {
				this.#pauseSources.add(sourceId);
			} else {
				this.#pauseSources.delete(sourceId);
			}
			if (wasPaused === this.isPaused()) {
				return;
			}
			if (this.isPaused()) {
				this.#deferShownTours();
			} else {
				this.#enqueueDeferredTours();
			}
		}
		isPaused() {
			return this.#pauseSources.size > 0;
		}
		#deferShownTours() {
			for (const entry of this.#entries.values()) {
				if (entry.state === 'shown') {
					// set before closing so that the finish event is ignored
					entry.state = 'deferred';
					entry.tour.closeWithoutSave();
					entry.releaseSlot();
				}
			}
		}
		#enqueueDeferredTours() {
			[...this.#entries.entries()].filter(([, entry]) => entry.state === 'deferred').forEach(([id]) => this.#enqueue(id));
		}
		#enqueue(id) {
			const entry = this.#entries.get(id);
			entry.state = 'queued';
			if (this.#isBannerDispatcherAvailable()) {
				// The normal queue launches only its first item per hit, so a second or deferred tour would be dropped
				this.#bannerDispatcher.toQueue(onDone => this.#onSlot(id, onDone), crm_integration_ui_bannerDispatcher.Priority.HIGH);
				return;
			}
			this.#fallbackQueue.push(entry.tour);
			this.#pumpFallback();
		}
		#onSlot(id, onDone) {
			const entry = this.#entries.get(id);
			if (!entry || entry.state !== 'queued') {
				onDone();
				return;
			}
			if (this.isPaused()) {
				entry.state = 'deferred';
				onDone();
				return;
			}
			if (!entry.tour.canShow()) {
				this.#entries.delete(id);
				onDone();
				return;
			}
			entry.state = 'shown';
			entry.holdSlot(onDone);
			entry.tour.getGuide().subscribe(TourManager.TOUR_FINISH_EVENT, () => this.#onFinish(id, entry));
			entry.tour.show();
			if (!entry.tour.isShown()) {
				this.#entries.delete(id);
				entry.releaseSlot();
			}
		}
		#onFinish(id, entry) {
			if (this.#entries.get(id) !== entry || entry.state !== 'shown') {
				return;
			}
			this.#entries.delete(id);
			this.#dismissed.add(id);
			entry.releaseSlot();
		}
		#pumpFallback() {
			if (this.#fallbackBusy || this.isPaused()) {
				return;
			}
			const tour = this.#fallbackQueue.peek();
			if (!tour) {
				return;
			}
			this.#fallbackBusy = true;
			this.#onSlot(tour.getId(), () => {
				this.#fallbackBusy = false;
				this.#pumpFallback();
			});
		}
		#isBannerDispatcherAvailable() {
			return this.#bannerDispatcher.isAvailable();
		}
	}

	exports.TourManager = TourManager;

})(this.BX.Crm = this.BX.Crm || {}, BX.Crm.Integration.UI);
//# sourceMappingURL=tour-manager.bundle.js.map
