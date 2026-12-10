import { SourceText } from '../../lib/source/source';

export type BlockLine = {
	source: SourceText,
	column: number,
	lazy?: boolean,
	start: number,
	end: number,
	newlineEnd: number,
};

export function readLines(source: string): BlockLine[]
{
	const lines: BlockLine[] = [];
	let start = 0;
	while (start < source.length)
	{
		let end = start;
		while (end < source.length && source[end] !== '\n' && source[end] !== '\r')
		{
			end++;
		}
		let newlineEnd = end;
		if (source[newlineEnd] === '\r')
		{
			newlineEnd++;
		}

		if (source[newlineEnd] === '\n')
		{
			newlineEnd++;
		}
		lines.push({
			source: new SourceText([{ text: source.slice(start, end).replaceAll('\0', '\uFFFD'), start }]),
			column: 0,
			start,
			end,
			newlineEnd,
		});
		start = newlineEnd;
	}

	return lines;
}

export function indentation(text: string, base: number = 0): number
{
	let column = base;
	for (const char of text)
	{
		if (char === ' ')
		{
			column++;
		}
		else if (char === '\t')
		{
			column += 4 - (column % 4);
		}
		else
		{
			break;
		}
	}

	return column - base;
}

export function stripIndent(text: string, count: number, base: number = 0): string
{
	let index = 0;
	let column = base;
	while (index < text.length && column < base + count && (text[index] === ' ' || text[index] === '\t'))
	{
		column += text[index] === '\t' ? 4 - (column % 4) : 1;
		index++;
	}

	// the leftover columns of a half consumed tab stay as indentation of what follows it
	return ' '.repeat(column - base - count > 0 ? column - base - count : 0) + text.slice(index);
}

export function stripColumns(line: BlockLine, count: number): BlockLine
{
	let index = 0;
	let column = line.column;
	const text = line.source.text;
	while (index < text.length && column < line.column + count && (text[index] === ' ' || text[index] === '\t'))
	{
		column += text[index] === '\t' ? 4 - (column % 4) : 1;
		index++;
	}
	let source = line.source.slice(index);
	if (column > line.column + count)
	{
		// the leftover columns of a half consumed tab belong to what follows it: the tab itself is spent on the
		// marker, so a block opened by these columns starts at the character behind the tab
		const tabEnd = line.source.range(index - 1, index).end;
		source = new SourceText([
			{ text: ' '.repeat(column - line.column - count), start: tabEnd, end: tabEnd },
			...source.segments,
		]);
	}

	return { ...line, source, column: Math.min(column, line.column + count) };
}

// a block start is matched against spaces, so a tab opening the first four columns of a line is written out;
// inside a block that keeps its content verbatim the same tab is content, so the line itself stays untouched
export function structureText(line: BlockLine): string
{
	return expandIndentTabs(line).source.text;
}

export function expandIndentTabs(line: BlockLine): BlockLine
{
	let source = line.source;
	let index = 0;
	let column = line.column;
	while (index < source.text.length && column - line.column < 4)
	{
		if (source.text[index] === ' ')
		{
			column++;
			index++;
			continue;
		}

		if (source.text[index] !== '\t')
		{
			break;
		}
		const width = 4 - (column % 4);
		const range = source.range(index, index + 1);
		source = new SourceText([
			...source.slice(0, index).segments,
			{ text: ' '.repeat(width), start: range.start, end: range.end },
			...source.slice(index + 1).segments,
		]);
		column += width;
		index += width;
	}

	return source === line.source ? line : { ...line, source };
}

export function sliceLine(line: BlockLine, offset: number): BlockLine
{
	let column = line.column;
	for (const character of line.source.text.slice(0, offset))
	{
		column += character === '\t' ? 4 - (column % 4) : 1;
	}

	return { ...line, source: line.source.slice(offset), column };
}

export function joinLines(lines: BlockLine[]): SourceText
{
	const segments = [];
	for (let index = 0; index < lines.length; index++)
	{
		const line = lines[index];
		segments.push(...line.source.segments);
		if (index < lines.length - 1)
		{
			segments.push({ text: '\n', start: line.end, end: line.newlineEnd });
		}
	}

	return new SourceText(segments);
}

export function isBlank(line: BlockLine): boolean
{
	return /^[\t ]*$/.test(line.source.text);
}

export function removeListMarker(line: BlockLine, offset: number, padding: number): BlockLine
{
	const range = line.source.range(0, offset);
	const source = new SourceText([
		{ text: ' '.repeat(offset), start: range.start, end: range.end },
		...line.source.slice(offset).segments,
	]);

	return stripColumns({ ...line, source }, offset + padding);
}
