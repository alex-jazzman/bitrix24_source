import { Dom, Loc, Type } from 'main.core';

import './css/menu-item.css';

export const FILE_CHAT_MENU_ITEM_CLASS = 'disk-aiassistant-file-chat-menu-item';

/**
 * Gives the BitrixGPT action of a file menu its title and look. The folder list, its tile view
 * and Documents all build the item here, so the three menus cannot drift apart. The tile menu
 * prepares the same action on every opening, so applying the look again changes nothing.
 */
export function applyFileChatMenuItemLook(item: Object): Object
{
	const title = Loc.getMessage('DISK_AIASSISTANT_FILE_CHAT_MENU');
	const classes = new Set(Type.isStringFilled(item.className) ? item.className.split(' ') : []);
	classes.delete('');
	classes.add(FILE_CHAT_MENU_ITEM_CLASS);

	// An element, not markup: the menu reads the text of an element for typeahead, and the title
	// goes in as text, so nothing in the phrase can turn into markup.
	const content = Dom.create('span', {
		props: { className: `${FILE_CHAT_MENU_ITEM_CLASS}-title` },
		text: title,
	});

	return Object.assign(item, {
		text: title,
		html: content,
		className: [...classes].join(' '),
	});
}
