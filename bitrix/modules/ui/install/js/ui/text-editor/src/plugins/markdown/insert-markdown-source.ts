import {
	$generateNodesFromRawText,
	$getSelection,
	$isRangeSelection,
	$isTextNode,
	type RangeSelection,
} from 'ui.lexical.core';

export function $insertMarkdownSource(selection: RangeSelection, source: string): void
{
	const nodes = $generateNodesFromRawText(source);
	selection.insertNodes(nodes);
	const inserted = $getSelection();
	const first = nodes[0];
	if ($isRangeSelection(inserted) && first?.isAttached())
	{
		if ($isTextNode(first))
		{
			inserted.anchor.set(first.getKey(), 0, 'text');
		}
		else
		{
			inserted.anchor.set(first.getParentOrThrow().getKey(), first.getIndexWithinParent(), 'element');
		}
	}
}
