import { readSplitContainerTags } from 'ui.markdown.to-bbcode';

export type DocumentChunk = {
	readonly start: number;
	readonly text: string;
};

const blankLine = /^[\t ]*$/;
const fenceOpening = /^(`{3,}|~{3,})([^\n\r]*)$/;
const fenceClosing = /^(`{3,}|~{3,})[ \t]*$/;
const listMarker = /^(?:[-*+]|\d{1,9}[.)])(?:[ \t]|$)/;
const itemMarker = /^([\t ]*)([-*+]|\d{1,9}[.)])(?=[\t ]|$)([\t ]*)/;
// Only these start a list that interrupts a paragraph, and only with some content on the line.
const interruptingMarker = /^(?:[-*+]|0*1[.)])$/;
const leadingSpace = /^[\t ]*/;
const quoteStart = /^ {0,3}>/;
const lineBreak = /\r\n|\r|\n/g;

const blockNames = [
	'address', 'article', 'aside', 'base', 'basefont', 'blockquote', 'body', 'caption', 'center', 'col', 'colgroup',
	'dd', 'details', 'dialog', 'dir', 'div', 'dl', 'dt', 'fieldset', 'figcaption', 'figure', 'footer', 'form',
	'frame', 'frameset', 'h[1-6]', 'head', 'header', 'hr', 'html', 'iframe', 'legend', 'li', 'link', 'main', 'menu',
	'menuitem', 'nav', 'noframes', 'ol', 'optgroup', 'option', 'p', 'param', 'search', 'section', 'summary', 'table',
	'tbody', 'td', 'tfoot', 'th', 'thead', 'title', 'tr', 'track', 'ul',
].join('|');
// Html blocks of type 6: they end on a blank line.
const blockTag = new RegExp(`^ {0,3}</?(?:${blockNames})(?=[\\s/>]|$)`, 'i');
// Type 7, as the parser reads it; it cannot interrupt a paragraph.
const attribute = String.raw`[:A-Z_a-z][\w.:-]*(?:[\t ]*=[\t ]*(?:"[^"]*"|'[^']*'|[^\s"'<=>\x60]+))?`;
const lonelyTag = new RegExp(
	String.raw`^ {0,3}(?:<[A-Za-z][\dA-Za-z-]*(?:[\t ]+${attribute})*[\t ]*/?>|</[A-Za-z][\dA-Za-z-]*[\t ]*>)[\t ]*$`,
);
const headingOrBreak = /^ {0,3}(?:#{1,6}(?:[\t ]|$)|(?:\*[\t ]*){3,}$|(?:-[\t ]*){3,}$|(?:_[\t ]*){3,}$)/;
// Html blocks of types 1-5: each ends on its own condition, so it may hold blank lines.
const conditionEnded: ReadonlyArray<readonly [RegExp, RegExp]> = [
	[/^ {0,3}<(?:pre|script|style|textarea)(?:[\s>]|$)/i, /<\/(?:pre|script|style|textarea)>/i],
	[/^ {0,3}<!--/, /-->/],
	[/^ {0,3}<\?/, /\?>/],
	[/^ {0,3}<!\[CDATA\[/, /]]>/],
	[/^ {0,3}<![A-Z]/, />/],
];

type Fence = {
	readonly char: string;
	readonly length: number;
};

// A fence inside a list item: the end of the item ends it too, and it does not change the fence state of the top level.
type ItemFence = Fence & {
	// The column of the item content.
	readonly content: number;
};

type ListItem = {
	readonly indent: number;
	readonly content: number;
	readonly fence: Fence | null;
	// False for an item that starts with a blank line or with indented code: no paragraph is open after it.
	readonly paragraph: boolean;
	readonly interrupts: boolean;
	// Nothing follows the marker on its line.
	readonly empty: boolean;
};

// How a line reads in the list context: it opened a fence of an item, or it is an item with no paragraph open.
type ListLine = 'fence' | 'bare' | 'other';

type HtmlBlock = {
	// Null for a block that ends on a blank line.
	readonly end: RegExp | null;
	readonly lines: string[];
	// The content column of the list item the block is a child of: a line indented less ends the item and the block.
	// to-bbcode pairs the tags of such a block within the item only, so they are not counted.
	readonly content: number | null;
};

/**
 * Follows what to-bbcode pairs: container tags count only in the text of a top-level html block, read whole.
 */
class SplitScanner
{
	#fence: Fence | null = null;
	#itemFence: ItemFence | null = null;
	// Content columns of the list items that may be open, outer first.
	#items: number[] = [];
	// The last line started an empty item: a blank line right after it ends the item.
	#emptyItem: boolean = false;
	#block: HtmlBlock | null = null;
	#open: Map<string, number> = new Map();
	#openCount: number = 0;
	// No paragraph can be open before the next line: after a blank line, a heading, a break, a fence or a block.
	#certain: boolean = true;
	// Lines of a type 7 candidate read where a paragraph may be open: only its opening tags are counted. It ends
	// on a blank line or where a fence or another html block starts, so no line is counted twice.
	#uncertain: string[] | null = null;

	/** True when a chunk may end before the next line: nothing is open that cutting would change. */
	isClean(): boolean
	{
		return this.#fence === null && this.#itemFence === null && this.#block === null && this.#openCount === 0;
	}

	feed(line: string): void
	{
		const blank = blankLine.test(line);
		if (this.#fence !== null)
		{
			this.#closeFence(line);
		}
		else if (this.#block !== null && !this.#endsItemBlock(this.#block, line, blank))
		{
			this.#continueBlock(this.#block, line, blank);
		}
		else if (this.#itemFence === null || !this.#continueItemFence(this.#itemFence, line, blank))
		{
			this.#start(line, blank);
		}
	}

	#start(line: string, blank: boolean): void
	{
		// An item may begin with one blank line at most.
		if (blank && this.#emptyItem)
		{
			this.#items.pop();
		}

		this.#emptyItem = false;
		const listLine = blank ? 'other' : this.#readList(line);
		if (listLine === 'fence')
		{
			return;
		}

		const fence = readFence(line.replace(/^ {0,3}/, ''));
		if (fence !== null)
		{
			this.#endUncertain();
			this.#fence = fence;
			this.#certain = false;

			return;
		}

		for (const [start, end] of conditionEnded)
		{
			if (start.test(line))
			{
				const block = this.#openBlock(line, end);
				if (end.test(line.replace(start, '')))
				{
					this.#closeBlock(block);
				}

				return;
			}
		}

		if (blockTag.test(line) || (this.#certain && lonelyTag.test(line)))
		{
			this.#openBlock(line, null);

			return;
		}

		if (blank)
		{
			this.#endUncertain();
		}
		else if (this.#uncertain !== null)
		{
			this.#uncertain.push(line);
		}
		else if (lonelyTag.test(line))
		{
			// Accepted residuals of a real type 7 block read from here: a fence line in it still flips the fence
			// state, and an html block start in it is still read, so with markup that crosses lines a closing tag
			// that to-bbcode hides may be counted.
			this.#uncertain = [line];
		}

		this.#certain = blank || listLine === 'bare' || headingOrBreak.test(line);
	}

	/**
	 * Follows the list items a line may belong to. A fence at the content of an item is a child of the item.
	 * Where a line may continue the paragraph of an item lazily, the item is taken as still open.
	 */
	#readList(line: string): ListLine
	{
		const item = readListItem(line);
		if (item !== null && this.#startsItem(item))
		{
			this.#leaveItems(item.indent);
			this.#items.push(item.content);
			this.#emptyItem = item.empty;
			if (item.fence !== null)
			{
				this.#openItemFence(item.fence, item.content);

				return 'fence';
			}

			return item.paragraph ? 'other' : 'bare';
		}

		const content = this.#items.at(-1);
		if (content === undefined)
		{
			return 'other';
		}

		const space = leadingSpace.exec(line)?.[0] ?? '';
		const indent = columnAfter(0, space);
		if (indent < content)
		{
			if (!this.#certain && isLazyLine(line))
			{
				return 'other';
			}

			this.#leaveItems(indent);
		}

		const itemContent = this.#items.at(-1);
		if (itemContent === undefined || indent - itemContent > 3)
		{
			return 'other';
		}

		const fence = readFence(line.slice(space.length));
		if (fence !== null)
		{
			this.#openItemFence(fence, itemContent);

			return 'fence';
		}

		return 'other';
	}

	#startsItem(item: ListItem): boolean
	{
		const content = this.#items.at(-1);
		// Deeper, the line is indented code or a paragraph continuation.
		if (item.indent > (content === undefined ? 3 : content + 3))
		{
			return false;
		}

		// An item of an open list always starts; a new list may interrupt a paragraph only in some forms.
		return this.#certain || (content !== undefined && item.indent < content) || item.interrupts;
	}

	// The items whose content lies right of the column end.
	#leaveItems(column: number): void
	{
		while (this.#items.length > 0 && (this.#items.at(-1) ?? 0) > column)
		{
			this.#items.pop();
		}
	}

	#openItemFence(fence: Fence, content: number): void
	{
		this.#endUncertain();
		this.#itemFence = { ...fence, content };
		this.#certain = false;
	}

	/** Returns false when the fence ended before the line, which is then read anew. */
	#continueItemFence(fence: ItemFence, line: string, blank: boolean): boolean
	{
		if (blank)
		{
			return true;
		}

		const space = leadingSpace.exec(line)?.[0] ?? '';
		const indent = columnAfter(0, space);
		if (indent < fence.content)
		{
			this.#itemFence = null;
			this.#certain = true;

			return false;
		}

		const closing = fenceClosing.exec(line.slice(space.length));
		if (
			closing !== null
			&& indent - fence.content <= 3
			&& closing[1][0] === fence.char
			&& closing[1].length >= fence.length
		)
		{
			this.#itemFence = null;
			this.#certain = true;
		}

		return true;
	}

	#openBlock(line: string, end: RegExp | null): HtmlBlock
	{
		this.#endUncertain();
		this.#certain = false;
		const content = this.#items.at(-1);
		this.#block = {
			end,
			lines: [line],
			content: content !== undefined && lineIndent(line) >= content ? content : null,
		};

		return this.#block;
	}

	#continueBlock(block: HtmlBlock, line: string, blank: boolean): void
	{
		if (block.end === null)
		{
			if (blank)
			{
				this.#closeBlock(block);
			}
			else
			{
				block.lines.push(line);
			}

			return;
		}

		block.lines.push(line);
		if (block.end.test(line))
		{
			this.#closeBlock(block);
		}
	}

	/** Closes the block of a list item at a line that ends the item; the line is then read anew. */
	#endsItemBlock(block: HtmlBlock, line: string, blank: boolean): boolean
	{
		if (blank || block.content === null || lineIndent(line) >= block.content)
		{
			return false;
		}

		this.#closeBlock(block);

		return true;
	}

	#closeBlock(block: HtmlBlock): void
	{
		this.#block = null;
		this.#certain = true;
		if (block.content === null)
		{
			this.#count(block.lines.join('\n'), false);
		}
	}

	#endUncertain(): void
	{
		if (this.#uncertain !== null)
		{
			this.#count(this.#uncertain.join('\n'), true);
			this.#uncertain = null;
		}
	}

	#closeFence(line: string): void
	{
		const fence = this.#fence;
		const closing = fenceClosing.exec(line.replace(/^ {0,3}/, ''));
		if (fence !== null && closing !== null && closing[1][0] === fence.char && closing[1].length >= fence.length)
		{
			this.#fence = null;
			this.#certain = true;
		}
	}

	#count(text: string, opensOnly: boolean): void
	{
		for (const { tag, close } of readSplitContainerTags(text))
		{
			if (close && opensOnly)
			{
				continue;
			}

			const count = this.#open.get(tag) ?? 0;
			if (!close)
			{
				this.#open.set(tag, count + 1);
				this.#openCount++;
			}
			else if (count > 0)
			{
				this.#open.set(tag, count - 1);
				this.#openCount--;
			}
		}
	}
}

/**
 * Cuts a Markdown document into chunks at blank lines that no construct spans, so that rendering the chunks one
 * by one reads the text exactly as rendering the whole. Where a rule is in doubt the document is not cut.
 */
export function splitDocument(source: string, targetLength: number): DocumentChunk[]
{
	const chunks: DocumentChunk[] = [];
	const scanner = new SplitScanner();
	let chunkStart = 0;
	let previousBlank = false;
	let offset = 0;

	const consume = (line: string, next: number): void => {
		if (previousBlank && offset - chunkStart >= targetLength && scanner.isClean() && canStartChunk(line))
		{
			chunks.push({ start: chunkStart, text: source.slice(chunkStart, offset) });
			chunkStart = offset;
		}

		scanner.feed(line);
		previousBlank = blankLine.test(line);
		offset = next;
	};

	for (const match of source.matchAll(lineBreak))
	{
		consume(source.slice(offset, match.index), match.index + match[0].length);
	}

	if (offset < source.length)
	{
		consume(source.slice(offset), source.length);
	}

	if (chunkStart < source.length)
	{
		chunks.push({ start: chunkStart, text: source.slice(chunkStart) });
	}

	return chunks;
}

function readFence(text: string): Fence | null
{
	const match = fenceOpening.exec(text);
	if (match === null || (match[1][0] === '`' && match[2].includes('`')))
	{
		return null;
	}

	return { char: match[1][0], length: match[1].length };
}

// Tabs advance to the next stop of four columns, as the parser reads indentation.
function columnAfter(column: number, whitespace: string): number
{
	let result = column;
	for (const character of whitespace)
	{
		result += character === '\t' ? 4 - (result % 4) : 1;
	}

	return result;
}

function lineIndent(line: string): number
{
	return columnAfter(0, leadingSpace.exec(line)?.[0] ?? '');
}

function readListItem(line: string): ListItem | null
{
	const match = itemMarker.exec(line);
	if (match === null || headingOrBreak.test(line))
	{
		return null;
	}

	const [whole, space, marker, spacing] = match;
	const indent = columnAfter(0, space);
	const markerEnd = indent + marker.length;
	const rest = line.slice(whole.length);
	const padding = columnAfter(markerEnd, spacing) - markerEnd;
	const code = rest !== '' && padding > 4;
	const fence = rest === '' || code ? null : readFence(rest);

	return {
		indent,
		content: rest === '' || code ? markerEnd + 1 : markerEnd + padding,
		fence,
		paragraph: rest !== '' && !code && fence === null,
		interrupts: rest !== '' && interruptingMarker.test(marker),
		empty: rest === '',
	};
}

// A line that may continue the open paragraph of a list item though it is indented less than the item content.
function isLazyLine(line: string): boolean
{
	return !headingOrBreak.test(line)
		&& !quoteStart.test(line)
		&& readFence(line.replace(/^ {0,3}/, '')) === null
		&& !blockTag.test(line)
		&& !conditionEnded.some(([start]) => start.test(line));
}

function canStartChunk(line: string): boolean
{
	return !blankLine.test(line) && !/^[ \t]/.test(line) && !listMarker.test(line) && !/^[>|]/.test(line);
}
