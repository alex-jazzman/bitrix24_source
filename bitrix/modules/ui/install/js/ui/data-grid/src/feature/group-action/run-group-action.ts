import { HttpClient, Loc, Text } from 'main.core';
import { Center } from 'ui.notification';

import { type LoadOutcomeValue } from '../../const/const';
import { formatCount } from '../../lib/number-format/number-format';
import { type GridStore } from '../../model/grid/grid';
import {
	type GridDataSource,
	type GridRow,
	type GroupAction,
	type GroupActionResult,
	type GroupActionStep,
	type GroupActionValue,
	type GridSelection,
	type RowId,
} from '../../model/grid/types';
import { loadKeepingSelection } from '../keep-selection/keep-selection';
import { loadRows, refreshRows } from '../load-rows/load-rows';

const SHOWN_ERRORS = 3;

/** The center renders its content as markup; the texts of the server carry names of records, so they go as text. */
function notify(content: string): void
{
	if (content)
	{
		Center.notify({ content: content.split('\n').map((line: string): string => Text.encode(line)).join('<br>'), autoHideDelay: 5000 });
	}
}

/** The first errors in full and how many more rows failed: the server sends the first messages only. */
function describeErrors(errors: string[], failed: number): string
{
	if (errors.length === 0)
	{
		return '';
	}

	const shown = errors.slice(0, SHOWN_ERRORS).join('\n');
	const rest = Math.max(failed, errors.length) - Math.min(errors.length, SHOWN_ERRORS);

	if (rest <= 0)
	{
		return shown;
	}

	return `${shown}\n${Loc.getMessage('UI_DATA_GRID_GROUP_MORE_ERRORS', { '#COUNT#': formatCount(rest) }) ?? ''}`;
}

/**
 * A changed list is loaded again. Changed rows are put in place at once and then the rows on screen
 * are refreshed with their count, without placeholders: the grid cannot tell which fields an action
 * changes, and a row that has left the filter, or has moved by the sort, would stay where it was.
 */
async function applyResult(grid: GridStore, dataSource: GridDataSource, result: GroupActionResult): Promise<void>
{
	if (result.reload)
	{
		await loadRows(grid, dataSource);

		return;
	}

	const rows = result.rows ?? [];
	if (rows.length > 0)
	{
		rows.forEach((row: GridRow): void => grid.replaceRow(row));
		await refreshRows(grid, dataSource, true);
	}
}

/**
 * The result of an action of the page that keeps the selection: the rows the action names are let go, and so are
 * the rows gone from the screen once the list is loaded or refreshed anew.
 */
async function applyKeepingSelection(
	grid: GridStore,
	dataSource: GridDataSource,
	result: GroupActionResult,
): Promise<void>
{
	if (result.reload)
	{
		await loadKeepingSelection(grid, (): Promise<LoadOutcomeValue> => loadRows(grid, dataSource));
	}
	else
	{
		await applyResult(grid, dataSource, result);
		if ((result.rows?.length ?? 0) > 0)
		{
			grid.keepLoadedSelection([...grid.selectedGroupKeys]);
		}
	}

	grid.deselectRows(result.deselectIds ?? []);
}

function isSelectionKept(result: GroupActionResult): boolean
{
	return Boolean(result.keepSelection || result.deselectIds);
}

/**
 * Lets go the rows the action has taken: all of them once it is done, the ones of the steps done
 * when it stopped or failed halfway, so that the rest can be run again. A source that does not
 * say which rows a step took lets the whole selection go.
 */
function releaseSelection(grid: GridStore, selection: GridSelection, takenIds: RowId[], finished: boolean): void
{
	// The rows of groups selected whole are found by the filter, as all the rows are: the steps name them by ids,
	// which are not the groups themselves.
	const isByFilter = selection.isAll || (selection.groups?.length ?? 0) > 0;
	if (isByFilter || (!finished && takenIds.length === 0))
	{
		grid.clearSelection();

		return;
	}

	grid.deselectRows(finished ? selection.ids : takenIds);
}

/** What the steps done so far have changed, and what they have failed on. */
type StepsDone = {
	last: GroupActionStep,
	rows: GridRow[],
	reload: boolean,
	takenIds: RowId[],
	errors: string[],
	failed: number,
};

function addStep(done: StepsDone, step: GroupActionStep): StepsDone
{
	const errors = [...done.errors, ...(step.errors ?? [])];

	return {
		last: step,
		rows: [...done.rows, ...(step.rows ?? [])],
		reload: done.reload || Boolean(step.reload),
		takenIds: [...done.takenIds, ...(step.ids ?? [])],
		errors,
		failed: Math.max(step.failed ?? 0, errors.length),
	};
}

function getSummary(step: GroupActionStep, failed: number): string
{
	if (step.message)
	{
		return step.message;
	}

	return (step.finished
		? Loc.getMessage('UI_DATA_GRID_GROUP_DONE', { '#COUNT#': formatCount(step.processed - failed) })
		: Loc.getMessage('UI_DATA_GRID_GROUP_STOPPED', {
			'#DONE#': formatCount(step.processed),
			'#TOTAL#': formatCount(step.total),
		})) ?? '';
}

/**
 * Runs the action of the server step by step until it is done or the user stops it. The steps
 * keep going after the selection is let go, as by a new filter: the server reads the rows by
 * what it took on the first step. What the steps done have changed is shown however the run
 * ends, a failed step included.
 */
async function runSteps(
	grid: GridStore,
	dataSource: GridDataSource,
	action: GroupAction,
	value: GroupActionValue,
): Promise<void>
{
	const groupAction = dataSource.groupAction?.bind(dataSource);
	if (!groupAction)
	{
		return;
	}

	const selection = grid.selection;
	let done: StepsDone = {
		last: { processed: 0, total: selection.count, finished: false, cursor: null },
		rows: [],
		reload: false,
		takenIds: [],
		errors: [],
		failed: 0,
	};
	let failure: unknown = null;
	try
	{
		do
		{
			// eslint-disable-next-line no-await-in-loop
			done = addStep(done, await groupAction(action.id, selection, value, done.last.cursor ?? null));
			const progress = grid.groupProgress;
			if (progress)
			{
				grid.setGroupProgress({ ...progress, processed: done.last.processed, total: done.last.total });
			}
		}
		while (!done.last.finished && !grid.groupProgress?.stopped);
	}
	catch (error)
	{
		failure = error;
	}

	await applyResult(grid, dataSource, { rows: done.rows, reload: done.reload });
	releaseSelection(grid, selection, done.takenIds, done.last.finished);
	if (failure !== null)
	{
		notify(describeErrors(done.errors, done.failed));

		throw failure;
	}

	notify(getSummary(done.last, done.failed));
	notify(describeErrors(done.errors, done.failed));
}

/**
 * Runs a group action on the selection. An action of the page answers at once; one of the server
 * runs in steps, each handing its cursor to the next, while the panel shows how far it has got and
 * lets the user stop it between two steps. The changed rows come back in place and the rows on screen
 * are refreshed after them, a changed list is loaded again, and the selection lets the rows done go,
 * or keeps what an action of the page asks to keep. The group actions locked by the host run none.
 */
export async function runGroupAction(
	grid: GridStore,
	dataSource: GridDataSource,
	action: GroupAction,
	value: GroupActionValue,
): Promise<void>
{
	if (grid.groupActionsLock)
	{
		return;
	}

	grid.setGroupProgress({
		actionId: action.id,
		title: action.title,
		processed: 0,
		total: grid.selection.count,
		stoppable: !action.onClick,
		stopped: false,
	});
	try
	{
		if (action.onClick)
		{
			const result = await action.onClick(grid.selection, value) || {};
			if (isSelectionKept(result))
			{
				await applyKeepingSelection(grid, dataSource, result);
			}
			else
			{
				await applyResult(grid, dataSource, result);
				grid.clearSelection();
			}

			notify(result.message ?? '');
		}
		else
		{
			await runSteps(grid, dataSource, action, value);
		}
	}
	catch (error)
	{
		const isControllerError = error instanceof HttpClient.ControllerError && Boolean((error as Error).message);
		notify(isControllerError ? (error as Error).message : (Loc.getMessage('UI_DATA_GRID_SAVE_ERROR') ?? ''));
	}
	finally
	{
		grid.setGroupProgress(null);
	}
}
