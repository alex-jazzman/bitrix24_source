import { Type } from 'main.core';
import {
	$getSelection,
	$isRangeSelection,
	$isElementNode,
	$isDecoratorNode,
	$isTextNode,
	$isParagraphNode,
	$createParagraphNode,
	type LexicalNode,
	type RangeSelection,
} from 'ui.lexical.core';
import { $insertGeneratedNodes } from 'ui.lexical.clipboard';
import type { MarkdownPasteConversionProvider } from 'ui.markdown.to-bbcode';

import { $importFromBBCode } from '../../bbcode';
import { type TextEditor } from '../../text-editor';
import { markdownPasteLimits } from '../markdown/limits';
import { $getMarkdownPasteContext } from '../markdown/paste-context';
import { isWholeUrl } from '../markdown/whole-url';

type PreparedCopilotMarkdown = { source: string; kind: 'inline' | 'block'; nodes: LexicalNode[] };

export function $prepareCopilotMarkdown(
	source: string,
	editor: TextEditor,
	selection: RangeSelection,
	converter: MarkdownPasteConversionProvider | null,
): PreparedCopilotMarkdown | null
{
	try
	{
		if (!Type.isFunction(converter?.convert) || !editor.isEditable() || editor.isComposing()
			|| editor.getNewLineMode() === 'line-break' || !$isRangeSelection(selection) || selection.hasFormat('code'))
		{
			return null;
		}

		const candidate = source.replaceAll(/\r\n?/g, '\n');
		if (!candidate || candidate.length > markdownPasteLimits.maxSourceLength || isWholeUrl(candidate))
		{
			return null;
		}

		const snapshot = selection.clone();
		const context = $getMarkdownPasteContext(selection, editor.getSchemeValidation());
		if (!context)
		{
			return null;
		}

		const result = converter!.convert({
			source: candidate,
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

		const nodes = $importFromBBCode(result.bbcode, editor, result.kind === 'block');
		$preserveTrailingParagraph(nodes, selection, candidate);
		if (!$acceptNodes(nodes, editor, context.targetTag))
		{
			return null;
		}

		return { source: candidate, kind: result.kind, nodes };
	}
	catch
	{
		return null;
	}
}

export function $insertCopilotMarkdown(
	editor: TextEditor,
	selection: RangeSelection,
	prepared: PreparedCopilotMarkdown,
): void
{
	$insertGeneratedNodes(
		editor.getLexicalEditor(),
		prepared.nodes,
		$separateHead(prepared.nodes, selection, prepared.source),
	);
}

function $separateHead(nodes: LexicalNode[], selection: RangeSelection, source: string): RangeSelection
{
	const start = selection.isBackward() ? selection.focus : selection.anchor;
	const node = start.getNode();
	const hasHead = $isTextNode(node)
		? start.offset > 0 || Boolean(node.getPreviousSibling())
		: $isElementNode(node) && start.offset > 0;
	if (!hasHead)
	{
		return selection;
	}

	const [first] = nodes;
	const isLeafBlock = $isElementNode(first) && !first.isInline() && !$isParagraphNode(first)
		&& first.getChildren().every((child: LexicalNode) => !$isElementNode(child) || child.isInline());
	if (isLeafBlock || /^(?:[\t ]*\n){2}/.test(source))
	{
		selection.removeText();
		selection.insertParagraph();
	}
	else if (/^[\t ]*\n/.test(source))
	{
		selection.removeText();
		selection.insertLineBreak();
	}

	return $getSelection() as RangeSelection;
}

function $preserveTrailingParagraph(nodes: LexicalNode[], selection: RangeSelection, source: string): void
{
	const last = nodes[nodes.length - 1];
	const isBlock = ($isElementNode(last) || $isDecoratorNode(last)) && !last.isInline();
	const endsWithBlankLine = /(?:\n[\t ]*){2}$/.test(source);
	if ((!isBlock || $isParagraphNode(last)) && !endsWithBlankLine)
	{
		return;
	}

	const end = selection.isBackward() ? selection.anchor : selection.focus;
	const node = end.getNode();
	const hasTail = $isTextNode(node)
		? end.offset < node.getTextContentSize() || Boolean(node.getNextSibling())
		: $isElementNode(node) && end.offset < node.getChildrenSize();
	if (!hasTail)
	{
		return;
	}

	if (!isBlock)
	{
		nodes.splice(0, nodes.length, $createParagraphNode().append(...nodes));
	}

	nodes.push($createParagraphNode());
}

function $acceptNodes(nodes: LexicalNode[], editor: TextEditor, targetTag: string): boolean
{
	const scheme = editor.getSchemeValidation();
	if (nodes.some((node) => $isElementNode(node) && !node.isInline() && !scheme.isNodeAllowed(targetTag, node)))
	{
		return false;
	}

	const pending = [...nodes];
	let count = 0;
	while (pending.length > 0)
	{
		const node = pending.pop()!;
		if (++count > markdownPasteLimits.maxLexicalNodes)
		{
			return false;
		}

		if ($isElementNode(node))
		{
			const children = node.getChildren();
			if (count + pending.length + children.length > markdownPasteLimits.maxLexicalNodes)
			{
				return false;
			}

			for (const child of children)
			{
				pending.push(child);
			}
		}
	}

	return nodes.length > 0;
}
