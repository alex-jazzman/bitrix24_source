import { Dom, Event, Runtime, Type } from 'main.core';
import { type BaseEvent, EventEmitter } from 'main.core.events';

const DOWNLOAD_ACTION_ID = 'sign-hand-out-result-bulk-action-download';
const GRID_SELECTION_EVENTS = [
	'Grid::thereSelectedRows',
	'Grid::allRowsSelected',
	'Grid::allRowsUnselected',
	'Grid::noSelectedRows',
	'Grid::selectRow',
	'Grid::unselectRow',
];

type HandOutApi = {
	downloadArchive: (operationId: number, itemIds: number[]) => void,
};

type HandOutResultGridOptions = {
	gridId: string,
	operationId: number,
	downloadDisabledHint: string,
	api?: HandOutApi,
};

type Grid = {
	getId: () => string,
	getContainer: () => HTMLElement,
	getRows: () => { getSelectedIds: () => Array<number | string> },
	tableFade: () => void,
	tableUnfade: () => void,
};

type UiActionPanel = {
	params?: { gridId?: string },
	grid?: Grid,
	showTotalSelectedBlock?: boolean,
	setTotalSelectedItems: (count: number) => void,
	buildPanelByGroup: () => void,
	handleGridSelectItem?: () => void,
};

export class HandOutResultGrid
{
	#gridId: string;
	#operationId: number;
	#downloadDisabledHint: string;
	#api: HandOutApi | null;
	#storedOnClick: HTMLElement['onclick'] = null;
	#downloadAvailable = false;
	#downloadInProgress = false;
	#subscribed = false;
	#boundControls: WeakSet<HTMLElement> = new WeakSet();
	#onGridUpdated = (event: BaseEvent) => {
		if (!this.#isOwnGridEvent(event))
		{
			return;
		}

		this.#prepareRowCheckboxes();
		this.refresh();
	};
	#onGridSelectionChanged = (event: BaseEvent) => {
		if (this.#isOwnGridEvent(event))
		{
			this.refresh();
		}
	};
	#onUiActionPanelCreated = (event: BaseEvent) => {
		const [panel] = event?.getCompatData?.() ?? [];
		if (!Type.isObject(panel) || (panel as UiActionPanel).params?.gridId !== this.#gridId)
		{
			return;
		}

		const targetPanel = panel as UiActionPanel;
		targetPanel.handleGridSelectItem = () => {
			const selectedIds = targetPanel.grid?.getRows?.()?.getSelectedIds?.();
			if (targetPanel.showTotalSelectedBlock && Type.isArray(selectedIds))
			{
				targetPanel.setTotalSelectedItems(selectedIds.length);
			}

			targetPanel.buildPanelByGroup();
		};
	};
	#onWindowUnload = () => this.destroy();

	constructor(options: HandOutResultGridOptions)
	{
		this.#gridId = options.gridId;
		this.#operationId = options.operationId;
		this.#downloadDisabledHint = options.downloadDisabledHint;
		this.#api = options.api ?? null;
	}

	subscribe(): void
	{
		EventEmitter.subscribe('BX.UI.ActionPanel:created', this.#onUiActionPanelCreated);
		Event.ready(() => {
			if (this.#subscribed || !Type.isObject(this.#getGrid()))
			{
				return;
			}

			this.#subscribed = true;
			EventEmitter.subscribe('Grid::updated', this.#onGridUpdated);
			GRID_SELECTION_EVENTS.forEach((eventName) => {
				EventEmitter.subscribe(eventName, this.#onGridSelectionChanged);
			});
			Event.bind(window, 'unload', this.#onWindowUnload);
			this.#prepareRowCheckboxes();
			this.refresh();
		});
	}

	destroy(): void
	{
		EventEmitter.unsubscribe('BX.UI.ActionPanel:created', this.#onUiActionPanelCreated);
		if (!this.#subscribed)
		{
			return;
		}

		EventEmitter.unsubscribe('Grid::updated', this.#onGridUpdated);
		GRID_SELECTION_EVENTS.forEach((eventName) => {
			EventEmitter.unsubscribe(eventName, this.#onGridSelectionChanged);
		});
		Event.unbind(window, 'unload', this.#onWindowUnload);
		this.#subscribed = false;
	}

	refresh(): void
	{
		const itemIds = this.#getSelectedItemIds();
		this.#downloadAvailable = itemIds.length > 0 && itemIds.every((itemId) => this.#hasReadyFile(itemId));
		this.#render();
	}

	async downloadSelected(): Promise<void>
	{
		const itemIds = this.#getSelectedItemIds();
		if (
			this.#downloadInProgress
			|| itemIds.length === 0
			|| itemIds.some((itemId) => !this.#hasReadyFile(itemId))
		)
		{
			return;
		}

		this.#downloadInProgress = true;
		this.#render();
		const grid = this.#getGrid();
		const gridContainer = grid?.getContainer() ?? null;
		grid?.tableFade();
		Dom.attr(gridContainer, 'aria-busy', 'true');

		try
		{
			const api = await this.#getApi();
			api.downloadArchive(this.#operationId, itemIds);
		}
		catch (error)
		{
			console.error(error);
		}
		finally
		{
			grid?.tableUnfade();
			Dom.attr(gridContainer, 'aria-busy', null);
			this.#downloadInProgress = false;
			this.refresh();
		}
	}

	async #getApi(): Promise<HandOutApi>
	{
		if (this.#api === null)
		{
			const { Api } = await Runtime.loadExtension('sign.v2.api') as unknown as {
				Api: new () => { handOut: HandOutApi },
			};
			this.#api = (new Api()).handOut;
		}

		return this.#api as HandOutApi;
	}

	#isOwnGridEvent(event: BaseEvent): boolean
	{
		const [eventGrid] = event?.getCompatData?.() ?? [];
		if (!Type.isObject(eventGrid))
		{
			return false;
		}

		const grid = eventGrid as Partial<Grid>;

		return grid === this.#getGrid()
			|| grid.getId?.() === this.#gridId
		;
	}

	#getGrid(): Grid | null
	{
		return (BX.Main.gridManager?.getInstanceById(this.#gridId)
			?? BX.Main.gridManager?.getById(this.#gridId)?.instance
			?? null) as Grid | null;
	}

	#getSelectedItemIds(): number[]
	{
		const grid = this.#getGrid();
		if (!Type.isObject(grid))
		{
			return [];
		}

		return grid.getRows().getSelectedIds()
			.map((id: number | string) => Number(id))
			.filter((id: number) => Number.isInteger(id) && id > 0)
		;
	}

	#hasReadyFile(itemId: number): boolean
	{
		const grid = this.#getGrid();
		const row = grid?.getContainer()?.querySelector<HTMLElement>(`.main-grid-row[data-id="${itemId}"]`);

		return row?.dataset.downloadAvailable === 'true';
	}

	#render(): void
	{
		const control = document.getElementById(DOWNLOAD_ACTION_ID);
		if (control === null)
		{
			return;
		}

		this.#prepareControl(control);
		const enabled = this.#downloadAvailable && !this.#downloadInProgress;
		const disabledHint = this.#downloadAvailable || this.#downloadInProgress
			? ''
			: this.#downloadDisabledHint
		;
		this.#toggleDownload(enabled);
		Dom.attr(control, 'title', enabled ? '' : disabledHint);
		control.setAttribute('aria-disabled', enabled ? 'false' : 'true');
		this.#setAccessibleReason(control, enabled ? '' : disabledHint);
	}

	#toggleDownload(enabled: boolean): void
	{
		const control = document.getElementById(DOWNLOAD_ACTION_ID);
		if (control === null)
		{
			return;
		}

		const disabledClass = 'ui-action-panel-item-is-disabled';
		if (!enabled && !Dom.hasClass(control, disabledClass))
		{
			Dom.addClass(control, disabledClass);
			Dom.style(control, 'user-select', 'none');
			this.#storedOnClick = control.onclick;
			control.onclick = () => false;

			return;
		}

		if (enabled && Dom.hasClass(control, disabledClass))
		{
			Dom.removeClass(control, disabledClass);
			Dom.style(control, 'user-select', 'auto');
			control.onclick = this.#storedOnClick;
		}
	}

	#prepareControl(control: HTMLElement): void
	{
		const targetControl = control;
		targetControl.dataset.testid = DOWNLOAD_ACTION_ID;
		targetControl.setAttribute('role', 'button');
		targetControl.setAttribute('tabindex', '0');
		targetControl.closest('.ui-action-panel')?.setAttribute(
			'data-testid',
			'sign-hand-out-result-bulk-action-panel',
		);
		if (this.#boundControls.has(targetControl))
		{
			return;
		}

		Event.bind(targetControl, 'click', (event) => {
			if (targetControl.getAttribute('aria-disabled') === 'true')
			{
				event.preventDefault();
				event.stopImmediatePropagation();
			}
		}, true);
		Event.bind(targetControl, 'keydown', (event) => {
			if (event.key !== 'Enter' && event.key !== ' ')
			{
				return;
			}

			event.preventDefault();
			if (targetControl.getAttribute('aria-disabled') !== 'true')
			{
				(document.getElementById(`${DOWNLOAD_ACTION_ID}_control`) ?? targetControl).click();
			}
		});
		this.#boundControls.add(targetControl);
	}

	#setAccessibleReason(control: HTMLElement, reason: string): void
	{
		if (reason === '')
		{
			control.removeAttribute('aria-label');

			return;
		}

		const text = (control.textContent ?? '').replaceAll(/\s+/g, ' ').trim();
		control.setAttribute('aria-label', text === '' ? reason : `${text}. ${reason}`);
	}

	#prepareRowCheckboxes(): void
	{
		const grid = this.#getGrid();
		if (!Type.isObject(grid))
		{
			return;
		}

		grid.getContainer().querySelectorAll<HTMLInputElement>('.main-grid-row input[type="checkbox"]')
			.forEach((checkbox: HTMLInputElement) => {
				const row = checkbox.closest<HTMLElement>('.main-grid-row');
				const itemId = Number(row?.dataset.id);
				if (Number.isInteger(itemId) && itemId > 0)
				{
					checkbox.dataset.testid = `sign-hand-out-result-row-checkbox-${itemId}`;
				}
			});
	}

}
