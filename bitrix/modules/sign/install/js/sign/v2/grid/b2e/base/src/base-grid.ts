import { Event, Type } from 'main.core';
import { BaseEvent, EventEmitter } from 'main.core.events';
import { Menu, type MenuItemOptions } from 'main.popup';

import { ActionPanel } from 'sign.v2.grid.components.action-panel';

export type GridRow = {
	actionsMenu?: Menu|null,
	actions: MenuItemOptions[] | null,
	getActions: () => MenuItemOptions[] | null,
	getCheckbox: () => HTMLInputElement | null,
	getCells: () => HTMLElement[],
	getCellById: (id: string) => HTMLElement | null,
	getDataset: () => DOMStringMap,
};

type GridRows = {
	getBodyChild: () => GridRow[],
	getRows: () => GridRow[],
};

type Grid = {
	getId: () => string,
	getRows: () => GridRows,
	reloadTable: () => void,
};

const GRID_CHANGE_EVENTS = Object.freeze([
	'Grid::updated',
	'Grid::allRowsSelected',
	'Grid::allRowsUnselected',
	'Grid::thereSelectedRows',
	'Grid::noSelectedRows',
	'Grid::selectRow',
	'Grid::unselectRow',
]);

export abstract class BaseGrid
{
	readonly #gridId: string;
	#actionPanel: ActionPanel;
	#subscribedOnGridEvents: boolean = false;

	#onGridChanged = (event: BaseEvent) => {
		if (this.isOwnGridEvent(event))
		{
			this.#seedEmptyActionsForRowsWithoutActions();
			setTimeout(() => this.syncWithGridState(), 0);
		}
	};

	constructor(gridId: string, actionPanel: ActionPanel | null = null)
	{
		this.#gridId = gridId;
		this.#actionPanel = actionPanel ?? new ActionPanel();
	}

	/**
	 * The grid re-creates its rows on every reload, so the action seeding below is
	 * re-applied after each update.
	 */
	subscribeOnGridEvents(): void
	{
		Event.ready(() => {
			if (this.#subscribedOnGridEvents || !Type.isObject(this.getGrid()))
			{
				return;
			}

			this.#subscribedOnGridEvents = true;
			for (const eventName of GRID_CHANGE_EVENTS)
			{
				EventEmitter.subscribe(eventName, this.#onGridChanged);
			}
			this.#seedEmptyActionsForRowsWithoutActions();
			this.syncWithGridState();
		});
	}

	/**
	 * With exactly one row checked the shared action panel builds itself from that
	 * row's own actions. A row the annulment cannot apply to offers no action, the
	 * grid renders no actions button for it, and `Row.getActions()` then returns
	 * null: the panel, unlike the row menu, does not guard against that and throws
	 * instead of showing up. Seeding an empty action list keeps such rows selectable
	 * and simply leaves the panel empty for them. The list is assigned directly
	 * rather than through `Row.setActions()`, which would also render an (empty)
	 * actions button into the row.
	 */
	#seedEmptyActionsForRowsWithoutActions(): void
	{
		const grid = this.getGrid();
		if (!Type.isObject(grid))
		{
			return;
		}

		for (const row of grid.getRows().getBodyChild())
		{
			if (!Type.isArray(row.getActions()))
			{
				row.actions = [];
			}
		}
	}

	protected isOwnGridEvent(event: BaseEvent): boolean
	{
		const [eventGrid] = event?.getCompatData?.() ?? [];
		if (!Type.isObject(eventGrid))
		{
			return true;
		}

		const grid = eventGrid as Partial<Grid>;

		return grid === this.getGrid()
			|| (Type.isFunction(grid.getId) && grid.getId() === this.#gridId);
	}

	protected abstract syncWithGridState(): void;

	protected setActionButtonVisible(id: string, visible: boolean): void
	{
		this.#actionPanel.toggleActionButtonVisibility(id, visible);
	}

	protected setActionButtonDisabled(id: string, disabled: boolean): void
	{
		this.#actionPanel.toggleActionButton(id, !disabled);
	}

	protected getGrid(): Grid | null
	{
		return BX.Main.gridManager.getInstanceById(this.#gridId) as Grid | null;
	}

	protected reload(): void
	{
		const grid = this.getGrid();
		if (Type.isObject(grid))
		{
			grid.reloadTable();
		}
	}
}
