import {
	type MarkdownBlockNode, type MarkdownListItemNode, type MarkdownListNode,
} from '../../model/document/types';
import { type ParseContext } from '../parse/context';
import { decodeString } from '../inline/reference';
import { ParagraphContinuation, endsHtmlBlock } from './continuation';
import { readDefinitions } from './definition';
import { tableAlignment, readTable } from './table';
import { ItemIndent } from './item-indent';
import {
	readLines, indentation, stripColumns, sliceLine, joinLines, isBlank, removeListMarker,
	expandIndentTabs, structureText,
	type BlockLine,
} from './line';
import {
	fence, thematicBreak, listMarker, htmlBlockType, interruptsParagraph, opensBlock, type ListMarker,
} from './syntax';

class BlockFrame
{
	lines: BlockLine[];
	index: number = 0;
	depth: number;
	blocks: MarkdownBlockNode[];
	onComplete?: () => void;
	taskItem?: { checked: boolean | null };

	constructor(lines: BlockLine[], depth: number, blocks: MarkdownBlockNode[], onComplete?: () => void)
	{
		this.lines = lines;
		this.depth = depth;
		this.blocks = blocks;
		this.onComplete = onComplete;
	}

	advance(): number
	{
		return this.index++;
	}

	// takes the line back and keeps it as paragraph text: it no longer opens a block of its own
	retreatAsText(): void
	{
		this.index--;
		this.lines[this.index] = { ...this.lines[this.index], lazy: true };
	}
}

type ItemContent = { lines: BlockLine[], end: number, blank: boolean };

// a list and its items settle their end, looseness and task state only after the children are parsed,
// so the parser holds them in a type where exactly these fields are writable
type BuildingRange = { start: number, end: number };
type BuildingList = Omit<MarkdownListNode, 'range' | 'tight'> & { range: BuildingRange, tight: boolean };
type BuildingListItem = Omit<MarkdownListItemNode, 'checked'> & { checked: boolean | null };

export function parseBlocks(source: string, context: ParseContext): MarkdownBlockNode[]
{
	const blocks: MarkdownBlockNode[] = [];
	const stack: BlockFrame[] = [new BlockFrame(readLines(source), 1, blocks)];
	while (stack.length > 0)
	{
		const frame = stack[stack.length - 1];
		if (frame.index >= frame.lines.length)
		{
			frame.onComplete?.();
			stack.pop();
			continue;
		}

		if (isBlank(frame.lines[frame.index]))
		{
			frame.advance();
			continue;
		}
		context.factory.checkDepth(frame.depth);
		const children = readBlock(frame, context);
		for (let index = children.length - 1; index >= 0; index--)
		{
			stack.push(children[index]);
		}
	}

	return blocks;
}

function readBlock(frame: BlockFrame, context: ParseContext): BlockFrame[]
{
	const line = frame.lines[frame.index];
	if (line.lazy)
	{
		readParagraph(frame, context);

		return [];
	}
	const text = structureText(line);
	const openFence = fence(text);
	const heading = /^ {0,3}(#{1,6})(?:[\t ]+|$)/.exec(text);
	if (openFence)
	{
		readFence(frame, context, openFence);
	}
	else if (heading)
	{
		readHeading(frame, context, heading);
	}
	else if (thematicBreak(text))
	{
		const start = line.source.range(0, 0).start;
		frame.blocks.push(context.factory.create({
			type: 'thematicBreak',
			range: { start, end: line.end },
		}, frame.depth));
		frame.advance();
	}
	else if (/^ {0,3}>/.test(text))
	{
		return [readQuote(frame, context)];
	}
	else
	{
		const marker = listMarker(text, line.column);
		if (marker)
		{
			return readList(frame, context, marker);
		}
		const indent = indentation(text, line.column);
		const htmlType = indent < 4 ? htmlBlockType(text) : 0;
		if (htmlType > 0)
		{
			readHtml(frame, context, htmlType);
		}
		else if (indent >= 4)
		{
			readIndentedCode(frame, context);
		}
		else
		{
			readParagraph(frame, context);
		}
	}

	return [];
}

function readFence(frame: BlockFrame, context: ParseContext, opening: RegExpExecArray): void
{
	const line = frame.lines[frame.advance()];
	const start = line.source.range(0, 0).start;
	const indent = indentation(line.source.text, line.column);
	const content: string[] = [];
	const marker = opening[1];
	const info = decodeString(trimSpacesAndTabs(opening[2]));
	let end = line.end;
	while (frame.index < frame.lines.length)
	{
		const current = frame.lines[frame.advance()];
		end = current.end;
		const close = /^ {0,3}(`+|~+)[\t ]*$/.exec(structureText(current));
		if (close && close[1][0] === marker[0] && close[1].length >= marker.length)
		{
			break;
		}
		content.push(stripColumns(current, indent).source.text, '\n');
	}
	frame.blocks.push(context.factory.create({
		type: 'codeBlock',
		range: { start, end },
		value: content.join(''),
		info,
		language: info.split(/[\t\n ]/)[0] || null,
	}, frame.depth));
}

// an unanchored end pattern would rescan an inner run of blanks from each of its positions
function trimSpacesAndTabs(text: string): string
{
	let start = 0;
	let end = text.length;
	while (start < end && (text[start] === ' ' || text[start] === '\t'))
	{
		start++;
	}

	while (end > start && (text[end - 1] === ' ' || text[end - 1] === '\t'))
	{
		end--;
	}

	return text.slice(start, end);
}

function readHeading(frame: BlockFrame, context: ParseContext, heading: RegExpExecArray): void
{
	const line = expandIndentTabs(frame.lines[frame.advance()]);
	const text = line.source.text;
	const start = line.source.range(0, 0).start;
	let contentEnd = text.length;
	while (contentEnd > heading[0].length && /[\t ]/.test(text[contentEnd - 1]))
	{
		contentEnd--;
	}
	let markerStart = contentEnd;
	while (markerStart > heading[0].length && text[markerStart - 1] === '#')
	{
		markerStart--;
	}

	if (markerStart < contentEnd
		&& (markerStart === heading[0].length || /[\t ]/.test(text[markerStart - 1])))
	{
		contentEnd = markerStart;
		while (contentEnd > heading[0].length && /[\t ]/.test(text[contentEnd - 1]))
		{
			contentEnd--;
		}
	}
	const node = context.factory.create({
		type: 'heading',
		range: { start, end: line.end },
		level: heading[1].length as 1 | 2 | 3 | 4 | 5 | 6,
		children: [],
	}, frame.depth);
	context.pending.push({
		target: node, source: line.source.slice(heading[0].length, contentEnd), depth: frame.depth + 1,
	});
	frame.blocks.push(node);
}

function readQuote(frame: BlockFrame, context: ParseContext): BlockFrame
{
	const line = frame.lines[frame.index];
	const start = line.source.range(0, 0).start;
	const content: BlockLine[] = [];
	const continuation = new ParagraphContinuation(context, frame.depth + 1);
	let end = line.end;
	while (frame.index < frame.lines.length)
	{
		const current = expandIndentTabs(frame.lines[frame.index]);
		const prefix = /^ {0,3}> ?/.exec(current.source.text);
		if (prefix)
		{
			const tabAfterMarker = prefix[0].endsWith('>') && current.source.text[prefix[0].length] === '\t';
			let stripped = sliceLine(current, prefix[0].length);
			if (tabAfterMarker)
			{
				stripped = stripColumns(stripped, 1);
			}
			content.push(stripped);
			continuation.accept(structureText(stripped), stripped.column);
		}
		else if (continuation.active && !isBlank(current) && !opensBlock(current.source.text))
		{
			content.push({ ...frame.lines[frame.index], lazy: true });
		}
		else
		{
			break;
		}
		end = current.end;
		frame.advance();
	}
	const children: MarkdownBlockNode[] = [];
	frame.blocks.push(context.factory.create({
		type: 'blockquote',
		range: { start, end },
		children,
	}, frame.depth));

	return new BlockFrame(content, frame.depth + 1, children);
}

function readList(frame: BlockFrame, context: ParseContext, marker: ListMarker): BlockFrame[]
{
	const first = frame.lines[frame.index];
	const start = first.source.range(0, 0).start;
	const children: MarkdownListItemNode[] = [];
	const node: BuildingList = context.factory.create({
		type: 'list' as const,
		range: { start, end: first.end },
		ordered: marker.ordered,
		start: marker.start,
		tight: true,
		children,
	}, frame.depth);
	const tasks: BlockFrame[] = [];
	while (frame.index < frame.lines.length)
	{
		const line = expandIndentTabs(frame.lines[frame.index]);
		const itemMarker = listMarker(line.source.text, line.column);
		if (!itemMarker || itemMarker.marker !== marker.marker || itemMarker.ordered !== marker.ordered
			|| thematicBreak(line.source.text))
		{
			break;
		}
		const itemStart = line.source.range(0, 0).start;
		const content = readItemContent(frame, context, itemMarker);
		const itemBlocks: MarkdownBlockNode[] = [];
		const item: BuildingListItem = context.factory.create({
			type: 'listItem' as const,
			range: { start: itemStart, end: content.end },
			checked: null,
			children: itemBlocks,
		}, frame.depth + 1);
		children.push(item);
		node.range.end = content.end;
		const next = frame.index < frame.lines.length ? listMarker(structureText(frame.lines[frame.index])) : null;
		if (content.blank && next && next.marker === marker.marker && next.ordered === marker.ordered)
		{
			node.tight = false;
		}
		const childFrame = new BlockFrame(content.lines, frame.depth + 2, itemBlocks, () => {
			if (itemIsLoose(content.lines, itemBlocks, children[children.length - 1] === item))
			{
				node.tight = false;
			}
		});
		childFrame.taskItem = item;
		tasks.push(childFrame);
	}
	frame.blocks.push(node);

	return tasks;
}

function readItemContent(frame: BlockFrame, context: ParseContext, marker: ListMarker): ItemContent
{
	const first = expandIndentTabs(frame.lines[frame.advance()]);
	const contentIndent = new ItemIndent(marker, context.relaxedOrderedNesting);
	const firstContent = removeListMarker(first, marker.contentOffset, marker.padding);
	const lines: BlockLine[] = [firstContent];
	const continuation = new ParagraphContinuation(context, frame.depth + 2);
	continuation.accept(structureText(firstContent), firstContent.column);
	let blank = false;
	let end = first.end;
	while (frame.index < frame.lines.length)
	{
		const current = frame.lines[frame.index];
		if (isBlank(current))
		{
			const consumed = continuation.keepsBlankLine;
			blank = !consumed;
			if (lines.length === 1 && isBlank(firstContent))
			{
				skipBlankLines(frame);
				break;
			}
			lines.push(stripColumns(current, contentIndent.value));
			if (consumed)
			{
				end = current.end;
			}
			continuation.accept('');
			frame.advance();
			continue;
		}

		const kind = contentIndent.kindOf(current, continuation);
		if (kind === 'outside')
		{
			break;
		}

		if (kind === 'content')
		{
			const stripped = stripColumns(current, contentIndent.value);
			lines.push(stripped);
			continuation.accept(structureText(stripped), stripped.column);
			blank = false;
		}
		else
		{
			lines.push({ ...current, lazy: true });
		}
		end = current.end;
		frame.advance();
	}

	return { lines, end, blank };
}

// a blank line makes an item loose when it separates its blocks, or trails them before the next item
function itemIsLoose(lines: BlockLine[], blocks: MarkdownBlockNode[], last: boolean): boolean
{
	let gap = 0;
	for (let child = 1; child < blocks.length; child++)
	{
		const previousEnd = blocks[child - 1].range.end;
		const nextStart = blocks[child].range.start;
		while (gap < lines.length && lines[gap].end <= nextStart)
		{
			const entry = lines[gap++];
			if (isBlank(entry) && entry.start >= previousEnd)
			{
				return true;
			}
		}
	}

	if (last || blocks.length === 0)
	{
		return false;
	}
	const contentEnd = blocks[blocks.length - 1].range.end;

	return lines.some((line) => isBlank(line) && line.start >= contentEnd);
}

function readHtml(frame: BlockFrame, context: ParseContext, htmlType: number): void
{
	const line = frame.lines[frame.index];
	const start = line.source.range(0, 0).start;
	const content: string[] = [];
	let end = line.end;
	while (frame.index < frame.lines.length)
	{
		const current = frame.lines[frame.index];
		if (htmlType >= 6 && isBlank(current))
		{
			break;
		}
		content.push(current.source.text, '\n');
		end = current.end;
		frame.advance();
		if (endsHtmlBlock(current.source.text, htmlType))
		{
			break;
		}
	}
	frame.blocks.push(context.factory.create({
		type: 'htmlBlock',
		range: { start, end },
		value: content.join(''),
	}, frame.depth));
}

function readIndentedCode(frame: BlockFrame, context: ParseContext): void
{
	const first = frame.lines[frame.index];
	const start = first.source.range(0, 0).start;
	const content: BlockLine[] = [];
	// a blank line joins the block only when indented content follows it
	const blanks: BlockLine[] = [];
	let end = first.end;
	while (frame.index < frame.lines.length)
	{
		const line = frame.lines[frame.index];
		if (!isBlank(line) && indentation(line.source.text, line.column) < 4)
		{
			break;
		}
		frame.advance();
		const stripped = stripColumns(line, 4);
		if (isBlank(line))
		{
			blanks.push(stripped);
			continue;
		}

		for (const blank of blanks)
		{
			content.push(blank);
		}
		blanks.length = 0;
		content.push(stripped);
		end = line.end;
	}
	frame.blocks.push(context.factory.create({
		type: 'codeBlock',
		range: { start, end },
		value: content.map((entry) => `${entry.source.text}\n`).join(''),
		info: '',
		language: null,
	}, frame.depth));
}

function readParagraph(frame: BlockFrame, context: ParseContext): void
{
	const align = tableAlignment(frame.lines, frame.index);
	if (align)
	{
		const table = readTable(frame.lines, frame.index, align, context, frame.depth);
		frame.blocks.push(table.node);
		while (frame.index < table.next)
		{
			frame.advance();
		}

		return;
	}
	const start = frame.lines[frame.index].source.range(0, 0).start;
	const { content, setext, end } = readParagraphLines(frame, context);
	let source = joinLines(content);
	const definitionEnd = readDefinitions(source, context);
	source = source.slice(definitionEnd);
	if (source.text.length === 0)
	{
		if (setext > 0)
		{
			// the paragraph held only definitions, so its underline is plain text and opens nothing
			frame.retreatAsText();
		}

		return;
	}
	const blockStart = definitionEnd > 0 ? source.range(0, 0).start : start;
	const node = setext > 0
		? context.factory.create({
			type: 'heading',
			level: setext as 1 | 2,
			range: { start: blockStart, end },
			children: [],
		}, frame.depth)
		: context.factory.create({
			type: 'paragraph',
			range: { start: blockStart, end },
			children: [],
		}, frame.depth);
	if (frame.taskItem && frame.blocks.length === 0 && setext === 0)
	{
		const { taskItem } = frame;
		// the whitespace closing the marker belongs to its own line: a line break leaves the brackets as text
		const task = /^\[([ Xx])][\t ]+/.exec(source.text);
		if (task)
		{
			taskItem.checked = task[1] !== ' ';
			source = source.slice(task[0].length);
		}
	}
	context.pending.push({ target: node, source, depth: frame.depth + 1 });
	frame.blocks.push(node);
}

function setextLevel(line: BlockLine): number
{
	const underline = /^ {0,3}(=+|-+)[\t ]*$/.exec(line.source.text);

	return underline ? (underline[1][0] === '=' ? 1 : 2) : 0;
}

function readParagraphLines(
	frame: BlockFrame,
	context: ParseContext,
): { content: BlockLine[], setext: number, end: number }
{
	const content: BlockLine[] = [];
	let setext = 0;
	let end = frame.lines[frame.index].end;
	while (frame.index < frame.lines.length && !isBlank(frame.lines[frame.index]))
	{
		const current = expandIndentTabs(frame.lines[frame.index]);
		if (content.length > 0)
		{
			const level = current.lazy ? 0 : setextLevel(current);
			if (level > 0)
			{
				setext = level;
				end = current.end;
				frame.advance();
				break;
			}

			// a header opens a table from a lazy line as well; the delimiter row below it stays non lazy
			if (tableAlignment(frame.lines, frame.index))
			{
				break;
			}

			if (!current.lazy && interruptsParagraph(current.source.text))
			{
				break;
			}
		}
		content.push(stripColumns(current, indentation(current.source.text, current.column)));
		end = current.end;
		frame.advance();
	}

	return { content, setext, end };
}

function skipBlankLines(frame: BlockFrame): void
{
	while (frame.index < frame.lines.length && isBlank(frame.lines[frame.index]))
	{
		frame.advance();
	}
}
