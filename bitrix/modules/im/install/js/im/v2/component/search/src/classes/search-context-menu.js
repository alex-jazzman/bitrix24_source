import { Loc } from 'main.core';

import { FolderType, type ApplicationContext } from 'im.v2.const';
import { RecentMenu, BaseMenu } from 'im.v2.lib.menu';
import { type ImModelFolder } from 'im.v2.model';
import { ChatService } from 'im.v2.provider.service.chat';

import type { MenuItemOptions } from 'ui.system.menu';

import { SEARCH_OWN_POPUP_CLASS } from '../const/const';

export class SearchContextMenu extends RecentMenu
{
	static events = {
		...BaseMenu.events,
		openItem: 'openItem',
	};

	chatService: ChatService;

	constructor(applicationContext: ApplicationContext)
	{
		super(applicationContext);

		this.id = 'im-chat-search-context-menu';
		this.chatService = new ChatService();
	}

	// The popup of this menu stands outside the column of the list, and a press over it must not be read as
	// a press that ends the search: the mark is what tells it from the floating layers of the rest of the
	// portal (see `isSearchClosingClick`).
	getMenuClassName(): string
	{
		return [super.getMenuClassName(), SEARCH_OWN_POPUP_CLASS].filter(Boolean).join(' ');
	}

	getMenuItems(): MenuItemOptions | null[]
	{
		return [
			this.getOpenItem(),
			this.getOpenProfileItem(),
			this.getChatsWithUserItem(),
			this.getPinMessageItem(),
			this.getJoinItem(),
		];
	}

	getOpenItem(): MenuItemOptions
	{
		return {
			title: Loc.getMessage('IM_LIB_MENU_OPEN'),
			onClick: () => {
				this.emit(SearchContextMenu.events.openItem, { dialogId: this.context.dialogId });
				this.menuInstance.close();
			},
		};
	}

	// The search of a personal folder is not bound by that folder: its container asks for
	// `searchFolderEligible` - the chat types a folder accepts - and not for `searchFolderId`, the
	// composition of the folder itself (list/container/folder/src/personal/folder-container.js). Results
	// therefore hold chats the folder does not contain, and one gesture would mean "pin here" for one
	// result and "pin in the main list" for the next. The folder type is how that scope is recognized,
	// not the reason.
	getPinMessageItem(): ?MenuItemOptions
	{
		const folder: ?ImModelFolder = this.store.getters['recent/folders/getById'](this.context.folderId);
		if (folder?.type === FolderType.personal)
		{
			return null;
		}

		return super.getPinMessageItem();
	}

	getJoinItem(): ?MenuItemOptions
	{
		const { dialogId } = this.context;
		if (!this.isGuestRole())
		{
			return null;
		}

		let title = Loc.getMessage('IM_SEARCH_ITEM_JOIN_TO_CHAT');
		if (this.isChannel())
		{
			title = Loc.getMessage('IM_SEARCH_ITEM_JOIN_TO_CHANNEL');
		}

		return {
			title,
			onClick: () => {
				this.chatService.joinChat(dialogId);
				this.menuInstance.close();
			},
		};
	}
}
