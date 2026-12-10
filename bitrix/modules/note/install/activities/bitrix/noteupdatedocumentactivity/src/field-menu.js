import { Text } from 'main.core';
import { MenuManager } from 'main.popup';

import type { AvailableField, PickedMenuItem } from './types';

export function showFieldMenu(
	bindElement: HTMLElement,
	fields: AvailableField[],
	onPick: (code: string) => void,
): void
{
	const id = `note_update_document_fields_${Text.getRandom(9)}`;
	const menu = MenuManager.create({
		id,
		bindElement,
		autoHide: true,
		items: fields.map(({ code, field }: AvailableField) => ({
			// MenuItem encodes the text of an item itself, so the name goes in raw.
			text: field.Name,
			dataset: { testid: `note-update-document-field-menu-item-${code}` },
			onclick: (event: MouseEvent, item: PickedMenuItem) => {
				item.getMenuWindow().close();
				onPick(code);
			},
		})),
		// The menu is built out of the fields left to add, so a new one is made per open and this one is
		// thrown away rather than kept and refreshed.
		events: {
			onPopupClose: () => MenuManager.destroy(id),
		},
	});

	menu.show();
}
