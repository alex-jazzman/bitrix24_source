import { notifySaveError } from '../../lib/save-error/save-error';
import { type GridStore } from '../../model/grid/grid';
import { type CellValue, type EditValue, type GridDataSource, type GridRow, type RowId } from '../../model/grid/types';
import { isOlderThanRow, markRowVersion, startRowRequest } from '../refresh-row/row-version';

export type CellUpdate = {
	rowId: RowId,
	columnId: string,
	value: EditValue,
	/** What the cell shows until the server answers; left out when the grid cannot tell (money). */
	optimistic?: CellValue,
};

/**
 * The saves of a row on their way: they go to the source one after another, so the source gets them in the order
 * of the edits and the last answer is the row after all of them.
 */
class RowSaves
{
	#queue: Promise<unknown> = Promise.resolve();
	#pending: CellUpdate[] = [];
	/** The row of the last answer, while saves after it are on their way. */
	#confirmed: GridRow | null = null;
	/** The request of that answer: a row on screen that came by a later one is newer than it. */
	#confirmedRequest: number = 0;
	/**
	 * What the server has for the cells whose saves are on their way, the values a refused save goes back to: the ones
	 * the cells had before their saves, then the ones of the last answer.
	 */
	#base: Map<string, CellValue> = new Map();

	isEmpty(): boolean
	{
		return this.#pending.length === 0;
	}

	getPendingColumns(): string[]
	{
		return [...new Set(this.#pending.map((update: CellUpdate): string => update.columnId))];
	}

	isPending(columnId: string): boolean
	{
		return this.#pending.some((update: CellUpdate): boolean => update.columnId === columnId);
	}

	/** Sends the save after the ones before it; the first one of an idle row goes at once. */
	add(update: CellUpdate, current: CellValue, send: () => Promise<GridRow>): Promise<GridRow>
	{
		if (!this.isPending(update.columnId))
		{
			this.#base.set(update.columnId, current);
		}

		const request = this.isEmpty() ? new Promise<GridRow>((resolve) => {
			resolve(send());
		}) : this.#queue.then(send);
		this.#pending = [...this.#pending, update];
		this.#queue = request.catch(() => {});

		return request;
	}

	/**
	 * The row the source answered with, but the cells whose saves are still on their way keep the values the user
	 * gave them: an earlier answer knows nothing of the edits after it. When the row on screen came by a request
	 * sent after the save (a refresh, a row the host put), of the answer only the saved cell is taken.
	 */
	takeSaved(grid: GridStore, update: CellUpdate, saved: GridRow, request: number): void
	{
		const others = this.#getOthers(update);
		for (const other of others)
		{
			this.#base.set(other.columnId, saved.values[other.columnId] ?? null);
		}

		if (isOlderThanRow(grid, update.rowId, request))
		{
			this.#confirmed = null;
			if (!others.some((other: CellUpdate): boolean => other.columnId === update.columnId))
			{
				grid.setCellValue(update.rowId, update.columnId, saved.values[update.columnId] ?? null);
			}

			return;
		}

		this.#confirmed = others.length > 0 ? saved : null;
		this.#confirmedRequest = request;
		if (others.length === 0)
		{
			grid.replaceRow(saved);

			return;
		}

		const current = grid.rows.find((item: GridRow): boolean => item.id === saved.id);
		const kept: { [columnId: string]: CellValue } = {};
		for (const other of others)
		{
			kept[other.columnId] = current?.values[other.columnId] ?? null;
		}

		grid.replaceRow({ ...saved, values: { ...saved.values, ...kept } });
	}

	/**
	 * A refused save puts back what the server has: the row of the last answer, or the value of the cell the server
	 * has. A cell edited again after it is left to the save of that edit.
	 */
	rollBack(grid: GridStore, update: CellUpdate): void
	{
		const others = this.#getOthers(update);
		if (others.some((other: CellUpdate): boolean => other.columnId === update.columnId))
		{
			return;
		}

		const confirmed = this.#confirmed;
		if (confirmed && others.length === 0 && !isOlderThanRow(grid, update.rowId, this.#confirmedRequest))
		{
			grid.replaceRow(confirmed);

			return;
		}

		grid.setCellValue(update.rowId, update.columnId, this.#base.get(update.columnId) ?? null);
	}

	finish(grid: GridStore, update: CellUpdate): void
	{
		this.#pending = this.#getOthers(update);
		if (!this.isPending(update.columnId))
		{
			this.#base.delete(update.columnId);
			grid.setSaving(update.rowId, update.columnId, false);
		}
	}

	#getOthers(update: CellUpdate): CellUpdate[]
	{
		return this.#pending.filter((item: CellUpdate): boolean => item !== update);
	}
}

const rowSaves: WeakMap<GridStore, Map<RowId, RowSaves>> = new WeakMap();

function getRowSaves(grid: GridStore, rowId: RowId): RowSaves
{
	let rows = rowSaves.get(grid);
	if (!rows)
	{
		rows = new Map();
		rowSaves.set(grid, rows);
	}

	let saves = rows.get(rowId);
	if (!saves)
	{
		saves = new RowSaves();
		rows.set(rowId, saves);
	}

	return saves;
}

/**
 * The cells of a row whose saves are on their way: an answer that knows nothing of them, as a refresh of the row
 * asked for meanwhile, leaves them the values the user gave.
 */
export function getSavingColumns(grid: GridStore, rowId: RowId): string[]
{
	return rowSaves.get(grid)?.get(rowId)?.getPendingColumns() ?? [];
}

/**
 * Saves one cell. The new value is shown at once, the row the server answers with replaces
 * it, and a refused change puts back the value the server has. The error goes on to the caller,
 * who tells the user.
 *
 * The saves of a row go one after another: the editor closes before the answer, and the next edit of the row
 * waits for the answer to the one before, so an answer that came late does not put back the values edited after it.
 * A refused save leaves a cell edited again after it to the save of that edit.
 *
 * The row stays in its place even when the list is sorted or filtered by the value changed, as in a
 * spreadsheet and in main.ui.grid: a row that jumped away or vanished from under the editor would take
 * the user's place in the list with it. The next load puts it where the list has it.
 */
export async function updateCell(grid: GridStore, dataSource: GridDataSource, update: CellUpdate): Promise<void>
{
	const save = dataSource.update?.bind(dataSource);
	const row = grid.rows.find((item: GridRow): boolean => item.id === update.rowId);
	if (!save || !row)
	{
		return;
	}

	const current = row.values[update.columnId] ?? null;
	if (update.optimistic !== undefined)
	{
		grid.setCellValue(update.rowId, update.columnId, update.optimistic);
	}

	grid.setSaving(update.rowId, update.columnId, true);
	const saves = getRowSaves(grid, update.rowId);
	const { rowId, columnId, value, optimistic } = update;
	// A refresh of the row asked for before the save was sent is older than its answer.
	let sent = 0;
	const request = saves.add(update, current, () => {
		sent = startRowRequest();

		return save(rowId, columnId, value, optimistic);
	});
	try
	{
		saves.takeSaved(grid, update, await request, sent);
		markRowVersion(grid, rowId, sent);
	}
	catch (error)
	{
		saves.rollBack(grid, update);

		throw error;
	}
	finally
	{
		saves.finish(grid, update);
		if (saves.isEmpty())
		{
			rowSaves.get(grid)?.delete(update.rowId);
		}
	}
}

/**
 * The same, for a component: a refused change is told to the user. A controller error
 * carries the reason worded for the user; anything else is a generic failure.
 */
export async function saveCell(grid: GridStore, dataSource: GridDataSource, update: CellUpdate): Promise<void>
{
	try
	{
		await updateCell(grid, dataSource, update);
	}
	catch (error)
	{
		notifySaveError(error);
	}
}
