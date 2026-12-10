import { Dom } from 'main.core';

import { cssLength, type FitBlock } from './fit-preview-block';

const MORE_CLASS = '--more';
// The first row and at least one more, or the table says nothing.
const MIN_ROWS = 2;

function moreCell(row: HTMLTableRowElement): HTMLElement
{
	const cell = document.createElement(row.cells[0]?.tagName === 'TH' ? 'th' : 'td');
	Dom.addClass(cell, MORE_CLASS);
	cell.textContent = '…';

	return cell;
}

// The columns as wide as one can be read; the rest are told by a narrow column of an ellipsis.
function fitColumns(table: HTMLTableElement, width: number, min: number, more: number): number
{
	const columns = table.rows[0]?.cells.length ?? 0;
	if (min <= 0 || columns * min <= width)
	{
		return columns;
	}

	const keep = Math.max(1, Math.floor((width - more) / min));
	[...table.rows].forEach((row: HTMLTableRowElement) => {
		while (row.cells.length > keep)
		{
			row.deleteCell(-1);
		}

		row.append(moreCell(row));
	});

	return keep + 1;
}

// The first rows that fit into `room`, and a line of an ellipsis under them when the table goes on and there is
// room left for it: a row of the table is worth more than the sign of one.
function fitRows(table: HTMLTableElement, rows: HTMLTableRowElement[], room: number, columns: number): boolean
{
	const body = table.tBodies[0];
	Dom.clean(body);
	rows.forEach((row: HTMLTableRowElement) => Dom.append(row, body));
	let shown = rows.length;
	while (shown > MIN_ROWS && table.offsetHeight > room)
	{
		shown -= 1;
		Dom.remove(rows[shown]);
	}

	if (table.offsetHeight > room)
	{
		return false;
	}

	if (Number(table.dataset.rows) > shown)
	{
		const more = document.createElement('tr');
		Dom.addClass(more, MORE_CLASS);
		const cell = document.createElement('td');
		cell.colSpan = columns;
		cell.textContent = '…';
		more.append(cell);
		body.append(more);
		if (table.offsetHeight > room)
		{
			Dom.remove(more);
		}
	}

	return true;
}

/**
 * The table the editor drew, as many columns of it as can be read in the width of the card; the returned function
 * keeps as many of its rows as fit into the room it is given, or tells that not even the first two do.
 */
export function fitPreviewTable(holder: HTMLElement): FitBlock | null
{
	const table = holder.querySelector('table');
	const body = table?.tBodies[0];
	if (!table || !body)
	{
		return null;
	}

	const columns = fitColumns(
		table,
		holder.clientWidth,
		cssLength(holder, '--note-toc-preview-table-column'),
		cssLength(holder, '--note-toc-preview-table-more'),
	);
	const rows = [...body.rows];

	return (room: number): boolean => fitRows(table, rows, room, columns);
}
