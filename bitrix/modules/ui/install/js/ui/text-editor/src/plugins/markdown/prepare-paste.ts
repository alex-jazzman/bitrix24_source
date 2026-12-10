import { Type } from 'main.core';
import { $getSelection, $isRangeSelection } from 'ui.lexical.core';

import { type TextEditor } from '../../text-editor';
import { markdownPasteLimits } from './limits';
import { $getMarkdownPasteContext } from './paste-context';
import { type MarkdownOptions } from './types';
import { isWholeUrl } from './whole-url';

export type PreparedMarkdownPaste = { source: string; bbcode: string; kind: 'inline' | 'block' };

function targetsNestedField(event: ClipboardEvent, editor: TextEditor): boolean
{
	if (!Type.isElementNode(event.target))
	{
		return false;
	}

	const field = event.target.closest('input, textarea, [contenteditable]');

	return field !== null && field !== editor.getRootElement();
}

export function $prepareMarkdownPaste(
	event: ClipboardEvent,
	editor: TextEditor,
	options: Required<MarkdownOptions>,
): PreparedMarkdownPaste | null
{
	const data = event.clipboardData;
	const mode = editor.getNewLineMode();
	if (event.defaultPrevented || !data || mode === 'line-break'
		|| !editor.isEditable() || editor.isComposing() || targetsNestedField(event, editor))
	{
		return null;
	}

	if (data.files.length > 0 || data.types.includes('text/html')
		|| data.types.includes('application/x-lexical-editor')
		|| [...data.items].some((item) => item.kind === 'file'))
	{
		return null;
	}

	// one string for everyone: the converter answers about the very text the document will hold, so
	// no side of the paste depends on how the other treats a carriage return
	const source = data.getData('text/plain').replaceAll(/\r\n?/g, '\n');
	if (!source || source.length > options.maxSourceLength || isWholeUrl(source))
	{
		return null;
	}

	const selection = $getSelection();
	// inline code, like a code block, takes the text as it is
	if (!$isRangeSelection(selection) || selection.hasFormat('code'))
	{
		return null;
	}

	const snapshot = selection.clone();
	const context = $getMarkdownPasteContext(selection, editor.getSchemeValidation());
	if (!context)
	{
		return null;
	}

	const result = options.converter.convert({
		source,
		supportedTags: [...editor.getBBCodeImportMap().keys()].filter((tag) => !tag.startsWith('#')),
		targetTag: context.targetTag,
		allowBlocks: context.allowBlocks,
	});
	const current = $getSelection();
	if (!result || result.status !== 'converted' || result.hasFormatting !== true
		|| !Type.isStringFilled(result.bbcode) || result.bbcode.length > markdownPasteLimits.maxBBCodeLength
		|| !['inline', 'block'].includes(result.kind) || (!context.allowBlocks && result.kind !== 'inline')
		|| !$isRangeSelection(current) || !snapshot.is(current))
	{
		return null;
	}

	return { source, bbcode: result.bbcode, kind: result.kind };
}
