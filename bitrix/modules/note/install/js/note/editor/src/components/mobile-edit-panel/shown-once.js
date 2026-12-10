// Where the storage is closed (a private window, a blocked site data), a thing is shown once per page.
const shownWithoutStorage: Set<string> = new Set();

/**
 * True the first time it is asked for the key in this browser, false ever after.
 */
export function takeFirstTime(key: string): boolean
{
	try
	{
		if (window.localStorage.getItem(key) !== null)
		{
			return false;
		}
		window.localStorage.setItem(key, 'Y');

		return true;
	}
	catch
	{
		const first = !shownWithoutStorage.has(key);
		shownWithoutStorage.add(key);

		return first;
	}
}
