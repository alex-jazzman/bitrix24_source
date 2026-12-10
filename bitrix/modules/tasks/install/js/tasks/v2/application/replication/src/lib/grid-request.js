import { Type, Uri } from 'main.core';

const SortDirection = Object.freeze({
	Asc: 'asc',
	Desc: 'desc',
});

/**
 * Routes a native grid request through the section endpoint while preserving pagination
 * and the sorting a click on a column header put into the url.
 *
 * The page comes from the requested url, so only a pagination link keeps the current page.
 * Every other grid reload (filter, page size, group action) starts from the first page - the
 * same as in a native grid, whose base url carries no navigation. Keeping the previous page
 * there would ask for a page the new result set may no longer have.
 *
 * `by`/`order` are the native sorting pair: the grid puts the sorting of the clicked column
 * into the url and reloads. They travel to the section endpoint as they are - the server
 * validates the pair against its own column map and turns it into the section setting, so the
 * header and the settings menu stay one state. The caller gets the same pair in `sort` to
 * update the confirmed settings it sends with every later request.
 *
 * @param {string} sourceUrl
 * @param {{ payload: Object }} state
 * @returns {{ url: string, method: string, data: Object, nav: ?string, page: number, sort: ?Object }}
 */
export function buildGridDataRequest(sourceUrl: string, state: Object): Object
{
	const params = new Uri(sourceUrl ?? '').getQueryParams();

	const nav = params.nav ?? null;
	const pageMatch = /^page-(\d+)/.exec(nav ?? '');
	const page = Math.max(1, Number(pageMatch?.[1]) || 1);
	const sort = readSort(params);

	const query = new Uri('/bitrix/services/main/ajax.php');
	query.setQueryParams({
		action: 'tasks.V2.Replication.Grid.getGridData',
	});

	// Uri stringifies every value, so an absent page has to be left out of the query:
	// `nav=null` reaches PageNavigation::initFromUri() as a page descriptor to parse.
	if (nav !== null)
	{
		query.setQueryParam('nav', nav);
	}

	if (sort !== null)
	{
		query.setQueryParams({
			by: sort.sortBy,
			order: sort.sortDirection,
		});
	}

	return {
		url: query.toString(),
		method: 'POST',
		data: state.payload,
		nav,
		page,
		sort,
	};
}

/**
 * @returns {?{ sortBy: string, sortDirection: string }}
 */
function readSort(params: Object): ?Object
{
	if (!Type.isStringFilled(params.by))
	{
		return null;
	}

	const order = String(params.order ?? '').toLowerCase();

	return {
		sortBy: params.by,
		// the header sends the direction it asks for; anything else means the first click
		sortDirection: order === SortDirection.Desc ? SortDirection.Desc : SortDirection.Asc,
	};
}
