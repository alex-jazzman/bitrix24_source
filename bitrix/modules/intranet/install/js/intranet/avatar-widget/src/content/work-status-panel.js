export function getCachedWorkStatusPanel(
	cache: Object,
	render: () => HTMLElement,
	onError: (error: Error) => void,
): ?HTMLElement
{
	return cache.remember('taskStatusActions', () => {
		try
		{
			return render();
		}
		catch (error)
		{
			onError(error);

			return null;
		}
	});
}
