import { Loc, Type } from 'main.core';
import { Outline as OutlineIcons } from 'ui.icon-set.api.core';
import { type MenuItemOptions, type MenuSectionOptions } from 'ui.system.menu';

import {
	AttachType,
	ChatType,
	UserType,
	type AttachConfig,
	type AttachConfigBlock,
	type AttachImageItemConfig,
} from 'im.v2.const';
import { Core } from 'im.v2.application.core';
import { MessageMenu, type MessageMenuContext } from 'im.v2.lib.menu';
import { Notifier } from 'im.v2.lib.notifier';

import { Connector } from 'imopenlines.v2.const';
import { buildSendableImageLink } from 'imopenlines.v2.lib.utils';
import { MessageService } from 'imopenlines.v2.provider.service';
import { QuickReplyManager } from 'imopenlines.v2.lib.quick-reply';

export const isLinesMessageContext = (context: MessageMenuContext): boolean => {
	const chat = Core.getStore().getters['chats/get'](context.dialogId, true);

	return chat?.type === ChatType.lines;
};

const MenuSectionCode = {
	first: 'first',
	second: 'second',
	third: 'third',
};

const NestedMenuSectionCode = {
	first: 'first',
	second: 'second',
};

export class OpenLinesMessageMenu extends MessageMenu
{
	getMenuItems(): MenuItemOptions[]
	{
		const firstGroupItems = [
			this.getReplyItem(),
			this.getCopyItem(),
			this.getCopyFileItem(),
			this.getCopyImageLinkItem(),
			this.getForwardItem(),
			this.getDownloadFileItem(),
			this.getEditItem(),
			this.isRealMessage() ? this.getCreateTaskItem() : null,
			this.isRealMessage() ? this.getCreateMeetingItem() : null,
			this.getStartSessionItem(),
			this.getMultiDialogItem(),
			this.getMoreItem(),
		];

		const secondGroupItems = [
			this.getDeleteItem(),
			this.getSelectItem(),
		];

		return [
			...this.groupItems(firstGroupItems, MenuSectionCode.first),
			...this.groupItems(secondGroupItems, MenuSectionCode.second),
		];
	}

	getMenuGroups(): MenuSectionOptions[]
	{
		return [
			{ code: MenuSectionCode.first },
			{ code: MenuSectionCode.second },
		];
	}

	getMoreItem(): ?MenuItemOptions
	{
		if (this.isDeletedMessage() || !this.isRealMessage())
		{
			return null;
		}

		const nestedActions = [
			this.getMarkItem(),
			this.getFavoriteItem(),
			...this.getPinItems(),
			this.getSaveAsQuickReplyItem(),
		];

		const items = [
			...this.groupItems(nestedActions, NestedMenuSectionCode.first),
			...this.groupItems(this.getMarketItems(), NestedMenuSectionCode.second),
		];

		if (items.length === 0)
		{
			return null;
		}

		return {
			title: Loc.getMessage('IM_DIALOG_CHAT_MENU_MORE'),
			dataset: { testid: 'openlines-message-menu-more-item' },
			subMenu: {
				items,
				sections: this.getNestedMenuGroups(),
			},
		};
	}

	getSaveAsQuickReplyItem(): ?MenuItemOptions
	{
		if (this.isDeletedMessage() || this.context.text.trim().length === 0)
		{
			return null;
		}

		return {
			icon: OutlineIcons.STRESS,
			title: Loc.getMessage('IMOL_DIALOG_CHAT_MENU_SAVE_QUICK_REPLY'),
			dataset: { testid: 'openlines-message-menu-quick-reply-item' },
			onClick: () => {
				void QuickReplyManager.getInstance().saveFromMessage(this.context.dialogId, this.context.id).then((id) => {
					if (!id)
					{
						return;
					}

					void Core.getStore().dispatch('openLines/quickReply/update', {
						id,
						text: this.context.text,
						name: this.context.text,
						canEdit: true,
					});

					BX.UI.Notification.Center.notify({
						content: Loc.getMessage('IMOL_DIALOG_CHAT_MENU_SAVE_QUICK_REPLY_SUCCESS'),
					});
				});
			},
		};
	}

	getCopyImageLinkItem(): ?MenuItemOptions
	{
		const links = this.#getImageLinksToSend();
		if (links.length === 0)
		{
			return null;
		}

		return {
			dataset: { testid: 'imopenlines-message-menu-copy-image-link' },
			icon: OutlineIcons.LINK,
			title: Loc.getMessage('IMOL_DIALOG_CHAT_MENU_COPY_IMAGE_LINK'),
			onClick: () => {
				if (BX.clipboard?.copy(links.join('\n')))
				{
					Notifier.message.onCopyLinkComplete();
				}
			},
		};
	}

	// Images of the network channel live only in the attach: there is no file on the disk to copy.
	#getImageLinksToSend(): string[]
	{
		if (this.isDeletedMessage() || !this.#isNetworkConnector(this.context.dialogId))
		{
			return [];
		}

		const attachList: AttachConfig[] = this.context.attach ?? [];

		return attachList
			.flatMap((config: AttachConfig) => config.blocks ?? [])
			.flatMap((block: AttachConfigBlock) => block[AttachType.Image] ?? [])
			.map((image: AttachImageItemConfig) => buildSendableImageLink(image.link, image.name))
			.filter((link: string) => Type.isStringFilled(link));
	}

	getStartSessionItem(): ?MenuItemOptions
	{
		if (!this.#canShowStartSessionMenu())
		{
			return null;
		}

		return {
			icon: OutlineIcons.CLOSE_CHAT,
			title: Loc.getMessage('IMOL_DIALOG_CHAT_MENU_START_SESSION'),
			onClick: () => {
				const messageService = new MessageService();
				void messageService.startSession(this.context.dialogId, this.context.id);
			},
		};
	}

	getMultiDialogItem(): ?MenuItemOptions
	{
		const dialogId = this.context.dialogId;

		if (!this.#canShowMultiDialogMenu(dialogId))
		{
			return null;
		}

		return {
			icon: OutlineIcons.MESSAGES_MULTI,
			title: Loc.getMessage('IMOL_DIALOG_CHAT_MENU_MULTI_DIALOG'),
			dataset: { testid: 'openlines-message-menu-multi-dialog-item' },
			onClick: () => {
				const messageService = new MessageService();
				void messageService.addSession(this.context.dialogId, this.context.id);
			},
		};
	}

	#isMultiDialog(dialogId: string): boolean
	{
		const currentSession = Core.getStore().getters['openLines/currentSession/getByDialogId'](dialogId);

		return Boolean(currentSession?.multidialog);
	}

	#isNetworkConnector(dialogId: string): boolean
	{
		const currentConnector = Core.getStore().getters['openLines/connector/getByDialogId'](dialogId);

		return currentConnector?.connectorId === Connector.network;
	}

	#isMessageFromClient(): boolean
	{
		const author = Core.getStore().getters['users/get'](this.context.authorId);

		return author?.type === UserType.extranet;
	}

	#canShowMultiDialogMenu(dialogId: string): boolean
	{
		return !this.isDeletedMessage()
			&& this.#isMultiDialog(dialogId)
			&& this.#isNetworkConnector(dialogId)
			&& this.#isMessageFromClient();
	}

	#isCurrentUserExternal(): boolean
	{
		const currentUserId = this.getCurrentUserId();
		if (Core.getStore().getters['users/isGuest'](currentUserId))
		{
			return true;
		}

		const currentUser = Core.getStore().getters['users/get'](currentUserId);

		return currentUser?.type === UserType.extranet;
	}

	#isSystemMessage(): boolean
	{
		return this.context.authorId === 0;
	}

	#canShowStartSessionMenu(): boolean
	{
		return !this.isDeletedMessage()
			&& this.isRealMessage()
			&& !this.#isSystemMessage()
			&& this.#isMessageFromClient()
			&& !this.#isCurrentUserExternal();
	}
}
