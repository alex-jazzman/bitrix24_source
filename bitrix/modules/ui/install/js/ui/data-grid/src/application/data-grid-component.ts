import { Type } from 'main.core';
import { type BaseEvent } from 'main.core.events';
import { defineComponent, markRaw, toRaw, type PropType } from 'ui.vue3';

import { DataGridEvent } from '../const/const';
import { type GridDataSource } from '../model/grid/types';
import { DataGrid, type DataGridOptions } from './data-grid';

const EVENTS: string[] = Object.values(DataGridEvent);

/**
 * The options as the grid takes them: a source or a column a reactive state of the host gave comes as a proxy, and
 * a proxy has no access to the private fields of the class it wraps.
 */
function toRawOptions(options: DataGridOptions): DataGridOptions
{
	return Object.fromEntries(
		Object.entries(toRaw(options)).map(([key, value]): [string, unknown] => [key, toRaw(value)]),
	) as DataGridOptions;
}

function getChangedOptions(options: DataGridOptions, before: DataGridOptions): string[]
{
	const values = options as Record<string, unknown>;
	const valuesBefore = before as Record<string, unknown>;
	const keys = new Set([...Object.keys(values), ...Object.keys(valuesBefore)]);

	return [...keys].filter((key: string): boolean => values[key] !== valuesBefore[key]);
}

/** A source of the same class that creates rows and gives groups as the other one does: the grid takes it as it is. */
function isSameKind(source: GridDataSource, before: GridDataSource): boolean
{
	return Object.getPrototypeOf(source) === Object.getPrototypeOf(before)
		&& ['create', 'fetchGroups'].every((name: string): boolean => {
			return Type.isFunction((source as Record<string, unknown>)[name])
				=== Type.isFunction((before as Record<string, unknown>)[name]);
		});
}

/**
 * The grid in a Vue app: a DataGrid of the options, mounted in the element of the component and destroyed with it.
 * The grid is an app of its own, with a Pinia of its own: the stores and the provides of the host do not reach it.
 *
 * The grid takes its options once. A new value of an option makes a new grid, as new columns do; a new object of
 * the same values makes none, so the options may be written in the template. A new source of the same kind alone,
 * such as the deals of another company, goes to the grid there is (setDataSource): its rows stand until the new
 * ones come, with no placeholders of a grid just made; a new empty state goes to the grid there is as well
 * (setEmptyState). What changes on the go goes through the grid itself:
 * getGrid() of the component, or the grid the ready event gives.
 *
 * The events of the grid come as the grid gives them, a BaseEvent: event.getData(), and event.preventDefault() on
 * the click of a link the host opens itself.
 */
export const DataGridComponent = defineComponent({
	name: 'UiDataGrid',
	props: {
		options: {
			type: Object as PropType<DataGridOptions>,
			required: true,
		},
	},
	emits: ['ready', ...EVENTS],
	setup(): { instance: { grid: DataGrid | null } }
	{
		// Out of the reactive state: a proxy has no access to the private fields of the grid.
		return { instance: { grid: null } };
	},
	watch: {
		options(options: DataGridOptions, before: DataGridOptions): void
		{
			const values = toRawOptions(options);
			const valuesBefore = toRawOptions(before);
			const changed = getChangedOptions(values, valuesBefore);
			if (changed.length === 0)
			{
				return;
			}

			const grid = this.instance.grid;
			if (grid && changed.length === 1 && changed[0] === 'emptyState')
			{
				grid.setEmptyState(values.emptyState ?? {});

				return;
			}

			const isSourceOnly = changed.length === 1 && changed[0] === 'dataSource';
			if (grid && isSourceOnly && isSameKind(values.dataSource, valuesBefore.dataSource))
			{
				void grid.setDataSource(values.dataSource);

				return;
			}

			this.destroyGrid();
			this.createGrid();
		},
	},
	mounted(): void
	{
		this.createGrid();
	},
	beforeUnmount(): void
	{
		this.destroyGrid();
	},
	methods: {
		getGrid(): DataGrid | null
		{
			return this.instance.grid;
		},
		createGrid(): void
		{
			// The host may keep the grid of the ready event in its own reactive state.
			const grid = markRaw(new DataGrid(toRawOptions(this.options)));
			EVENTS.forEach((name: string): void => {
				grid.subscribe(name, (event: BaseEvent): void => {
					this.$emit(name, event);
				});
			});
			this.instance.grid = grid;
			grid.mount(this.$refs.container as HTMLElement);
			this.$emit('ready', grid);
		},
		destroyGrid(): void
		{
			this.instance.grid?.unsubscribeAll();
			this.instance.grid?.destroy();
			this.instance.grid = null;
		},
	},
	template: '<div ref="container"></div>',
});
