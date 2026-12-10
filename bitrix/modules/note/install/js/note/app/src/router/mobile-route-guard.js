import {
	ROUTE_NAME_HOME,
	ROUTE_NAME_SEARCH,
	ROUTE_NAME_TREE,
} from './route-names';

function searchQuery(query: Object): Object
{
	const q = String(query?.q ?? '');

	return q === '' ? {} : { q };
}

export function resolveLayoutRedirect(
	to: { name: string, query: Object },
	{ isMobile, publicMode = false }: { isMobile: boolean, publicMode?: boolean },
): ?{ name: string, query: Object }
{
	if (isMobile)
	{
		if (to.name === ROUTE_NAME_HOME)
		{
			return { name: ROUTE_NAME_TREE, query: {} };
		}

		if (to.name === ROUTE_NAME_TREE && !publicMode && Object.hasOwn(to.query ?? {}, 'q'))
		{
			return { name: ROUTE_NAME_SEARCH, query: searchQuery(to.query) };
		}

		return null;
	}

	if (to.name === ROUTE_NAME_TREE)
	{
		// The public circuit has no search screen to take the query to.
		const query = publicMode ? {} : searchQuery(to.query);

		return { name: (query.q ? ROUTE_NAME_SEARCH : ROUTE_NAME_HOME), query };
	}

	return null;
}
