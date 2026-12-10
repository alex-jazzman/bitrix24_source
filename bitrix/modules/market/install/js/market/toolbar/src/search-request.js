export function buildSearchAction(aiEnabled, state)
{
	const {
		page, area, order, correctionMode,
	} = state;
	const text = state.text.trim();

	if (text.length <= 0)
	{
		return null;
	}

	if (!aiEnabled)
	{
		return {
			action: 'market.Search.getApps',
			data: {
				text, page, area, order,
			},
		};
	}

	return {
		action: 'market.AiSearch.getApps',
		data: {
			text, page, area, order, correctionMode,
		},
	};
}

export function createRequestCounter()
{
	let id = 0;

	return {
		next()
		{
			id += 1;

			return id;
		},
		isLatest(value)
		{
			return value === id;
		},
		invalidate()
		{
			id += 1;
		},
	};
}

export function appendUniqueApps(current, next)
{
	const knownCodes = new Set(current.map((app) => app.CODE));

	return [...current, ...next.filter((app) => !knownCodes.has(app.CODE))];
}
