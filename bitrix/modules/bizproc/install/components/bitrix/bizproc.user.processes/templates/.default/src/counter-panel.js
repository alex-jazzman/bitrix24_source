import { Dom, Loc } from 'main.core';
import { announce, makeActivatable } from 'bizproc.a11y';

import { subscribeToUnreadComments } from './comments-viewed';

// The test markers of the counters. `ui.counterpanel` draws them and takes no marker of its own, so
// they are put on once the panel is built.
const TEST_ID = {
	task: 'bizproc-user-processes-counter-task',
	comment: 'bizproc-user-processes-counter-comment',
};

type Counters = {
	task: number,
	comment: number,
}

export class CounterPanel
{
	filterId: string;
	counters: Counters;

	// Whether the panel stands over a group and not over the list of the person: such a panel counts the
	// rows it shows, and the counters of the whole portal are not what it is about.
	isGroupSurface: boolean;
	uiPanel;

	// The node the panel was drawn into - what the counters are looked for in when the focus has to be
	// handed to one of them.
	target: ?HTMLElement = null;

	constructor(options: {
		filterId: string,
		counters: Counters,
		isGroupSurface?: boolean,
	})
	{
		this.filterId = options.filterId;
		this.counters = options.counters;
		this.isGroupSurface = options.isGroupSurface === true;
	}

	renderTo(target: HTMLElement)
	{
		this.target = target;

		this.uiPanel = new BX.UI.CounterPanel({
			target,
			multiselect: false,
			title: Loc.getMessage('BIZPROC_USER_PROCESSES_TEMPLATE_COUNTERS_LABEL'),
			items: [
				{
					id: 'task',
					value: {
						value: this.counters?.task || 0,
						order: 1,
					},
					title: {
						value: Loc.getMessage('BIZPROC_USER_PROCESSES_TEMPLATE_COUNTERS_TASK'),
						order: 2,
					},
					color: this.#getTaskColor(this.counters?.task),
					separator: false,
					...this.#getItemEvents('active_task'),
				},
				{
					id: 'comment',
					value: this.counters?.comment || 0,
					title: Loc.getMessage('BIZPROC_USER_PROCESSES_TEMPLATE_COUNTERS_COMMENT'),
					color: this.#getCommentColor(this.counters?.comment),
					...this.#getItemEvents('comment'),
				},
			],
		});

		this.uiPanel.init();

		this.#markItem('task', TEST_ID.task);
		this.#markItem('comment', TEST_ID.comment);

		if (!this.isGroupSurface)
		{
			// counter items are clickable divs; panel binds its own click handlers,
			// so only role, tabindex and keyboard activation are added here
			target.querySelectorAll('.ui-counter-panel__item').forEach((item) => {
				makeActivatable(item, () => {});
			});
		}

		// a push carries the counters of the whole portal; over a group they would replace the count of
		// the group with numbers about something else
		if (!this.isGroupSurface)
		{
			this.#subscribeToPulls();
		}

		subscribeToUnreadComments({
			pull: BX.PULL,
			isGroupSurface: this.isGroupSurface,
			apply: (allUnread: number) => this.#updateItem('comment', allUnread, this.#getCommentColor(allUnread)),
		});
	}

	/**
	 * Puts new values on the panel. The panel is drawn once with the page and stands outside the grid, so
	 * what it shows would otherwise stay as it was until the page is reloaded - the push of the portal is
	 * not the only thing that changes these numbers, a group action changes them too.
	 */
	update(counters: ?Counters): void
	{
		if (!this.uiPanel || !counters)
		{
			return;
		}

		const task = counters.task ?? 0;
		const comment = counters.comment ?? 0;
		const hasChanged = task !== (this.counters?.task ?? 0) || comment !== (this.counters?.comment ?? 0);

		this.counters = counters;

		this.#updateItem('task', task, this.#getTaskColor(task));
		this.#updateItem('comment', comment, this.#getCommentColor(comment));

		if (hasChanged)
		{
			this.#announceCounters(task, comment);
		}
	}

	/**
	 * Hands the focus to the panel - what a neighbour is for: something taken off the screen beside it
	 * while the focus is on it would otherwise drop that focus on the document, and the person walking
	 * the list by keyboard would lose their place in it.
	 *
	 * The counter taken is the one the panel itself holds the stop of the walk on: `ui.counterpanel`
	 * walks its counters by a roving tabindex, so the whole row of them is ONE stop of the page, and it
	 * is the counter carrying `tabindex="0"`. Taking another one would move that stop behind the back
	 * of the panel.
	 *
	 * A panel with no counter to reach - over a group they are numbers to read and not controls - takes
	 * the focus on itself, so the person is left in the panel and not on the document.
	 *
	 * @returns Whether there was anything to hand the focus to.
	 */
	focusItem(): boolean
	{
		if (!this.target)
		{
			return false;
		}

		const receiver = this.target.querySelector('.ui-counter-panel__item[tabindex="0"]')
			?? this.target.querySelector('.ui-counter-panel__item')
		;

		if (receiver === null)
		{
			// the panel is no control and takes no focus of its own: it is given one for this case, and
			// stays out of the walk of the page all the same
			Dom.attr(this.target, 'tabindex', '-1');
			this.target.focus();

			return true;
		}

		receiver.focus();

		return true;
	}

	/** `ui.counterpanel` carries no live region of its own, so the new numbers are spoken from here. */
	#announceCounters(task: number, comment: number): void
	{
		const values = [
			`${Loc.getMessage('BIZPROC_USER_PROCESSES_TEMPLATE_COUNTERS_TASK')} ${task}`,
			`${Loc.getMessage('BIZPROC_USER_PROCESSES_TEMPLATE_COUNTERS_COMMENT')} ${comment}`,
		].join(', ');

		announce(`${Loc.getMessage('BIZPROC_USER_PROCESSES_TEMPLATE_COUNTERS_LABEL')} ${values}`);
	}

	/**
	 * What a counter does when pressed. Over a group there is nothing: the filter of the section is not
	 * drawn there, so a counter is a number to read and not a control to reach by mouse or by keyboard.
	 */
	#getItemEvents(presetId: string): Object
	{
		if (this.isGroupSurface)
		{
			return {};
		}

		return {
			eventsForActive: {
				click: this.#setFilterPreset.bind(this),
			},
			eventsForUnActive: {
				click: this.#setFilterPreset.bind(this, presetId),
			},
		};
	}

	#markItem(id: string, testId: string): void
	{
		const container = this.uiPanel.getItemById(id)?.getContainer();

		if (container)
		{
			Dom.attr(container, 'data-testid', testId);
		}
	}

	#updateItem(id: string, value: number, color: string): void
	{
		const item = this.uiPanel.getItemById(id);

		item?.updateValue(value);
		item?.updateColor(color);
	}

	#subscribeToPulls()
	{
		BX.PULL.subscribe({
			moduleId: 'main',
			command: 'user_counter',
			callback: (params) => {
				const taskCounterValue = (params[BX.message('SITE_ID')])?.bp_tasks ?? null;
				if (taskCounterValue !== null)
				{
					this.uiPanel.getItemById('task').updateValue(taskCounterValue);
					this.uiPanel.getItemById('task').updateColor(this.#getTaskColor(taskCounterValue));
				}
			},
		});
	}

	#getTaskColor(value): string
	{
		return value > 0 ? 'DANGER' : 'THEME';
	}

	#getCommentColor(value): string
	{
		return value > 0 ? 'SUCCESS' : 'THEME';
	}

	#setFilterPreset(presetId: string): void
	{
		const filterManager = this.#getFilterManager();
		if (!filterManager)
		{
			return;
		}

		const api = filterManager.getApi();
		const fields = {
			SYSTEM_PRESET: presetId ?? 'in_work',
		};

		api.setFields(fields);
		api.apply();
	}

	#getFilterManager(): ?BX.Main.Filter
	{
		if (this.filterId)
		{
			return BX.Main.filterManager?.getById(this.filterId);
		}

		// eslint-disable-next-line no-console
		console.warn('Filter not found');

		return null;
	}
}
