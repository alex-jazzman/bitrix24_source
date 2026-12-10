import { type MarkdownNode, type MarkdownRootNode, type MarkdownVisitor } from '../../model/document/types';

export function visit(root: MarkdownRootNode, visitor: MarkdownVisitor): void
{
	const stack: { node: MarkdownNode; parent: MarkdownNode | null; index: number | null; depth: number }[] = [
		{ node: root, parent: null, index: null, depth: 0 },
	];
	while (stack.length > 0)
	{
		const { node, parent, index, depth } = stack[stack.length - 1];
		stack.pop();
		const action = visitor(node, { parent, index, depth });
		if (action === 'exit')
		{
			return;
		}

		if (action !== 'skip' && 'children' in node)
		{
			for (let child = node.children.length - 1; child >= 0; child--)
			{
				stack.push({ node: node.children[child], parent: node, index: child, depth: depth + 1 });
			}
		}
	}
}
