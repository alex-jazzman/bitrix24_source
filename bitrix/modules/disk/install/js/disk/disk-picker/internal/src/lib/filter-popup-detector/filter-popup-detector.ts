// Finds the settings popup of the picker's own main.ui.filter and tells which edition rendered it.
//
// Both editions keep the search container `<FILTER_ID>_search_container` inside the filter host and
// mount the settings popup outside it as `.popup-window`, `--open` while shown. The legacy edition
// gives the popup the same id as the search container; the modern one renames it to
// `<FILTER_ID>_filter_popup`. Because the legacy id is duplicated, `getElementById` returns the
// search container in the host, so the popup is looked up among open popups outside the host with
// an exact id comparison (a suffix match would also catch foreign filters such as `AX` for `X`).
// The search works by the DOM only and never reads `BX`.

export type FilterPopupVersion = 'legacy' | 'modern' | 'unknown';

export type FilterPopupMatch = {
	popup: HTMLElement | null,
	version: FilterPopupVersion,
};

const OPEN_POPUP_SELECTOR = '.popup-window.--open';
const SEARCH_CONTAINER_SUFFIX = '_search_container';
const FILTER_POPUP_SUFFIX = '_filter_popup';

export function findFilterPopup(filterHost: HTMLElement | null): FilterPopupMatch
{
	const notFound: FilterPopupMatch = { popup: null, version: 'unknown' };
	if (!filterHost)
	{
		return notFound;
	}

	const searchContainer = filterHost.querySelector<HTMLElement>(`[id$="${SEARCH_CONTAINER_SUFFIX}"]`);
	const filterId = searchContainer?.id.slice(0, -SEARCH_CONTAINER_SUFFIX.length) ?? '';
	if (filterId === '')
	{
		return notFound;
	}

	const legacyId = `${filterId}${SEARCH_CONTAINER_SUFFIX}`;
	const modernId = `${filterId}${FILTER_POPUP_SUFFIX}`;

	for (const node of document.querySelectorAll<HTMLElement>(OPEN_POPUP_SELECTOR))
	{
		if (filterHost.contains(node))
		{
			continue;
		}

		if (node.id === legacyId)
		{
			return { popup: node, version: 'legacy' };
		}

		if (node.id === modernId)
		{
			return { popup: node, version: 'modern' };
		}
	}

	return notFound;
}

// Per-picker detector: resolves the host through a getter on every request and remembers the edition
// of the last popup it saw, so consumers can still ask for the version while the popup is closed.
// Holds no subscriptions or timers; after `dispose()` it stops searching and keeps the last version.
export class FilterPopupDetector
{
	#getFilterHost: () => HTMLElement | null;
	#version: FilterPopupVersion = 'unknown';
	#disposed: boolean = false;

	constructor(getFilterHost: () => HTMLElement | null)
	{
		this.#getFilterHost = getFilterHost;
	}

	getPopup(): HTMLElement | null
	{
		return this.#observe();
	}

	getVersion(): FilterPopupVersion
	{
		this.#observe();

		return this.#version;
	}

	dispose(): void
	{
		this.#disposed = true;
	}

	#observe(): HTMLElement | null
	{
		if (this.#disposed)
		{
			return null;
		}

		const match = findFilterPopup(this.#getFilterHost());
		if (match.popup)
		{
			this.#version = match.version;
		}

		return match.popup;
	}
}
