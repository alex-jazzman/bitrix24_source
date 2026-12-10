import { Type } from 'main.core';
import { yDocToProsemirrorJSON } from '@tiptap/y-tiptap';
import { createYDoc } from '../collaboration/ydoc-factory';

// Reading of the public document content outside a mounted editor. The answer carries exactly one
// content key: `yjsState` for a document under collaborative editing (its MARKDOWN column is a
// projection of the background agent and lags behind), `markdown` for one that is not - so the key
// present is what decides, never a flag. What comes back is the text alone: the surface that shows a
// knowledge base description to a visitor has no editor of its own.
//
// A snapshot alone is not the text: `yjsState` is only as fresh as the last compaction, and what was
// typed after it lives in the journal the answer carries next to it (`collaboration.patches`). Read
// without the journal, a description shows its state before the author pressed "done" and stays that
// way until an unrelated background fold happens to catch up with it.

const BLOCK_SEPARATOR = '\n\n';

function collectText(node: mixed): string
{
	if (!Type.isPlainObject(node))
	{
		return '';
	}

	if (node.type === 'text')
	{
		return String(node.text ?? '');
	}

	const children = Array.isArray(node.content) ? node.content : [];
	const parts = children.map((child) => collectText(child)).filter((part) => part !== '');

	// Only the top of the tree separates its children as blocks; inside a paragraph the marks and the
	// inline nodes are parts of one line.
	return node.type === 'doc' ? parts.join(BLOCK_SEPARATOR) : parts.join('');
}

// Document::getMarkdown() answers `array|string` - a legacy of the combat model the public answer
// inherits, so both shapes are read here and the array is joined back into the text it was split
// from.
function flattenMarkdown(markdown: mixed): mixed
{
	if (!Array.isArray(markdown))
	{
		return markdown;
	}

	return markdown
		.filter((part) => Type.isString(part) || Type.isNumber(part))
		.map((part) => String(part))
		.join('\n')
	;
}

function parseDocumentJson(markdown: mixed): Object | null
{
	if (Type.isPlainObject(markdown) && markdown.type === 'doc')
	{
		return markdown;
	}

	if (Type.isStringFilled(markdown))
	{
		try
		{
			const parsed = JSON.parse(markdown);

			return Type.isPlainObject(parsed) && parsed.type === 'doc' ? parsed : null;
		}
		catch
		{
			return null;
		}
	}

	return null;
}

// "The answer is broken" is not "there is nothing written": a surface that cannot tell them apart
// draws its "no description yet" placeholder over a description that exists and failed to be read -
// a silent failure indistinguishable from an empty page. So the unreadable answer comes back as this
// sentinel and the empty one as null, and the caller decides which of its two screens to show.
export const UNREADABLE_CONTENT: Object = Object.freeze({ unreadable: true });

export function isUnreadableContent(content: mixed): boolean
{
	return content === UNREADABLE_CONTENT;
}

// The snapshot together with the journal, read as a document tree. The journal is what carries
// everything typed after the last compaction, so both readers below go through this one place: a
// second path that forgot the patches would show the visitor a stale text again.
function readCollaborativeJson(yjsState: mixed, collaboration: mixed): Object | null
{
	try
	{
		const patches = Array.isArray(collaboration?.patches) ? collaboration.patches : [];
		const yDoc = createYDoc({ yjsState: String(yjsState), markdown: null, patches, schema: null });

		return yDocToProsemirrorJSON(yDoc, 'prosemirror');
	}
	catch
	{
		// A state we cannot read is the same to the reader as no description at all: there is
		// nothing to say about it and nothing to offer instead.
		return null;
	}
}

// Whether the tree holds anything to draw. An empty paragraph is what an untouched document is made
// of, and a description of one such paragraph is no description - while a single image, date or table
// is one, which is why emptiness is decided on the nodes and not on the text they collect.
function isEmptyDocumentJson(json: mixed): boolean
{
	const content = Type.isPlainObject(json) && Array.isArray(json.content) ? json.content : [];

	return content.every((node) => {
		const children = Type.isPlainObject(node) && Array.isArray(node.content) ? node.content : [];

		return node?.type === 'paragraph' && children.length === 0;
	});
}

export function extractDocumentText(
	{ markdown = null, yjsState = null, collaboration = null }: {
		markdown?: mixed,
		yjsState?: mixed,
		collaboration?: mixed,
	} = {},
): string
{
	if (Type.isStringFilled(yjsState))
	{
		const json = readCollaborativeJson(yjsState, collaboration);

		return json === null ? '' : collectText(json).trim();
	}

	const flatMarkdown = flattenMarkdown(markdown);
	const json = parseDocumentJson(flatMarkdown);
	if (json !== null)
	{
		return collectText(json).trim();
	}

	// Plain markdown of a document that is not under collaborative editing.
	return Type.isString(flatMarkdown) ? flatMarkdown.trim() : '';
}

// The same answer read as content instead of text, for a surface that draws the description with the
// editor in read-only mode rather than printing a string: a description made of an image, a date or a
// table has no text nodes at all, and a reader built on extractDocumentText calls it absent.
//
// The document tree comes back as it is, plain markdown comes back as the string it was, `null` means
// there is nothing written (an empty answer or a document of one empty paragraph), and
// UNREADABLE_CONTENT means the answer came and could not be read - see isUnreadableContent.
export function extractDocumentContent(
	{ markdown = null, yjsState = null, collaboration = null }: {
		markdown?: mixed,
		yjsState?: mixed,
		collaboration?: mixed,
	} = {},
): Object | string | null
{
	if (Type.isStringFilled(yjsState))
	{
		const json = readCollaborativeJson(yjsState, collaboration);
		if (json === null)
		{
			return UNREADABLE_CONTENT;
		}

		return isEmptyDocumentJson(json) ? null : json;
	}

	const flatMarkdown = flattenMarkdown(markdown);
	const json = parseDocumentJson(flatMarkdown);
	if (json !== null)
	{
		return isEmptyDocumentJson(json) ? null : json;
	}

	// Plain markdown is handed over as it came: the surface that draws it knows how to read markdown,
	// and trimming here would change the text it is given.
	return Type.isString(flatMarkdown) && flatMarkdown.trim() !== '' ? flatMarkdown : null;
}
