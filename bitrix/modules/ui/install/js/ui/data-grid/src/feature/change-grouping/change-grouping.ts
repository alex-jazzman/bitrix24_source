import { SortDirection } from '../../const/const';
import { type GridStore } from '../../model/grid/grid';
import { type GridDataSource, type GridGrouping } from '../../model/grid/types';
import { cascadeGroups, toggleGroup } from '../load-node/load-node';
import { loadRows } from '../load-rows/load-rows';

/**
 * Groups the rows by a column, or lists them again, and loads the groups or the rows: with the groups the rows
 * come by the groups, so the list starts from its top.
 */
export async function setGrouping(
	grid: GridStore,
	dataSource: GridDataSource,
	grouping: GridGrouping | null,
): Promise<void>
{
	grid.setGrouping(grouping);
	grid.setPage(1);
	await loadRows(grid, dataSource);
}

/** The groups in the other order of their values; the collapsed ones stay collapsed. */
export async function reverseGroups(grid: GridStore, dataSource: GridDataSource): Promise<void>
{
	const grouping = grid.grouping;
	if (grouping)
	{
		const direction = grouping.direction === SortDirection.Desc ? SortDirection.Asc : SortDirection.Desc;
		await setGrouping(grid, dataSource, { ...grouping, direction });
	}
}

/** Leaves one group open, loading its rows if it has none yet, and the others collapsed. */
export function collapseOtherGroups(grid: GridStore, dataSource: GridDataSource, groupKey: string): void
{
	if (grid.collapsedGroupKeys.includes(groupKey))
	{
		toggleGroup(grid, dataSource, groupKey);
	}

	grid.setCollapsedGroupKeys(grid.groups.map((group) => group.key).filter((key: string): boolean => key !== groupKey));
}

export function collapseAllGroups(grid: GridStore): void
{
	grid.forgetCascade(grid.groups.map((group) => group.key));
	grid.setGroupsCollapsed(true);
}

/** The rows of the groups not loaded yet come as the groups are shown; the rows of each come in as a cascade. */
export function expandAllGroups(grid: GridStore): void
{
	cascadeGroups(grid, grid.collapsedGroupKeys);
	grid.setGroupsCollapsed(false);
}

/**
 * A group picked in the list of the groups: it opens, loading its rows the first time, and its header glides under
 * the header of the table, flashes and takes the focus.
 */
export function openGroup(grid: GridStore, dataSource: GridDataSource, groupKey: string): void
{
	if (grid.collapsedGroupKeys.includes(groupKey))
	{
		toggleGroup(grid, dataSource, groupKey);
	}

	grid.revealGroup(groupKey, { smooth: true, align: 'top', focus: true, highlight: true });
}

/** The time between two groups of a wave, ms, and the most groups a wave goes through one by one. */
const WAVE_STEP_DELAY = 40;
const WAVE_STEP_COUNT = 10;

/**
 * Collapses or expands the groups loaded one after another, from the group given down, so that the list changes as
 * a wave; the groups above it and those past the steps change a step after the last one, all together, as by the
 * menu of the list. Each step is one change of the state: the settings keeper saves the last of them. Without the
 * motion the groups change at once. Gives back what stops the steps left; onEnd hears of the end.
 */
export function setGroupsCollapsedInWave(
	grid: GridStore,
	options: { collapsed: boolean, fromGroupKey: string | null, animated: boolean, onEnd?: () => void },
): () => void
{
	const { collapsed, fromGroupKey } = options;
	const onEnd = options.onEnd ?? ((): void => {});
	const keys = grid.groups.map((group): string => group.key);
	const finish = (): void => {
		if (collapsed)
		{
			collapseAllGroups(grid);
		}
		else
		{
			expandAllGroups(grid);
		}

		onEnd();
	};
	const steps = keys.slice(Math.max(0, fromGroupKey === null ? 0 : keys.indexOf(fromGroupKey)))
		.filter((key: string): boolean => grid.collapsedGroupKeys.includes(key) !== collapsed)
		.slice(0, WAVE_STEP_COUNT);
	if (steps.length === 0 || !options.animated)
	{
		finish();

		return (): void => {};
	}

	const turn = (key: string): void => {
		const rest = grid.collapsedGroupKeys.filter((other: string): boolean => other !== key);
		if (collapsed)
		{
			grid.forgetCascade([key]);
		}
		else
		{
			cascadeGroups(grid, [key]);
		}

		grid.setCollapsedGroupKeys(collapsed ? [...rest, key] : rest);
	};
	const timers = steps.slice(1).map((key: string, index: number): ReturnType<typeof setTimeout> => {
		return setTimeout((): void => turn(key), (index + 1) * WAVE_STEP_DELAY);
	});
	timers.push(setTimeout(finish, steps.length * WAVE_STEP_DELAY));
	turn(steps[0]);

	return (): void => {
		timers.forEach((timer: ReturnType<typeof setTimeout>): void => clearTimeout(timer));
	};
}

/** Shows the rows as a tree or as a list, from the top of the list. */
export async function setTree(grid: GridStore, dataSource: GridDataSource, isTree: boolean): Promise<void>
{
	grid.setTree(isTree);
	grid.setPage(1);
	await loadRows(grid, dataSource);
}
