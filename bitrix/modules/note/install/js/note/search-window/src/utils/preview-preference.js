const STORAGE_KEY = 'note.search-window.preview';

export function readPreviewPreference()
{
	try
	{
		return localStorage.getItem(STORAGE_KEY) !== 'false';
	}
	catch
	{
		return true;
	}
}

export function writePreviewPreference(visible)
{
	try
	{
		localStorage.setItem(STORAGE_KEY, String(visible));
	}
	catch
	{
		// The preference is optional when browser storage is unavailable.
	}
}
