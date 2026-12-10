import { Dom } from 'main.core';

export type FitTablesOptions = Readonly<{
	budget?: number;
	isPrinted?: (element: Element) => boolean;
}>;

export const TABLE_PRINT_FIT_CLASS = 'note-editor-table-print-fit';
export const TABLE_PRINT_SCALED_CLASS = 'note-editor-table-print-fit--scaled';
export const TABLE_PRINT_MEASURE_CLASS = 'note-editor-table-print-measure';
// Smaller than this the text is no longer read on paper; what does not fit even so is clipped.
export const TABLE_PRINT_MIN_SCALE = 0.6;
export const TABLE_PRINT_SCALE_PROPERTY = '--note-editor-table-print-scale';
export const TABLE_PRINT_HEIGHT_PROPERTY = '--note-editor-table-print-height';

// A4 portrait, 210 mm, without the widest default margins of the browsers (Firefox, 12.7 mm a side), at 96 px
// an inch.
const PRINT_SHEET_WIDTH_PX = Math.floor(((210 - 2 * 12.7) / 25.4) * 96);
// The side field of the document column (`.note-editor-document-content`), which the print rules keep.
const DOCUMENT_SIDE_FIELD_PX = 55;

export const PRINT_TEXT_WIDTH_PX = PRINT_SHEET_WIDTH_PX - 2 * DOCUMENT_SIDE_FIELD_PX;

// border-collapse lays the outer borders of a table half beyond the widths of its columns.
const TABLE_BORDER_ALLOWANCE_PX = 2;
// The measured width may exceed the column by a fraction of a pixel through rounding alone.
const MEASURE_TOLERANCE_PX = 1;
const TABLE_SELECTOR = '.ProseMirror .tableWrapper > table';
// The minimal width tiptap gives a column without a width of its own.
const DEFAULT_COLUMN_WIDTH = 25;

type MeasuredTable = Readonly<{
	table: HTMLTableElement;
	wrapper: HTMLElement;
	style: string | null;
}>;

type TableScale = Readonly<{
	scale: number;
	height: number;
}>;

function columnsOf(table: HTMLTableElement): Array<HTMLTableColElement>
{
	return [...table.querySelectorAll<HTMLTableColElement>(':scope > colgroup > col')];
}

export function readTableWidth(table: HTMLTableElement): number
{
	return columnsOf(table)
		.reduce((sum, column) => {
			const { width, minWidth } = column.style;
			const pixels = Number.parseFloat(width || minWidth);

			return sum + (Number.isFinite(pixels) ? pixels : DEFAULT_COLUMN_WIDTH);
		}, 0)
	;
}

// A column without a width of its own is stretched by the editor along with the others into the free width of
// the table, so the equal columns of the narrower sheet break the words of a narrow one. tiptap gives the table
// a width only when every column has one; a table with some of the widths keeps its stretched columns.
export function hasColumnWithoutWidth(table: HTMLTableElement): boolean
{
	return columnsOf(table).some((column) => {
		const { width } = column.style;

		return !Number.isFinite(Number.parseFloat(width));
	});
}

// The scale that brings a table as wide as width to the budget. A border is drawn no thinner than a pixel at any
// zoom, so the vertical lines of the borders keep their width and the rest of the table is scaled.
export function scaleToBudget(width: number, borderLines: number, budget: number): number
{
	const scale = (budget - borderLines) / (width - borderLines);

	return Math.max(TABLE_PRINT_MIN_SCALE, Math.floor(scale * 1000) / 1000);
}

// A table wider than the sheet by the widths of its columns, or with a column the editor stretches, is laid out
// in the column of the sheet: the marks stand on the wrapper of its node view, out of the content of the view,
// so neither the document nor the table on the screen changes. A table whose words do not fit whole is scaled
// down whole, font and media along, no smaller than TABLE_PRINT_MIN_SCALE. It is told by laying it out the way
// the sheet does, before the frame is painted: one pass for all the tables gives their widths, a second one, at
// the layout width of the scaled table, the heights the sheet without zoom takes off under them.
export function fitTablesForPrint(root: Element, options: FitTablesOptions = {}): () => void
{
	const budget = options.budget ?? PRINT_TEXT_WIDTH_PX - TABLE_BORDER_ALLOWANCE_PX;
	const isPrinted = options.isPrinted ?? (() => true);
	const measured: Array<MeasuredTable> = [];
	const scales: Map<HTMLElement, TableScale | null> = new Map();

	[...root.querySelectorAll<HTMLTableElement>(TABLE_SELECTOR)]
		.filter((table) => isPrinted(table) && !table.parentElement?.closest('td, th'))
		.forEach((table) => {
			try
			{
				if (hasColumnWithoutWidth(table) || readTableWidth(table) > budget)
				{
					const wrapper = table.parentElement as HTMLElement;
					measured.push({ table, wrapper, style: wrapper.getAttribute('style') });
				}
			}
			catch
			{
				// The table is printed as the screen shows it; the others are still fitted.
			}
		})
	;

	measured.forEach(({ wrapper }) => {
		Dom.addClass(wrapper, TABLE_PRINT_MEASURE_CLASS);
		Dom.style(wrapper, 'width', `${budget}px`);
	});
	const scaled: Map<HTMLElement, number> = new Map();
	measured.forEach(({ table, wrapper }) => {
		try
		{
			const { width } = table.getBoundingClientRect();
			if (width <= budget + MEASURE_TOLERANCE_PX)
			{
				scales.set(wrapper, null);
			}
			else
			{
				scaled.set(wrapper, scaleToBudget(width, columnsOf(table).length + 1, budget));
			}
		}
		catch
		{
			// Left unmeasured, the table keeps no mark.
		}
	});
	scaled.forEach((scale, wrapper) => {
		Dom.style(wrapper, 'width', `${budget / scale}px`);
	});
	measured.forEach(({ table, wrapper }) => {
		const scale = scaled.get(wrapper);
		if (scale === undefined)
		{
			return;
		}

		try
		{
			scales.set(wrapper, { scale, height: table.getBoundingClientRect().height });
		}
		catch
		{
			// Left unmeasured, the table keeps no mark.
		}
	});
	measured.forEach(({ wrapper, style }) => {
		Dom.removeClass(wrapper, TABLE_PRINT_MEASURE_CLASS);
		Dom.attr(wrapper, 'style', style);
	});

	scales.forEach((tableScale, wrapper) => {
		Dom.addClass(wrapper, TABLE_PRINT_FIT_CLASS);
		if (tableScale)
		{
			Dom.addClass(wrapper, TABLE_PRINT_SCALED_CLASS);
			Dom.style(wrapper, TABLE_PRINT_SCALE_PROPERTY, String(tableScale.scale));
			Dom.style(wrapper, TABLE_PRINT_HEIGHT_PROPERTY, `${tableScale.height}px`);
		}
	});

	return () => {
		[...scales.keys()].forEach((wrapper) => {
			Dom.removeClass(wrapper, [TABLE_PRINT_FIT_CLASS, TABLE_PRINT_SCALED_CLASS]);
			Dom.style(wrapper, TABLE_PRINT_SCALE_PROPERTY, null);
			Dom.style(wrapper, TABLE_PRINT_HEIGHT_PROPERTY, null);
		});
	};
}
