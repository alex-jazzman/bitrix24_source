export function formatPath(item, collectionId = null)
{
	const segments = (item.path ?? []).filter((segment) => !(collectionId && segment.kind === 'collection'));
	const titles = segments.map((segment) => segment.title);

	return {
		full: titles.join(' › '),
		short: titles.length > 2 ? `${titles[0]} › … › ${titles[titles.length - 1]}` : titles.join(' › '),
	};
}
