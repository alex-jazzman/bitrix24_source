import { type BBCodeElementNode, type BBCodeNode, type BBCodeScheme } from 'ui.bbcode.model';
import { wrapTextNodes } from './wrap-text-nodes';

export function normalizeTextNodes(node: BBCodeElementNode): BBCodeElementNode
{
	const scheme: BBCodeScheme = node.getScheme();
	const children: Array<BBCodeNode> = node.getChildren();
	let wrapped: Array<BBCodeNode> = children;
	// The children leave the node in one go: taken into a paragraph one by one, each of them walks
	// the whole child list of the node to leave it, and the time grows as a square of their number
	node.setChildren([]);
	try
	{
		wrapped = wrapTextNodes(children, scheme);
	}
	finally
	{
		// a failure gives the node back the children it had
		node.setChildren(wrapped);
	}

	return node;
}
