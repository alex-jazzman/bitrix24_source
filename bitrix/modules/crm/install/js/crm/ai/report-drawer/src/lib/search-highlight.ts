type HighlightedNode = {
	node: Text,
	text: string,
	inserted: Node[],
};

type HighlightLifecycle = {
	clear: () => void,
	refresh: () => void,
};

const activeHighlights = new WeakMap<HTMLElement, () => void>();
const lifecycles = new WeakMap<HTMLElement, HighlightLifecycle>();

export function highlightTextNodes(root: HTMLElement, query: string): () => void
{
	activeHighlights.get(root)?.();
	const changes: HighlightedNode[] = [];
	const cleanup = (): void => {
		for (const { node, text, inserted } of changes)
		{
			for (const insertedNode of inserted)
			{
				insertedNode.parentNode?.removeChild(insertedNode);
			}
			node.data = text;
		}
		changes.length = 0;
		if (activeHighlights.get(root) === cleanup)
		{
			activeHighlights.delete(root);
		}
	};
	activeHighlights.set(root, cleanup);
	if (query === '' || root.closest('script, style'))
	{
		return cleanup;
	}

	const escapedQuery = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
	const regex = new RegExp(escapedQuery, 'gi');
	const document = root.ownerDocument;
	const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
		acceptNode: (node: Node): number => {
			if (node.nodeType === Node.TEXT_NODE)
			{
				return NodeFilter.FILTER_ACCEPT;
			}

			const nodeName = node.nodeName.toLowerCase();

			return nodeName === 'script' || nodeName === 'style'
				? NodeFilter.FILTER_REJECT
				: NodeFilter.FILTER_SKIP;
		},
	});
	const textNodes: Text[] = [];
	let current = walker.nextNode();
	while (current)
	{
		textNodes.push(current as Text);
		current = walker.nextNode();
	}

	for (const node of textNodes)
	{
		const text = node.data;
		const matches = [...text.matchAll(regex)];
		if (matches.length === 0)
		{
			continue;
		}

		const inserted: Node[] = [];
		const fragment = document.createDocumentFragment();
		node.data = text.slice(0, matches[0].index);
		let offset = matches[0].index;
		for (const match of matches)
		{
			if (match.index > offset)
			{
				const preceding = document.createTextNode(text.slice(offset, match.index));
				inserted.push(preceding);
				fragment.append(preceding);
			}
			const mark = document.createElement('mark');
			mark.textContent = match[0];
			inserted.push(mark);
			fragment.append(mark);
			offset = match.index + match[0].length;
		}
		const trailing = document.createTextNode(text.slice(offset));
		inserted.push(trailing);
		fragment.append(trailing);
		node.parentNode?.insertBefore(fragment, node.nextSibling);
		changes.push({ node, text, inserted });
	}

	return cleanup;
}

export function registerHighlightsForRoot(root: HTMLElement, lifecycle: HighlightLifecycle): () => void
{
	lifecycles.set(root, lifecycle);

	return () => {
		lifecycle.clear();
		if (lifecycles.get(root) === lifecycle)
		{
			lifecycles.delete(root);
		}
	};
}

export function clearHighlightsForRoot(root: HTMLElement): void
{
	activeHighlights.get(root)?.();
	lifecycles.get(root)?.clear();
}

export function refreshHighlightsForRoot(root: HTMLElement): void
{
	lifecycles.get(root)?.refresh();
}
