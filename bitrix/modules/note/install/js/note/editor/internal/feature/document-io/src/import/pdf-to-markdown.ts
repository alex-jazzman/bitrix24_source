import { Event, Runtime, Type } from 'main.core';

import { ImportMdError, ImportMdErrorCode } from './import-md-error.ts';
import { escapeMarkdownLine, escapeMarkdownText } from './text-to-markdown.ts';

export const PDF_MAX_PAGES = 200;

// The worker of ui.pdfjs, as ui.viewer points pdf.js to it.
const WORKER_SRC = '/bitrix/js/ui/pdfjs/dist/pdfjs.worker.bundle.js';
const HEADING_RATIO = 1.15;
const HEADING_LEVELS = 3;
const HEADING_MAX_LENGTH = 150;
const PARAGRAPH_GAP_RATIO = 1.5;
const BROKEN_LINE_GAP_RATIO = 2;
const SHORT_LINE_RATIO = 0.7;
const PITCH_QUANTILE = 0.25;
const LAYOUT_MIN_SAMPLES = 6;
const NOISY_PAGE_SHARE = 0.5;
const NOISY_PAGE_MIN_GAPS = 12;
const FULL_LINE_QUANTILE = 0.8;
const FULL_LINE_SHARE = 0.9;
const INDENT_MAX_SHARE = 0.25;
const EDGE_LINES = 4;
const EDGE_BAND = 0.12;
const EDGE_PASSES = 3;
const BOLD_NAME = /bold|black|heavy|semibold|demi/i;
// The text content names a font only by its id and a generic family, its name comes with the page operators. A scan
// with an own font subset on every page would have every page decoded for them, images included.
const OPERATOR_LISTS_MAX = 40;
const HYPHENATION_MARK = /[\u00AC\u00AD]/u;
const SENTENCE_END = /[.!?:;…»"”)]$/u;
// «[12]», «12.», «•» before a reference or an item.
const HANGING_MARKER = /^(?:\[\d+\]|\d+[.)]\s|[•▪◦●–-]\s)/u;
const PARAGRAPH_END = /[.!?:;…]["»”)]?$/u;
// «3», «- 3 -», «2/25», «Стр. 3 из 10», «Page 3 of 10».
// Bold spans are marked with private-use characters until the text is escaped.
const BOLD_OPEN = '\uE000';
const BOLD_CLOSE = '\uE001';
const PAGE_NUMBER = /^(?:(?:стр\.?|страница|page|p\.)\s*)?[-–—]?\s*\d{1,4}\s*[-–—]?(?:\s*(?:\/|из|of)\s*\d{1,4})?$/iu;

type PdfTextItem = {
	str?: string,
	transform?: number[],
	width?: number,
	height?: number,
	fontName?: string,
	hasEOL?: boolean,
};

type PdfPage = {
	getTextContent(): Promise<{ items: PdfTextItem[] }>,
	getOperatorList(): Promise<unknown>,
	commonObjs: { has(id: string): boolean, get(id: string): { name?: string, bold?: boolean } | null },
	cleanup?(): unknown,
};

type PdfDocument = {
	numPages: number,
	getPage(pageNumber: number): Promise<PdfPage>,
};

export type PdfjsApi = {
	GlobalWorkerOptions: { workerSrc: string },
	getDocument(params: Object): { promise: Promise<PdfDocument>, destroy?(): Promise<void> },
};

export type PdfToMarkdownOptions = {
	loadPdfjs?: () => Promise<PdfjsApi>,
	signal?: AbortSignal,
	maxBytes?: number,
	// Called after each page is read.
	onPage?: (read: number, total: number) => void,
};

type Run = { text: string, x: number, y: number, width: number, size: number, height: number, bold: boolean };

// boldLength: how many leading characters of the text are bold; bold: every bold range, the end excluded.
type Line = {
	text: string,
	x: number,
	y: number,
	width: number,
	size: number,
	height: number,
	boldLength: number,
	bold: [number, number][],
	page: number,
};

type EdgeBand = { top: number, bottom: number };

type PageLayout = { pitch: number, fullWidth: number, noisy: boolean };

function fontSize(transform: number[]): number
{
	return Math.round(Math.hypot(transform[2], transform[3]) * 2) / 2;
}

function isBoldFont(font: { name?: string, bold?: boolean } | null): boolean
{
	return Boolean(font?.bold) || BOLD_NAME.test(font?.name ?? '');
}

type FontCache = { bold: Map<string, boolean>, operatorLists: number };

// The fonts belong to the document: a page whose fonts are already known is not read for its operators again. Past
// the limit of pages read for them, a font not met before counts as regular.
async function boldFonts(page: PdfPage, items: PdfTextItem[], fonts: FontCache): Promise<Set<string>>
{
	const known = fonts.bold;
	const names = [...new Set(items.map((item: PdfTextItem) => item.fontName))].filter(Boolean);
	if (
		fonts.operatorLists < OPERATOR_LISTS_MAX
		&& names.some((name: string) => !known.has(name) && !page.commonObjs.has(name))
	)
	{
		fonts.operatorLists++;
		try
		{
			// The fonts reach commonObjs while the page operators are read.
			await page.getOperatorList();
		}
		catch
		{
			// Without the fonts no line counts as bold.
		}
	}

	for (const name of names)
	{
		if (!known.has(name))
		{
			known.set(name, isBoldFont(page.commonObjs.has(name) ? page.commonObjs.get(name) : null));
		}
	}

	return new Set(names.filter((name: string) => known.get(name)));
}

// A loop, not Math.min(...values): a spread of a few hundred thousand values overflows the stack.
function extent(values: number[]): { min: number, max: number }
{
	let min = Infinity;
	let max = -Infinity;
	for (const value of values)
	{
		min = Math.min(min, value);
		max = Math.max(max, value);
	}

	return { min, max };
}

function normalized(text: string): string
{
	return text.replaceAll(/\s+/g, ' ').trim();
}

// The ranges of `raw` moved into normalized(raw), without the spaces at their edges.
function normalizedRanges(raw: string, ranges: [number, number][]): [number, number][]
{
	const at = new Int32Array(raw.length + 1);
	let length = 0;
	let space = false;
	// UTF-16 units, as the ranges count them.
	let index = 0;
	while (index < raw.length)
	{
		at[index] = length;
		if (/\s/.test(raw[index]))
		{
			space = length > 0;
		}
		else
		{
			length += space ? 2 : 1;
			space = false;
		}

		index++;
	}
	at[raw.length] = length;

	const moved = [];
	for (const [start, end] of ranges)
	{
		// A range starts at a visible char, so a space collapsed before it is not its own.
		const from = at[start] + (start > 0 && at[start] < at[start + 1] - 1 ? 1 : 0);
		if (at[end] > from)
		{
			moved.push([from, at[end]]);
		}
	}

	return moved;
}

function toLine(runs: Run[], page: number): Line | null
{
	let text = '';
	let previous: Run | null = null;
	let boldText: string | null = null;
	const bold: [number, number][] = [];
	let boldOpen = false;
	const addRun = (run: Run): void => {
		const runStart = text.length;
		text += run.text;
		if (run.text.trim() === '')
		{
			return;
		}

		const end = runStart + run.text.trimEnd().length;
		if (run.bold && boldOpen)
		{
			bold.at(-1)[1] = end;
		}
		else if (run.bold)
		{
			bold.push([runStart + run.text.length - run.text.trimStart().length, end]);
		}

		boldOpen = run.bold;
	};
	const charsBySize = new Map<number, number>();
	for (const run of runs)
	{
		const gap = previous ? run.x - (previous.x + previous.width) : 0;
		if (previous && gap > run.size * 0.15 && !/\s$/.test(text) && !/^\s/.test(run.text))
		{
			text += ' ';
		}

		if (boldText === null && !run.bold && run.text.trim() !== '')
		{
			boldText = text;
		}

		addRun(run);
		const chars = run.text.replaceAll(/\s/g, '').length;
		charsBySize.set(run.size, (charsBySize.get(run.size) ?? 0) + chars);
		previous = run;
	}

	const raw = text;
	text = normalized(text);
	if (text === '')
	{
		return null;
	}

	const size = [...charsBySize].sort((a, b) => b[1] - a[1])[0][0];
	const visible = runs.filter((run: Run) => run.text.trim() !== '');
	const left = extent(visible.map((run: Run) => run.x)).min;

	return {
		text,
		x: left,
		y: runs[0].y,
		width: extent(visible.map((run: Run) => run.x + run.width)).max - left,
		size,
		height: Math.max(size, extent(visible.map((run: Run) => run.height)).max),
		boldLength: Math.min(normalized(boldText ?? text).length, text.length),
		bold: normalizedRanges(raw, bold),
		page,
	};
}

function pageLines(items: PdfTextItem[], bold: Set<string>, page: number): Line[]
{
	const lines: Line[] = [];
	let runs: Run[] = [];
	let lineEnded = false;
	const flush = (): void => {
		const line = runs.length > 0 ? toLine(runs, page) : null;
		if (line)
		{
			lines.push(line);
		}

		runs = [];
	};

	for (const item of items)
	{
		if (!Type.isString(item.str) || !Type.isArray(item.transform))
		{
			continue;
		}

		const run = {
			text: item.str,
			x: item.transform[4],
			y: item.transform[5],
			width: Number(item.width) || 0,
			size: fontSize(item.transform),
			height: Number(item.height) || 0,
			bold: bold.has(item.fontName),
		};
		const last = runs.at(-1);
		if (last && (lineEnded || Math.abs(last.y - run.y) > Math.max(last.size, run.size) * 0.5))
		{
			flush();
		}

		if (run.text !== '' || runs.length > 0)
		{
			runs.push(run);
		}

		lineEnded = item.hasEOL === true;
	}
	flush();

	return lines;
}

// The visible chars of the pages reach the markdown but for running edges, and a string is never longer than its
// UTF-8 bytes.
// Pages may share one content stream, so a small file can hold far more text than its size.
function visibleLength(items: PdfTextItem[]): number
{
	let length = 0;
	for (const item of items)
	{
		if (Type.isString(item.str))
		{
			length += item.str.replaceAll(/\s/g, '').length;
		}
	}

	return length;
}

async function readPages(
	document: PdfDocument,
	signal: ?AbortSignal,
	maxBytes: number,
	onPage: ((read: number, total: number) => void) | undefined,
): Promise<Line[][]>
{
	const pages: Line[][] = [];
	const fonts: FontCache = { bold: new Map<string, boolean>(), operatorLists: 0 };
	let length = 0;
	for (let number = 1; number <= document.numPages; number++)
	{
		throwIfAborted(signal);
		// eslint-disable-next-line no-await-in-loop
		const page = await document.getPage(number);
		// eslint-disable-next-line no-await-in-loop
		const { items } = await page.getTextContent();
		length += visibleLength(items);
		if (length > maxBytes)
		{
			throw new ImportMdError(ImportMdErrorCode.RESULT_TOO_LARGE, { limitBytes: maxBytes });
		}

		const hasText = items.some((item: PdfTextItem) => Type.isString(item.str) && item.str.trim() !== '');
		// eslint-disable-next-line no-await-in-loop
		const bold = hasText ? await boldFonts(page, items, fonts) : new Set<string>();
		pages.push(pageLines(items, bold, number));
		page.cleanup?.();
		onPage?.(number, document.numPages);
	}

	return pages;
}

// A running header stands at the same height on each page; the same words elsewhere are not one.
function edgeKey(line: Line): string
{
	return `${Math.round(line.y)}:${line.text.replaceAll(/\d+/g, '0').toLowerCase()}`;
}

// The edges are taken by position, a running header may come last in the content of a page. An edge line stands in
// the outer band of the text of the page, so a short page does not lose its body.
function edgeBand(lines: Line[]): EdgeBand
{
	const { min: lowest, max: highest } = extent(lines.map((line: Line) => line.y));
	const band = (highest - lowest) * EDGE_BAND;

	return { top: highest - band, bottom: lowest + band };
}

function edges(lines: Line[], band: EdgeBand): { top: Line[], bottom: Line[] }
{
	const byHeight = [...lines].sort((a: Line, b: Line) => b.y - a.y);

	return {
		top: byHeight.slice(0, EDGE_LINES).filter((line: Line) => line.y >= band.top),
		bottom: byHeight.slice(-EDGE_LINES).filter((line: Line) => line.y <= band.bottom),
	};
}

// A number at an edge is a page number once the pagination is seen: another page has a number at an edge that
// differs from it by as many as the pages between them. A single page or a year on a title page keeps its number.
function pageNumbers(candidates: Line[]): Set<Line>
{
	const numbered = candidates.filter((line: Line) => PAGE_NUMBER.test(line.text));
	const pagesByOffset = new Map<number, Set<number>>();
	const offsetOf = (line: Line): number => Number(/\d+/.exec(line.text)[0]) - line.page;
	for (const line of numbered)
	{
		const pages = pagesByOffset.get(offsetOf(line)) ?? new Set<number>();
		pagesByOffset.set(offsetOf(line), pages.add(line.page));
	}

	return new Set(numbered.filter((line: Line) => pagesByOffset.get(offsetOf(line)).size >= 2));
}

function repeatedKeys(pages: Line[][], bands: EdgeBand[], side: 'top' | 'bottom'): Set<string>
{
	const pagesByKey = new Map<string, number>();
	for (const [index, lines] of pages.entries())
	{
		for (const key of new Set(edges(lines, bands[index])[side].map((line: Line) => edgeKey(line))))
		{
			pagesByKey.set(key, (pagesByKey.get(key) ?? 0) + 1);
		}
	}

	return new Set([...pagesByKey].filter(([, count]) => count >= 2 && count * 2 >= pages.length).map(([key]) => key));
}

function dropEdges(pages: Line[][], bands: EdgeBand[], withNumbers: boolean): Line[][]
{
	const several = pages.length > 1;
	const top = several ? repeatedKeys(pages, bands, 'top') : new Set<string>();
	const bottom = several ? repeatedKeys(pages, bands, 'bottom') : new Set<string>();

	const pageEdges = pages.map((lines: Line[], index: number) => edges(lines, bands[index]));
	const numbers = withNumbers
		? pageNumbers(pageEdges.flatMap(({ top: first, bottom: last }) => [first[0], first[1], last.at(-1), last.at(-2)])
			.filter(Boolean))
		: new Set<Line>()
	;

	return pages.map((lines: Line[], index: number) => {
		const { top: first, bottom: last } = pageEdges[index];

		return lines.filter((line: Line) => {
			return !numbers.has(line)
				&& !(first.includes(line) && top.has(edgeKey(line)))
				&& !(last.includes(line) && bottom.has(edgeKey(line)))
			;
		});
	});
}

// Running headers and footers repeat on the edges of the pages; a page number stands there alone. A header of more
// lines than an edge holds is peeled pass by pass: its next lines come to the edge once the outer ones are gone. The
// band of the edge stays that of the whole page, so the body never becomes an edge.
function dropRepeatedEdges(pages: Line[][]): Line[]
{
	const bands = pages.map((lines: Line[]) => edgeBand(lines));
	let kept = dropEdges(pages, bands, true);
	for (let pass = 1; pass < EDGE_PASSES; pass++)
	{
		const count = kept.flat().length;
		const next = dropEdges(kept, bands, false);
		if (next.flat().length === count)
		{
			break;
		}

		kept = next;
	}

	return kept.flat();
}

function bodySize(lines: Line[]): number
{
	const chars = new Map<number, number>();
	for (const line of lines)
	{
		chars.set(line.size, (chars.get(line.size) ?? 0) + line.text.length);
	}

	return [...chars].sort((a, b) => b[1] - a[1])[0][0];
}

function levelOf(line: Line, headingSizes: number[]): number
{
	const index = headingSizes.indexOf(line.size);
	if (index !== -1)
	{
		return Math.min(index + 1, HEADING_LEVELS);
	}

	return 0;
}

function quantile(values: number[], share: number): number
{
	const sorted = [...values].sort((a: number, b: number) => a - b);

	return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))];
}

function layoutKeys(line: Line): string[]
{
	return [`${line.page}:${line.size}`, String(line.page)];
}

function addSample(samples: Map<string, number[]>, key: string, value: number): void
{
	const values = samples.get(key);
	if (values)
	{
		values.push(value);
	}
	else
	{
		samples.set(key, [value]);
	}
}

// The usual distance between baselines and the width of a full line, for each font size of a page and for the page
// as a whole: a table or a slide keeps neither the leading nor the measure of the text around it. The lower quartile
// of the distances is the leading: on a page of short paragraphs the median is already their spacing. A page where
// the size changes from line to line is a scan read by OCR: its sizes say nothing, only the page leading does.
function pageLayouts(lines: Line[]): Map<string, PageLayout>
{
	const gaps = new Map<string, number[]>();
	const widths = new Map<string, number[]>();
	const sameSizeGaps = new Map<string, number>();
	lines.forEach((line: Line, index: number) => {
		const previous = lines[index - 1];
		const distance = previous?.page === line.page ? previous.y - line.y : 0;
		const [sizeKey, pageKey] = layoutKeys(line);
		// Sub- and superscripts and the cells of one table row are not lines of a paragraph.
		if (distance >= Math.max(previous?.size ?? 0, line.size) * 0.5)
		{
			addSample(gaps, pageKey, distance);
			if (previous.size === line.size)
			{
				addSample(gaps, sizeKey, distance);
				sameSizeGaps.set(pageKey, (sameSizeGaps.get(pageKey) ?? 0) + 1);
			}
		}

		addSample(widths, sizeKey, line.width);
		addSample(widths, pageKey, line.width);
	});

	const layouts = new Map<string, PageLayout>();
	for (const [key, keyWidths] of widths)
	{
		const keyGaps = gaps.get(key) ?? [];
		layouts.set(key, {
			pitch: keyGaps.length >= LAYOUT_MIN_SAMPLES ? quantile(keyGaps, PITCH_QUANTILE) : 0,
			fullWidth: keyWidths.length >= LAYOUT_MIN_SAMPLES ? quantile(keyWidths, FULL_LINE_QUANTILE) : 0,
			noisy: keyGaps.length >= NOISY_PAGE_MIN_GAPS
				&& (sameSizeGaps.get(key) ?? 0) < keyGaps.length * NOISY_PAGE_SHARE,
		});
	}

	return layouts;
}

function layoutOf(line: Line, layouts: Map<string, PageLayout>, field: 'pitch' | 'fullWidth'): number
{
	const [sizeKey, pageKey] = layoutKeys(line);

	return layouts.get(sizeKey)?.[field] || layouts.get(pageKey)?.[field] || 0;
}

// The text of a paragraph is kept in pieces and read by its tail while lines are added: a string built by `+=` is
// copied whole by the first slice or test after each line, which is quadratic on a long paragraph.
class BlockText
{
	#pieces: string[];
	#length: number;

	constructor(text: string)
	{
		this.#pieces = [text];
		this.#length = text.length;
	}

	get length(): number
	{
		return this.#length;
	}

	toString(): string
	{
		if (this.#pieces.length > 1)
		{
			this.#pieces = [this.#pieces.join('')];
		}

		return this.#pieces[0];
	}

	tail(count: number): string
	{
		let tail = '';
		for (let i = this.#pieces.length - 1; i >= 0 && tail.length < count; i--)
		{
			tail = this.#pieces[i] + tail;
		}

		return tail.slice(-count);
	}

	// Read from the end: the pieces before `from` are not touched.
	slice(from: number, to: number): string
	{
		const chunks = [];
		let end = this.#length;
		for (let i = this.#pieces.length - 1; i >= 0 && end > from; i--)
		{
			const piece = this.#pieces[i];
			const start = end - piece.length;
			if (start < to)
			{
				chunks.push(piece.slice(Math.max(from - start, 0), Math.min(to - start, piece.length)));
			}

			end = start;
		}

		return chunks.reverse().join('');
	}

	append(piece: string): void
	{
		this.#pieces.push(piece);
		this.#length += piece.length;
	}

	dropLastChar(): void
	{
		if (this.#length === 0)
		{
			return;
		}

		while (this.#pieces.at(-1) === '')
		{
			this.#pieces.pop();
		}

		this.#pieces.push(this.#pieces.pop().slice(0, -1));
		this.#length -= 1;
	}
}

type Block = { level: number, text: BlockText, last: Line, bold: [number, number][] };

// A word broken at the end of a line goes on in lower case; OCR marks the break with ¬ or a soft hyphen.
function joinLine(text: BlockText, next: string): void
{
	const tail = text.tail(3);
	if (/(?:\p{Lu}{2,}|\d)-$/u.test(tail) && /^\p{Ll}/u.test(next))
	{
		text.append(next);

		return;
	}

	if (
		(/\p{L}[\u00AC\u00AD]$/u.test(tail) && /^\p{L}/u.test(next))
		|| (/\p{L}-$/u.test(tail) && /^\p{Ll}/u.test(next))
	)
	{
		text.dropLastChar();
		text.append(next);

		return;
	}

	text.append(` ${next}`);
}

function cleanHyphenation(text: string): string
{
	return text.replaceAll(/(\p{L})[\u00AC\u00AD]\s+(?=\p{L})/gu, '$1').replaceAll(/[\u00AC\u00AD]/gu, '');
}

function leadingOf(previous: Line, line: Line, layouts: Map<string, PageLayout>): number
{
	const page = layouts.get(String(line.page));
	if (page?.noisy)
	{
		return Math.max(page.pitch, Math.min(previous.height, line.height));
	}

	const height = Math.max(previous.height, line.height);

	return previous.size === line.size ? Math.max(layoutOf(line, layouts, 'pitch'), height) : height;
}

// A line on the same baseline goes on the previous one: OCR and some writers break a line into pieces.
function isNearBelow(previous: Line, line: Line, layouts: Map<string, PageLayout>): boolean
{
	const distance = previous.y - line.y;

	return previous.page === line.page
		&& distance > -Math.min(previous.size, line.size) * 0.5
		&& distance <= leadingOf(previous, line, layouts) * PARAGRAPH_GAP_RATIO
	;
}

// A line broken off mid-sentence goes on in lower case below it even across a wider gap, as in one-and-a-half spacing.
function goesOnBelow(text: BlockText, previous: Line, line: Line, layouts: Map<string, PageLayout>): boolean
{
	const distance = previous.y - line.y;

	return previous.page === line.page
		&& distance > 0
		&& distance <= leadingOf(previous, line, layouts) * BROKEN_LINE_GAP_RATIO
		&& !SENTENCE_END.test(text.tail(2))
		&& /^\p{Ll}/u.test(line.text)
	;
}

// A line that ends a sentence well short of the full width is the last line of its paragraph.
// Books set paragraphs close and justified: a new one shows only by the indent of its first line after the end of a
// sentence, the line after it is back at the margin. A reference or an item with a hanging indent goes on under its
// marker, a line in lower case goes on, an indent of a quarter of the line and more is a centred line.
function startsIndented(lines: Line[], index: number, layouts: Map<string, PageLayout>): boolean
{
	const [previous, line, after] = [lines[index - 1], lines[index], lines[index + 1]];
	const indent = line.x - previous.x;
	const backAtMargin = !after || after.page !== line.page || Math.abs(after.x - previous.x) < indent / 2;

	return line.page === previous.page
		&& PARAGRAPH_END.test(previous.text)
		&& !/^\p{Ll}/u.test(line.text)
		&& indent >= Math.max(previous.size, line.size)
		&& indent < layoutOf(line, layouts, 'fullWidth') * INDENT_MAX_SHARE
		&& !HANGING_MARKER.test(previous.text)
		&& backAtMargin
	;
}

function endsParagraph(line: Line, layouts: Map<string, PageLayout>): boolean
{
	const fullWidth = layoutOf(line, layouts, 'fullWidth');

	return PARAGRAPH_END.test(line.text) && line.width < fullWidth * SHORT_LINE_RATIO;
}

// A paragraph broken by the end of a page stops mid-sentence and goes on in lower case, or its last line runs the full
// width of the page and the next page goes on from the same margin at the same size: «…Российской» / «Федерации…».
function goesOnNextPage(
	text: BlockText,
	line: Line,
	previous: Line,
	above: ?Line,
	layouts: Map<string, PageLayout>,
): boolean
{
	if (line.page !== previous.page + 1 || /[.!?:;…»")]$/u.test(text.tail(2)))
	{
		return false;
	}

	// A new paragraph is indented, a caption or a heading is centred: the next line goes on only from no further right,
	// the first line of a paragraph may end a page. The sizes of an OCR page are noise. A line set apart at the foot of
	// a page is a signature or a note, not a paragraph.
	const noisy = Boolean(layouts.get(String(previous.page))?.noisy || layouts.get(String(line.page))?.noisy);
	const otherText = text.length !== previous.text.length || text.toString() !== previous.text;
	const fullLine = (otherText || (above && isNearBelow(above, previous, layouts)))
		&& (previous.size === line.size || noisy)
		&& previous.width >= layoutOf(previous, layouts, 'fullWidth') * FULL_LINE_SHARE
		&& line.x - previous.x < line.size * 0.5
	;

	return /^\p{Ll}/u.test(line.text) || (fullLine && /^\p{L}/u.test(line.text));
}

// A heading of a scan is often a line of the body read at another size: it breaks a sentence or a word, sits inside
// a paragraph with no space around it or runs too long. Lines of one heading are judged together, and the judgement
// is repeated while a dropped heading turns its neighbours into the text they break. A line in capitals stays, a line
// with no letters goes.
function dropFalseHeadings(lines: Line[], found: number[], layouts: Map<string, PageLayout>, body: number): number[]
{
	const levels = [...found];
	const near = (index: number): boolean => {
		return index > 0 && index < lines.length && isNearBelow(lines[index - 1], lines[index], layouts);
	};

	const isFalse = (first: number, last: number): boolean => {
		const text = lines.slice(first, last + 1).map((line: Line) => line.text).join(' ');
		if (!/\p{L}/u.test(text))
		{
			return true;
		}

		if (!/\p{Ll}/u.test(text))
		{
			return false;
		}

		const afterText = near(first) && levels[first - 1] === 0;
		const beforeText = near(last + 1) && levels[last + 1] === 0;

		return lines.slice(first, last + 1).some((line: Line) => line.text.length > HEADING_MAX_LENGTH)
			|| HYPHENATION_MARK.test(text)
			|| /^\p{Ll}/u.test(text)
			|| /(?:\p{L}-|[,;])$/u.test(text)
			|| (beforeText && /^\p{Ll}/u.test(lines[last + 1].text))
			|| (afterText && !SENTENCE_END.test(lines[first - 1].text) && !/^\p{Lu}/u.test(text))
			|| (afterText && beforeText && lines[first].size > body)
		;
	};

	let changed = true;
	while (changed)
	{
		changed = false;
		let first = 0;
		while (first < lines.length)
		{
			let last = first;
			while (levels[first] > 0 && levels[last + 1] === levels[first] && near(last + 1))
			{
				last++;
			}

			if (levels[first] > 0 && isFalse(first, last))
			{
				levels.fill(0, first, last + 1);
				changed = true;
			}

			first = last + 1;
		}
	}

	return levels;
}

// Bold that starts or ends with a line starts a paragraph: a bold line, «Документ:», «Статья 5.», «ОП – …» and the text
// after them. A bold word that a sentence carries to the start of a line goes on in the paragraph.
function breaksBold(previous: Line, line: Line): boolean
{
	if (previous.boldLength === previous.text.length)
	{
		return line.boldLength === 0;
	}

	if (line.boldLength === 0)
	{
		return false;
	}

	return line.boldLength === line.text.length
		|| PARAGRAPH_END.test(previous.text)
		|| /[.:]$/u.test(line.text.slice(0, line.boldLength + 1).trimEnd())
		|| /^\s*[–—-]\s/u.test(line.text.slice(line.boldLength))
	;
}

function addBold(block: Block, start: number, length: number): void
{
	if (length === 0)
	{
		return;
	}

	const last = block.bold.at(-1);
	if (last && block.text.slice(last[1], start).trim() === '')
	{
		last[1] = start + length;

		return;
	}

	block.bold.push([start, start + length]);
}

function addBoldOf(block: Block, start: number, line: Line): void
{
	for (const [from, to] of line.bold)
	{
		addBold(block, start + from, to - from);
	}
}

function markBold(block: Block): string
{
	const text = block.text.toString();
	const parts = [];
	let from = 0;
	for (const [start, end] of block.bold)
	{
		const span = text.slice(start, end);
		if (/[\p{L}\p{N}]/u.test(span))
		{
			parts.push(text.slice(from, start), BOLD_OPEN, span, BOLD_CLOSE);
			from = end;
		}
	}

	parts.push(text.slice(from));

	return parts.join('');
}

function toMarkdown(lines: Line[]): string
{
	if (lines.length === 0)
	{
		return '';
	}

	const body = bodySize(lines);
	const headingSizes = [...new Set(lines.map((line: Line) => line.size))]
		.filter((size: number) => size >= body * HEADING_RATIO)
		.sort((a, b) => b - a)
	;

	const layouts = pageLayouts(lines);
	const found = lines.map((line: Line) => levelOf(line, headingSizes));
	const levels = dropFalseHeadings(lines, found, layouts, body);
	const blocks: Block[] = [];
	lines.forEach((line: Line, index: number) => {
		const level = levels[index];
		const block = blocks.at(-1);
		const close = block
			&& block.level === level
			&& !(level === 0 && endsParagraph(block.last, layouts))
			&& !(level === 0 && breaksBold(block.last, line))
			&& !(level === 0 && startsIndented(lines, index, layouts))
			&& (
				isNearBelow(block.last, line, layouts)
				|| (level === 0 && goesOnBelow(block.text, block.last, line, layouts))
				|| (level === 0 && goesOnNextPage(block.text, line, block.last, lines[index - 2], layouts))
			)
		;
		if (close)
		{
			joinLine(block.text, line.text);
			const start = block.text.length - line.text.length;
			// A dropped hyphen shortens the text before the line; only the last range reaches its end.
			const last = block.bold.at(-1);
			if (last && last[1] > start)
			{
				last[1] = start;
			}
			addBoldOf(block, start, line);
			block.last = line;
		}
		else
		{
			blocks.push({ level, text: new BlockText(line.text), last: line, bold: [] });
			addBoldOf(blocks.at(-1), 0, line);
		}
	});

	return blocks
		.map((block: Block) => {
			if (block.level > 0)
			{
				return `${'#'.repeat(block.level)} ${escapeMarkdownText(cleanHyphenation(block.text.toString()))}`;
			}

			return escapeMarkdownLine(cleanHyphenation(markBold(block)))
				.replaceAll(BOLD_OPEN, '**')
				.replaceAll(BOLD_CLOSE, '**')
			;
		})
		.filter((block: string) => !/^#*\s*$/.test(block))
		.join('\n\n')
	;
}

function throwIfAborted(signal: ?AbortSignal): void
{
	if (signal?.aborted)
	{
		throw signal.reason ?? new DOMException('The import was aborted', 'AbortError');
	}
}

async function loadLibrary(loadPdfjs: () => Promise<PdfjsApi>): Promise<PdfjsApi>
{
	let pdfjs = null;
	try
	{
		pdfjs = await loadPdfjs();
	}
	catch
	{
		throw new ImportMdError(ImportMdErrorCode.NETWORK);
	}

	if (!pdfjs.GlobalWorkerOptions.workerSrc)
	{
		pdfjs.GlobalWorkerOptions.workerSrc = WORKER_SRC;
	}

	return pdfjs;
}

async function openDocument(task: { promise: Promise<PdfDocument> }, signal: ?AbortSignal): Promise<PdfDocument>
{
	try
	{
		return await task.promise;
	}
	catch (error)
	{
		throwIfAborted(signal);
		const code = error?.name === 'PasswordException' ? ImportMdErrorCode.PASSWORD : ImportMdErrorCode.DAMAGED;

		throw new ImportMdError(code);
	}
}

// A PDF holds positioned text, not structure: headings, paragraphs and running edges are guessed from the layout.
export async function pdfToMarkdown(
	buffer: ArrayBuffer,
	{
		loadPdfjs = (): Promise<PdfjsApi> => Runtime.loadExtension('ui.pdfjs'),
		signal,
		maxBytes = Infinity,
		onPage,
	}: PdfToMarkdownOptions = {},
): Promise<string>
{
	throwIfAborted(signal);
	const pdfjs = await loadLibrary(loadPdfjs);
	throwIfAborted(signal);
	const task = pdfjs.getDocument({ data: new Uint8Array(buffer), isEvalSupported: false, enableXfa: false });
	let destroyed = false;
	const destroy = (): void => {
		if (!destroyed)
		{
			destroyed = true;
			task.destroy?.().catch(() => {});
		}
	};

	// The worker is let go at once: a page being read when the import is abandoned is not waited for.
	if (signal)
	{
		Event.bind(signal, 'abort', destroy, { once: true });
	}

	try
	{
		const document = await openDocument(task, signal);
		throwIfAborted(signal);
		if (document.numPages > PDF_MAX_PAGES)
		{
			throw new ImportMdError(ImportMdErrorCode.TOO_MANY_PAGES, { limitPages: PDF_MAX_PAGES });
		}

		let pages = null;
		try
		{
			pages = await readPages(document, signal, maxBytes, onPage);
		}
		catch (error)
		{
			throwIfAborted(signal);
			if (error instanceof ImportMdError)
			{
				throw error;
			}

			throw new ImportMdError(ImportMdErrorCode.DAMAGED);
		}

		const markdown = toMarkdown(dropRepeatedEdges(pages));
		if (markdown === '')
		{
			throw new ImportMdError(ImportMdErrorCode.NO_TEXT);
		}

		return markdown;
	}
	finally
	{
		if (signal)
		{
			Event.unbind(signal, 'abort', destroy);
		}

		destroy();
	}
}
