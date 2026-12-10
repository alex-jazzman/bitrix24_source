import { Type } from 'main.core';
import { NoteNativeSheet } from 'note.ui.mobile-bridge';

// Web icon modifiers to the meaning names of the shell dictionary (NOTE_ICON_NAMES of note.ui.mobile-bridge).
export const MENU_SHEET_ICON_NAMES: Map<string, string> = new Map([
	['o-undo', 'restore'],
	['o-trashcan', 'delete'],
	['o-box-with-lid', 'archive'],
	['o-settings', 'access'],
	['edit-l', 'edit'],
	['o-link', 'copy-link'],
]);

function toSheetItem(item: Object, index: number): Object
{
	const sheetItem = {
		id: String(item.id ?? item.testId ?? `item-${index}`),
		title: item.text,
		destructive: Boolean(item.danger),
		disabled: Boolean(item.disabled),
	};

	const icon = MENU_SHEET_ICON_NAMES.get(item.iconModifier);
	if (icon)
	{
		sheetItem.icon = icon;
	}

	if (Type.isBoolean(item.isSelected))
	{
		sheetItem.selected = item.isSelected;
	}

	return sheetItem;
}

/**
 * The items of ActionMenuService as a native menu sheet: a separator starts a new section, the choice runs the
 * same onClick as the web menu.
 */
export function toMenuSheet(
	items: Array<Object>,
	{ title }: { title?: string } = {},
): { descriptor: Object, handlers: Map<string, Function> }
{
	const handlers: Map<string, Function> = new Map();
	const sections = [];
	let sectionIndex = 0;
	let sectionItems = [];

	const closeSection = () => {
		if (sectionItems.length > 0)
		{
			sections.push({ id: `s${sectionIndex}`, items: sectionItems });
		}
		sectionIndex++;
		sectionItems = [];
	};

	(Type.isArray(items) ? items : []).forEach((item: Object, index: number) => {
		if (!Type.isPlainObject(item))
		{
			return;
		}

		if (item.separator === true)
		{
			closeSection();

			return;
		}

		if (Type.isArray(item.items))
		{
			// eslint-disable-next-line no-console
			console.warn('Note action menu sheet: a submenu item is dropped', item);

			return;
		}

		if (!Type.isStringFilled(item.text))
		{
			return;
		}

		const sheetItem = toSheetItem(item, index);
		sectionItems.push(sheetItem);
		if (!sheetItem.disabled && Type.isFunction(item.onClick))
		{
			handlers.set(sheetItem.id, item.onClick);
		}
	});
	closeSection();

	const descriptor = { kind: 'menu', sections };
	if (Type.isStringFilled(title))
	{
		descriptor.title = title;
	}

	return { descriptor, handlers };
}

/**
 * Opens the items as a native sheet. False when the shell has no sheets: the caller opens the web menu then.
 */
export async function openMenuSheet(
	items: Array<Object>,
	options: { title?: string } = {},
	sheet: Object = NoteNativeSheet,
): Promise<boolean>
{
	if (!sheet.isAvailable())
	{
		return false;
	}

	const { descriptor, handlers } = toMenuSheet(items, options);
	const choice = await sheet.open(descriptor);
	if (Type.isPlainObject(choice) && Type.isStringFilled(choice.itemId))
	{
		handlers.get(choice.itemId)?.();
	}

	return true;
}

/**
 * Asks the question as a native confirm sheet, the one the rows of the tree ask with. Only the confirm
 * item counts as consent; a closed sheet is a refusal. Null when the shell has no sheets: the caller asks
 * with its web dialog then. `value` is the state of the toggle, when one was offered.
 */
export async function openConfirmSheet(
	{ title = '', message = '', confirmLabel = '', destructive = false, toggle = null }: {
		title?: string,
		message?: string,
		confirmLabel?: string,
		destructive?: boolean,
		toggle?: ?{ label: string, value: boolean },
	},
	sheet: Object = NoteNativeSheet,
): Promise<?{ confirmed: boolean, value: boolean }>
{
	if (!sheet.isAvailable())
	{
		return null;
	}

	const toggleSpec = toggle ? { label: String(toggle.label || ''), value: Boolean(toggle.value) } : null;
	const choice = await sheet.open({
		kind: 'confirm',
		title: String(title || ''),
		confirm: {
			message: String(message || ''),
			toggle: toggleSpec,
			confirmLabel: String(confirmLabel || title || ''),
			destructive: Boolean(destructive),
		},
	});
	const confirmed = choice?.itemId === 'confirm';

	return {
		confirmed,
		value: confirmed && toggleSpec ? Boolean(choice.value) : Boolean(toggleSpec?.value),
	};
}
