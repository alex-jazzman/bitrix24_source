import { $createParagraphNode, $generateNodesFromRawText, type ParagraphNode } from 'ui.lexical.core';

/** A blank line starts a new paragraph, a single line break stays inside one. */
export function $createParagraphsFromText(text: string): Array<ParagraphNode>
{
	return text.split(/(?:\r?\n){2}/).map((part: string): ParagraphNode => {
		return $createParagraphNode().append(...$generateNodesFromRawText(part));
	});
}
