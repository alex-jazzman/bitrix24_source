/* eslint-disable */
this.BX = this.BX || {};
(function (exports, ui_autoLaunch, main_core) {
	'use strict';

	class Queue {
		#priority;
		#delay;
		#itemList = {};
		#enough = false;
		#launchPerHit = false;
		constructor(priority, delay, launchPerHit = false) {
			this.#delay = parseInt(String(delay), 10) * 1000;
			this.#priority = priority;
			this.#launchPerHit = launchPerHit;
		}
		add(callback, options = {}) {
			if (this.#enough) {
				return;
			}
			if (!main_core.Type.isFunction(callback)) {
				throw new TypeError('Unexpected type "promise" argument, expected Promise or callback');
			}
			const allowLaunchAfterOthers = !(this.#launchPerHit && Object.values(this.#itemList).length > 0);
			const id = main_core.Type.isStringFilled(options.id) ? options.id : main_core.Text.getRandom();
			this.#itemList[id] = callback;
			ui_autoLaunch.AutoLauncher.register(callback, {
				...options,
				delay: this.#delay,
				priority: this.#priority,
				allowLaunchAfterOthers,
				id
			});
		}
		getItems() {
			return this.#itemList;
		}
		clean() {
			Object.keys(this.#itemList).forEach(id => {
				this.remove(id);
			});
		}
		enough() {
			this.#enough = true;
		}
		notEnough() {
			this.#enough = false;
		}
		stop() {
			this.clean();
			this.enough();
		}
		remove(id) {
			ui_autoLaunch.AutoLauncher.unregister(id);
		}
	}

	const criticalQueue = new Queue(ui_autoLaunch.LaunchPriority.CRITICAL, 0);
	const highQueue = new Queue(ui_autoLaunch.LaunchPriority.HIGH, 1);
	const normalQueue = new Queue(ui_autoLaunch.LaunchPriority.NORMAL, 1, true);
	const lowQueue = new Queue(ui_autoLaunch.LaunchPriority.LOW, 5, true);
	const BannerDispatcher = {
		critical: {
			toQueue: (callback, options = {}) => {
				criticalQueue.add(callback, {
					allowLaunchAfterOthers: true,
					forceShowOnTop: true,
					...options
				});
			}
		},
		high: {
			toQueue: (callback, options = {}) => {
				highQueue.add(callback, {
					allowLaunchAfterOthers: true,
					...options
				});
			}
		},
		normal: {
			toQueue: (callback, options = {}) => {
				normalQueue.add(callback, options);
			}
		},
		low: {
			toQueue: (callback, options = {}) => {
				lowQueue.add(callback, options);
			}
		},
		toQueue: (callback, options = {}) => {
			normalQueue.add(callback, options);
		},
		only(priorityList) {
			const priorityValues = Object.values(ui_autoLaunch.LaunchPriority);
			priorityValues.forEach(priorityValue => {
				if (!priorityList.includes(priorityValue)) {
					switch (priorityValue) {
						case ui_autoLaunch.LaunchPriority.CRITICAL:
							criticalQueue.stop();
							break;
						case ui_autoLaunch.LaunchPriority.HIGH:
							highQueue.stop();
							break;
						case ui_autoLaunch.LaunchPriority.NORMAL:
							normalQueue.stop();
							break;
						case ui_autoLaunch.LaunchPriority.LOW:
							lowQueue.stop();
							break;
					}
				}
			});
		},
		isEnabled() {
			return ui_autoLaunch.AutoLauncher.isEnabled();
		}
	};

	exports.BannerDispatcher = BannerDispatcher;

})(this.BX.UI = this.BX.UI || {}, BX.UI.AutoLaunch, BX);
//# sourceMappingURL=banner-dispatcher.bundle.js.map
