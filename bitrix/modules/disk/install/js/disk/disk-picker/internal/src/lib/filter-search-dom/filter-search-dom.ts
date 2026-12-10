import { Dom } from 'main.core';

// Rules of the picker's own main.ui.filter search read from its markup only, never from `BX`.
//
// The edition is told by the clear icon: the modern search renders it as a native `<button>`
// that main names and keeps in the Tab order itself, the legacy one as a bare `<span>` the
// picker enhances. On modern markup the chips are roving stops (`tabindex="-1"`) with a native
// cross each, so the Tab stops of the search are the crosses, FIND and the shown clear button.

const SEARCH_CONTAINER_SUFFIX = '_search_container';
const SEARCH_CONTAINER_SELECTOR = `[id$="${SEARCH_CONTAINER_SUFFIX}"]`;
// Added by `showPopup()` and removed at once by `closePopup()`, before the close animation.
const SEARCH_SHOWED_CLASS = 'main-ui-filter-search--showed';
const FILTER_CLEAR_SELECTOR = '.main-ui-item-icon-block .main-ui-delete';
const FILTER_CLEAR_CONTAINER_SELECTOR = '.main-ui-item-icon-block';
const FILTER_CLEAR_VISIBLE_CLASS = 'main-ui-show';

function findSearchContainer(host: HTMLElement | null): HTMLElement | null
{
	return host?.querySelector<HTMLElement>(SEARCH_CONTAINER_SELECTOR) ?? null;
}

export function readFilterId(host: HTMLElement | null): string
{
	const container = findSearchContainer(host);

	return container?.id.slice(0, -SEARCH_CONTAINER_SUFFIX.length) ?? '';
}

export function isFilterSearchShowed(host: HTMLElement | null): boolean
{
	const container = findSearchContainer(host);

	return container !== null && Dom.hasClass(container, SEARCH_SHOWED_CLASS);
}

export function findFilterClearButton(host: HTMLElement): HTMLElement | null
{
	return host.querySelector<HTMLElement>(FILTER_CLEAR_SELECTOR);
}

export function isNativeFilterClearButton(element: Element | null): element is HTMLButtonElement
{
	return element instanceof HTMLButtonElement && element.matches(FILTER_CLEAR_SELECTOR);
}

export function isFilterClearButtonShown(button: Element): boolean
{
	const container = button.closest(FILTER_CLEAR_CONTAINER_SELECTOR);

	return container !== null && Dom.hasClass(container, FILTER_CLEAR_VISIBLE_CLASS);
}

// The modern icon is moved off screen by opacity, not hidden, so a native button stays a Tab
// stop unless its tabindex follows `main-ui-show`. Role and name are main's and are left alone.
export function syncNativeFilterClearButton(host: HTMLElement): HTMLButtonElement | null
{
	const button = findFilterClearButton(host);
	if (!isNativeFilterClearButton(button))
	{
		return null;
	}

	const tabIndex = isFilterClearButtonShown(button) ? '0' : '-1';
	if (button.getAttribute('tabindex') !== tabIndex)
	{
		button.setAttribute('tabindex', tabIndex);
	}

	return button;
}

export function listSearchTabStops(host: HTMLElement, controls: readonly HTMLElement[]): HTMLElement[]
{
	const button = findFilterClearButton(host);
	if (!isNativeFilterClearButton(button))
	{
		return [...controls];
	}

	const buttonShown = isFilterClearButtonShown(button);

	return controls.filter((control) => {
		if (control === button)
		{
			return buttonShown;
		}

		return control.getAttribute('tabindex') !== '-1';
	});
}

// A descendant follows its ancestor in document order, so a chip comes before its own cross.
export function isAtSearchEdge(stops: readonly HTMLElement[], active: Element, backwards: boolean): boolean
{
	const direction = backwards ? Node.DOCUMENT_POSITION_PRECEDING : Node.DOCUMENT_POSITION_FOLLOWING;

	return !stops.some((stop) => stop !== active && (active.compareDocumentPosition(stop) & direction) !== 0);
}
