import { addCustomEvent, removeCustomEvent, Type } from 'main.core';

import { type QuotaRow } from '../../model/quota-list/types';

export type QuotaGridListeners = {
	onReady: () => void,
	onUpdated: () => void,
	onSelectionChange: () => void,
	onSort: (columnId: string, order: string) => void,
};

// main.ui.grid is no extension of the core: as much of it as the section uses, from the global namespace.
type GridRow = {
	getNode: () => HTMLElement,
	getActionsButton: () => HTMLElement | null,
};

// A column of DEFAULT_COLUMNS: `id` is the column code, `name` is its translated heading.
type GridHeader = {
	id: string,
	name: string,
	sort_order: string,
};

type MainGrid = {
	getContainerId: () => string,
	getContainer?: () => HTMLElement | null,
	getRows: () => {
		getBodyChild: () => GridRow[],
		getSelectedIds: () => string[],
		getById: (id: string) => GridRow | null,
	},
	getPagination: () => {
		getCurrentPage: () => number | null,
		getCurrentPageParams: () => Record<string, string> | null,
	},
	reloadTable: (
		method: string,
		data: object,
		callback: () => void,
		url: string,
		urlParams: Record<string, string> | null,
	) => void,
};

type GridManager = {
	getById: (id: string) => { instance: MainGrid } | null,
};

const READY_EVENT = 'Grid::ready';
const UPDATED_EVENT = 'Grid::updated';
const SORT_EVENT = 'BX.Main.grid:sort';
const SELECTION_EVENTS = [
	'Grid::selectRow',
	'Grid::unselectRow',
	'Grid::selectRows',
	'Grid::unselectRows',
	'Grid::allRowsSelected',
	'Grid::allRowsUnselected',
	'Grid::thereSelectedRows',
	'Grid::noSelectedRows',
];

const PAGINATION_LINK_SELECTOR = '.main-ui-pagination a[href]';

const ROW_ATTRIBUTE = 'data-quota-row';
const TOTAL_ATTRIBUTE = 'data-quota-total';

function findGrid(id: string): MainGrid | null
{
	const manager = (globalThis as { BX?: { Main?: { gridManager?: GridManager } } }).BX?.Main?.gridManager;

	return manager?.getById(id)?.instance ?? null;
}

function parseRow(node: HTMLElement): QuotaRow | null
{
	const encoded = node.getAttribute(ROW_ATTRIBUTE);
	if (encoded === null)
	{
		return null;
	}

	try
	{
		const row: unknown = JSON.parse(encoded);

		return Type.isPlainObject(row) ? row as QuotaRow : null;
	}
	catch
	{
		return null;
	}
}

export class QuotaGrid
{
	#id: string;
	// The grid fires its ready event from its own constructor, before the manager has heard of it.
	#announcedGrid: MainGrid | null = null;
	#listeners: QuotaGridListeners | null = null;

	constructor(id: string)
	{
		this.#id = id;
	}

	attach(listeners: QuotaGridListeners): void
	{
		this.detach();
		this.#listeners = listeners;

		addCustomEvent(window, READY_EVENT, this.#handleReady);
		addCustomEvent(window, UPDATED_EVENT, this.#handleUpdated);
		addCustomEvent(window, SORT_EVENT, this.#handleSort);
		SELECTION_EVENTS.forEach((eventName: string) => {
			addCustomEvent(window, eventName, this.#handleSelectionChange);
		});

		if (this.isReady())
		{
			listeners.onReady();
		}
	}

	detach(): void
	{
		removeCustomEvent(window, READY_EVENT, this.#handleReady);
		removeCustomEvent(window, UPDATED_EVENT, this.#handleUpdated);
		removeCustomEvent(window, SORT_EVENT, this.#handleSort);
		SELECTION_EVENTS.forEach((eventName: string) => {
			removeCustomEvent(window, eventName, this.#handleSelectionChange);
		});

		this.#listeners = null;
		this.#announcedGrid = null;
	}

	isReady(): boolean
	{
		return this.#grid() !== null;
	}

	rows(): QuotaRow[]
	{
		return this.#bodyNodes().map((node: HTMLElement) => parseRow(node)).filter((row) => row !== null);
	}

	total(): number
	{
		const total = Number(this.#bodyNodes()[0]?.getAttribute(TOTAL_ATTRIBUTE));

		return Number.isInteger(total) && total > 0 ? total : 0;
	}

	selectedIds(): number[]
	{
		return (this.#grid()?.getRows().getSelectedIds() ?? []).map(Number);
	}

	currentPage(): number
	{
		return Math.max(this.#grid()?.getPagination().getCurrentPage() ?? 1, 1);
	}

	reload(): Promise<void>
	{
		const grid = this.#grid();
		if (grid === null)
		{
			return Promise.resolve();
		}

		return new Promise((resolve) => {
			grid.reloadTable('GET', {}, resolve, '', grid.getPagination().getCurrentPageParams());
		});
	}

	actionsButton(userId: number): HTMLElement | null
	{
		return this.#grid()?.getRows().getById(String(userId))?.getActionsButton() ?? null;
	}

	/**
	 * A link of the pages under the rows. The number of the current page is plain text, so the
	 * keyboard is given the first link that stands among the pages after the grid drew them anew.
	 */
	paginationLink(): HTMLElement | null
	{
		return this.#grid()?.getContainer?.()?.querySelector<HTMLElement>(PAGINATION_LINK_SELECTOR) ?? null;
	}

	#grid(): MainGrid | null
	{
		return findGrid(this.#id) ?? this.#announcedGrid;
	}

	#bodyNodes(): HTMLElement[]
	{
		return (this.#grid()?.getRows().getBodyChild() ?? []).map((row: GridRow) => row.getNode());
	}

	#isOwn(grid: MainGrid | undefined): boolean
	{
		return grid?.getContainerId() === this.#id;
	}

	#handleReady = (grid: MainGrid): void => {
		if (this.#isOwn(grid))
		{
			this.#announcedGrid = grid;
			this.#listeners?.onReady();
		}
	};

	#handleUpdated = (grid: MainGrid): void => {
		if (this.#isOwn(grid))
		{
			this.#listeners?.onUpdated();
		}
	};

	#handleSort = (header: GridHeader, grid: MainGrid): void => {
		if (this.#isOwn(grid))
		{
			this.#listeners?.onSort(header.id, header.sort_order);
		}
	};

	#handleSelectionChange = (): void => {
		this.#listeners?.onSelectionChange();
	};
}
