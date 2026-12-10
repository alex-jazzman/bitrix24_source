import { Type } from 'main.core';

export type BreadcrumbNode = { id: number, title: string, emoji?: string };

type FlatNode = { id: number, title: string, emoji: string | null, parentId: number };

// The public circuit only. `note.external.DocumentController.get` carries no `ancestors` field - the
// combat answer builds the chain on the server, the public one deliberately does not - so the path is
// walked here over the tree of the shared scope (`note.external.DocumentController.getTree`).
//
// A parent outside the shared knowledge base is absent from that tree, so the walk stops at the root
// the visitor is allowed to see: the chain cannot name a document the link does not open.
export function buildAncestorsFromTree(tree: mixed, documentId: mixed): BreadcrumbNode[]
{
	const nodes = flattenTree(tree);
	const startId = toId(documentId);
	if (startId <= 0 || nodes.size === 0)
	{
		return [];
	}

	const chain = [];
	const visited = new Set([startId]);
	let current = nodes.get(startId);
	while (current)
	{
		const parentId = current.parentId;
		if (parentId <= 0 || visited.has(parentId))
		{
			break;
		}

		const parent = nodes.get(parentId);
		if (!parent)
		{
			break;
		}

		visited.add(parentId);
		// A link names its emoji only when there is one, the way the combat chain does.
		chain.push(parent.emoji
			? { id: parent.id, title: parent.title, emoji: parent.emoji }
			: { id: parent.id, title: parent.title });
		current = parent;
	}

	return chain.reverse();
}

// The answer nests children inside their parent, but every node also repeats its own parentId. Both
// are read: the nesting is what a truncated scope keeps correct, the field is what a flat answer
// leaves.
function flattenTree(tree: mixed): Map<number, FlatNode>
{
	const nodes = new Map();
	if (!Array.isArray(tree))
	{
		return nodes;
	}

	const stack = tree.map((node) => ({ node, parentId: 0 }));
	while (stack.length > 0)
	{
		const { node, parentId } = stack.pop();
		if (!Type.isPlainObject(node))
		{
			continue;
		}

		const id = toId(node.id);
		if (id > 0)
		{
			nodes.set(id, {
				id,
				title: String(node.title ?? ''),
				emoji: toEmoji(node.emoji),
				parentId: parentId > 0 ? parentId : toId(node.parentId),
			});
		}

		const children = Array.isArray(node.children) ? node.children : [];
		for (const child of children)
		{
			stack.push({ node: child, parentId: id });
		}
	}

	return nodes;
}

function toEmoji(value: mixed): string | null
{
	return Type.isStringFilled(value) ? value : null;
}

function toId(value: mixed): number
{
	const id = Number(value);

	return Number.isInteger(id) && id > 0 ? id : 0;
}
