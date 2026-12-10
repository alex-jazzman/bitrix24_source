import { ROUTE_NAME_SEARCH, ROUTE_NAME_TREE } from '../router/route-names';

type ShellTitle = {
	owner: 'tree' | 'app',
	title: string,
};

export function resolveShellTitle(routeName: string, messages: Object): ShellTitle
{
	if (routeName === ROUTE_NAME_TREE)
	{
		return { owner: 'tree', title: String(messages?.NOTE_APP_TREE_TITLE ?? '') };
	}

	if (routeName === ROUTE_NAME_SEARCH)
	{
		return { owner: 'app', title: String(messages?.NOTE_APP_SEARCH_TITLE ?? '') };
	}

	// An explicit empty title rather than a clear: the default title of the shell may be the one of the tree.
	return { owner: 'app', title: '' };
}

/**
 * The header of the shell after a navigation. A move inside one route other than the tree (an article
 * to an article) leaves it alone: the screen already on it owns the header.
 */
export function applyShellTitle(
	header: { set: (owner: string, data: Object) => void },
	to: Object,
	from: Object,
	messages: Object,
): void
{
	const toName = String(to?.name ?? '');
	const fromName = String(from?.name ?? '');
	if (toName !== ROUTE_NAME_TREE && toName === fromName)
	{
		return;
	}

	const { owner, title } = resolveShellTitle(toName, messages);
	header.set(owner, { title, buttons: [] });
}
