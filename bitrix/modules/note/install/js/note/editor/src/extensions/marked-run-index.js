// @flow

import { Lexer } from 'marked';

/**
 * Index of one marked run, shared by the start() and tokenize() of a tokenizer.
 *
 * Inside one blockTokens() or inlineTokens() run marked hands every tokenizer a shrinking suffix of
 * the same text, and asks start() right after all tokenizers failed on a step - with the text of that
 * step minus its first char. A start() that scans the rest of the text costs a pass over it per block
 * or per inline step, which is quadratic on a text of many short paragraphs. An index built once per
 * run answers every step instead. Positions in it are offsets from the end of the text: they are the
 * same in every suffix.
 *
 * The run is told by the lexer itself, not guessed from the text: every blockTokens() and
 * inlineTokens() call opens a frame of its own, and an index lives in the frame it was built in. A
 * blockquote lexes its chunks one after another into the same token list, each chunk in a call of its
 * own, so an index of one chunk never answers for another.
 */
export type RunIndex = { text: string, ... };

export type RunIndexCache<T> = {
	remember(src: string, tokens: mixed): void,
	forTokenize(src: string, tokens: mixed): ?T,
	forStart(src: string): ?T,
};

class RunEntry
{
	last: ?string = null;
	index: ?Object = null;

	indexFor<T: RunIndex>(build: (src: string) => T, src: string): ?T
	{
		if (!this.index)
		{
			this.index = build(src);
		}

		const index: T = (this.index: any);

		return index.text.length >= src.length ? index : null;
	}
}

// Frames of the runs in progress, innermost last; a frame gets its map on first use.
const runFrames: Array<?Map<Object, RunEntry>> = [];

const TRACKED = Symbol('note.editor.markedRunTracked');

function trackRuns(method: string): void
{
	const prototype = (Lexer.prototype: any);
	const original = prototype[method];
	if (!original || original[TRACKED])
	{
		return;
	}

	// A method, not an arrow: marked calls it on the lexer.
	const tracked = {
		[method](...args: Array<mixed>): mixed
		{
			runFrames.push(null);
			try
			{
				return original.apply(this, args);
			}
			finally
			{
				runFrames.pop();
			}
		},
	}[method];
	tracked[TRACKED] = true;
	prototype[method] = tracked;
}

trackRuns('blockTokens');
trackRuns('inlineTokens');

function currentEntry(key: Object): ?RunEntry
{
	const top = runFrames.length - 1;
	if (top < 0)
	{
		return null;
	}

	let frame = runFrames[top];
	if (!frame)
	{
		frame = new Map();
		runFrames[top] = frame;
	}

	let entry = frame.get(key);
	if (!entry)
	{
		entry = new RunEntry();
		frame.set(key, entry);
	}

	return entry;
}

// Below this length a plain scan of the rest is cheaper than building an index for it.
const MIN_INDEXED_LENGTH = 256;

export function createRunIndexCache<T: RunIndex>(build: (src: string) => T): RunIndexCache<T>
{
	const key = {};

	return {
		// Called by tokenize() on every step; start() of the same step reads it back. Not cleared on read:
		// a tokenizer registered on the shared instance more than once is asked once per registration.
		remember(src: string, tokens: mixed): void
		{
			const entry = Array.isArray(tokens) ? currentEntry(key) : null;
			if (entry)
			{
				entry.last = src;
			}
		},

		forTokenize(src: string, tokens: mixed): ?T
		{
			const entry = Array.isArray(tokens) ? currentEntry(key) : null;

			return entry ? entry.indexFor(build, src) : null;
		},

		// The index of the run `src` continues, or null when it does not follow the last tokenize() text
		// of the current run.
		forStart(src: string): ?T
		{
			const entry = currentEntry(key);
			const text = entry?.last;
			if (
				!entry
				|| text === null
				|| text === undefined
				|| src.length < MIN_INDEXED_LENGTH
				|| text.length !== src.length + 1
				|| text[1] !== src[0]
				|| text[text.length - 1] !== src[src.length - 1]
			)
			{
				return null;
			}

			return entry.indexFor(build, text);
		},
	};
}

/**
 * Index of the first entry of `positions` (offsets from the end, so decreasing along the text) that is
 * at or after the position `fromEnd` away from the end; `positions.length` when there is none.
 */
export function findFirstFromEnd(positions: Int32Array, fromEnd: number): number
{
	let low = 0;
	let high = positions.length;
	while (low < high)
	{
		const middle = (low + high) >> 1;
		if (positions[middle] > fromEnd)
		{
			low = middle + 1;
		}
		else
		{
			high = middle;
		}
	}

	return low;
}

export type LineIndex = { text: string, lines: Int32Array };

/**
 * Offsets from the end of every line start of `text` where `matchesAt` holds. `matchesAt` must look
 * only forward from the line start, so its answer is the same in every suffix that holds the line.
 */
export function buildLineIndex(text: string, matchesAt: (src: string, lineStart: number) => boolean): LineIndex
{
	const found = [];
	let lineStart = 0;
	while (lineStart < text.length)
	{
		if (matchesAt(text, lineStart))
		{
			found.push(text.length - lineStart);
		}

		const lineEnd = text.indexOf('\n', lineStart);
		if (lineEnd === -1)
		{
			break;
		}

		lineStart = lineEnd + 1;
	}

	return { text, lines: Int32Array.from(found) };
}

/**
 * First line of `src` at or after `from` where `matchesAt` holds, read from the index: the position,
 * -1 for none, or null when the index does not hold the line it points at. `from` must be a line start.
 */
export function findIndexedLine(
	src: string,
	from: number,
	index: LineIndex,
	matchesAt: (src: string, lineStart: number) => boolean,
): ?number
{
	const k = findFirstFromEnd(index.lines, src.length - from);
	if (k >= index.lines.length)
	{
		return -1;
	}

	const position = src.length - index.lines[k];

	return position >= from && matchesAt(src, position) ? position : null;
}

/**
 * start() of a block tokenizer that cuts at the start of a line where `matchesAt` holds: the first line
 * of `src`, which may begin mid-line, is checked in place, the rest is read from the index.
 */
export function findLineStart(
	src: string,
	index: LineIndex,
	matchesAt: (src: string, lineStart: number) => boolean,
): ?number
{
	if (src.length > 0 && matchesAt(src, 0))
	{
		return 0;
	}

	const lineEnd = src.indexOf('\n');
	if (lineEnd === -1)
	{
		return -1;
	}

	return findIndexedLine(src, lineEnd + 1, index, matchesAt);
}

/**
 * Index of the first line of `src` at or after `from` where `matchesAt` holds, or -1. `from` must be a
 * line start. The plain scan, for a call that the index does not answer.
 */
export function scanLines(
	src: string,
	from: number,
	matchesAt: (src: string, lineStart: number) => boolean,
): number
{
	let lineStart = from;
	while (lineStart < src.length)
	{
		if (matchesAt(src, lineStart))
		{
			return lineStart;
		}

		const lineEnd = src.indexOf('\n', lineStart);
		if (lineEnd === -1)
		{
			return -1;
		}

		lineStart = lineEnd + 1;
	}

	return -1;
}

/**
 * Offsets from the end of every occurrence of `needle` in `text`, for an inline start() that cuts at
 * the next occurrence.
 */
export function buildOccurrenceIndex(text: string, needle: string): LineIndex
{
	const found = [];
	let position = text.indexOf(needle);
	while (position !== -1)
	{
		found.push(text.length - position);
		position = text.indexOf(needle, position + 1);
	}

	return { text, lines: Int32Array.from(found) };
}

/**
 * First occurrence of `needle` in `src`, read from the index: the position, -1 for none, or null when
 * the index does not hold the occurrence it points at.
 */
export function findIndexedOccurrence(src: string, index: LineIndex, needle: string): ?number
{
	const k = findFirstFromEnd(index.lines, src.length);
	if (k >= index.lines.length)
	{
		return -1;
	}

	const position = src.length - index.lines[k];

	return src.startsWith(needle, position) ? position : null;
}

/**
 * The markdown tokenizer of an inline extension whose start() is a plain search for `needle`, with that
 * search answered from the index of the run. Behaviour is the same: only the cost of start() changes.
 */
export function withIndexedInlineStart(tokenizer: Object, needle: string): Object
{
	const runs = createRunIndexCache((text: string) => buildOccurrenceIndex(text, needle));

	return {
		...tokenizer,
		start(src: string): number
		{
			const run = runs.forStart(src);
			const found = run ? findIndexedOccurrence(src, run, needle) : null;

			return found ?? src.indexOf(needle);
		},
		tokenize(src: string, tokens: Array<Object>, ...rest: Array<mixed>): mixed
		{
			runs.remember(src, tokens);

			return tokenizer.tokenize.call(this, src, tokens, ...rest);
		},
	};
}
