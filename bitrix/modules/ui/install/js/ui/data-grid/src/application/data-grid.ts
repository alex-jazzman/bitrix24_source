import { Loc, Reflection, Type } from 'main.core';
import { BaseEvent, EventEmitter } from 'main.core.events';
import { BitrixVue, markRaw, watch, type Component, type VueCreateAppResult } from 'ui.vue3';
import { locMixin } from 'ui.vue3.mixins.loc-mixin';
import { createPinia, disposePinia, type Pinia } from 'ui.vue3.pinia';

import {
	ActionPanelPosition,
	DataGridEvent,
	GRID_CONTEXT_KEY,
	GridDensity,
	GridLayout,
	LoadingState,
	LoadOutcome,
	PaginationMode,
	RowRefreshOutcome,
	type ActionPanelPositionValue,
	type GridDensityValue,
	type GridLayoutValue,
	type LoadOutcomeValue,
	type PaginationModeValue,
	type RowRefreshOutcomeValue,
} from '../const/const';
import { CUSTOM_CELL_RENDERERS } from '../component/grid-cell/renderers';
import { addRow as addRowToGrid, startAdding } from '../feature/add-row/add-row';
import { setGrouping, setTree } from '../feature/change-grouping/change-grouping';
import { isFilterApplied, readFilterValues } from '../feature/filter-by-value/filter-by-value';
import { goToCountedPage } from '../feature/change-query/change-query';
import { loadKeepingSelection } from '../feature/keep-selection/keep-selection';
import { getSettingsState, SettingsKeeper, takePendingSettings } from '../feature/keep-settings/keep-settings';
import { loadRows, refreshRows, startReplacing } from '../feature/load-rows/load-rows';
import { putHostRow, refreshRow } from '../feature/refresh-row/refresh-row';
import { getColumnMeta, registerCustomCellMeta, type CellAlign, type SkeletonShape } from '../lib/cell-type/cell-type';
import { watchInput } from '../lib/focus/release-focus';
import { applyGridSettings, type SettingsState } from '../lib/grid-settings/grid-settings';
import { notifyLoadError } from '../lib/load-extension/load-extension';
import {
	ControllerDataSource,
	isActionNotSupported,
	isRowNotFound,
} from '../infrastructure/service/controller-data-source/controller-data-source';
import {
	ControllerSettingsStorage,
	type LegacyGridRequest,
} from '../infrastructure/service/settings-storage/settings-storage';
import { GRID_PINIA_KEY, useGridStore, type GridStore } from '../model/grid/grid';
import {
	type CellButtonEvent,
	type CellValue,
	type EmptyStateOptions,
	type FilterItem,
	type GridColumn,
	type GridContext,
	type GridDataSource,
	type GridAddOutcome,
	type GridAddPlacement,
	type GridComposer,
	type GridFeatures,
	type GridGrouping,
	type GridHighlightOptions,
	type GridQueryState,
	type GridQuickAdd,
	type GridRefreshOptions,
	type GridReloadOptions,
	type GridRow,
	type GridSelection,
	type GridSettings,
	type GridSettingsStorage,
	type GridSort,
	type LegacyGrid,
	type GroupAction,
	type LinkClickEvent,
	type QuickActionEvent,
	type RowAction,
	type RowDragOptions,
	type RowDragRules,
	type RowEntry,
	type RowId,
} from '../model/grid/types';
import { App } from './app';

export type DataGridOptions = {
	id: string,
	columns: GridColumn[],
	dataSource: GridDataSource,
	layout?: GridLayoutValue,
	density?: GridDensityValue,
	/** Where the panel of the selected rows stands: under the rows by default, or over the titles of the columns. */
	actionPanelPosition?: ActionPanelPositionValue,
	paginationMode?: PaginationModeValue,
	pageSize?: number,
	pageSizes?: number[],
	pinnedColumnIds?: string[],
	/**
	 * The order the source gives the rows in when it is asked for no sort, by a sortable column: its title shows the
	 * arrow while the user sorts by none, and a click on it turns the order round. The rows are still asked for
	 * without a sort, and a sort the user keeps in the settings comes first.
	 */
	defaultSort?: GridSort | null,
	rowActions?: (row: GridRow) => RowAction[],
	groupActions?: GroupAction[],
	emptyState?: EmptyStateOptions,
	filterId?: string,
	/** The checkboxes and the group actions; true by default. */
	selectable?: boolean,
	/** The gear of the column settings; true by default. */
	columnSettings?: boolean,
	/** The menus of the columns; true by default. */
	columnMenu?: boolean,
	/** Resizing the columns by their edges; true by default. */
	resizable?: boolean,
	/** Moving the columns by dragging their titles and from their menus; true by default. */
	movable?: boolean,
	/** The total and the paging under the rows; true by default. */
	footer?: boolean,
	/** The ears that scroll a wide table sideways; true by default, left out of a table too low for them. */
	scrollEars?: boolean,
	/** A height of its own for the viewport layout, px: a grid in a card or a popup. */
	height?: number,
	/**
	 * Keeps what the user sets up in the grid — the order, the widths, the visibility, the pinning and the wrapping
	 * of the columns, the sort and the page size — by the id of the grid; true by default.
	 */
	saveSettings?: boolean,
	/**
	 * The settings of the user rendered with the page by `\Bitrix\UI\DataGrid\UserSettings::get($id)`, null for
	 * none: the grid shows them at once and does not ask for them.
	 */
	settings?: GridSettings | null,
	/** Where the settings are kept: the user options of the portal by default. */
	settingsStorage?: GridSettingsStorage,
	/**
	 * The grid of main.ui.grid this one takes the place of: as the grid loads the settings of the user, the view
	 * the user had there is carried over once (`\Bitrix\UI\DataGrid\LegacyUserSettings`). Only for the settings
	 * the grid loads itself: a page that renders `settings` carries them over before it reads them, and with
	 * `saveSettings: false` or a `settingsStorage` of its own nothing is carried over.
	 */
	legacyGrid?: LegacyGrid,
	/** The column the rows come grouped by, unless the user changed it; the source gives the groups (fetchGroups). */
	grouping?: GridGrouping | null,
	/**
	 * The rows as a tree, unless the user changed it: true or false for a source that gives a row the count of its
	 * children and the children of a row, which makes the column settings offer the switch; none for a list.
	 */
	tree?: boolean,
	/**
	 * The quick creation of rows in the grid: the composer of a new row takes the text of the column, the source
	 * creates the row (GridDataSource.create). The composer opens by startAdding(), in a group and under a row.
	 */
	quickAdd?: GridQuickAdd,
	/**
	 * The rows change their order by the grips of a column of their own, by the mouse and by the keyboard; a row may
	 * go to another group and under another parent unless told otherwise. The source keeps the order
	 * (GridDataSource.moveRow): without it the rows are not dragged. A sorted list keeps the order of its sort.
	 * The headers of the groups get grips for a source with moveGroup; a ControllerDataSource gets them only with
	 * `groups: true`, for a controller whose source keeps the order of the groups (MovableGroupsDataSource).
	 */
	rowDrag?: boolean | RowDragOptions,
};

/**
 * A cell a module brings for the custom type. The component gets the props `column`,
 * `value`, `rowId`, `editable` and `lines`; it has to be registered before the grid is mounted.
 */
export type CustomCellDefinition = {
	component: Component,
	align?: CellAlign,
	tall?: boolean,
	skeleton?: (room: number, share: number) => SkeletonShape,
	lines?: number,
	filterValue?: (value: CellValue) => FilterItem | null,
	/**
	 * Runs the quick action of the type. A handler that loads something before it shows it gives
	 * a promise: the button waits until it settles, and a promise that fails says the data did not load.
	 */
	quickAction?: (event: QuickActionEvent) => void | Promise<unknown>,
};

type FilterPromise = {
	fulfill: () => void,
	reject: (reason?: unknown) => void,
};

type FilterManager = {
	getById: (id: string) => { resetFilter: () => void } | null,
};

const FILTER_BEFORE_APPLY_EVENT = 'BX.Main.Filter:beforeApply';
const FILTER_APPLY_EVENT = 'BX.Main.Filter:apply';
// main.ui.filter settles its promise neither way when it fails to save the values: the placeholders
// give the rows back after this long without the apply event.
const FILTER_SAVE_TIMEOUT = 15000;
// The grid waits for the settings of the user this long before it shows the rows as the code has them.
const SETTINGS_LOAD_TIMEOUT = 3000;

function getFeatures(options: DataGridOptions): GridFeatures
{
	return {
		selectable: options.selectable ?? true,
		columnSettings: options.columnSettings ?? true,
		columnMenu: options.columnMenu ?? true,
		resizable: options.resizable ?? true,
		movable: options.movable ?? true,
		footer: options.footer ?? true,
		rowMenu: Boolean(options.rowActions),
		tree: options.tree !== undefined,
		scrollEars: options.scrollEars ?? true,
	};
}

/** The columns the user cannot hide: the locked ones and the one a new row is named in, which has to be at hand. */
function getLockedColumnIds(columns: GridColumn[], quickColumnId: string | null): string[]
{
	const ids = columns
		.filter((column: GridColumn): boolean => column.locked === true)
		.map((column: GridColumn): string => column.id);

	return quickColumnId === null || ids.includes(quickColumnId) ? ids : [...ids, quickColumnId];
}

/** What a dragged row may change, for a source that keeps the order of the rows; null for none. */
function getRowDrag(rowDrag: DataGridOptions['rowDrag'], dataSource: GridDataSource): RowDragRules | null
{
	if (!rowDrag || !Type.isFunction(dataSource.moveRow))
	{
		return null;
	}

	const options: RowDragOptions = rowDrag === true ? {} : rowDrag;
	const isController = dataSource instanceof ControllerDataSource;

	return {
		changeParent: options.changeParent ?? true,
		changeGroup: options.changeGroup ?? true,
		// A controller has moveGroup always, though its source may keep no order of groups (MovableGroupsDataSource).
		groups: (options.groups ?? !isController) && Type.isFunction(dataSource.moveGroup),
	};
}

export class DataGrid extends EventEmitter
{
	#options: DataGridOptions;
	#pinia: Pinia;
	#store: GridStore;
	#application: VueCreateAppResult | null = null;
	#stopSelectionWatch: (() => void) | null = null;
	#stopColumnsWatch: (() => void) | null = null;
	#stopGroupingWatch: (() => void) | null = null;
	#filterSaveTimeout: ReturnType<typeof setTimeout> | null = null;
	/** The grid as the code describes it, which the settings of the user are kept against. */
	#defaults: SettingsState;
	#settingsKeeper: SettingsKeeper | null = null;
	/** What the components of the grid are given: the source they ask follows setDataSource(). */
	#context: GridContext | null = null;
	#isDestroyed: boolean = false;

	static registerCellType(renderer: string, definition: CustomCellDefinition): void
	{
		CUSTOM_CELL_RENDERERS.set(renderer, markRaw(definition.component));
		registerCustomCellMeta(renderer, {
			align: definition.align ?? 'left',
			tall: definition.tall ?? false,
			editor: null,
			skeleton: definition.skeleton ?? ((room: number, share: number): SkeletonShape => ({
				kind: 'line',
				width: Math.round(room * share),
			})),
			lines: definition.lines,
			filterValue: definition.filterValue,
			quickAction: definition.quickAction,
		});
	}

	constructor(options: DataGridOptions)
	{
		super();
		this.setEventNamespace('BX.UI.DataGrid');

		this.#options = options;
		this.#pinia = createPinia();
		const canAdd = Boolean(options.quickAdd) && Type.isFunction(options.dataSource.create);
		const quickColumnId = canAdd ? (options.quickAdd as GridQuickAdd).columnId : null;
		const lockedColumnIds = getLockedColumnIds(options.columns, quickColumnId);
		this.#store = useGridStore(this.#pinia);
		this.#store.setColumns(options.columns);
		this.#store.$patch({
			layout: options.layout ?? GridLayout.Viewport,
			density: options.density ?? GridDensity.Large,
			actionPanelPosition: options.actionPanelPosition ?? ActionPanelPosition.Bottom,
			paginationMode: options.paginationMode ?? PaginationMode.Pages,
			pageSize: options.pageSize ?? 50,
			pageSizes: options.pageSizes ?? [10, 20, 50, 100],
			pinnedColumnIds: options.pinnedColumnIds ?? [],
			hiddenColumnIds: options.columns
				.filter((column: GridColumn): boolean => Boolean(column.hidden) && !lockedColumnIds.includes(column.id))
				.map((column: GridColumn): string => column.id),
			lockedColumnIds,
			features: getFeatures(options),
			height: options.height ?? null,
			grouping: options.grouping ?? null,
			isTree: options.tree ?? false,
			rowDrag: getRowDrag(options.rowDrag, options.dataSource),
		});

		this.#store.setDefaultSort(options.defaultSort);
		this.#store.setEmptyState(this.#withResetFilter(options.emptyState ?? {}));
		this.#defaults = { ...getSettingsState(this.#store), columnWidths: {}, sort: null, collapsedGroupKeys: [] };
		if (options.settings)
		{
			this.#applySettings(options.settings);
		}

		this.#settingsKeeper = this.#createSettingsKeeper();
	}

	/** A grid without an id has nothing to keep its settings by. */
	#createSettingsKeeper(): SettingsKeeper | null
	{
		const { id, saveSettings, settingsStorage } = this.#options;
		if (saveSettings === false || !id)
		{
			return null;
		}

		return new SettingsKeeper(id, settingsStorage ?? new ControllerSettingsStorage(), this.#store, this.#defaults);
	}

	mount(container: HTMLElement): void
	{
		if (this.#application)
		{
			return;
		}

		this.#context = markRaw({
			dataSource: this.#options.dataSource,
			filterId: this.#options.filterId ?? null,
			rowActions: this.#options.rowActions ?? ((): RowAction[] => []),
			groupActions: this.#options.groupActions ?? [],
			quickAction: (event: QuickActionEvent): Promise<void> => this.#runQuickAction(event),
			linkClick: (event: LinkClickEvent): boolean => this.#emitLinkClick(event),
			cellButton: (event: CellButtonEvent): void => {
				this.emit(DataGridEvent.CellButton, event);
			},
			refreshRow: async (rowId: RowId): Promise<void> => {
				await this.refreshRow(rowId);
			},
			resetSettings: (): Promise<void> => this.resetSettings(),
			resetFilter: (): void => this.resetFilter(),
			quickAdd: this.#options.quickAdd && Type.isFunction(this.#options.dataSource.create)
				? this.#options.quickAdd
				: null,
			rowAdded: (outcome: GridAddOutcome): void => {
				this.emit(DataGridEvent.RowAdded, outcome);
			},
		});

		this.#store.$patch({ maxOffset: this.#options.dataSource.maxOffset ?? null });
		watchInput();
		this.#application = BitrixVue.createApp(App);
		this.#application.mixin(locMixin);
		this.#application.provide(GRID_PINIA_KEY, this.#pinia);
		this.#application.provide(GRID_CONTEXT_KEY, this.#context);
		this.#application.mount(container);
		void this.#start();
	}

	/**
	 * The settings of the user come before the rows: the columns they show are the ones the rows are asked for.
	 * The placeholders take the place of the rows meanwhile.
	 */
	async #start(): Promise<void>
	{
		// The settings saved as the page went away are newer than any the storage or the page may give.
		const pending = this.#settingsKeeper ? takePendingSettings(this.#options.id) : null;
		if (pending)
		{
			this.#applySettings(pending);
		}
		else if (this.#settingsKeeper && this.#options.settings === undefined)
		{
			this.#store.setLoading(LoadingState.Replace);
			const settings = await this.#loadSettings();
			if (this.#isDestroyed)
			{
				return;
			}

			if (settings)
			{
				this.#applySettings(settings);
			}
		}

		this.#settingsKeeper?.start(pending);
		this.#stopSelectionWatch = watch(
			(): GridSelection => this.#store.selection,
			(selection: GridSelection): void => {
				this.emit(DataGridEvent.SelectionChange, { selection });
			},
		);

		// The column grouped by and the tree change by the menus of the grid too: the host may follow them.
		this.#stopGroupingWatch = watch(
			(): string => {
				const { grouping, isTree } = this.#store;

				return `${grouping?.columnId ?? ''}:${grouping?.direction ?? ''}:${isTree}`;
			},
			(): void => {
				this.emit(DataGridEvent.GroupingChange, { grouping: this.#store.grouping, tree: this.#store.isTree });
			},
		);

		// The rows carry the values of the columns on screen only: a column turned on asks for them, and its
		// cells show placeholders until they come.
		this.#stopColumnsWatch = watch(
			(): string[] => this.#store.visibleColumnIds,
			(shown: string[], before: string[]): void => {
				const added = shown.filter((id: string): boolean => !before.includes(id));
				if (added.length === 0)
				{
					return;
				}

				this.#store.setColumnsLoading(added, true);
				void refreshRows(this.#store, this.#options.dataSource).finally((): void => {
					this.#store.setColumnsLoading(added, false);
				});
			},
		);

		if (this.#options.filterId)
		{
			EventEmitter.subscribe(FILTER_BEFORE_APPLY_EVENT, this.#handleFilterBeforeApply);
			EventEmitter.subscribe(FILTER_APPLY_EVENT, this.#handleFilterApply);
		}

		await this.reload();
	}

	async #loadSettings(): Promise<GridSettings | null>
	{
		const storage = this.#options.settingsStorage ?? new ControllerSettingsStorage(this.#getLegacyGridRequest());
		let timeout: ReturnType<typeof setTimeout> | null = null;
		try
		{
			return await Promise.race([
				storage.load(this.#options.id),
				new Promise<null>((resolve): void => {
					timeout = setTimeout((): void => resolve(null), SETTINGS_LOAD_TIMEOUT);
				}),
			]);
		}
		catch
		{
			return null;
		}
		finally
		{
			if (timeout !== null)
			{
				clearTimeout(timeout);
			}
		}
	}

	#getLegacyGridRequest(): LegacyGridRequest | null
	{
		const { legacyGrid, columns } = this.#options;
		if (!legacyGrid?.id)
		{
			return null;
		}

		const ids = (filter: (column: GridColumn) => boolean): string[] => columns
			.filter((column: GridColumn): boolean => filter(column))
			.map((column: GridColumn): string => column.id);

		return {
			id: legacyGrid.id,
			columnMap: legacyGrid.columnMap ?? {},
			columns: ids((): boolean => true),
			sortable: ids((column: GridColumn): boolean => Boolean(column.sortable)),
			hidden: this.#defaults.hiddenColumnIds,
		};
	}

	#applySettings(settings: GridSettings): void
	{
		const state = applyGridSettings(this.#defaults, settings, this.#store.pageSizes);
		this.#store.setColumns(state.columns);
		this.#store.$patch({
			hiddenColumnIds: state.hiddenColumnIds,
			pinnedColumnIds: state.pinnedColumnIds,
			columnWidths: state.columnWidths,
			sort: state.sort,
			pageSize: state.pageSize,
		});
		const grouping = this.#store.grouping;
		if (grouping?.columnId !== state.grouping?.columnId || grouping?.direction !== state.grouping?.direction)
		{
			this.#store.setGrouping(state.grouping);
		}

		if (this.#store.isTree !== state.isTree)
		{
			this.#store.setTree(state.isTree);
		}

		this.#store.setCollapsedGroupKeys(state.collapsedGroupKeys);
	}

	/**
	 * Puts the grid back as the code describes it — the columns, their widths and wrapping, the sort and the page
	 * size — and forgets the settings of the user.
	 */
	async resetSettings(): Promise<void>
	{
		this.#applySettings({});
		this.#store.setPage(1);
		const reset = this.#settingsKeeper?.reset();
		await this.reload();
		await reset?.catch((): void => {});
	}

	resetFilter(): void
	{
		const filterManager = Reflection.getClass('BX.Main.filterManager') as FilterManager | null;
		filterManager?.getById(this.#options.filterId ?? '')?.resetFilter();
	}

	/**
	 * A load that fails tells the user itself and leaves the rows as they were. The selection is let go unless
	 * `keepSelection` keeps the rows checked that come again (GridReloadOptions).
	 */
	async reload(options: GridReloadOptions = {}): Promise<void>
	{
		if (options.keepSelection === true)
		{
			this.#readFilterValues();
			await loadKeepingSelection(this.#store, (): Promise<LoadOutcomeValue> => {
				return loadRows(this.#store, this.#options.dataSource);
			});

			return;
		}

		await this.#reload();
	}

	/**
	 * The rows of another source of the same kind, such as the deals of another company: the grid stays, with
	 * the settings of the user, and its rows stand until the new ones come, from the first page, as after the
	 * filter. A source that can do other things (create, groups) asks for a new grid.
	 */
	async setDataSource(dataSource: GridDataSource): Promise<void>
	{
		if (dataSource === this.#options.dataSource)
		{
			return;
		}

		this.#options = { ...this.#options, dataSource };
		if (this.#context)
		{
			this.#context.dataSource = dataSource;
		}

		this.#store.$patch({
			maxOffset: dataSource.maxOffset ?? null,
			rowDrag: getRowDrag(this.#options.rowDrag, dataSource),
		});
		this.#store.setPage(1);
		await this.#reload();
	}

	/**
	 * Asks the data source for one row once more; a source, or a server, that cannot do it reloads the page. The row
	 * shows it is being asked for, to a screen reader as well. Its answer is dropped when it is older than the row on
	 * screen: the rows were loaded anew after it was asked for, or the row came by a later request — a later refresh of
	 * it, a save of its cell, replaceRow() or setCellValue(). The cells the user is editing or saving keep their values.
	 * A row the source has not is an error unless `removeMissing` takes it from the table.
	 */
	async refreshRow(rowId: RowId, options: GridRefreshOptions = {}): Promise<RowRefreshOutcomeValue>
	{
		const { dataSource } = this.#options;
		if (dataSource.fetchRow)
		{
			try
			{
				return await refreshRow(this.#store, dataSource, rowId);
			}
			catch (error)
			{
				if (options.removeMissing && isRowNotFound(error))
				{
					this.#removeShownRow(rowId);

					return RowRefreshOutcome.Removed;
				}

				if (!isActionNotSupported(error))
				{
					throw error;
				}
			}
		}

		await loadRows(this.#store, dataSource);

		return RowRefreshOutcome.Reloaded;
	}

	/**
	 * Puts a row in place of the one on screen without asking the source, as one a pull event brings, in the form
	 * Row::toArray() gives it: the source takes it as its own answers (GridDataSource.takeRow). It is newer than any
	 * answer on its way; the cells the user is editing or saving keep their values. False when the row is not on screen.
	 */
	replaceRow(row: GridRow): boolean
	{
		const { dataSource } = this.#options;

		return putHostRow(this.#store, dataSource.takeRow ? dataSource.takeRow(row) : row);
	}

	/** The value of one cell of a row on screen without asking the source, as a counter by a pull event (replaceRow). */
	setCellValue(rowId: RowId, columnId: string, value: CellValue): boolean
	{
		const row = this.#findShownRow(rowId);

		return row !== null && this.replaceRow({ ...row, values: { ...row.values, [columnId]: value } });
	}

	/** Opens the editor of a cell, as a new row asks for its name. */
	editCell(rowId: RowId, columnId: string): void
	{
		this.#store.startEditing(rowId, columnId, true);
	}

	removeRow(rowId: RowId): void
	{
		this.#options.dataSource.remove?.(rowId);
		this.#store.removeRow(rowId);
	}

	/** Ids match by their text: the server answers with a number for an id the page has as a string of digits. */
	#findShownRow(rowId: RowId): GridRow | null
	{
		return this.#store.rows.find((row: GridRow): boolean => String(row.id) === String(rowId)) ?? null;
	}

	#removeShownRow(rowId: RowId): void
	{
		const row = this.#findShownRow(rowId);
		if (row)
		{
			this.removeRow(row.id);
		}
	}

	/**
	 * Shows a row added outside the grid, as one made in a slider: on top of its group, of the children of its parent
	 * or of the list, marked until the rows are loaded anew (feature/add-row). `placement` tells where the row
	 * belongs as the source knows it; the group is told by the value of the column grouped by otherwise. The grid
	 * tells nothing to the user itself: the outcome, also sent as the rowAdded event, says whether the row is seen
	 * and shows it if it is not, the host notifies the user as it finds fit.
	 */
	async addRow(row: GridRow, placement: GridAddPlacement = {}): Promise<GridAddOutcome>
	{
		this.#options.dataSource.add?.(row, placement.parentId ?? null);
		const outcome = await addRowToGrid(this.#store, this.#options.dataSource, row, placement);
		this.emit(DataGridEvent.RowAdded, outcome);

		return outcome;
	}

	/** Opens the composer of a new row on top of the list, of a group or of the children of a row (quickAdd). */
	startAdding(composer: GridComposer = {}): Promise<void>
	{
		return startAdding(this.#store, this.#options.dataSource, composer);
	}

	/**
	 * Loads a page of the list in place of the rows, as the pages of the footer do, the page on screen too; the
	 * selection goes. The count of the rows is asked anew: a page past the end gives way to the last one there is,
	 * a number below one is the first page. A feed and the rows by groups have no pages to go to: they stay as they
	 * are. A tree goes through the pages of its top rows. True once the rows of the page are shown; false when there
	 * are no pages, when the load failed, which the grid tells the user itself and leaves the rows as they were, or
	 * when a newer load has taken its place.
	 */
	async goToPage(page: number): Promise<boolean>
	{
		if (
			this.#isDestroyed
			|| this.#store.paginationMode !== PaginationMode.Pages
			|| this.#store.grouping !== null
		)
		{
			return false;
		}

		return await goToCountedPage(this.#store, this.#options.dataSource, page) === LoadOutcome.Loaded;
	}

	/**
	 * Flashes a row of the table, as the grid flashes a row it has changed itself; `reveal` scrolls it into sight
	 * at once, as a row just added. False for a row the table does not show: one not loaded, or in a collapsed group
	 * or under a collapsed parent (getRowIds).
	 */
	highlightRow(rowId: RowId, options: GridHighlightOptions = {}): boolean
	{
		const key = this.#findShownRowId(rowId);
		if (key === null)
		{
			return false;
		}

		this.#store.highlightRow(key);
		if (options.reveal)
		{
			this.#store.reveal(key);
		}

		return true;
	}

	/** The ids of the rows the table shows, in their order: those of collapsed groups and parents aside. */
	getRowIds(): RowId[]
	{
		return this.#store.bodyEntries
			.filter((entry): entry is RowEntry => entry.kind === 'row')
			.map((entry: RowEntry): RowId => entry.key);
	}

	/** What the rows on screen are asked for by: the pages, the sort, the columns. A copy, it changes nothing. */
	getQuery(): GridQueryState
	{
		const { page, lastLoadedPage, pageSize, sort, grouping, isTree, totalCount } = this.#store;

		return {
			page,
			lastPage: Math.max(page, lastLoadedPage),
			pageSize,
			sort: sort ? { ...sort } : null,
			columns: [...this.#store.visibleColumnIds],
			grouping: grouping ? { ...grouping } : null,
			tree: isTree,
			totalCount,
		};
	}

	getSelection(): GridSelection
	{
		return this.#store.selection;
	}

	clearSelection(): void
	{
		this.#store.clearSelection();
	}

	/**
	 * Unchecks the rows, as the ones an operation of the host has done, and keeps the rest checked. A selection of all
	 * the rows or of groups whole is let go as a whole: it has no rows to leave out.
	 */
	deselectRows(ids: RowId[]): void
	{
		this.#store.deselectRows(ids);
	}

	/**
	 * Makes the group actions unavailable while the host runs an operation of its own, one started in another tab
	 * as well: their buttons are disabled and the panel says why, to the screen reader too. `reason` is plain text in
	 * place of the common one. The selection stays free; an action already under way goes on.
	 */
	setGroupActionsLocked(locked: boolean, reason: string = ''): void
	{
		this.#store.setGroupActionsLock(locked ? { reason } : null);
	}

	isGroupActionsLocked(): boolean
	{
		return this.#store.groupActionsLock !== null;
	}

	setLayout(layout: GridLayoutValue): void
	{
		this.#store.setLayout(layout);
	}

	setDensity(density: GridDensityValue): void
	{
		this.#store.setDensity(density);
	}

	setActionPanelPosition(position: ActionPanelPositionValue): void
	{
		this.#store.setActionPanelPosition(position);
	}

	/** What the grid shows when it has no rows; it may be changed while the list is empty, too. */
	setEmptyState(emptyState: EmptyStateOptions): void
	{
		this.#store.setEmptyState(this.#withResetFilter(emptyState));
	}

	/** Groups the rows by a column, or lists them again with null, and loads them anew. */
	setGrouping(grouping: GridGrouping | null): Promise<void>
	{
		return setGrouping(this.#store, this.#options.dataSource, grouping);
	}

	getGrouping(): GridGrouping | null
	{
		return this.#store.grouping;
	}

	/** Shows the rows as a tree or as a list, for a source that gives the rows as a tree (the option tree). */
	setTree(isTree: boolean): Promise<void>
	{
		return setTree(this.#store, this.#options.dataSource, isTree);
	}

	isTree(): boolean
	{
		return this.#store.isTree;
	}

	setPaginationMode(mode: PaginationModeValue): Promise<void>
	{
		this.#store.setPaginationMode(mode);
		this.#store.setPage(1);

		return this.reload();
	}

	/** A group action under way stops after its step, it has no grid to show its progress any more. */
	destroy(): void
	{
		this.#isDestroyed = true;
		this.#settingsKeeper?.stop();
		this.#store.stopGroupAction();
		this.#clearFilterSaveTimeout();
		EventEmitter.unsubscribe(FILTER_BEFORE_APPLY_EVENT, this.#handleFilterBeforeApply);
		EventEmitter.unsubscribe(FILTER_APPLY_EVENT, this.#handleFilterApply);
		this.#stopSelectionWatch?.();
		this.#stopColumnsWatch?.();
		this.#stopGroupingWatch?.();
		this.#application?.unmount();
		this.#application = null;
		// The rows go with the grid at once, whoever still holds the instance; the stop of a group action stays.
		this.#store.$patch({ rows: [], selectedIds: [], highlightedIds: [], savingCells: [], editingCell: null });
		disposePinia(this.#pinia);
	}

	#reload(): Promise<LoadOutcomeValue>
	{
		this.#store.clearSelection();
		this.#readFilterValues();

		return loadRows(this.#store, this.#options.dataSource);
	}

	/** The id of a row of the table as the grid has it: the server may give a number for an id the page has as text. */
	#findShownRowId(rowId: RowId): RowId | null
	{
		const index = this.#store.entryIndexes.get(String(rowId));
		const entry = index === undefined ? null : this.#store.bodyEntries[index];

		return entry?.kind === 'row' ? entry.key : null;
	}

	#clearFilterSaveTimeout(): void
	{
		if (this.#filterSaveTimeout !== null)
		{
			clearTimeout(this.#filterSaveTimeout);
			this.#filterSaveTimeout = null;
		}
	}

	#readFilterValues(): void
	{
		if (this.#options.filterId)
		{
			const { filterId } = this.#options;
			this.#store.setFilterValues(readFilterValues(filterId), isFilterApplied(filterId));
		}
	}

	/**
	 * A quick action with the handler target goes to the module of its cell type, and to
	 * whoever listens to the grid when the type has nothing to say.
	 */
	async #runQuickAction(event: QuickActionEvent): Promise<void>
	{
		const handler = getColumnMeta(event.column).quickAction;
		if (!handler)
		{
			this.emit(DataGridEvent.QuickAction, event);

			return;
		}

		try
		{
			await handler(event);
		}
		catch
		{
			notifyLoadError();
		}
	}

	/** A listener that prevents the default of the event takes the click: the grid opens nothing then. */
	#emitLinkClick(event: LinkClickEvent): boolean
	{
		const baseEvent = new BaseEvent({ data: event });
		this.emit(DataGridEvent.LinkClick, baseEvent);

		return baseEvent.isDefaultPrevented();
	}

	/**
	 * The list the filter found nothing in offers to reset the filter, unless it has an action of its own or is told
	 * not to (resetFilter).
	 */
	#withResetFilter(emptyState: EmptyStateOptions): EmptyStateOptions
	{
		if (
			!this.#options.filterId
			|| emptyState.resetFilter === false
			|| emptyState.actionText
			|| emptyState.component
		)
		{
			return emptyState;
		}

		return {
			...emptyState,
			actionText: Loc.getMessage('UI_DATA_GRID_RESET_FILTER') ?? '',
			onAction: (): void => this.resetFilter(),
		};
	}

	/**
	 * The filter saves its values on the server between the two events, which takes a round
	 * trip, so the placeholders go up at once and do not wait for it; a load under way is dropped,
	 * its rows are of the old filter. A filter that failed to save gives the rows back.
	 */
	#handleFilterBeforeApply = (event: BaseEvent): void => {
		const data = event.getCompatData() ?? [];
		const promise = data[3];
		if (data[0] !== this.#options.filterId)
		{
			return;
		}

		const release = startReplacing(this.#store);
		this.#clearFilterSaveTimeout();
		this.#filterSaveTimeout = setTimeout((): void => {
			this.#filterSaveTimeout = null;
			release();
		}, FILTER_SAVE_TIMEOUT);
		(promise as FilterPromise & { then?: Function } | undefined)?.then?.(null, release);
	};

	/**
	 * The filter stores its values on the server before it announces them, so a reload
	 * from the first page is all the grid has to do. Its promise is settled by the reload,
	 * which keeps the loader of the filter in step with the rows.
	 */
	#handleFilterApply = (event: BaseEvent): void => {
		const data = event.getCompatData() ?? [];
		const promise = data[3] as FilterPromise | undefined;
		const applyParams = data[4];
		if (data[0] !== this.#options.filterId)
		{
			return;
		}

		if (applyParams)
		{
			applyParams.autoResolve = false;
		}

		this.#clearFilterSaveTimeout();
		this.#store.setPage(1);
		void this.#reload().then((outcome: LoadOutcomeValue): void => {
			if (outcome === LoadOutcome.Failed)
			{
				promise?.reject();
			}
			else
			{
				promise?.fulfill();
			}
		});
	};
}
