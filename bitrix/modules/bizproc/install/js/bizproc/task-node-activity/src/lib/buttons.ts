import { Text } from 'main.core';

import { FALLBACK_BUTTON_STYLE, SORT_STEP } from '../constants';
import { type TaskNodeButton, type TaskNodeSettings } from '../types';

const ID_LENGTH = 9;

export function isAllowedButtonStyle(style: string, settings: TaskNodeSettings): boolean
{
	return settings.buttonStyles.includes(style);
}

export function defaultButtonStyle(settings: TaskNodeSettings): string
{
	return settings.buttonStyles[0] ?? FALLBACK_BUTTON_STYLE;
}

export function orderButtons(buttons: TaskNodeButton[]): TaskNodeButton[]
{
	return [...buttons].sort((first, second) => first.sort - second.sort);
}

export function canAddButton(buttons: TaskNodeButton[], settings: TaskNodeSettings): boolean
{
	return buttons.length < settings.buttonsLimit && findFreeButtonSlot(buttons, settings) !== null;
}

/**
 * The lowest slot no button holds. A slot binds a button to an output port (MAP-01) and is never
 * reassigned, so a freed slot is reused instead of growing the numbering past the limit.
 */
export function findFreeButtonSlot(buttons: TaskNodeButton[], settings: TaskNodeSettings): number | null
{
	const usedSlots = new Set(buttons.map((button) => button.slot));

	for (let slot = 0; slot < settings.buttonsLimit; slot++)
	{
		if (!usedSlots.has(slot))
		{
			return slot;
		}
	}

	return null;
}

function createButtonId(buttons: TaskNodeButton[]): string
{
	const usedIds = new Set(buttons.map((button) => button.id));
	let id = `btn${Text.getRandom(ID_LENGTH)}`;

	while (usedIds.has(id))
	{
		id = `btn${Text.getRandom(ID_LENGTH)}`;
	}

	return id;
}

/**
 * A new button goes to the end of the order and takes the lowest free slot. The collection is returned
 * unchanged once the node already holds the maximum (ERR-003): the limit belongs to the configuration
 * and not to the markup that offers the action.
 */
export function addButton(buttons: TaskNodeButton[], settings: TaskNodeSettings): TaskNodeButton[]
{
	const slot = findFreeButtonSlot(buttons, settings);
	if (slot === null || buttons.length >= settings.buttonsLimit)
	{
		return buttons;
	}

	const lastSort = buttons.reduce((maxSort, button) => Math.max(maxSort, button.sort), 0);

	return [
		...buttons,
		{
			id: createButtonId(buttons),
			slot,
			title: '',
			style: defaultButtonStyle(settings),
			sort: lastSort + SORT_STEP,
		},
	];
}

export function removeButton(buttons: TaskNodeButton[], buttonId: string): TaskNodeButton[]
{
	return buttons.filter((button) => button.id !== buttonId);
}

export function setButtonTitle(
	buttons: TaskNodeButton[],
	buttonId: string,
	title: string,
): TaskNodeButton[]
{
	return buttons.map((button) => (button.id === buttonId ? { ...button, title } : button));
}

/**
 * A style outside the palette the dialog declared is refused here as well as on save: the activity
 * accepts nothing but the values of the ui.buttons palette (DTO-01).
 */
export function setButtonStyle(
	buttons: TaskNodeButton[],
	buttonId: string,
	style: string,
	settings: TaskNodeSettings,
): TaskNodeButton[]
{
	if (!isAllowedButtonStyle(style, settings))
	{
		return buttons;
	}

	return buttons.map((button) => (button.id === buttonId ? { ...button, style } : button));
}

/**
 * Writes the display order the collection already stands in into `sort`. Only `sort` changes - the
 * slot of a button, and with it its port, stays where it was (MAP-01).
 */
function withSortOfOrder(ordered: TaskNodeButton[]): TaskNodeButton[]
{
	return ordered.map((button, position) => ({ ...button, sort: (position + 1) * SORT_STEP }));
}

/**
 * Moves a button by `offset` positions of the display order, which is both the order in the task and
 * the priority of a tie between answers.
 */
export function moveButton(
	buttons: TaskNodeButton[],
	buttonId: string,
	offset: number,
): TaskNodeButton[]
{
	const ordered = orderButtons(buttons);
	const index = ordered.findIndex((button) => button.id === buttonId);
	const targetIndex = index + offset;

	if (index === -1 || targetIndex < 0 || targetIndex >= ordered.length)
	{
		return buttons;
	}

	const [moved] = ordered.splice(index, 1);
	ordered.splice(targetIndex, 0, moved);

	return withSortOfOrder(ordered);
}

/**
 * Puts the buttons in the order the ids are given in - the order a drag has left the cards in. An
 * order that does not name every button exactly once is refused as a whole: a misread of the cards
 * must not drop a button or duplicate a position.
 */
export function reorderButtons(buttons: TaskNodeButton[], orderedIds: string[]): TaskNodeButton[]
{
	const ordered = orderedIds
		.map((id) => buttons.find((button) => button.id === id))
		.filter((button): button is TaskNodeButton => button !== undefined)
	;

	if (ordered.length !== buttons.length || new Set(orderedIds).size !== orderedIds.length)
	{
		return buttons;
	}

	return withSortOfOrder(ordered);
}
