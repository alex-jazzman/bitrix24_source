/**
 * The blocks of EXT-03 (disk.markdown-editor) as the page uses them. Described here rather than imported:
 * the editor is loaded only on "Edit", and an import would make it a static dependency of the page.
 */
export type MarkdownBlockType = 'heading' | 'paragraph' | 'list' | 'blockquote' | 'code' | 'diagram'
	| 'table' | 'rule' | 'html';

export type MarkdownBlock = {
	type: MarkdownBlockType,
	from: number,
	to: number,
	fromLine: number,
	toLine: number,
};

export type TopLevelBlocks = {
	blocks: MarkdownBlock[],
	complete: boolean,
	parsedTo: number,
	lineCount: number,
};

// a position inside a line, the fraction (0..1) is taken by height
export type LinePosition = {
	line: number,
	fraction: number,
};

/** A block of the measured document: a child of its body, in px from the top of the document. */
export type MeasuredBlock = {
	type: MarkdownBlockType,
	top: number,
	bottom: number,
};

export type Measurement = {
	height: number,
	blocks: MeasuredBlock[],
};

export type SyncMap = {
	toDocY(position: LinePosition): number,
	toEditorLine(y: number): LinePosition,
	// the first line of the tail mapped proportionally while the tree is not complete, null for a complete tree
	approximateFromLine: number | null,
};

// How far the pairing looks ahead (in blocks of each side) to get back in step after a mismatch.
const WINDOW = 3;

const DIAGRAM_CLASS = 'disk-markdown-diagram';

const TAG_TYPES: Record<string, MarkdownBlockType> = {
	h1: 'heading',
	h2: 'heading',
	h3: 'heading',
	h4: 'heading',
	h5: 'heading',
	h6: 'heading',
	p: 'paragraph',
	ul: 'list',
	ol: 'list',
	blockquote: 'blockquote',
	pre: 'code',
	table: 'table',
	hr: 'rule',
};

export function docBlockType(element: Element): MarkdownBlockType
{
	// the drawn diagram and its source fallback alike
	if ([...element.classList].some((name) => name.startsWith(DIAGRAM_CLASS)))
	{
		return 'diagram';
	}

	return TAG_TYPES[element.localName] ?? 'html';
}

/**
 * Editor block index -> document block index, null for a block without a pair. Blocks pair in order and by type;
 * after a mismatch the pairing gets back in step by the shortest skip within the window on either side.
 */
export function mapBlocks(editor: MarkdownBlock[], doc: MeasuredBlock[]): Array<number | null>
{
	const map: Array<number | null> = Array.from({ length: editor.length }, () => null);
	let editorIndex = 0;
	let docIndex = 0;

	while (editorIndex < editor.length && docIndex < doc.length)
	{
		if (editor[editorIndex].type === doc[docIndex].type)
		{
			map[editorIndex] = docIndex;
			editorIndex++;
			docIndex++;

			continue;
		}

		const skip = findResync(editor, doc, editorIndex, docIndex);
		// nothing in reach: both blocks stay without a pair
		editorIndex += skip?.editor ?? 1;
		docIndex += skip?.doc ?? 1;
	}

	return map;
}

function findResync(
	editor: MarkdownBlock[],
	doc: MeasuredBlock[],
	editorIndex: number,
	docIndex: number,
): { editor: number, doc: number } | null
{
	let best: { editor: number, doc: number } | null = null;
	for (let editorSkip = 0; editorSkip <= WINDOW; editorSkip++)
	{
		for (let docSkip = 0; docSkip <= WINDOW; docSkip++)
		{
			const editorBlock = editor[editorIndex + editorSkip];
			const docBlock = doc[docIndex + docSkip];
			if ((editorSkip === 0 && docSkip === 0) || !editorBlock || !docBlock || editorBlock.type !== docBlock.type)
			{
				continue;
			}

			// the fewest blocks left without a pair, then the least lopsided skip
			if (
				best === null
				|| editorSkip + docSkip < best.editor + best.doc
				|| (
					editorSkip + docSkip === best.editor + best.doc
					&& Math.max(editorSkip, docSkip) < Math.max(best.editor, best.doc)
				)
			)
			{
				best = { editor: editorSkip, doc: docSkip };
			}
		}
	}

	return best;
}

/**
 * Document block index -> editor block index. A document block without a pair belongs to the nearest previous
 * paired one (to the first editor block before any pair).
 */
export function inverse(map: Array<number | null>): number[]
{
	const paired: number[] = [];
	map.forEach((docIndex, editorIndex) => {
		if (docIndex !== null)
		{
			paired[docIndex] = editorIndex;
		}
	});

	const result: number[] = [];
	let current = 0;
	// the holes of the sparse array come as undefined
	for (const editorIndex of paired)
	{
		current = editorIndex ?? current;
		result.push(current);
	}

	return result;
}

/**
 * Lines of the editor <-> px of the document. Inside paired blocks the lines of a block map linearly onto its
 * top..bottom, between them the gap maps linearly too; after the last pair the rest of the source maps
 * proportionally onto the rest of the document. A line value is `line + fraction`, the end is `lineCount + 1`.
 */
export function buildSyncMap(editor: TopLevelBlocks, doc: Measurement): SyncMap
{
	const lines: number[] = [1];
	const heights: number[] = [0];
	const add = (line: number, y: number): void => {
		lines.push(Math.max(line, lines[lines.length - 1]));
		heights.push(Math.max(y, heights[heights.length - 1]));
	};

	let tailFrom = 1;
	mapBlocks(editor.blocks, doc.blocks).forEach((docIndex, editorIndex) => {
		if (docIndex === null)
		{
			return;
		}

		const editorBlock = editor.blocks[editorIndex];
		const docBlock = doc.blocks[docIndex];
		add(editorBlock.fromLine, docBlock.top);
		add(editorBlock.toLine + 1, docBlock.bottom);
		tailFrom = editorBlock.toLine + 1;
	});

	const lineCount = Math.max(0, editor.lineCount);
	add(lineCount + 1, doc.height);

	return {
		toDocY: (position: LinePosition): number => interpolate(lines, heights, position.line + position.fraction),
		toEditorLine: (y: number): LinePosition => toLinePosition(interpolate(heights, lines, y), lineCount),
		approximateFromLine: editor.complete ? null : tailFrom,
	};
}

// Piecewise linear over non-decreasing points; at a step (equal x) the later point wins.
function interpolate(xs: number[], ys: number[], x: number): number
{
	let low = 0;
	let high = xs.length;
	// the first point beyond x
	while (low < high)
	{
		const middle = Math.floor((low + high) / 2);
		if (xs[middle] > x)
		{
			high = middle;
		}
		else
		{
			low = middle + 1;
		}
	}

	if (low === xs.length)
	{
		return ys[ys.length - 1];
	}

	if (low === 0)
	{
		return ys[0];
	}

	const from = low - 1;

	return ys[from] + ((x - xs[from]) / (xs[low] - xs[from])) * (ys[low] - ys[from]);
}

function toLinePosition(value: number, lineCount: number): LinePosition
{
	const line = Math.min(Math.max(1, lineCount), Math.max(1, Math.floor(value)));

	return { line, fraction: Math.min(1, Math.max(0, value - line)) };
}
