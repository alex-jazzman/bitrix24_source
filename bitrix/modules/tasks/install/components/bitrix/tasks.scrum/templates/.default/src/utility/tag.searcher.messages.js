import {Loc, Tag} from 'main.core';

export function getTagAddedAnnouncement(tag: string, count: number): string
{
	return Loc.getMessagePlural('TASKS_SCRUM_A11Y_TAG_ADDED', count, {
		'#tag#': tag,
		'#count#': count,
	});
}

export function getTagRemovedAnnouncement(tag: string, count: number): string
{
	return Loc.getMessagePlural('TASKS_SCRUM_A11Y_TAG_REMOVED', count, {
		'#tag#': tag,
		'#count#': count,
	});
}

export function getEpicSetAnnouncement(name: string, count: number): string
{
	return Loc.getMessagePlural('TASKS_SCRUM_A11Y_EPIC_SET', count, {
		'#name#': name,
		'#count#': count,
	});
}

export function getEpicClearedAnnouncement(count: number): string
{
	return Loc.getMessagePlural('TASKS_SCRUM_A11Y_EPIC_CLEARED', count, {
		'#count#': count,
	});
}

export function renderErrorAlert(className: string, messageType: string, error: string): HTMLElement
{
	const message = Tag.render`<span class="ui-alert-message"></span>`;

	// the server text carries a tag name typed by a person: it stays a text node
	message.textContent = error;

	const box = Tag.render`<div class="${messageType}">${message}</div>`;

	// role="alert" makes the live region speak the failure, so no separate announcement is issued
	return Tag.render`<div class="${className}" role="alert" data-testid="tasks-scrum-tag-error-alert">${box}</div>`;
}
