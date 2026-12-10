import { Loc } from 'main.core';

export type CollectionNameInput = {
	searchActive: boolean,
	crumbNames: string[],
	fallbackTitle: string,
};

// The accessible name of the collection the picker lists. `searchActive` is the applied search
// only: a text shorter than the minimum keeps the name of the folder, the recent feed or the source.
export function resolveCollectionName(input: CollectionNameInput): string
{
	if (input.searchActive)
	{
		return Loc.getMessage('DISK_PICKER_COLLECTION_SEARCH_RESULTS') ?? '';
	}

	const lastCrumb = input.crumbNames.map((name) => name.trim()).reverse().find((name) => name !== '');
	if (lastCrumb !== undefined)
	{
		return lastCrumb;
	}

	const fallbackTitle = input.fallbackTitle.trim();

	return fallbackTitle === '' ? (Loc.getMessage('DISK_PICKER_COLLECTION_DEFAULT') ?? '') : fallbackTitle;
}

// The title of a view without breadcrumbs: the recent feed label or the current source title.
export function resolveFallbackTitle(input: { isRecent: boolean, sourceTitle: string | null }): string
{
	if (input.isRecent)
	{
		return Loc.getMessage('DISK_PICKER_SOURCE_RECENT') ?? '';
	}

	return input.sourceTitle ?? '';
}
