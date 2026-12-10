// @flow

import {
	buildLineIndex,
	createRunIndexCache,
	findLineStart,
	type LineIndex,
	type RunIndexCache,
	scanLines,
} from '../marked-run-index';

type AssetType = 'image' | 'file' | 'video';

type ParseResult = {
	assetType: AssetType,
	// Exactly one of the two is set: fileId for a file owned by the knowledge base, diskObjectId for
	// an attachment living on Disk. Which one it is decides how the node resolves and serializes.
	fileId: number | null,
	diskObjectId: number | null,
	width: number | null,
	// Absent (undefined) on a file that does not write it, as the reader gives no attribute it was not given.
	align?: string | null,
	// Display mode and frame height of an own file: 'full' is the expanded frame, null the plaque.
	// Always null for image/video and Disk tokens.
	view: 'full' | null,
	height: number | null,
	raw: string,
};

type AssetMatch = {
	match: ParseResult,
	start: number,
	end: number,
};

// Strict syntax for REST-uploaded attachments: [[<type> fileId=<digits> <opt-attrs>]]
// Lowercase type, integer fileId, then zero or more ` key=value` pairs (only whitelisted keys).
// Block form: the token owns its line (trailing newline / EOF). All asset nodes are block.
// Up to 3 leading spaces are tolerated (CommonMark block indentation); 4+ would be an indented
// code block. Imports may emit a token under stray/structural whitespace.
const NOTE_ASSET_GRAMMAR: string = String.raw`\[\[(image|file|video) fileId=(\d+)((?:[ \t]+[a-z]+=[^\s\]]+)*)\]\]`;
const NOTE_ASSET_RE: RegExp = new RegExp(`^ {0,3}${NOTE_ASSET_GRAMMAR}[ \\t]*(?:\\n|$)`);

// Attachment picked from Disk: [[disk <type> objectId=<digits> <opt-attrs>]]. Same shape as above,
// deliberately — the block looks and behaves the same, only the source of the file differs.
// The id addresses the Disk OBJECT, not a version of it: the document must follow the file as it
// is edited on Disk, and name/size/mime are never written here — they come from the server, so a
// rename on Disk cannot leave a stale name in the text.
const NOTE_DISK_ASSET_RE: RegExp = /^ {0,3}\[\[disk (image|file|video) objectId=(\d+)((?:[ \t]+[a-z]+=[^\s\]]+)*)\]\][ \t]*(?:\n|$)/;

// Optional attributes allowed after fileId. Unknown keys make the whole token non-canonical (rejected).
const KNOWN_ASSET_ATTRS: Set<string> = new Set(['width', 'align', 'view', 'height']);

// Float-based image alignment. `center` is the default (no float) and is stored as null,
// so it never round-trips into markdown — only left/right are serialized.
const ALIGN_VALUES: Set<string> = new Set(['left', 'right', 'center']);

// Frame height of an expanded file, px: up to five digits, clamped into the range the frame allows.
const HEIGHT_RE: RegExp = /^[1-9]\d{0,4}$/;
const HEIGHT_MIN = 160;
const HEIGHT_MAX = 2000;

type PresentationAttrs = {
	width: number | null,
	align?: string | null,
	view: 'full' | null,
	height: number | null,
};

export function isEscapedAt(src: string, index: number): boolean
{
	let backslashCount = 0;
	for (let cursor = index - 1; cursor >= 0 && src[cursor] === '\\'; cursor--)
	{
		backslashCount++;
	}

	return backslashCount % 2 === 1;
}

export const ASSET_TYPE_TO_NODE: { [AssetType]: string } = {
	image: 'imageAttachment',
	file: 'fileAttachment',
	video: 'video',
};

// Marks an attribute value outside its grammar: the whole token is then not canonical (rejected).
const INVALID: Symbol = Symbol('invalid');

// width is a percentage of the container (>0..100), fractional allowed. Clamp over-100 (e.g. legacy
// px values like 280) to 100 instead of rejecting the token, and normalize to two decimals so the
// stored attr stays clean across round-trips.
function parseWidth(raw: string): number | Symbol
{
	const value = Number(raw);
	if (!Number.isFinite(value) || value <= 0)
	{
		return INVALID;
	}

	return Math.min(Math.round(value * 100) / 100, 100);
}

function parseAlign(raw: string): string | null | Symbol
{
	if (!ALIGN_VALUES.has(raw))
	{
		return INVALID;
	}

	return raw === 'center' ? null : raw;
}

function parseView(raw: string): 'full' | Symbol
{
	return raw === 'full' ? 'full' : INVALID;
}

function parseHeight(raw: string): number | Symbol
{
	if (!HEIGHT_RE.test(raw))
	{
		return INVALID;
	}

	return Math.min(Math.max(Number(raw), HEIGHT_MIN), HEIGHT_MAX);
}

const ATTR_PARSERS: { [string]: (raw: string) => mixed } = {
	width: parseWidth,
	align: parseAlign,
	view: parseView,
	height: parseHeight,
};

function parsePresentationAttrs(attrsRaw: string): PresentationAttrs | null
{
	const result = { width: null, align: undefined, view: null, height: null };

	for (const [, key, raw] of (attrsRaw || '').matchAll(/([a-z]+)=([^\s\]]+)/g))
	{
		if (!KNOWN_ASSET_ATTRS.has(key))
		{
			return null; // unknown attribute — not canonical
		}

		const value = ATTR_PARSERS[key](raw);
		if (value === INVALID)
		{
			return null;
		}

		result[key] = value;
	}

	return result;
}

function interpretAssetMatch(match: Object, isDiskAsset: boolean): ParseResult | null
{
	const id = Number(match[2]);
	if (!Number.isInteger(id) || id <= 0)
	{
		return null;
	}

	const presentation = parsePresentationAttrs(match[3] || '');
	if (!presentation)
	{
		return null;
	}

	const assetType = ((match[1]: any): AssetType);
	// Only an own file has a display mode and an alignment (a plaque does not apply it, a frame floats by it);
	// elsewhere view, height and the align of a file are read and dropped.
	const hasViewMode = assetType === 'file' && !isDiskAsset;
	let align = presentation.align ?? null;
	if (assetType === 'file')
	{
		align = hasViewMode ? presentation.align : undefined;
	}

	return {
		assetType,
		fileId: isDiskAsset ? null : id,
		diskObjectId: isDiskAsset ? id : null,
		width: presentation.width,
		align,
		view: hasViewMode ? presentation.view : null,
		height: hasViewMode ? presentation.height : null,
		raw: match[0],
	};
}

export function parseNoteAssetSyntax(src: string, pos: number): ParseResult | null
{
	if (pos < 0 || pos >= src.length)
	{
		return null;
	}

	const slice = pos === 0 ? src : src.slice(pos);

	// Disk first: its token starts with the same `[[` but carries an extra keyword, so trying the
	// older pattern first would only ever fail on it — order is for clarity, not correctness.
	const diskMatch = NOTE_DISK_ASSET_RE.exec(slice);
	if (diskMatch)
	{
		return interpretAssetMatch(diskMatch, true);
	}

	const match = NOTE_ASSET_RE.exec(slice);

	return match ? interpretAssetMatch(match, false) : null;
}

export function findNoteAssetMatches(src: string, includeEscaped = false): AssetMatch[]
{
	const matches: AssetMatch[] = [];
	const searchRe = new RegExp(NOTE_ASSET_GRAMMAR, 'g');
	let match = searchRe.exec(src);

	while (match)
	{
		if (includeEscaped || !isEscapedAt(src, match.index))
		{
			// Грамматика поиска — без Диска, поэтому токены Диска здесь не находятся.
			const interpreted = interpretAssetMatch(match, false);
			if (interpreted)
			{
				matches.push({
					match: interpreted,
					start: match.index,
					end: match.index + match[0].length,
				});
			}
		}

		match = searchRe.exec(src);
	}

	return matches;
}

// Line that starts a `token`: up to 3 spaces from the line start (CommonMark block indentation; 4+
// spaces stay an indented code block), then the token. Only the first one on a line can qualify.
export function startsWithIndentedToken(src: string, lineStart: number, token: string): boolean
{
	let pos = lineStart;
	while (src[pos] === ' ' && pos - lineStart <= 3)
	{
		pos++;
	}

	return pos - lineStart <= 3 && src.startsWith(token, pos);
}

function isNoteAssetLine(src: string, lineStart: number): boolean
{
	return startsWithIndentedToken(src, lineStart, '[[');
}

const noteAssetRuns: RunIndexCache<LineIndex> = createRunIndexCache(
	(text: string) => buildLineIndex(text, isNoteAssetLine),
);

/**
 * Remembers the text and token list the block tokenizer is asked on, so the start() of the same step
 * answers from the index of the run instead of scanning the rest of the text.
 */
export function rememberNoteAssetRun(src: string, tokens: mixed): void
{
	noteAssetRuns.remember(src, tokens);
}

/**
 * Start of the first line holding a `[[` token, or -1. The line start, not the `[[`: the token's raw
 * consumes the indent, leaving no stray whitespace text node.
 */
export function findNoteAssetStart(src: string): number
{
	const run = noteAssetRuns.forStart(src);
	const found = run ? findLineStart(src, run, isNoteAssetLine) : null;
	if (found !== null && found !== undefined)
	{
		return found;
	}

	return scanLines(src, 0, isNoteAssetLine);
}
