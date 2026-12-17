import { Dom, Event as DomEvent } from 'main.core';
import { EventEmitter, type BaseEvent } from 'main.core.events';

import { Confirmation } from '../component/confirmation';
import { Result } from '../component/result';
import { type DeleteHistory } from '../feature/delete-history';
import { type OperationSnapshot } from '../model/operation';

export type HistoryGrid = {
	getId(): string;
	getContainer(): HTMLElement;
	getData(): HistoryGridData;
	tableUnfade(): void;
	getRows(): {
		getSelectedIds(): string[];
		getBodyChild(): unknown[];
		unselectAll(): void;
	};
	getActionsPanel(): { getForAllCheckbox(): HTMLInputElement | null };
	enableActionsPanel(): void;
	disableActionsPanel(): void;
	disableForAllCounter(): void;
	adjustCheckAllCheckboxes(): void;
	updateCounterSelected(): void;
	reloadTable(method: string, data: Record<string, string>): void;
};

export type HistoryGridData = {
	parent: HistoryGrid;
	getResponse(): Element | null;
	request?: (
		url: string,
		method: string,
		data: unknown,
		action: unknown,
		then: unknown,
		error?: ((...args: unknown[]) => void) | null,
		urlParams?: unknown,
	) => unknown;
};

export class HistoryBulkDeleteApplication
{
	#grid: HistoryGrid;
	#feature: DeleteHistory;
	#confirmation: Confirmation = new Confirmation();
	#result: Result;
	#unsubscribe: () => void;
	#active: boolean = true;
	#revision: number = 0;
	#ui: Promise<void> = Promise.resolve();
	#request: Promise<void> = Promise.resolve();
	#reloading: boolean = false;
	#uiFailed: boolean = false;
	#confirming: boolean = false;
	#filterLocked: boolean = false;
	#filterInertState: boolean | null = null;
	#allPagesDisabledState: boolean | null = null;

	constructor(grid: HistoryGrid, feature: DeleteHistory, result: Result)
	{
		this.#grid = grid;
		this.#feature = feature;
		this.#result = result;
		this.#unsubscribe = feature.subscribe(this.#onSnapshot);
		DomEvent.bind(grid.getContainer(), 'change', this.#onSelectionChange);
		DomEvent.bind(grid.getContainer(), 'click', this.#onSelectionChange);
		DomEvent.bind(grid.getContainer(), 'click', this.#guardSelection, true);
		DomEvent.bind(grid.getContainer(), 'keydown', this.#guardSelection, true);
		EventEmitter.subscribe('Grid::confirmDialogApply', this.#onConfirmDialogApply);
		EventEmitter.subscribe('Grid::confirmDialogCancel', this.#onConfirmDialogCancel);
		this.#updateControls();
	}

	async apply(): Promise<void>
	{
		if (!this.#active || this.isRunning() || this.#confirming)
		{
			return;
		}

		const allPages = this.#allPages();
		const ids = this.#grid.getRows().getSelectedIds().map(Number);
		if (this.#grid.getRows().getBodyChild().length === 0 || (!allPages && ids.length === 0))
		{
			return;
		}

		const revision = this.#revision;
		this.#uiFailed = false;
		this.#confirming = true;
		try
		{
			const scope = await this.#feature.prepareSelection(
				allPages ? 'filter' : 'explicit',
				allPages ? undefined : ids,
			);
			if (!this.#active || revision !== this.#revision)
			{
				return;
			}

			await this.#enqueue(async () => {
				await this.#confirmation.showConfirmation(scope, () => {
					if (this.#active && revision === this.#revision && !this.#uiFailed)
					{
						this.#confirming = false;
						this.#request = this.#feature.confirm();
					}
				}, () => {
					this.#confirming = false;
					this.#feature.cancel();
				});
			});
		}
		catch
		{
			this.#confirming = false;
			// The feature publishes protocol failures; the UI queue handles loading failures.
		}
	}

	isRunning(): boolean
	{
		const snapshot = this.#feature.getSnapshot();

		return snapshot.state === 'running' || snapshot.canRetry;
	}

	isReloading(): boolean
	{
		return this.#reloading;
	}

	async whenIdle(): Promise<void>
	{
		await this.#request;
		await this.#ui;
	}

	destroy(clearSelection: boolean = true): void
	{
		this.#active = false;
		this.#revision++;
		this.#unsubscribe();
		DomEvent.unbind(this.#grid.getContainer(), 'change', this.#onSelectionChange);
		DomEvent.unbind(this.#grid.getContainer(), 'click', this.#onSelectionChange);
		DomEvent.unbind(this.#grid.getContainer(), 'click', this.#guardSelection, true);
		DomEvent.unbind(this.#grid.getContainer(), 'keydown', this.#guardSelection, true);
		EventEmitter.unsubscribe('Grid::confirmDialogApply', this.#onConfirmDialogApply);
		EventEmitter.unsubscribe('Grid::confirmDialogCancel', this.#onConfirmDialogCancel);
		this.#confirmation.hide();
		this.#feature.invalidate();
		this.#setFilterLocked(false);
		this.#setAllPagesLocked(false);
		if (!clearSelection)
		{
			return;
		}

		this.#grid.getRows().unselectAll();
		this.#grid.disableForAllCounter();
		this.#grid.adjustCheckAllCheckboxes();
		this.#grid.updateCounterSelected();
		const allPages = this.#grid.getActionsPanel().getForAllCheckbox();
		if (allPages)
		{
			allPages.checked = false;
		}
	}

	#allPages(): boolean
	{
		return this.#grid.getActionsPanel().getForAllCheckbox()?.checked === true;
	}

	#invalidate(): void
	{
		this.#revision++;
		this.#confirming = false;
		this.#confirmation.hide();
		this.#feature.invalidate();
	}

	#onSelectionChange = (event: Event): void => {
		const target = event.target as HTMLElement;
		const rowCheckbox = target.closest('td.main-grid-cell-checkbox, th.main-grid-cell-checkbox');
		if (rowCheckbox || target.matches('input[type="checkbox"]'))
		{
			this.#invalidate();
			const allPages = this.#grid.getActionsPanel().getForAllCheckbox();
			if (allPages && target !== allPages)
			{
				allPages.checked = false;
				this.#grid.disableForAllCounter();
			}
			this.#updateControls();
		}
	};

	#onConfirmDialogApply = (event: BaseEvent): void => {
		const [button] = event.getData();
		if (button?.getId?.() !== `${this.#grid.getId()}-confirm-dialog-apply-button`)
		{
			return;
		}

		const allPages = this.#grid.getActionsPanel().getForAllCheckbox();
		const allPagesCounter = this.#grid.getContainer().querySelector('.main-grid-panel-counter-for-all-enable');
		if (allPagesCounter && allPages)
		{
			allPages.checked = true;
		}
		this.#updateControls();
	};

	#onConfirmDialogCancel = (event: BaseEvent): void => {
		const [button] = event.getData();
		if (button?.getId?.() === `${this.#grid.getId()}-confirm-dialog-cancel-button`)
		{
			this.#updateControls();
		}
	};

	#guardSelection = (event: Event): void => {
		const target = event.target as HTMLElement;
		const selection = target.closest(
			'tr.main-grid-row-body, td.main-grid-cell-checkbox, th.main-grid-cell-checkbox, .main-grid-panel-wrap',
		);
		const action = target.closest('[role="button"], button');
		const disabledAction = action?.closest('.main-grid-action-panel')
			&& (action.getAttribute('aria-disabled') === 'true' || action.hasAttribute('disabled')
				|| this.#grid.getRows().getBodyChild().length === 0
				|| (!this.#allPages() && this.#grid.getRows().getSelectedIds().length === 0))
		;
		const activation = event.type === 'click'
			|| ['Enter', ' ', 'Spacebar', 'ArrowDown', 'ArrowUp'].includes((event as KeyboardEvent).key)
		;
		if ((this.isRunning() && selection) || (activation && disabledAction))
		{
			event.preventDefault();
			event.stopImmediatePropagation();
		}
	};

	#updateControls(): void
	{
		const isRunning = this.isRunning();
		Dom.attr(this.#grid.getContainer(), 'aria-busy', String(isRunning));
		this.#setFilterLocked(isRunning);
		this.#setAllPagesLocked(isRunning);
		if (!isRunning && this.#grid.getRows().getBodyChild().length > 0
			&& (this.#allPages() || this.#grid.getRows().getSelectedIds().length > 0))
		{
			this.#grid.enableActionsPanel();
		}
		else
		{
			this.#grid.disableActionsPanel();
		}
	}

	#setAllPagesLocked(locked: boolean): void
	{
		const allPages = this.#grid.getActionsPanel().getForAllCheckbox();
		if (!allPages)
		{
			return;
		}

		if (locked && this.#allPagesDisabledState === null)
		{
			this.#allPagesDisabledState = allPages.disabled;
			allPages.disabled = true;
		}
		else if (!locked && this.#allPagesDisabledState !== null)
		{
			allPages.disabled = this.#allPagesDisabledState;
			this.#allPagesDisabledState = null;
		}
	}

	#setFilterLocked(locked: boolean): void
	{
		if (locked === this.#filterLocked)
		{
			return;
		}

		const filter = document.getElementById(`${this.#grid.getId()}_search_container`);
		if (!filter)
		{
			return;
		}

		this.#filterLocked = locked;
		if (locked)
		{
			this.#filterInertState = filter.hasAttribute('inert');
			filter.setAttribute('inert', '');
			Dom.addClass(filter, 'main-ui-disable');
		}
		else
		{
			filter.toggleAttribute('inert', this.#filterInertState === true);
			this.#filterInertState = null;
			Dom.removeClass(filter, 'main-ui-disable');
		}
	}

	#onSnapshot = (snapshot: OperationSnapshot): void => {
		this.#updateControls();
		if (snapshot.state === 'running')
		{
			void this.#enqueue(() => this.#result.render(snapshot, undefined, () => this.#feature.cancel()));
		}
		else if (snapshot.state === 'completed' || snapshot.state === 'failed' || snapshot.state === 'cancelled')
		{
			void this.#enqueue(async () => {
				this.#confirmation.hide();
				await this.#result.render(snapshot, snapshot.canRetry ? () => {
					this.#request = this.#feature.retry();
				} : undefined);

				if (this.#active && snapshot.progress && !snapshot.canRetry)
				{
					this.#reloadWithCurrentFilter();
				}
			});
		}
	};

	#enqueue(show: () => Promise<void>): Promise<void>
	{
		const revision = this.#revision;
		this.#ui = this.#ui.then(async () => {
			if (this.#active && revision === this.#revision && !this.#uiFailed)
			{
				await show();
			}
		}).catch(async () => {
			if (this.#active && revision === this.#revision)
			{
				this.#uiFailed = true;
				this.#confirming = false;
				this.#confirmation.hide();
				const snapshot = this.#feature.getSnapshot();
				this.#feature.cancel();
				await this.#result.render({
					...snapshot,
					state: 'failed',
					errorCode: 'OPERATION_FAILED',
					canRetry: false,
				});

				if (snapshot.progress && snapshot.state !== 'running' && !snapshot.canRetry)
				{
					this.#reloadWithCurrentFilter();
				}
			}
		});

		return this.#ui;
	}

	#reloadWithCurrentFilter(): void
	{
		if (!this.#reloading)
		{
			this.#reloading = true;
			this.#grid.getRows().unselectAll();
			this.#grid.reloadTable('GET', {});
		}
	}
}
