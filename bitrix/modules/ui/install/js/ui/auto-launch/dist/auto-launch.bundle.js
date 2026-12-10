/* eslint-disable */
this.BX = this.BX || {};
this.BX.UI = this.BX.UI || {};
(function (exports, main_core, main_core_events, main_core_collections, main_core_zIndexManager) {
	'use strict';

	const LaunchPriority = {
		LOW: 1,
		NORMAL: 2,
		HIGH: 3,
		CRITICAL: 4
	};

	const LaunchState = {
		IDLE: 'idle',
		RUNNING: 'running',
		DONE: 'done'
	};

	class LaunchItem extends main_core_events.EventEmitter {
		#id = null;
		#callback = null;
		#priority = LaunchPriority.NORMAL;
		#delay = 5000;
		#allowLaunchAfterOthers = false;
		#forceShowOnTop = false;
		#state = LaunchState.IDLE;
		#context = {};
		constructor(itemOptions) {
			super();
			const options = main_core.Type.isPlainObject(itemOptions) ? itemOptions : {};
			if (!main_core.Type.isFunction(options.callback)) {
				throw new TypeError('BX.Launcher: "callback" parameter is required.');
			}
			this.#callback = options.callback;
			this.#id = main_core.Type.isStringFilled(options.id) ? options.id : `launch-item-${BX.Text.getRandom().toLowerCase()}`;
			this.#priority = main_core.Type.isNumber(options.priority) ? options.priority : this.#priority;
			this.#delay = main_core.Type.isNumber(options.delay) && options.delay >= 0 ? options.delay : this.#delay;
			this.#allowLaunchAfterOthers = options.allowLaunchAfterOthers === true;
			this.#forceShowOnTop = main_core.Type.isBoolean(options.forceShowOnTop) || main_core.Type.isFunction(options.forceShowOnTop) ? options.forceShowOnTop : this.#forceShowOnTop;
			this.#context = main_core.Type.isPlainObject(options.context) ? options.context : {};
			this.setEventNamespace('BX.Main.Launcher.Item');
		}
		launch(done) {
			if (this.#state !== LaunchState.IDLE) {
				return;
			}
			this.#state = LaunchState.RUNNING;
			const onDone = () => {
				this.#state = LaunchState.DONE;
				done();
			};
			this.#callback(onDone);
		}
		getId() {
			return this.#id;
		}
		getState() {
			return this.#state;
		}
		getPriority() {
			return this.#priority;
		}
		getDelay() {
			return this.#delay;
		}
		getContext() {
			return this.#context;
		}
		canLaunchAfterOthers() {
			return this.#allowLaunchAfterOthers;
		}
		canShowOnTop() {
			if (main_core.Type.isFunction(this.#forceShowOnTop)) {
				return this.#forceShowOnTop();
			}
			return this.#forceShowOnTop;
		}
	}

	const LauncherState = {
		IDLE: 'idle',
		WAITING_READY: 'waiting_ready',
		READY: 'ready'
	};
	class Launcher {
		#enabled = true;
		#queue = null;
		#currentItem = null;
		#state = LauncherState.IDLE;
		#documentReady = false;
		#launchCount = 0;
		#launchTimeoutId = null;
		#startDebounced = null;
		constructor() {
			this.#queue = new main_core_collections.OrderedArray((itemA, itemB) => {
				const result = itemB.getPriority() - itemA.getPriority();
				return result === 0 ? -1 : result;
			});
			this.#startDebounced = main_core.Runtime.debounce(this.#start, 1000, this);
		}
		static canShowOnTop(context = {}) {
			return !this.#hasOpenPopup() && !this.#hasOpenSlider(context) && !this.#hasOverlayDialog() && !this.#hasOpenViewer();
		}
		static #hasOpenPopup() {
			const popupManager = main_core.Reflection.getClass('BX.Main.PopupManager');
			if (popupManager) {
				const popups = popupManager.getPopups();
				for (const popup of popups) {
					if (!popup.isShown()) {
						continue;
					}
					if (popup.getId().startsWith('timeman_weekly_report_popup_') || popup.getId().startsWith('timeman_daily_report_popup_') || BX.Dom.hasClass(popup.getPopupContainer(), 'b24-whatsnew__popup')) {
						return true;
					}
				}
			}
			return false;
		}
		static #hasOpenSlider(context) {
			const sidePanel = main_core.Reflection.getClass('BX.SidePanel.Instance');
			if (sidePanel) {
				const topSlider = sidePanel.getTopSlider();
				if (topSlider === null || topSlider === context.slider || topSlider.getUrl() === context.sliderId) {
					return false;
				}
				const isIframe = window !== window.top;
				const isInsideTopSlider = isIframe && sidePanel.getTopSlider()?.getWindow() === window;
				if (!isInsideTopSlider && sidePanel.getOpenSlidersCount() > 0) {
					return true;
				}
			}
			return false;
		}
		static #hasOverlayDialog() {
			const stack = main_core_zIndexManager.ZIndexManager.getStack(document.body);
			const components = stack === null ? [] : stack.getComponents();
			for (const component of components) {
				if (component.getOverlay() !== null && component.getOverlay().offsetWidth > 0) {
					return true;
				}
			}
			return false;
		}
		static #hasOpenViewer() {
			const viewer = main_core.Reflection.getClass('BX.UI.Viewer.Instance');
			return viewer !== null && viewer.isOpen();
		}
		register(callback, options = {}) {
			const launchItem = new LaunchItem({
				callback,
				...options
			});
			this.#queue.add(launchItem);
			this.#startDebounced();
		}
		unregister(id) {
			for (const launchItem of this.#queue) {
				if (launchItem.getId() === id) {
					this.#queue.delete(launchItem);
					break;
				}
			}
			if (this.#currentItem !== null && this.#currentItem.getId() === id) {
				this.#tryDequeue();
			}
		}
		isEnabled() {
			return this.#enabled;
		}
		enable() {
			this.#enabled = true;
			this.#startDebounced();
		}
		disable() {
			this.#enabled = false;
			this.#state = LauncherState.IDLE;
		}
		#start() {
			if (!this.isEnabled() || this.#state !== LauncherState.IDLE) {
				return;
			}
			const onReady = () => {
				this.#documentReady = true;
				this.#state = LauncherState.READY;
				setTimeout(() => {
					this.#tryDequeue();
				}, 1000);
			};
			if (this.#documentReady) {
				onReady();
			} else {
				this.#state = LauncherState.WAITING_READY;
				if (main_core.Type.isUndefined(window.frameCacheVars)) {
					main_core.Event.ready(onReady);
				} else {
					const compositeReady = BX?.frameCache?.frameDataInserted === true || !main_core.Type.isUndefined(window.frameRequestFail);
					if (compositeReady) {
						onReady();
					} else {
						main_core_events.EventEmitter.subscribe('onFrameDataProcessed', onReady);
						main_core_events.EventEmitter.subscribe('onFrameDataRequestFail', onReady);
					}
				}
			}
		}
		#tryDequeue() {
			clearTimeout(this.#launchTimeoutId);
			this.#currentItem = this.#queue.getFirst();
			if (this.#currentItem === null) {
				this.disable();
				return;
			}
			this.#queue.delete(this.#currentItem);
			if (!this.#currentItem.canLaunchAfterOthers() && this.#launchCount > 0) {
				this.#tryDequeue();
			} else if (this.constructor.canShowOnTop(this.#currentItem.getContext()) || this.#currentItem.canShowOnTop()) {
				this.#launchTimeoutId = setTimeout(() => {
					if (this.constructor.canShowOnTop(this.#currentItem.getContext()) || this.#currentItem.canShowOnTop()) {
						this.#launchCount++;
						this.#currentItem.launch(() => {
							this.#tryDequeue();
						});
					} else {
						this.#tryDequeue();
					}
				}, this.#currentItem.getDelay());
			} else {
				this.#tryDequeue();
			}
		}
	}

	const AutoLauncher = new Launcher();

	exports.AutoLauncher = AutoLauncher;
	exports.LaunchItem = LaunchItem;
	exports.LaunchPriority = LaunchPriority;
	exports.Launcher = Launcher;

})(this.BX.UI.AutoLaunch = this.BX.UI.AutoLaunch || {}, BX, BX.Event, BX.Collections, BX);
//# sourceMappingURL=auto-launch.bundle.js.map
