/**
 * Character-level parser for callout blocks (:::info / :::success / :::warning / :::tip / :::zefir).
 *
 * Zero external dependencies — safe for unit testing without @tiptap/core.
 *
 * `CALLOUT_TYPES` — public types shown in toolbar/slash menus.
 * `RECOGNIZED_CALLOUT_TYPES` — additionally accepted by the tokenizer/serializer
 * (e.g. system-only `zefir`, used by welcome content).
 */

import {
	buildLineIndex,
	createRunIndexCache,
	findIndexedLine,
	findLineStart,
	type LineIndex,
	type RunIndexCache,
	scanLines,
} from './marked-run-index';

export const CALLOUT_TYPES: string[] = ['info', 'success', 'warning', 'tip'];
export const RECOGNIZED_CALLOUT_TYPES: string[] = [...CALLOUT_TYPES, 'zefir'];

function isTypeTerminator(ch: string | undefined): boolean
{
	return !ch || ch === '\n' || ch === '\r' || ch === ' ' || ch === '\t';
}

function skipSpacesAndTabs(src: string, from: number): number
{
	let pos = from;
	while (pos < src.length && (src[pos] === ' ' || src[pos] === '\t'))
	{
		pos++;
	}

	return pos;
}

function readCalloutType(src: string, from: number): string | null
{
	for (const type of RECOGNIZED_CALLOUT_TYPES)
	{
		if (src.startsWith(type, from) && isTypeTerminator(src[from + type.length]))
		{
			return type;
		}
	}

	return null;
}

function isCalloutOpeningAt(src: string, lineStart: number): boolean
{
	const pos = skipSpacesAndTabs(src, lineStart);

	return src.startsWith(':::', pos) && readCalloutType(src, pos + 3) !== null;
}

// End of a closing `:::` line that starts at `lineStart` (past its newline, if any), or -1.
function getCalloutClosingEnd(src: string, lineStart: number): number
{
	const pos = skipSpacesAndTabs(src, lineStart);
	if (!src.startsWith(':::', pos))
	{
		return -1;
	}

	const afterClose = skipSpacesAndTabs(src, pos + 3);
	if (afterClose >= src.length)
	{
		return afterClose;
	}

	return src[afterClose] === '\n' ? afterClose + 1 : -1;
}

function isCalloutClosingAt(src: string, lineStart: number): boolean
{
	return getCalloutClosingEnd(src, lineStart) !== -1;
}

type CalloutRunIndex = { text: string, opening: LineIndex, closing: LineIndex };

const calloutRuns: RunIndexCache<CalloutRunIndex> = createRunIndexCache((text: string) => ({
	text,
	opening: buildLineIndex(text, isCalloutOpeningAt),
	closing: buildLineIndex(text, isCalloutClosingAt),
}));

/**
 * Remembers the text and token list the callout tokenizer is asked on, so the start() of the same
 * step answers from the index of the run instead of scanning the rest of the text.
 */
export function rememberCalloutRun(src: string, tokens: mixed): void
{
	calloutRuns.remember(src, tokens);
}

/**
 * Scans `src` for the first line containing `:::type` (optionally indented).
 * Returns the character index of the line start, or -1.
 */
export function findCalloutStart(src: string): number
{
	const run = calloutRuns.forStart(src);
	const found = run ? findLineStart(src, run.opening, isCalloutOpeningAt) : null;
	if (found !== null && found !== undefined)
	{
		return found;
	}

	return scanLines(src, 0, isCalloutOpeningAt);
}

export type CalloutParseResult = {
	indent: string,
	calloutType: string,
	body: string,
	raw: string,
};

/**
 * Parses a callout block starting at position 0 of `src`.
 *
 * Expects:
 *   [indent]:::type[ws]\n
 *   body lines...
 *   [indent]:::[ws]\n
 *
 * Returns { indent, calloutType, body, raw } or null.
 * `raw` is the full matched text (opening through closing inclusive),
 * consumed by marked so subsequent text is not swallowed.
 * `body` is dedented if the opening was indented.
 */
export function parseCalloutBlock(src: string, tokens: mixed = null): CalloutParseResult | null
{
	const markerStart = skipSpacesAndTabs(src, 0);
	const indent = src.slice(0, markerStart);
	if (!src.startsWith(':::', markerStart))
	{
		return null;
	}

	const calloutType = readCalloutType(src, markerStart + 3);
	if (!calloutType)
	{
		return null;
	}

	// The rest of the opening line is skipped whatever it holds.
	const openingEnd = src.indexOf('\n', markerStart + 3 + calloutType.length);
	if (openingEnd === -1)
	{
		return null; // no body — unclosed callout
	}

	const bodyStart = openingEnd + 1;
	const run = calloutRuns.forTokenize(src, tokens);
	let closingStart = run ? findIndexedLine(src, bodyStart, run.closing, isCalloutClosingAt) : null;
	if (closingStart === null || closingStart === undefined)
	{
		closingStart = scanLines(src, bodyStart, isCalloutClosingAt);
	}

	if (closingStart === -1)
	{
		return null; // no closing :::
	}

	const bodyEnd = closingStart > bodyStart ? closingStart - 1 : closingStart;
	const raw = src.slice(0, getCalloutClosingEnd(src, closingStart));
	const body = dedentBody(src.slice(bodyStart, bodyEnd), indent.length);

	return { indent, calloutType, body, raw };
}

/**
 * Strips leading whitespace from all non-empty lines.
 *
 * When `indentSize` is provided (from the opening `:::` indent), each line
 * is stripped by exactly that many columns.  Lines with less indent are
 * stripped as far as possible (down to column 0).
 *
 * When `indentSize` is omitted, the minimum common leading whitespace
 * across all non-empty lines is used (original behaviour).
 */
export function dedentBody(body: string, indentSize?: number): string
{
	const lines = body.split('\n');
	let stripAmount: number;

	if (indentSize !== undefined && indentSize > 0)
	{
		stripAmount = indentSize;
	}
	else
	{
		stripAmount = Infinity;
		for (const line of lines)
		{
			if (line.trim().length === 0)
			{
				continue;
			}

			let spaces = 0;
			for (let k = 0; k < line.length; k++)
			{
				if (line[k] === ' ')
				{
					spaces++;
				}
				else if (line[k] === '\t')
				{
					spaces += 4;
				}
				else
				{
					break;
				}
			}

			if (spaces < stripAmount)
			{
				stripAmount = spaces;
			}
		}
	}

	if (stripAmount === 0 || stripAmount === Infinity)
	{
		return body;
	}

	return lines.map((line) => {
		if (line.trim().length === 0)
		{
			return line;
		}

		let removed = 0;
		let i = 0;
		while (i < line.length && removed < stripAmount)
		{
			if (line[i] === ' ')
			{
				removed++;
				i++;
			}
			else if (line[i] === '\t')
			{
				removed += 4;
				i++;
			}
			else
			{
				break;
			}
		}

		return line.slice(i);
	}).join('\n');
}
