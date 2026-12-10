import { type Node as ProseMirrorNode } from '@tiptap/pm/model';

const BLANK_TEXT = /^\s*$/;

function isBlankInline(node: ProseMirrorNode): boolean
{
	if (node.isText)
	{
		return BLANK_TEXT.test(node.text ?? '');
	}

	return node.type.name === 'hardBreak';
}

export function isBlankParagraph(node: ProseMirrorNode): boolean
{
	if (node.type.name !== 'paragraph')
	{
		return false;
	}

	for (let index = 0; index < node.childCount; index++)
	{
		if (!isBlankInline(node.child(index)))
		{
			return false;
		}
	}

	return true;
}

// The title is not part of the document body, so it never makes the text non-empty.
// Any block other than a paragraph counts as content even when it holds no text.
export function isDocumentTextEmpty(doc: ProseMirrorNode): boolean
{
	for (let index = 0; index < doc.childCount; index++)
	{
		if (!isBlankParagraph(doc.child(index)))
		{
			return false;
		}
	}

	return true;
}

// A hard break or a newline in text wraps the line even inside a single paragraph.
export function isDocumentTextOneLine(doc: ProseMirrorNode): boolean
{
	if (doc.childCount > 1)
	{
		return false;
	}

	let isOneLine = true;
	doc.descendants((node) => {
		if (node.type.name === 'hardBreak' || (node.isText && (node.text ?? '').includes('\n')))
		{
			isOneLine = false;
		}

		return isOneLine;
	});

	return isOneLine;
}
