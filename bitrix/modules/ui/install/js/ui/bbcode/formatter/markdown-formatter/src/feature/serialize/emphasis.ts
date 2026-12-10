import { Type } from 'main.core';
import { type MarkdownHtmlMode } from '../../model/result/result';

type Marker = { bit: number; closing: boolean; piece: number };
type OpenRun = { length: number; bits: number };
type Token = { marker: Marker | null; text: string };
type Placement = { boundaries: Marker[][]; styles: number[] };

const openers: Readonly<Record<number, string>> = { 1: '**', 2: '*', 4: '~~', 8: '<ins>' };
const closers: Readonly<Record<number, string>> = { 1: '**', 2: '*', 4: '~~', 8: '</ins>' };
const bits = [1, 2, 4, 8] as const;

// The character classes of ui.markdown.parser, which decides whether a delimiter run opens or closes.
const whitespace = /^[\p{Zs}\t\n\r\f]$/u;
const punctuation = /^[\p{P}\p{S}]$/u;

// A dropped span changes the neighbours of other markers only, so a handful of passes settles any text;
// past them the text goes without emphasis rather than with markers that read back as text.
const maxPasses = 8;

function markerText(marker: Marker): string
{
	return (marker.closing ? closers : openers)[marker.bit];
}

function delimiterOf(marker: Marker): string | null
{
	return marker.bit === 8 ? null : markerText(marker)[0];
}

function firstCharacter(text: string): string
{
	return String.fromCodePoint(text.codePointAt(0)!);
}

function lastCharacter(text: string): string
{
	const last = text.codePointAt(text.length - 1)!;
	const pair = last >= 0xDC00 && last <= 0xDFFF && text.length > 1 ? text.codePointAt(text.length - 2)! : last;

	return String.fromCodePoint(pair > 0xFFFF ? pair : last);
}

// A span cannot open or close next to whitespace, so a run of spaces keeps only the styles running
// through it from one side to the other.
function narrowSpaces(pieceStyles: readonly number[], spaces: readonly boolean[]): number[]
{
	const styles = [...pieceStyles];
	let start = 0;
	while (start < styles.length)
	{
		if (!spaces[start])
		{
			start++;
			continue;
		}

		let end = start;
		let style = start > 0 ? styles[start - 1] : 0;
		while (end < styles.length && spaces[end])
		{
			style &= styles[end];
			end++;
		}
		style &= end < styles.length ? styles[end] : 0;
		styles.fill(style, start, end);
		start = end;
	}

	return styles;
}

function spanEnds(styles: readonly number[]): Map<number, number[]>
{
	const ends = new Map<number, number[]>();
	for (const bit of bits)
	{
		const end: number[] = [];
		for (let index = styles.length - 1; index >= 0; index--)
		{
			if (styles[index] & bit)
			{
				end[index] = (styles[index + 1] ?? 0) & bit ? end[index + 1] : index;
			}
		}
		ends.set(bit, end);
	}

	return ends;
}

function maskOf(markers: readonly Marker[]): number
{
	return markers.reduce((mask, { bit }) => mask | bit, 0);
}

/**
 * Places the markers before every piece and after the last one. Markers nest: a span that runs on
 * stays outside, and of the spans opening together the one that ends later goes outside. Closing a
 * span below one that continues closes and reopens the one above, which cannot happen next to
 * whitespace, so such a space leaves the span above for the word after it.
 */
function place(pieceStyles: readonly number[], spaces: readonly boolean[]): Placement
{
	const styles = narrowSpaces(pieceStyles, spaces);
	const ends = spanEnds(styles);
	const boundaries: Marker[][] = [];
	const open: number[] = [];
	for (let index = 0; index <= styles.length; index++)
	{
		const style = styles[index] ?? 0;
		const firstClosed = open.findIndex((bit) => !(style & bit));
		const kept = firstClosed === -1 ? open.length : firstClosed;
		const markers: Marker[] = open.slice(kept).reverse().map((bit) => ({ bit, closing: true, piece: index - 1 }));
		open.length = kept;
		// A whitespace run has one style after narrowSpaces, so only its first boundary can close a span.
		const closed = maskOf(markers);
		if (closed !== 0)
		{
			for (let space = index; spaces[space] && space < styles.length; space++)
			{
				styles[space] &= ~closed;
			}
		}

		const opening = bits
			.filter((bit) => (styles[index] & bit) && !open.includes(bit))
			.sort((left, right) => ends.get(right)![index] - ends.get(left)![index])
		;
		for (const bit of opening)
		{
			markers.push({ bit, closing: false, piece: index });
			open.push(bit);
		}
		boundaries.push(markers);
	}

	return { boundaries, styles };
}

// A run that can both open and close is first tried as a closer, and CommonMark lets it close an open
// run unless their lengths add up to a multiple of three while not both being multiples of three.
function takenForCloser(openRuns: readonly OpenRun[], length: number): boolean
{
	return openRuns.some((openRun) => (openRun.length + length) % 3 !== 0
		|| (openRun.length % 3 === 0 && length % 3 === 0))
	;
}

function tokensOf(boundaries: readonly Marker[][], rendered: readonly string[]): Token[]
{
	const tokens: Token[] = [];
	for (const [index, markers] of boundaries.entries())
	{
		for (const marker of markers)
		{
			tokens.push({ marker, text: markerText(marker) });
		}

		if (rendered[index])
		{
			tokens.push({ marker: null, text: rendered[index] });
		}
	}

	return tokens;
}

// Inside a word one asterisk span may close right where the other opens, as in **a***b*, when the
// closing one is all that is left open of its opening run and nothing else open can take the rest of the run.
function handsOver(run: readonly Marker[], openRuns: readonly OpenRun[]): boolean
{
	if (run.length !== 2 || !run[0].closing || run[1].closing || delimiterOf(run[0]) !== '*')
	{
		return false;
	}
	const { bit } = run[0];
	const own = openRuns.find((openRun) => openRun.bits & bit);

	return own?.bits === bit
		&& !takenForCloser(openRuns.filter((openRun) => openRun !== own), lengthOf(run))
	;
}

function lengthOf(markers: readonly Marker[]): number
{
	return markers.reduce((sum, marker) => sum + markerText(marker).length, 0);
}

function rejected(
	run: readonly Marker[],
	before: string,
	after: string,
	openRuns: readonly OpenRun[],
): readonly Marker[]
{
	const left = !whitespace.test(after)
		&& (!punctuation.test(after) || whitespace.test(before) || punctuation.test(before))
	;
	const right = !whitespace.test(before)
		&& (!punctuation.test(before) || whitespace.test(after) || punctuation.test(after))
	;
	const opening = run.filter((marker) => !marker.closing);
	if (opening.length === 0)
	{
		return right ? [] : run;
	}

	if (opening.length < run.length)
	{
		return left && right && handsOver(run, openRuns) ? [] : opening;
	}
	const asterisk = delimiterOf(run[0]) === '*';

	return !left || (asterisk && right && takenForCloser(openRuns, lengthOf(run))) ? run : [];
}

function advance(openRuns: readonly OpenRun[], run: readonly Marker[]): OpenRun[]
{
	const closed = maskOf(run.filter((marker) => marker.closing));
	const opened = run.filter((marker) => !marker.closing);
	const next = openRuns.map((openRun) => ({ ...openRun, bits: openRun.bits & ~closed }))
		.filter((openRun) => openRun.bits !== 0)
	;
	if (opened.length > 0)
	{
		next.push({ length: lengthOf(run), bits: maskOf(opened) });
	}

	return next;
}

function runEnd(tokens: readonly Token[], start: number): number
{
	const delimiter = delimiterOf(tokens[start].marker!);
	let end = start + 1;
	while (end < tokens.length && tokens[end].marker && delimiterOf(tokens[end].marker!) === delimiter)
	{
		end++;
	}

	return end;
}

/**
 * Finds the markers the parser would read as text: a delimiter run opens only when left-flanking and
 * closes only when right-flanking, judged by the characters actually written around it. A run that
 * both closes one span and opens another is mostly ambiguous, so its openers go, and so does an opening
 * asterisk run inside a word that the parser would take for the closer of a run still open.
 */
function unreadable(boundaries: readonly Marker[][], rendered: readonly string[]): Marker[]
{
	const tokens = tokensOf(boundaries, rendered);
	const result: Marker[] = [];
	let openRuns: OpenRun[] = [];
	let start = 0;
	while (start < tokens.length)
	{
		const { marker } = tokens[start];
		if (!marker || Type.isNull(delimiterOf(marker)))
		{
			start++;
			continue;
		}

		const end = runEnd(tokens, start);
		const run = tokens.slice(start, end).map((token) => token.marker!);
		const before = start > 0 ? lastCharacter(tokens[start - 1].text) : '\n';
		const after = end < tokens.length ? firstCharacter(tokens[end].text) : '\n';
		result.push(...rejected(run, before, after, openRuns));
		if (delimiterOf(marker) === '*')
		{
			openRuns = advance(openRuns, run);
		}
		start = end;
	}

	return result;
}

// The pieces of the span the marker belongs to.
function spanOf({ bit, piece }: Marker, styles: readonly number[]): [start: number, end: number]
{
	let start = piece;
	while (start > 0 && styles[start - 1] & bit)
	{
		start--;
	}
	let end = piece;
	while (end < styles.length && styles[end] & bit)
	{
		end++;
	}

	return [start, end];
}

function written(boundaries: readonly Marker[][]): string[]
{
	return boundaries.map((markers) => markers.map((marker) => markerText(marker)).join(''));
}

/**
 * Returns the markers written before every piece and after the last one, dropping every span whose
 * markers would not read back as emphasis; `dropped` hears of each such span by its first piece.
 */
export function emphasisMarkers(
	pieceStyles: readonly number[],
	spaces: readonly boolean[],
	rendered: readonly string[],
	htmlMode: MarkdownHtmlMode,
	dropped: (piece: number) => void,
): string[]
{
	const mask = htmlMode === 'html' ? 15 : 7;
	const styles = pieceStyles.map((style) => style & mask);
	for (let pass = 0; pass <= maxPasses; pass++)
	{
		const placement = place(styles, spaces);
		const invalid = unreadable(placement.boundaries, rendered);
		if (invalid.length === 0)
		{
			return written(placement.boundaries);
		}

		for (const marker of invalid)
		{
			if (placement.styles[marker.piece] & marker.bit)
			{
				const [start, end] = spanOf(marker, placement.styles);
				dropped(start);
				for (let index = start; index < end; index++)
				{
					placement.styles[index] &= ~marker.bit;
					styles[index] &= ~marker.bit;
				}
			}
		}
	}

	const plain = styles.map((style, index) => {
		if (style & 7)
		{
			dropped(index);
		}

		return style & 8;
	});

	return written(place(plain, spaces).boundaries);
}
