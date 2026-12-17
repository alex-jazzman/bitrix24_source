import { Dom, Event, Loc, Tag } from 'main.core';
import { type Menu, MenuManager } from 'main.popup';
import { EventEmitter } from 'main.core.events';
import './style.css';

export type Interval = 'minutes' | 'hours' | 'days' | 'months';

type Params = {
	intervals: Interval[],
	defaultInterval: Interval,
	value: number,
	showDropdownIcon: boolean,
}

const DEFAULT_INTERVAL = 'days';
const DEFAULT_INTERVALS = ['hours', 'days', 'months'];

export class IntervalSelector extends EventEmitter
{
	#params: Params;
	#layout: {
		intervalSelector: HTMLElement,
	};

	#intervals: Interval[];
	#currentInterval: Interval;
	#showDropdownIcon: boolean = false;
	#menu: ?Menu = null;
	#handleScroll: Function = this.#onScroll.bind(this);

	constructor(params: Params = {})
	{
		super(params);
		this.setEventNamespace('BX.Tasks.IntervalSelector');

		this.#params = params;
		this.#layout = {};

		this.#intervals = params.intervals || DEFAULT_INTERVALS;
		this.#currentInterval = params.defaultInterval || DEFAULT_INTERVAL;

		if (this.#params.value)
		{
			this.setSuitableInterval(this.#params.value);
		}

		if (params.showDropdownIcon)
		{
			this.#showDropdownIcon = true;
		}
	}

	render(): HTMLElement
	{
		this.#layout.intervalSelector = Tag.render`
			<button
				type="button"
				class="tasks-interval-selector${this.#showDropdownIcon ? ' tasks-interval-selector-dropdown' : ''}"
				aria-haspopup="menu"
				aria-expanded="false"
			>${this.#getIntervalPhrase(this.#currentInterval)}</button>
		`;

		Event.bind(this.#layout.intervalSelector, 'click', this.#onTriggerClick.bind(this));

		return this.#layout.intervalSelector;
	}

	getTrigger(): HTMLElement
	{
		return this.#layout.intervalSelector ?? this.render();
	}

	destroy(): void
	{
		// The owner goes away: the menu closes without sending focus back to a trigger that leaves with it.
		this.#closeMenu(false);
	}

	getInterval(): Interval
	{
		return this.#currentInterval;
	}

	getDuration(): number
	{
		return this.#getIntervalDuration(this.#currentInterval);
	}

	setSuitableInterval(value: number): void
	{
		const durations = this.#intervals.map((interval: Interval) => ({
			interval,
			value: value / this.#getIntervalDuration(interval),
		}));

		const mostSuitable = durations.reduce((acc, duration) => {
			if (duration.value % 1 === 0 && duration.value <= acc.value)
			{
				return {
					interval: duration.interval,
					value: duration.value,
				};
			}

			return acc;
		}, { value: Math.max(...durations.map((duration) => duration.value)) });

		this.setInterval(mostSuitable.interval);
	}

	setInterval(interval: Interval): void
	{
		this.#currentInterval = interval;
		if (this.#layout.intervalSelector)
		{
			this.#layout.intervalSelector.innerText = this.#getIntervalPhrase(interval);
		}
	}

	#onTriggerClick(): void
	{
		if (this.#menu)
		{
			this.#closeMenu();

			return;
		}

		this.#showIntervalMenu();
	}

	#showIntervalMenu(): void
	{
		const trigger = this.#layout.intervalSelector;
		const menu = MenuManager.create({
			id: 'tasks-flow-create-planned-completion-time-interval-menu' + Date.now(),
			bindElement: trigger,
			// Explicit, whatever the portal default: the keyboard cycle of the menu and the return of focus
			// to the trigger after it closes both belong to the focus trap.
			focusTrap: { initialFocus: 'container' },
			// Every adjustment is applied: the menu is placed before it is shown and centred once it has a size.
			bindOptions: { forceBindPosition: true },
			items: this.#intervals.map((interval: Interval) => ({
				id: interval,
				text: this.#getIntervalPhrase(interval),
				onclick: (e, item) => {
					this.setInterval(item.id);
					this.emit('intervalChanged', { interval: item.id });

					this.#closeMenu();
				},
			})),
			events: {
				onShow: () => {
					const popup = menu.getPopupWindow();
					const popupWidth = popup.getPopupContainer().offsetWidth;
					const elementWidth = popup.bindElement.offsetWidth;

					popup.setOffset({ offsetLeft: elementWidth / 2 - popupWidth / 2 + 4, offsetTop: 5 });
					popup.adjustPosition();

					Dom.attr(trigger, 'aria-expanded', 'true');
					Event.bind(window, 'scroll', this.#handleScroll, true);
				},
				onClose: () => {
					const focusTrap = menu.getFocusTrap();
					// Closing during the opening animation precedes activation and its automatic focus return.
					if (trigger.isConnected && focusTrap && !focusTrap.isActive())
					{
						focusTrap.restoreFocus();
					}

					menu.destroy();
				},
				onDestroy: () => {
					// A trigger taken out of the document cannot receive focus back: nothing else should get it.
					if (!trigger.isConnected)
					{
						menu.getPopupWindow().getFocusTrap()?.setRestoreFocus(false);
					}

					Event.unbind(window, 'scroll', this.#handleScroll, true);
					Dom.attr(trigger, 'aria-expanded', 'false');
					if (this.#menu === menu)
					{
						this.#menu = null;
					}
				},
			},
		});

		this.#menu = menu;
		// The keyboard focus enters the first item before the popup positions itself on show; placed beside
		// the trigger in advance, the item does not scroll a scrolled owner of the popup (a wizard step) away.
		menu.getPopupWindow().adjustPosition();
		menu.show();
	}

	#closeMenu(restoreFocus: boolean = true): void
	{
		const menu = this.#menu;
		if (!menu)
		{
			return;
		}

		if (!restoreFocus)
		{
			menu.getPopupWindow().getFocusTrap()?.setRestoreFocus(false);
		}

		menu.close();
		if (this.#menu === menu)
		{
			menu.destroy();
		}
	}

	#onScroll(): void
	{
		const popup = this.#menu?.getPopupWindow();
		if (!popup)
		{
			return;
		}

		popup.adjustPosition();

		const popupRect = popup.bindElement.getBoundingClientRect();
		if (popupRect.top > window.innerHeight || popupRect.bottom < 0)
		{
			this.#closeMenu();
		}
	}

	#getIntervalPhrase(interval: Interval): string
	{
		return Loc.getMessage(`TASKS_INTERVAL_SELECTOR_${interval.toUpperCase()}`);
	}

	#getIntervalDuration(interval: Interval): number
	{
		const intervalDurations = {
			'minutes': 60,
			'hours': 60 * 60,
			'days': 60 * 60 * 24,
			'months': 60 * 60 * 24 * 30,
		};

		return intervalDurations[interval];
	}
}
