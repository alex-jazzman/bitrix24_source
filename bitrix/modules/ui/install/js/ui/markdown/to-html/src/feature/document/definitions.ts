import {
	normalizeReference,
	type MarkdownParser,
	type MarkdownParseResult,
	type MarkdownReferenceDefinition,
} from 'ui.markdown.parser';

import { type DocumentChunk } from './split';

// Only a hint to collect them: a line that may start a definition, after the markers of its containers, with
// a label that ends in a colon or goes on to the next line. A label may hold an escaped bracket.
const definitionEnd = ']:';
const definitionStart = /^[\t ]*(?:(?:>|[-*+]|\d{1,9}[.)])[\t ]*)*\[(?:[^\\[\]\r\n]|\\.)*(?:\]:|$)/m;

// A line break inside a blockquote carries the container markers, which a label does not include.
const containerMarkers = /(\r\n|\r|\n)[\t ]*(?:>[\t ]?)*/g;

// A run the parser reads as one space when it matches labels.
const labelSpace = /[\p{Zs}\t\n\r\f]+/gu;

export type DocumentDefinition = {
	readonly text: string;
	// The start of the chunk the definition stands in: that chunk resolves it by itself.
	readonly chunkStart: number;
};

function mentionedLabel(label: string): string
{
	return normalizeReference(label.replaceAll(containerMarkers, '$1'));
}

/**
 * Non-empty texts in brackets that may hold escaped characters but no unescaped bracket, left to right without
 * overlap. One pass: a bracket that ends a failed label starts the next one, and an escaped bracket inside it
 * would fail at the same place, so it is not tried again.
 */
function bracketLabels(text: string): string[]
{
	const labels: string[] = [];
	let start = text.indexOf('[');
	while (start !== -1)
	{
		let index = start + 1;
		while (index < text.length && text[index] !== '[' && text[index] !== ']')
		{
			index += text[index] === '\\' ? 2 : 1;
		}

		if (index >= text.length)
		{
			break;
		}

		if (text[index] === '[')
		{
			start = index;
			continue;
		}

		if (index > start + 1)
		{
			labels.push(text.slice(start + 1, index));
		}

		start = text.indexOf('[', index + 1);
	}

	return labels;
}

function escapeValue(value: string, special: RegExp): string
{
	return value.replaceAll(special, (character) => {
		if (character === '\n' || character === '\r')
		{
			return character === '\n' ? '&#10;' : '&#13;';
		}

		return `\\${character}`;
	});
}

// The definition is written again from what the parser read: a slice of the source could carry container markers.
// The label keeps its own spelling on one line: the identifier may fold to more characters than a label may hold.
function serializeDefinition(definition: MarkdownReferenceDefinition): string
{
	const label = definition.label.replaceAll(labelSpace, ' ');
	const destination = escapeValue(definition.destination, /[\\<>&\n\r]/g);
	const title = definition.title === null ? '' : ` "${escapeValue(definition.title, /[\\"&\n\r]/g)}"`;

	return `[${label}]: <${destination}>${title}`;
}

export function hasDefinitionLines(source: string): boolean
{
	return source.includes(definitionEnd) && definitionStart.test(source);
}

/**
 * Link reference definitions of the whole document, by label, in document order; the first one of a label wins,
 * also over those already in the map given to add to.
 */
export function collectDefinitions(
	chunks: readonly DocumentChunk[],
	parser: MarkdownParser,
	definitions: Map<string, DocumentDefinition> = new Map(),
): Map<string, DocumentDefinition>
{
	for (const chunk of chunks)
	{
		addDefinitions(chunk, parser.parse(chunk.text), definitions);
	}

	return definitions;
}

/**
 * Adds the definitions of a chunk parsed by the caller; the first one of a label wins.
 */
export function addDefinitions(
	chunk: DocumentChunk,
	parsed: MarkdownParseResult,
	definitions: Map<string, DocumentDefinition>,
): void
{
	if (parsed.status !== 'ok')
	{
		return;
	}

	for (const definition of parsed.root.definitions)
	{
		if (!definitions.has(definition.identifier))
		{
			definitions.set(definition.identifier, {
				text: serializeDefinition(definition),
				chunkStart: chunk.start,
			});
		}
	}
}

/**
 * Definitions of the labels a chunk mentions from other chunks, to put before it, so a reference resolves across
 * chunks.
 */
export function definitionPrefix(chunk: DocumentChunk, definitions: ReadonlyMap<string, DocumentDefinition>): string
{
	if (definitions.size === 0)
	{
		return '';
	}

	const mentioned = new Set<string>();
	for (const label of bracketLabels(chunk.text))
	{
		mentioned.add(mentionedLabel(label));
	}

	const lines: string[] = [];
	for (const [identifier, definition] of definitions)
	{
		if (definition.chunkStart !== chunk.start && mentioned.has(identifier))
		{
			lines.push(definition.text);
		}
	}

	return lines.length > 0 ? `${lines.join('\n')}\n\n` : '';
}
