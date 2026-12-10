// The level under a card, read by the same pair DocumentListItem opens it with.
function levelUnder(tree: Object, node: Object): Object
{
	return tree.level(
		Number(node?.collectionId) || null,
		Number(node?.documentId ?? node?.id) || 0,
	);
}

function nodeKey(node: Object): string
{
	return `${Number(node?.collectionId) || 'none'}:${Number(node?.documentId ?? node?.id) || 0}`;
}

/**
 * The cards a reader has in front of them under the given top-level ones: every card of an open
 * level, as deep as the levels are open. What a closed branch once loaded stays out - nobody can
 * see it, and a set built from this answer has to be the set that is drawn ticked.
 *
 * `tree` is either loader of levels (the archive and the bin, or the sidebar branch of a live base);
 * null draws no levels at all, and then the answer is the top-level cards themselves.
 */
export function collectVisibleNodes(tree: ?Object, roots: Array<Object>): Array<Object>
{
	const nodes = [];
	const seen = new Set();
	const walk = (level: Array<Object>): void => {
		for (const node of level)
		{
			const key = nodeKey(node);
			if (seen.has(key))
			{
				continue;
			}

			seen.add(key);
			nodes.push(node);
			if (tree && node?.hasChildren === true)
			{
				const children = levelUnder(tree, node);
				if (children.expanded)
				{
					walk(children.items || []);
				}
			}
		}
	};
	walk(roots || []);

	return nodes;
}

/**
 * Whether the open levels show all there is under the given top-level ones: every card holding
 * documents is open and its level is read to the end, all the way down. Only then does "every card
 * on screen is ticked" mean "everything is ticked". A level that is still loading, has a page left
 * or came back empty for a card that says it has children is a part nobody has seen yet.
 */
export function isWhollyShown(tree: ?Object, roots: Array<Object>): boolean
{
	return collectVisibleNodes(tree, roots).every((node) => {
		if (node?.hasChildren !== true)
		{
			return true;
		}

		if (!tree)
		{
			return false;
		}

		const level = levelUnder(tree, node);

		return level.expanded === true
			&& level.loading !== true
			&& level.unanswered !== true
			&& !level.cursor
			&& (level.items || []).length > 0
		;
	});
}
