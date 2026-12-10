import { Loc } from 'main.core';
import { nextTick } from 'ui.vue3';
import { LiveAnnouncer } from 'ui.a11y';

import { focusFirstOnScreen, rowFallbacks } from './row-focus';

export function rowResultPhrase(code: string, title: mixed): string
{
	return String(Loc.getMessage(code, { '#TITLE#': String(title ?? '') }) || '');
}

// The name of the "..." of a row: what it acts on is in it, so a list of the buttons alone tells them apart.
export function rowMenuLabel(entityType: string, title: mixed): string
{
	const isCollection = entityType === 'collection';
	const name = String(title ?? '').trim();
	if (name === '')
	{
		return Loc.getMessage(isCollection
			? 'NOTE_SIDEBAR_COLLECTION_ROW_MENU_ARIA'
			: 'NOTE_SIDEBAR_DOCUMENT_ROW_MENU_ARIA') ?? '';
	}

	return rowResultPhrase(
		isCollection ? 'NOTE_SIDEBAR_COLLECTION_ROW_MENU_TITLE_ARIA' : 'NOTE_SIDEBAR_DOCUMENT_ROW_MENU_TITLE_ARIA',
		name,
	);
}

export type RowSwitch = {
	// The "..." the item was taken from.
	opener: HTMLElement | null,
	title: mixed,
	wasOn: boolean,
	onCode: string,
	offCode: string,
	// Whether the answer of the press is the switch done, not refused or dropped.
	isDone: (answer: mixed) => boolean,
	// False when the toast of the action says it already.
	announce?: boolean,
};

/**
 * A switch taken from the menu of a row (favorite, notifications). The row may leave its list - at once
 * or with the answer - and the focus goes from it to the row next to it; what the server confirmed is told.
 */
export async function settleRowSwitch(press: () => Promise<mixed> | mixed, rowSwitch: RowSwitch): Promise<void>
{
	const { opener, title, wasOn, onCode, offCode, isDone, announce = true } = rowSwitch;
	const candidates = [opener, ...rowFallbacks(opener)];
	const answer = Promise.resolve(press());

	await nextTick();
	focusFirstOnScreen(candidates);

	const result = await answer;
	await nextTick();
	focusFirstOnScreen(candidates);

	if (announce && isDone(result))
	{
		LiveAnnouncer.announce(rowResultPhrase(wasOn ? offCode : onCode, title), 'polite');
	}
}
