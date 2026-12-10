/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, main_core_events, ui_notification) {
	'use strict';

	const LOAD_ITEMS_DELAY = 5000;
	const MAX_PENDING_ITEMS = 30;
	const MAX_FAILED_CYCLES = 3;
	const QUEUE_STATE = {
		idle: 'IDLE',
		scheduled: 'SCHEDULED',
		running: 'RUNNING'
	};
	class Queue {
		#queue = new Map();
		#isFreeze = false;
		#loadItemsTimer = null;
		#state = QUEUE_STATE.idle;
		#pendingItems = [];
		#failureCount = 0;
		#callbacks;
		#loadItemsDelay = LOAD_ITEMS_DELAY;
		#maxPendingItems = MAX_PENDING_ITEMS;
		#generation = 0;
		constructor(options) {
			if (main_core.Type.isPlainObject(options.callbacks)) {
				this.#callbacks = options.callbacks;
			}
			if (main_core.Type.isNumber(options.loadItemsDelay)) {
				this.#loadItemsDelay = options.loadItemsDelay;
			}
			if (main_core.Type.isNumber(options.maxPendingItems)) {
				this.#maxPendingItems = options.maxPendingItems;
			}
		}
		loadItem(ignoreProgressStatus = false, ignoreDelay = false) {
			this.#schedule(ignoreDelay ? 0 : this.#loadItemsDelay, ignoreDelay);
		}
		#schedule(delay, force = false) {
			if (this.#state === QUEUE_STATE.running) {
				return;
			}
			if (this.#state === QUEUE_STATE.scheduled) {
				if (!force) {
					return;
				}
				if (this.#loadItemsTimer !== null) {
					clearTimeout(this.#loadItemsTimer);
				}
			}
			this.#state = QUEUE_STATE.scheduled;
			this.#loadItemsTimer = setTimeout(() => this.loadItemHandler(), delay);
		}
		loadItemHandler(ignoreProgressStatus = false) {
			this.#loadItemsTimer = null;
			if (this.#isInaccessibleQueue()) {
				this.#state = QUEUE_STATE.idle;
				return;
			}
			if (!main_core.Type.isArrayFilled(this.#pendingItems)) {
				this.#pendingItems = this.getAllAsArray();
				this.#queue.clear();
			}
			if (!main_core.Type.isArrayFilled(this.#pendingItems)) {
				this.#state = QUEUE_STATE.idle;
				return;
			}
			this.#state = QUEUE_STATE.running;
			const generation = this.#generation;
			const items = this.#pendingItems;
			this.#createPreparePromise(items).then(() => {
				if (this.#isActualCycle(generation, items)) {
					this.process(items, generation);
				}
			}, () => this.doNothingOnError(generation, items)).catch(() => this.doNothingOnError(generation, items));
		}
		#createPreparePromise(items) {
			const {
				onBeforeExecute
			} = this.#callbacks;
			if (this.#failureCount > 0 || !main_core.Type.isFunction(onBeforeExecute)) {
				return Promise.resolve();
			}
			try {
				return Promise.resolve(onBeforeExecute(items));
			} catch (error) {
				return Promise.reject(error);
			}
		}
		#isInaccessibleQueue() {
			return document.hidden || this.isOverflow() || this.#isFrozen();
		}
		process(items, generation = this.#generation) {
			if (!this.#isActualCycle(generation, items)) {
				return;
			}
			const {
				onExecute
			} = this.#callbacks;
			if (main_core.Type.isFunction(onExecute)) {
				Promise.resolve().then(() => onExecute(items)).then(() => this.loadNextOnSuccess(generation, items), () => this.doNothingOnError(generation, items)).catch(() => this.doNothingOnError(generation, items));
			} else {
				this.loadNextOnSuccess(generation, items);
			}
		}
		loadNextOnSuccess(generation = this.#generation, items = this.#pendingItems) {
			if (!this.#isActualCycle(generation, items)) {
				return;
			}
			this.#loadItemsTimer = null;
			this.#pendingItems = [];
			this.#failureCount = 0;
			this.#state = QUEUE_STATE.idle;
			if (!this.isEmpty()) {
				this.loadItem();
			}
		}
		doNothingOnError(generation = this.#generation, items = this.#pendingItems) {
			if (!this.#isActualCycle(generation, items)) {
				return;
			}
			this.#loadItemsTimer = null;
			this.#failureCount++;
			this.#state = QUEUE_STATE.idle;
			if (this.#failureCount <= MAX_FAILED_CYCLES) {
				this.loadItem();
				return;
			}
			this.#pendingItems = [];
			this.#failureCount = 0;
			if (!this.isEmpty()) {
				this.loadItem();
			}
		}
		#isActualCycle(generation, items) {
			return this.#generation === generation && this.#pendingItems === items;
		}
		push(id, item) {
			if (this.has(id)) {
				this.delete(id);
			}
			this.#queue.set(id, item);
			return this;
		}
		getAllAsArray() {
			return Array.from(this.#queue, ([id, data]) => ({
				id,
				data
			}));
		}
		delete(id) {
			this.#queue.delete(id);
		}
		has(id) {
			return this.#queue.has(id);
		}
		clear() {
			this.#generation++;
			if (this.#loadItemsTimer !== null) {
				clearTimeout(this.#loadItemsTimer);
			}
			this.#queue.clear();
			this.#pendingItems = [];
			this.#failureCount = 0;
			this.#loadItemsTimer = null;
			this.#state = QUEUE_STATE.idle;
		}
		isOverflow() {
			return this.#queue.size > this.#maxPendingItems;
		}
		isEmpty() {
			return this.#queue.size === 0 && this.#pendingItems.length === 0;
		}
		freeze() {
			this.#isFreeze = true;
		}
		unfreeze() {
			this.#isFreeze = false;
		}
		#isFrozen() {
			return this.#isFreeze;
		}
		getLoadItemsDelay() {
			return this.#loadItemsDelay;
		}
	}

	class QueueManager {
		#options;
		#queue;
		#notifier;
		static eventIds = new Set();
		static registerRandomEventId(prefix = null) {
			let eventId = main_core.Text.getRandom(12);
			if (main_core.Type.isStringFilled(prefix)) {
				eventId = `${prefix}-${eventId}`;
			}
			this.registerEventId(eventId);
			return eventId;
		}
		static registerEventId(eventId) {
			this.eventIds.add(eventId);
		}
		constructor(options) {
			this.#options = options;
			const {
				config,
				callbacks
			} = options;
			this.#queue = new Queue({
				loadItemsDelay: config?.loadItemsDelay,
				maxPendingItems: config?.maxPendingItems,
				callbacks: {
					onBeforeExecute: callbacks.onBeforeQueueExecute,
					onExecute: callbacks.onQueueExecute
				}
			});
			this.initEventEmitter();
			const {
				moduleId,
				userId
			} = options;
			if (main_core.Type.isStringFilled(moduleId) && userId > 0) {
				main_core.Event.ready(() => this.init());
			}
		}
		initEventEmitter() {
			this.eventEmitter = new main_core_events.EventEmitter();
			this.eventEmitter.setEventNamespace('BX.Pull.QueueManager');
		}
		init() {
			if (!BX.PULL) {
				console.error('BX.PULL is not initialized');
				return;
			}
			this.subscribe();
			this.bindEvents();
		}
		subscribe() {
			const {
				moduleId,
				pullTag
			} = this.#options;
			BX.PULL.subscribe({
				moduleId,
				callback: data => this.onPullSubscribeCallback(data)
			});
			if (!main_core.Type.isStringFilled(pullTag)) {
				return;
			}
			BX.PULL.extendWatch(pullTag);
			for (const tag of this.#getAdditionalPullTags()) {
				if (tag !== pullTag) {
					BX.PULL.extendWatch(tag);
				}
			}
		}
		#getAdditionalPullTags() {
			const {
				additionalPullTags
			} = this.#options;
			if (!main_core.Type.isArray(additionalPullTags)) {
				return [];
			}
			return [...new Set(additionalPullTags.filter(tag => main_core.Type.isStringFilled(tag)))];
		}

		// The legacy crm contract passes only the pull tag itself as a marker to accept every command
		#isLegacyAdditionalPullTags(tags) {
			const {
				pullTag
			} = this.#options;
			return tags.length > 0 && tags.every(tag => tag === pullTag);
		}
		#isAcceptedCommand(command) {
			const {
				pullTag
			} = this.#options;
			if (!main_core.Type.isStringFilled(pullTag)) {
				return true;
			}
			const tags = this.#getAdditionalPullTags();
			if (this.#isLegacyAdditionalPullTags(tags)) {
				return true;
			}
			return command === pullTag || tags.includes(command);
		}
		bindEvents() {
			if (main_core.Type.isPlainObject(this.#options.events)) {
				for (const [eventName, callback] of Object.entries(this.#options.events)) {
					if (main_core.Type.isFunction(callback)) {
						this.eventEmitter.subscribe(eventName, event => callback(event));
					}
				}
			}
			main_core.Event.bind(document, 'visibilitychange', () => this.onDocumentVisibilityChange());
			main_core_events.EventEmitter.subscribe('SidePanel.Slider:onOpenStart', () => this.#queue.freeze());
			main_core_events.EventEmitter.subscribe('SidePanel.Slider:onCloseComplete', () => this.#syncSliderFreezeState());
		}
		#syncSliderFreezeState() {
			if (this.#getOpenSlidersCount() > 0) {
				this.#queue.freeze();
				return;
			}
			this.#queue.unfreeze();
			this.onTabActivated();
		}
		#getOpenSlidersCount() {
			if (top.BX && top.BX.SidePanel) {
				return top.BX.SidePanel.Instance.getOpenSlidersCount();
			}
			return 0;
		}
		onDocumentVisibilityChange() {
			if (!document.hidden) {
				this.onTabActivated();
			}
		}
		onPullSubscribeCallback(pullData) {
			if (!this.#isAcceptedCommand(pullData.command)) {
				return;
			}
			const event = new main_core_events.BaseEvent({
				data: {
					pullData,
					queueItems: this.#queue.getAllAsArray(),
					options: this.#options,
					promises: []
				}
			});
			this.eventEmitter.emit('onBeforePull', event);
			if (event.isDefaultPrevented()) {
				return;
			}
			const {
				params
			} = pullData;
			if (!main_core.Type.isStringFilled(params.eventName)) {
				return;
			}
			if (QueueManager.eventIds.has(params.eventId)) {
				return;
			}
			if (this.#queue.isOverflow()) {
				return;
			}
			this.eventEmitter.emit('onPull', event);
			if (event.isDefaultPrevented()) {
				return;
			}
			void Promise.all(event.data.promises).then(values => {
				if (!main_core.Type.isArrayFilled(values)) {
					return;
				}
				values.forEach(item => {
					const {
						data
					} = item;
					this.#queue.push(`${data.id}_${params.eventName}`, data);
				});
				this.#queue.loadItem(false, params.ignoreDelay || false);
			});
		}
		showOutdatedDataDialog() {
			if (this.#hasManyOpenSliders()) {
				return;
			}
			const sliderInstance = this.#getSliderInstance();
			if (sliderInstance) {
				main_core_events.EventEmitter.subscribe(sliderInstance, 'SidePanel.Slider:onClose', this.#createAndShowNotify.bind(this));
			} else {
				this.#createAndShowNotify();
			}
		}
		#hasManyOpenSliders() {
			return top.BX && top.BX.SidePanel && top.BX.SidePanel.Instance.getOpenSlidersCount() > 1;
		}
		#getSliderInstance() {
			if (top.BX && top.BX.SidePanel) {
				const slider = top.BX.SidePanel.Instance.getTopSlider();
				if (slider && slider.isOpen()) {
					return slider;
				}
			}
			return null;
		}
		#createAndShowNotify() {
			const showOutdatedDataDialog = this.#options.config?.showOutdatedDataDialog;
			const {
				onReload
			} = this.#options.callbacks;
			if (main_core.Type.isBoolean(showOutdatedDataDialog) && showOutdatedDataDialog === false || !main_core.Type.isFunction(onReload)) {
				return;
			}
			if (this.#notifier) {
				if (this.#notifier.getState() === BX.UI.Notification.State.OPENING || this.#notifier.getState() === BX.UI.Notification.State.OPEN) {
					return;
				}
				this.#notifier.show();
				return;
			}
			this.#notifier = ui_notification.UI.Notification.Center.notify({
				content: main_core.Loc.getMessage('PULL_QUEUEMANAGER_NOTIFY_OUTDATED_DATA'),
				closeButton: false,
				autoHide: false,
				actions: [{
					title: main_core.Loc.getMessage('PULL_QUEUEMANAGER_RELOAD'),
					events: {
						click: (event, balloon) => {
							balloon.close();
							onReload();
							this.#queue.clear();
						}
					}
				}]
			});
		}
		onTabActivated() {
			if (this.#queue.isOverflow()) {
				this.showOutdatedDataDialog();
				return;
			}
			if (!this.#queue.isEmpty()) {
				this.#queue.loadItem();
			}
		}
		hasInQueue(id) {
			return this.#queue.has(id);
		}
		deleteFromQueue(id) {
			this.#queue.delete(id);
		}
		getLoadItemsDelay() {
			return this.#queue.getLoadItemsDelay();
		}
	}

	exports.QueueManager = QueueManager;

})(this.BX.Pull = this.BX.Pull || {}, BX, BX.Event, BX.UI.Notification);
//# sourceMappingURL=queuemanager.js.map
