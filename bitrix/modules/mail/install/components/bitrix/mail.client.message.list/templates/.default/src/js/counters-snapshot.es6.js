export function requestCountersSnapshot({ request, isCurrent, apply })
{
	return Promise.resolve(request()).then((response) => {
		if (isCurrent())
		{
			apply(response.data || {});
		}
	});
}
