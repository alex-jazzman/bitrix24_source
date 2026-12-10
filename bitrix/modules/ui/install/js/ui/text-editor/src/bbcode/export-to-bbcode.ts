/* eslint-disable @bitrix24/bitrix24-rules/no-native-dom-methods */

import { Type } from 'main.core';
import {
	type BBCodeScheme,
	type BBCodeRootNode,
	type BBCodeFragmentNode,
	type BBCodeTextNode,
	type BBCodeNode,
	type BBCodeContentNode,
	type BBCodeNodeOptions,
} from 'ui.bbcode.model';

import { TextEditor } from 'ui.text-editor';

import {
	$isElementNode,
	$isTextNode,
	$isLineBreakNode,
	$isTabNode,
	type LexicalNode,
	type TextNode,
	ElementNode,
} from 'ui.lexical.core';

import { trimEmptyParagraphs } from './trim-empty-paragraphs';

import {
	type BBCodeExportOutput,
	type BBCodeExportMap,
	type BBCodeExportFn,
	type BBCodeExportNodeFn,
	type BBCodeExportFormatFn,
} from './types';

export function $exportToBBCode(lexicalNode: LexicalNode | ElementNode, editor: TextEditor): BBCodeRootNode
{
	const scheme: BBCodeScheme = editor.getBBCodeScheme();
	const root: BBCodeRootNode = scheme.createRoot();
	const topLevelChildren = trimEmptyParagraphs((lexicalNode as ElementNode).getChildren());

	for (const topLevelNode of topLevelChildren)
	{
		$appendNodesToBBCode(topLevelNode, root, editor);
	}

	return root;
}

function $appendNodesToBBCode(
	currentNode: LexicalNode | ElementNode,
	parentNode: BBCodeRootNode | BBCodeFragmentNode,
	editor: TextEditor,
	parentElement: BBCodeNode = parentNode as unknown as BBCodeNode,
): void
{
	const { node, after }: BBCodeExportOutput = getExportFunction(currentNode, editor, parentElement);
	if (!node)
	{
		return;
	}

	const scheme: BBCodeScheme = editor.getBBCodeScheme();
	const fragment: BBCodeFragmentNode = scheme.createFragment();
	const children = $isElementNode(currentNode) ? currentNode.getChildren() : [];
	for (const childNode of children)
	{
		$appendNodesToBBCode(childNode, fragment, editor, node);
	}

	node.appendChild(fragment);

	if (!Type.isFunction(after) && $appendToPreviousFormatted(currentNode, node, parentNode))
	{
		return;
	}

	parentNode.appendChild(node as BBCodeContentNode);

	if (Type.isFunction(after))
	{
		const newElement = after.call(currentNode, node);
		if (newElement)
		{
			node.getParent()!.replaceChild(node as BBCodeContentNode, newElement as BBCodeContentNode);
		}
	}
}

/**
 * A text entity such as a hashtag cuts a formatted run into several text nodes of one format, and the
 * saved run has to stay one set of tags: [b]see #tag now[/b], not [b]see [/b][b]#tag[/b][b] now[/b].
 * Lexical merges other text of one format, so the check is rarely reached.
 */
function $appendToPreviousFormatted(
	lexicalNode: LexicalNode,
	node: BBCodeNode,
	parentNode: BBCodeRootNode | BBCodeFragmentNode,
): boolean
{
	const previousSibling = lexicalNode.getPreviousSibling();
	if (
		!$isTextNode(lexicalNode)
		|| lexicalNode.getFormat() === 0
		|| !$isTextNode(previousSibling)
		|| previousSibling.getFormat() !== lexicalNode.getFormat()
	)
	{
		return false;
	}

	// both nodes are wrapped the same way; the text goes into the innermost wrapper of the previous one
	let target = parentNode.getLastChild() as BBCodeNode | null;
	let source: BBCodeNode | null = node;
	while (target && source && source.getName() !== '#text' && target.getName() === source.getName())
	{
		const sourceChild = source.getFirstChild() as BBCodeNode | null;
		if (sourceChild?.getName() === '#text')
		{
			target.appendChild(...source.getChildren());

			return true;
		}

		target = target.getLastChild() as BBCodeNode | null;
		source = sourceChild;
	}

	return false;
}

// code goes first so that it ends up innermost: [icode] may hold only text, so [b][icode]x[/icode][/b]
// is valid where [icode][b]x[/b][/icode] would not be
const formats = ['code', 'bold', 'italic', 'strikethrough', 'underline'];

function applyFormats(lexicalNode: TextNode, node: BBCodeNode, exportMap: BBCodeExportMap): BBCodeNode
{
	if (lexicalNode.getFormat() === 0)
	{
		return node;
	}

	let currentNode: BBCodeNode = node;
	formats.forEach((format: string): void => {
		const formatFn: BBCodeExportFn | undefined = exportMap.get(`text:${format}`);
		if (Type.isFunction(formatFn))
		{
			currentNode = (formatFn as BBCodeExportFormatFn)(lexicalNode, currentNode) || currentNode;
		}
	});

	return currentNode;
}

function getExportFunction(lexicalNode: LexicalNode, editor: TextEditor, parentElement: BBCodeNode): BBCodeExportOutput
{
	const type = lexicalNode.getType();
	const exportMap: BBCodeExportMap = editor.getBBCodeExportMap();
	const exportFn: BBCodeExportFn | undefined = exportMap.get(type);
	if (Type.isFunction(exportFn))
	{
		const output = (exportFn as BBCodeExportNodeFn)(lexicalNode) as BBCodeExportOutput;
		// a text entity such as a hashtag keeps the formats of the text it was cut from
		if ($isTextNode(lexicalNode) && output.node?.getName() === '#text' && !Type.isFunction(output.after))
		{
			return { node: applyFormats(lexicalNode, output.node, exportMap) };
		}

		return output;
	}

	const scheme: BBCodeScheme = editor.getBBCodeScheme();
	if ($isTextNode(lexicalNode) && lexicalNode.getType() === 'text')
	{
		const node: BBCodeTextNode = scheme.createText({
			encode: false,
			content: lexicalNode.getTextContent(),
		} as BBCodeNodeOptions & { content?: string, encode?: boolean });

		return {
			node: applyFormats(lexicalNode, node as unknown as BBCodeNode, exportMap),
		};
	}

	if ($isLineBreakNode(lexicalNode))
	{
		return {
			node: scheme.createNewLine() as unknown as BBCodeNode,
		};
	}

	if ($isTabNode(lexicalNode))
	{
		// a tag that cannot keep a tab would drop it and glue the words around it together
		const node = scheme.isChildAllowed(parentElement, '#tab')
			? scheme.createTab()
			: scheme.createText({ content: ' ', encode: false } as BBCodeNodeOptions & { content?: string, encode?: boolean });

		return { node: node as unknown as BBCodeNode };
	}

	if ($isTextNode(lexicalNode) || $isElementNode(lexicalNode))
	{
		const node: BBCodeTextNode = scheme.createText({
			encode: false,
			content: lexicalNode.getTextContent(),
		} as BBCodeNodeOptions & { content?: string, encode?: boolean });

		return { node: node as unknown as BBCodeNode };
	}

	return { node: null };
}
