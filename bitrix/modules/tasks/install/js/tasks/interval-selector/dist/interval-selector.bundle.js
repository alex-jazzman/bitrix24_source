/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, main_popup, main_core_events) {
	'use strict';

	const DEFAULT_INTERVAL = 'days';
	const DEFAULT_INTERVALS = ['hours', 'days', 'months'];
	class IntervalSelector extends main_core_events.EventEmitter {
		#params;
		#layout;
		#intervals;
		#currentInterval;
		#showDropdownIcon = false;
		#menu = null;
		#handleScroll = this.#onScroll.bind(this);
		constructor(params = {}) {
			super(params);
			this.setEventNamespace('BX.Tasks.IntervalSelector');
			this.#params = params;
			this.#layout = {};
			this.#intervals = params.intervals || DEFAULT_INTERVALS;
			this.#currentInterval = params.defaultInterval || DEFAULT_INTERVAL;
			if (this.#params.value) {
				this.setSuitableInterval(this.#params.value);
			}
			if (params.showDropdownIcon) {
				this.#showDropdownIcon = true;
			}
		}
		render() {
			this.#layout.intervalSelector = main_core.Tag.render`
			<button
				type="button"
				class="tasks-interval-selector${this.#showDropdownIcon ? ' tasks-interval-selector-dropdown' : ''}"
				aria-haspopup="menu"
				aria-expanded="false"
			>${this.#getIntervalPhrase(this.#currentInterval)}</button>
		`;
			main_core.Event.bind(this.#layout.intervalSelector, 'click', this.#onTriggerClick.bind(this));
			return this.#layout.intervalSelector;
		}
		getTrigger() {
			return this.#layout.intervalSelector ?? this.render();
		}
		destroy() {
			// The owner goes away: the menu closes without sending focus back to a trigger that leaves with it.
			this.#closeMenu(false);
		}
		getInterval() {
			return this.#currentInterval;
		}
		getDuration() {
			return this.#getIntervalDuration(this.#currentInterval);
		}
		setSuitableInterval(value) {
			const durations = this.#intervals.map(interval => ({
				interval,
				value: value / this.#getIntervalDuration(interval)
			}));
			const mostSuitable = durations.reduce((acc, duration) => {
				if (duration.value % 1 === 0 && duration.value <= acc.value) {
					return {
						interval: duration.interval,
						value: duration.value
					};
				}
				return acc;
			}, {
				value: Math.max(...durations.map(duration => duration.value))
			});
			this.setInterval(mostSuitable.interval);
		}
		setInterval(interval) {
			this.#currentInterval = interval;
			if (this.#layout.intervalSelector) {
				this.#layout.intervalSelector.innerText = this.#getIntervalPhrase(interval);
			}
		}
		#onTriggerClick() {
			if (this.#menu) {
				this.#closeMenu();
				return;
			}
			this.#showIntervalMenu();
		}
		#showIntervalMenu() {
			const trigger = this.#layout.intervalSelector;
			const menu = main_popup.MenuManager.create({
				id: 'tasks-flow-create-planned-completion-time-interval-menu' + Date.now(),
				bindElement: trigger,
				// Explicit, whatever the portal default: the keyboard cycle of the menu and the return of focus
				// to the trigger after it closes both belong to the focus trap.
				focusTrap: {
					initialFocus: 'container'
				},
				// Every adjustment is applied: the menu is placed before it is shown and centred once it has a size.
				bindOptions: {
					forceBindPosition: true
				},
				items: this.#intervals.map(interval => ({
					id: interval,
					text: this.#getIntervalPhrase(interval),
					onclick: (e, item) => {
						this.setInterval(item.id);
						this.emit('intervalChanged', {
							interval: item.id
						});
						this.#closeMenu();
					}
				})),
				events: {
					onShow: () => {
						const popup = menu.getPopupWindow();
						const popupWidth = popup.getPopupContainer().offsetWidth;
						const elementWidth = popup.bindElement.offsetWidth;
						popup.setOffset({
							offsetLeft: elementWidth / 2 - popupWidth / 2 + 4,
							offsetTop: 5
						});
						popup.adjustPosition();
						main_core.Dom.attr(trigger, 'aria-expanded', 'true');
						main_core.Event.bind(window, 'scroll', this.#handleScroll, true);
					},
					onClose: () => {
						const focusTrap = menu.getFocusTrap();
						// Closing during the opening animation precedes activation and its automatic focus return.
						if (trigger.isConnected && focusTrap && !focusTrap.isActive()) {
							focusTrap.restoreFocus();
						}
						menu.destroy();
					},
					onDestroy: () => {
						// A trigger taken out of the document cannot receive focus back: nothing else should get it.
						if (!trigger.isConnected) {
							menu.getPopupWindow().getFocusTrap()?.setRestoreFocus(false);
						}
						main_core.Event.unbind(window, 'scroll', this.#handleScroll, true);
						main_core.Dom.attr(trigger, 'aria-expanded', 'false');
						if (this.#menu === menu) {
							this.#menu = null;
						}
					}
				}
			});
			this.#menu = menu;
			// The keyboard focus enters the first item before the popup positions itself on show; placed beside
			// the trigger in advance, the item does not scroll a scrolled owner of the popup (a wizard step) away.
			menu.getPopupWindow().adjustPosition();
			menu.show();
		}
		#closeMenu(restoreFocus = true) {
			const menu = this.#menu;
			if (!menu) {
				return;
			}
			if (!restoreFocus) {
				menu.getPopupWindow().getFocusTrap()?.setRestoreFocus(false);
			}
			menu.close();
			if (this.#menu === menu) {
				menu.destroy();
			}
		}
		#onScroll() {
			const popup = this.#menu?.getPopupWindow();
			if (!popup) {
				return;
			}
			popup.adjustPosition();
			const popupRect = popup.bindElement.getBoundingClientRect();
			if (popupRect.top > window.innerHeight || popupRect.bottom < 0) {
				this.#closeMenu();
			}
		}
		#getIntervalPhrase(interval) {
			return main_core.Loc.getMessage(`TASKS_INTERVAL_SELECTOR_${interval.toUpperCase()}`);
		}
		#getIntervalDuration(interval) {
			const intervalDurations = {
				'minutes': 60,
				'hours': 60 * 60,
				'days': 60 * 60 * 24,
				'months': 60 * 60 * 24 * 30
			};
			return intervalDurations[interval];
		}
	}

	exports.IntervalSelector = IntervalSelector;

})(this.BX.Tasks = this.BX.Tasks || {}, BX, BX.Main, BX.Event);
//# sourceMappingURL=interval-selector.bundle.js.map
