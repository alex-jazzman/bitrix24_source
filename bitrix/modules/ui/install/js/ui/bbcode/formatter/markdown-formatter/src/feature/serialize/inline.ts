import { Type } from 'main.core';
import { encodeTagValue, IMAGE_SIZE_REGEX, isAllowedUrl } from 'ui.bbcode.parser';

import { mentionNames, styleFlags, supportedNames } from '../../const/tag';
import {
	type Brackets,
	codeSpan,
	escapeText,
	escapeDestination,
	escapeHtmlAttribute,
	endsWithMark,
	normalizeLines,
} from '../../lib/escape/escape';
import { type DocumentNode, type TextRun } from '../../model/document/document';
import { type MarkdownHtmlMode } from '../../model/result/result';
import { fallback } from '../fallback/fallback';
import { FormatState } from '../format/state';
import { bareAddressEnd, escapeLinkableText, followLimit, type OpenAddress } from './address';
import { emphasisMarkers } from './emphasis';
import { Writer } from './writer';

type Visit = { node: DocumentNode; style: number; link: boolean };
/** Where the text goes: trimStart drops the blanks it starts with, tableCell puts it in a cell of a pipe table. */
export type InlinePlacement = { trimStart?: boolean; tableCell?: boolean };
type Pending = Visit | TextRun;
type ImageSize = ReadonlyArray<readonly [string, string]>;

export function isLiteral(node: DocumentNode): boolean
{
	return !supportedNames.has(node.name);
}

export function plainText(node: DocumentNode): string
{
	return node.content.text.slice(node.start, node.end);
}

function escaped(value: string, state: FormatState, destination = false, escapePunctuation = true): string
{
	const writer = new Writer(state);
	writer.appendAll(destination ? escapeDestination(value) : escapeText(value, '', escapePunctuation));

	return writer.toString();
}

// Markdown has no size for a picture, so in HTML mode a sized one is written as the img element of GFM.
function imageSize(node: DocumentNode, mode: MarkdownHtmlMode): ImageSize
{
	if (node.name !== 'img' || mode !== 'html')
	{
		return [];
	}

	return ['width', 'height'].flatMap((key) => {
		const value = node.attributes.find(([name]) => name === key)?.[1] ?? '';

		return IMAGE_SIZE_REGEX.test(value) ? [[key, value] as const] : [];
	});
}

function imageElement(destination: string, size: ImageSize, state: FormatState): string
{
	const writer = new Writer(state);
	writer.append('<img src="');
	writer.appendAll(escapeHtmlAttribute(destination));
	writer.append('"');
	for (const [key, value] of size)
	{
		writer.append(` ${key}="${value}"`);
	}
	writer.append('>');

	return writer.toString();
}

function mediaLink(node: DocumentNode, label: string, destination: string, state: FormatState, size: ImageSize): string
{
	const image = node.name === 'img';
	if (size.length > 0)
	{
		return imageElement(destination, size, state);
	}
	const text = image ? '' : escaped(label, state, false, node.name !== 'video');

	return `${image ? '!' : ''}[${text}](${escaped(destination, state, true)})`;
}

function appendText(runs: TextRun[], node: DocumentNode, style: number, link: boolean): void
{
	const text = node.name === '#text' ? normalizeLines(node.text) : (node.name === '#tab' ? '\t' : '\n');
	const previous = runs.at(-1);
	if (previous && previous.style === style && !previous.raw && Boolean(previous.link) === link)
	{
		previous.text += text;
	}
	else
	{
		runs.push({ text, style, node, link });
	}
}

// The scheme turns line breaks in icode into spaces, and a line ending in a tree built by hand would end the span.
function codeText(node: DocumentNode): string
{
	return normalizeLines(plainText(node)).replaceAll('\n', ' ');
}

/**
 * Two fences side by side read as one backtick run, so icode next to icode with no markup between them is
 * one span. Without HTML an underline has no markup. The span is spelled once all its code is collected.
 */
function appendCode(runs: TextRun[], node: DocumentNode, style: number, link: boolean, mode: MarkdownHtmlMode): void
{
	const value = codeText(node);
	if (value === '')
	{
		return;
	}

	const previous = runs.at(-1);
	const marked = mode === 'html' ? ~0 : ~styleFlags.u;
	if (
		!Type.isUndefined(previous?.code)
		&& (previous.style & marked) === (style & marked)
		&& Boolean(previous.link) === link
	)
	{
		previous.code += value;
	}
	else
	{
		runs.push({ text: '', style, node, raw: true, link, code: value });
	}
}

/**
 * The code span of the code, or null where there can be none. A cell ends at a pipe that is not escaped, and
 * the escape works inside a code span as well. The paste reads "\\" before a pipe as an escaped backslash that
 * ends the cell, and a doubled backslash stays in the span, so no code span keeps "\|" in a cell.
 */
function spanOf(code: string, tableCell: boolean): string | null
{
	if (!tableCell)
	{
		return codeSpan(code);
	}

	return code.includes('\\|') ? null : codeSpan(code).replaceAll('|', '\\|');
}

/**
 * Code spans with no markup left between them read as one backtick run, and the fence of the first would close
 * on the next one; that is where the emphasis around one of them was dropped. Such spans are written as one.
 */
function joinTouchingCode(
	pieces: readonly TextRun[],
	rendered: string[],
	boundaries: readonly string[],
	state: FormatState,
	tableCell: boolean,
): void
{
	let first = -1;
	let code = '';
	const join = (last: number): void => {
		if (first === -1 || last === first)
		{
			return;
		}

		const span = spanOf(code, tableCell);
		if (span === null)
		{
			state.add('formatting-dropped', pieces[first].node);
		}
		rendered.splice(first, 1, span ?? escaped(code, state));
		rendered.fill('', first + 1, last + 1);
	};

	for (const [index, piece] of pieces.entries())
	{
		const isCode = piece.raw === true && !Type.isUndefined(piece.code);
		if (isCode && first !== -1 && boundaries[index] === '')
		{
			code += piece.code;
			continue;
		}

		join(index - 1);
		first = isCode ? index : -1;
		code = piece.code ?? '';
	}
	join(pieces.length - 1);
}

// Code that can be no span is written as text.
function spellCode(runs: TextRun[], state: FormatState, tableCell: boolean): void
{
	for (const run of runs)
	{
		if (Type.isUndefined(run.code))
		{
			continue;
		}

		const span = spanOf(run.code, tableCell);
		if (span === null)
		{
			state.add('formatting-dropped', run.node);
			run.text = run.code;
			run.raw = false;
			run.code = undefined;
		}
		else
		{
			run.text = span;
		}
	}
}

function collectRuns(nodes: DocumentNode[], state: FormatState, initialStyle: number, mode: MarkdownHtmlMode): TextRun[]
{
	const runs: TextRun[] = [];
	let literalLength = 0;
	const pending: Pending[] = nodes.map((node) => ({ node, style: initialStyle, link: false })).reverse();
	while (pending.length > 0)
	{
		const item = pending.pop()!;
		if ('text' in item)
		{
			runs.push(item);
			continue;
		}
		const { node, link } = item;
		const style = item.style | node.style;
		if (isLiteral(node) || (mentionNames.has(node.name) && node.value !== '' && plainText(node) === ''))
		{
			state.add('literal-fallback', node);
			const text = fallback(node, state);
			literalLength += text.length;
			if (literalLength > state.limits.maxOutputLength)
			{
				state.fail('output-length', node);
			}
			runs.push({ text, style, node });
			continue;
		}

		const size = imageSize(node, mode);
		if (node.attributes.length > size.length || (node.value !== '' && node.name !== 'url') || mentionNames.has(node.name))
		{
			state.add('metadata-dropped', node);
		}

		if (node.name === '#text' || node.name === '#tab' || node.name === '#linebreak')
		{
			appendText(runs, node, style, link);
			continue;
		}

		if (node.name === 'icode')
		{
			appendCode(runs, node, style, link, mode);
			continue;
		}

		if (node.name === 'img' || node.name === 'url' || node.name === 'video')
		{
			const label = plainText(node);
			const address = node.name === 'url' ? (node.value || label) : label;
			if (node.name === 'video')
			{
				state.add('structure-simplified', node);
			}
			// The paste side reads the destination into a tag value and checks it the way it checks one.
			const destination = encodeTagValue(address);
			const allowed = isAllowedUrl(destination, node.name === 'img');
			if (!allowed)
			{
				state.add('unsafe-url', node);
			}

			// A blank line ends the link text in CommonMark, so such a label cannot stay inside link markup.
			const split = node.name === 'url' && /\n\n/.test(normalizeLines(label));
			if ((link || split) && node.name === 'url')
			{
				state.add('structure-simplified', node);
			}

			if (node.name === 'img' || node.name === 'video')
			{
				// A video renders as a link, so inside a link it must stay plain text: Markdown has no nested links.
				const linked = allowed && !(link && node.name === 'video');
				const text = linked ? mediaLink(node, label, destination, state, size) : address;
				runs.push({ text, style, node, raw: linked, link });
				continue;
			}

			if (allowed && !link && !split)
			{
				runs.push({ text: '[', style, node, raw: true });
				pending.push({ text: `](${escaped(destination, state, true)})`, style, node, raw: true });
			}
			else if (address !== label)
			{
				pending.push({ text: ` ${address}`, style, node, link });
			}

			// A label is link text only inside link markup; the label of a dropped link is text like any other.
			const labelLink = link || (allowed && !split);
			for (let index = node.children.length - 1; index >= 0; index--)
			{
				pending.push({ node: node.children[index], style, link: labelLink });
			}
			continue;
		}

		if (node.name === 'u' && mode !== 'html')
		{
			state.add('formatting-dropped', node);
		}

		for (let index = node.children.length - 1; index >= 0; index--)
		{
			pending.push({ node: node.children[index], style: style | (styleFlags[node.name] ?? 0), link });
		}
	}

	return runs;
}

// Whitespace as ui.markdown.parser reads it; line breaks are split off before.
const edgeSpace = /^[\p{Zs}\t\f]$/u;

function spaceLength(text: string, from: number, step: 1 | -1): number
{
	let index = step === 1 ? from : text.length - 1;
	const stop = step === 1 ? text.length : from - 1;
	while (index !== stop && edgeSpace.test(text[index]))
	{
		index += step;
	}

	return step === 1 ? index - from : text.length - 1 - index;
}

function isSpace(piece: TextRun): boolean
{
	return !piece.raw && piece.text !== '' && spaceLength(piece.text, 0, 1) === piece.text.length;
}

function splitRuns(runs: TextRun[], state: FormatState): TextRun[]
{
	const pieces: TextRun[] = [];
	for (const run of runs)
	{
		if (run.raw)
		{
			pieces.push(run);
			continue;
		}

		for (const text of run.text.split(/(\n+)/))
		{
			if (text === '')
			{
				continue;
			}

			if (text.startsWith('\n'))
			{
				const previous = pieces.at(-1);
				if (previous?.text.startsWith('\n') && !previous.raw)
				{
					previous.text += text;
				}
				else
				{
					pieces.push({ ...run, text, style: 0 });
				}
				continue;
			}
			const leading = text.slice(0, spaceLength(text, 0, 1));
			const trailing = text.slice(text.length - spaceLength(text, leading.length, -1));
			if (leading !== '')
			{
				pieces.push({ ...run, text: leading });
			}
			const core = text.slice(leading.length, text.length - trailing.length);
			if (core !== '')
			{
				pieces.push({ ...run, text: core });
			}

			if (trailing !== '')
			{
				pieces.push({ ...run, text: trailing });
			}
		}
	}

	for (let index = 0; index < pieces.length; index++)
	{
		const piece = pieces[index];
		if (piece.raw)
		{
			continue;
		}

		if (piece.text.startsWith('\n'))
		{
			const edge = index === 0 || index === pieces.length - 1;
			if (edge || piece.text.length > 1)
			{
				state.add('structure-simplified', piece.node);
				piece.text = edge ? '' : '\n\n';
			}
			else
			{
				// A span may run on over a hard break, so the break keeps the styles on both sides of it.
				piece.text = '\\\n';
				piece.raw = true;
				piece.style = pieces[index - 1].style & pieces[index + 1].style;
			}
		}
	}

	return pieces;
}

function isBlank(piece: TextRun): boolean
{
	return !piece.raw && (piece.text === '' || isSpace(piece));
}

// Whitespace at the end of a line is not shown and CommonMark strips it, so it is left out like the leading one.
function trimEdges(pieces: TextRun[], placement: InlinePlacement | null): TextRun[]
{
	const kept: TextRun[] = [];
	let lineEnd = true;
	for (let index = pieces.length - 1; index >= 0; index--)
	{
		const piece = pieces[index];
		if (!lineEnd || !isBlank(piece))
		{
			kept.push(piece);
			lineEnd = piece.text.endsWith('\n');
		}
	}
	kept.reverse();

	let start = 0;
	if (placement?.trimStart)
	{
		while (start < kept.length && isBlank(kept[start]))
		{
			start++;
		}
	}

	return kept.slice(start);
}

// A link reference definition or a task marker that the text would start at the beginning of a line.
const lineOpening = /\[(?:[\t Xx]]|[^[\]]{0,999}]:)/y;

/**
 * The paste reads the text with the markup around it, raw markup standing in as a character that closes no
 * bracket: an opening bracket starts a link only before a '](' and a definition or a task only at a line start.
 */
function bracketsOf(pieces: readonly TextRun[]): Brackets[]
{
	const text = pieces.map((piece) => (piece.raw ? '\0' : piece.text)).join('');
	const lastClose = text.lastIndexOf('](');
	let start = 0;
	let lineStart = true;

	return pieces.map((piece) => {
		lineOpening.lastIndex = start;
		const opening = start < lastClose || (lineStart && lineOpening.test(text));
		start += piece.raw ? 1 : piece.text.length;
		lineStart = piece.text === '' ? lineStart : piece.text.endsWith('\n');

		return piece.link ? 'label' : (opening ? 'opening' : 'none');
	});
}

// The output after a piece up to where the paste stops reading a bare address, or null past followLimit.
function following(rendered: readonly string[], boundaries: readonly string[], index: number): string | null
{
	let result = '';
	for (let next = index + 1; next <= rendered.length; next++)
	{
		result += boundaries[next] + (rendered[next] ?? '').slice(0, followLimit + 1);
		const end = result.search(/[\s<]/u);
		if (end !== -1 || result.length > followLimit)
		{
			return end !== -1 && end <= followLimit ? result.slice(0, end) : null;
		}
	}

	return result;
}

// A mark left at the end of text would read with the link opening right after it as an image.
function opensImage(rendered: readonly string[], boundaries: readonly string[], index: number): boolean
{
	if (!endsWithMark(rendered[index]))
	{
		return false;
	}

	let next = index + 1;
	while (next < rendered.length && rendered[next] === '' && boundaries[next] === '')
	{
		next++;
	}

	return boundaries[next] === '' && (rendered[next] ?? '').startsWith('[');
}

export function inline(
	nodes: DocumentNode[],
	state: FormatState,
	initialStyle = 0,
	escapePunctuation = true,
	htmlMode: MarkdownHtmlMode = 'markdown',
	placement: InlinePlacement | null = null,
): string
{
	const tableCell = placement?.tableCell === true;
	const runs = collectRuns(nodes, state, initialStyle, htmlMode);
	spellCode(runs, state, tableCell);
	const pieces = trimEdges(splitRuns(runs, state), placement);
	const brackets = bracketsOf(pieces);
	const rendered: string[] = [];
	const contexts: string[] = [];
	const openAddresses: (OpenAddress | null)[] = [];
	let lineStart = true;
	let previousText = '';
	for (const [index, piece] of pieces.entries())
	{
		contexts.push(previousText);
		openAddresses.push(null);
		if (piece.raw)
		{
			rendered.push(piece.text);
		}
		else if (isSpace(piece) && lineStart)
		{
			// Indentation made of references counts as text, so it never opens a code block.
			rendered.push(piece.text.replaceAll(' ', '&#32;').replaceAll('\t', '&#9;'));
		}
		else if (piece.link)
		{
			rendered.push([...escapeText(piece.text, previousText, escapePunctuation, brackets[index])].join(''));
		}
		else
		{
			const { text, openAddress } = escapeLinkableText(piece.text, previousText, escapePunctuation, brackets[index]);
			rendered.push(text);
			openAddresses[index] = openAddress;
		}

		if (piece.text !== '')
		{
			lineStart = piece.text.endsWith('\n');
			previousText = piece.text.length >= 3 ? piece.text.slice(-3) : (previousText + piece.text).slice(-3);
		}
	}

	const styles = pieces.map((piece) => piece.style);
	const spaces = pieces.map((piece) => isSpace(piece));
	const dropped: number[] = [];
	let boundaries: string[] = [];
	let reopened = true;
	while (reopened)
	{
		dropped.length = 0;
		boundaries = emphasisMarkers(styles, spaces, rendered, htmlMode, (index) => dropped.push(index));
		reopened = false;
		for (const [index, address] of openAddresses.entries())
		{
			const follow = Type.isNull(address) ? '' : following(rendered, boundaries, index);
			if (!Type.isNull(address) && (Type.isNull(follow) || bareAddressEnd(address.text + follow) !== address.length))
			{
				// Whatever follows would join the address, so it gets an explicit end.
				rendered[index] = escapeLinkableText(
					pieces[index].text,
					contexts[index],
					escapePunctuation,
					brackets[index],
					true,
				).text;
				openAddresses[index] = null;
				reopened = true;
			}
		}
	}

	for (const index of dropped)
	{
		state.add('formatting-dropped', pieces[index].node);
	}
	joinTouchingCode(pieces, rendered, boundaries, state, tableCell);
	const writer = new Writer(state);
	for (const [index, text] of rendered.entries())
	{
		writer.append(boundaries[index]);
		writer.append(opensImage(rendered, boundaries, index) ? `${text.slice(0, -1)}\\!` : text);
	}
	writer.append(boundaries[pieces.length]);

	return writer.toString();
}
