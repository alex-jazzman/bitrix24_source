import {
	type MarkdownTableNode,
	type MarkdownTableRowNode,
	type MarkdownTableCellNode,
} from '../../model/document/types';
import { SourceText } from '../../lib/source/source';
import { type ParseContext } from '../parse/context';
import { type BlockLine, isBlank, indentation, structureText } from './line';
import { opensBlock } from './syntax';

type Cell = { start: number; end: number };

// the table grows row by row, so its end stays writable until the last row is read
type BuildingTable = Omit<MarkdownTableNode, 'range'> & { range: { start: number, end: number } };

function splitCells(text: string): Cell[]
{
	const cells: Cell[] = [];
	let start = 0;
	let escaped = false;
	for (let cursor = 0; cursor < text.length; cursor++)
	{
		const character = text[cursor];
		if (character === '|' && !escaped)
		{
			cells.push(trimCell(text, start, cursor));
			start = cursor + 1;
		}
		escaped = character === '\\' && !escaped;
	}
	cells.push(trimCell(text, start, text.length));
	if (text.trimStart().startsWith('|'))
	{
		cells.shift();
	}

	if (start === text.trimEnd().length)
	{
		cells.pop();
	}

	return cells;
}

function trimCell(text: string, start: number, end: number): Cell
{
	let from = start;
	let to = end;
	while (from < to && /[\t ]/.test(text[from]))
	{
		from++;
	}

	while (to > from && /[\t ]/.test(text[to - 1]))
	{
		to--;
	}

	return { start: from, end: to };
}

export function tableAlignment(lines: BlockLine[], index: number): MarkdownTableNode['align'] | null
{
	const header = lines[index];
	const delimiter = lines[index + 1];
	if (!delimiter || delimiter.lazy)
	{
		return null;
	}
	const headerText = structureText(header);
	const delimiterText = structureText(delimiter);
	if (indentation(headerText, header.column) >= 4 || indentation(delimiterText, delimiter.column) >= 4)
	{
		return null;
	}

	return tableAlignmentFromText(headerText, delimiterText);
}

export function tableAlignmentFromText(header: string, text: string): MarkdownTableNode['align'] | null
{
	// a row of hyphens alone is also a setext underline, and that reading wins
	if (/^ {0,3}-+[\t ]*$/.test(text))
	{
		return null;
	}
	const cells = splitCells(text);
	if (cells.length === 0 || cells.length !== splitCells(header).length)
	{
		return null;
	}
	const align: ('left' | 'right' | 'center' | null)[] = [];
	for (const cell of cells)
	{
		const value = text.slice(cell.start, cell.end);
		if (!/^:?-+:?$/.test(value))
		{
			return null;
		}
		align.push(cellAlignment(value));
	}

	return align;
}

function cellAlignment(value: string): 'left' | 'right' | 'center' | null
{
	if (value.startsWith(':'))
	{
		return value.endsWith(':') ? 'center' : 'left';
	}

	return value.endsWith(':') ? 'right' : null;
}

function cellSource(source: SourceText): SourceText
{
	const segments = [];
	let start = 0;
	for (let cursor = 0; cursor < source.text.length - 1; cursor++)
	{
		if (source.text[cursor] !== '\\')
		{
			continue;
		}

		if (source.text[cursor + 1] === '|')
		{
			segments.push(...source.slice(start, cursor).segments);
			start = cursor + 1;
		}
		cursor++;
	}
	segments.push(...source.slice(start).segments);

	return new SourceText(segments, source.range(0, 0).start);
}

function createRow(
	line: BlockLine,
	width: number,
	header: boolean,
	context: ParseContext,
	depth: number,
): MarkdownTableRowNode
{
	const children: MarkdownTableCellNode[] = [];
	const row = context.factory.create({
		type: 'tableRow' as const,
		header,
		range: line.source.range(0, line.source.text.length),
		children,
	}, depth);
	const cells = splitCells(line.source.text);
	for (let index = 0; index < width; index++)
	{
		const bounds = cells[index];
		const source = bounds ? line.source.slice(bounds.start, bounds.end) : new SourceText([], line.end);
		const cell = context.factory.create({
			type: 'tableCell' as const,
			range: source.range(0, source.text.length),
			children: [],
		}, depth + 1);
		children.push(cell);
		context.pending.push({ target: cell, source: cellSource(source), depth: depth + 2 });
	}

	return row;
}

// a table is not a paragraph, so any block start ends it, indented code included
function continuesTable(line: BlockLine): boolean
{
	return !isBlank(line)
		&& indentation(line.source.text, line.column) < 4
		&& !opensBlock(line.source.text);
}

export function readTable(
	lines: BlockLine[],
	index: number,
	align: MarkdownTableNode['align'],
	context: ParseContext,
	depth: number,
): { node: MarkdownTableNode; next: number }
{
	const children: MarkdownTableRowNode[] = [];
	const node: BuildingTable = context.factory.create({
		type: 'table' as const,
		range: { start: lines[index].source.range(0, 0).start, end: lines[index + 1].end },
		align,
		children,
	}, depth);
	children.push(createRow(lines[index], align.length, true, context, depth + 1));
	let cursor = index + 2;
	while (cursor < lines.length && continuesTable(lines[cursor]))
	{
		children.push(createRow(lines[cursor], align.length, false, context, depth + 1));
		node.range.end = lines[cursor].end;
		cursor++;
	}

	return { node, next: cursor };
}
