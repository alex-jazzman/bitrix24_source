import { Uri } from 'main.core';

const ENTRY_ELEMENT = 'left_menu';
const OTHER_SOURCE = 'other';
const STANDARD_ITEM_ID = /^menu_([a-z][a-z0-9_]*)$/;

export const resolveEntrySource = (activeItemId: ?string): string => {
	const matches = typeof activeItemId === 'string' ? activeItemId.match(STANDARD_ITEM_ID) : null;

	return matches ? matches[1] : OTHER_SOURCE;
};

export const applyEntrySource = (linkNode: HTMLAnchorElement, activeItemId: ?string): boolean => {
	const href = linkNode.getAttribute('href');
	if (!href)
	{
		return false;
	}

	const uri = new Uri(href);
	if (uri.getQueryParam('c_element') !== ENTRY_ELEMENT)
	{
		return false;
	}

	uri.setQueryParam('c_section', resolveEntrySource(activeItemId));
	linkNode.setAttribute('href', uri.toString());

	return true;
};
