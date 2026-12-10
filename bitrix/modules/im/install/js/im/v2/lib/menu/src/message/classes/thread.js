import { Loc } from 'main.core';
import { Outline as OutlineIcons } from 'ui.icon-set.api.core';
import { type MenuItemOptions } from 'ui.system.menu';

import { EventType, GetParameter, ThreadLinkFlag } from 'im.v2.const';
import { Analytics } from 'im.v2.lib.analytics';
import { ChatManager } from 'im.v2.lib.chat';
import { Notifier } from 'im.v2.lib.notifier';
import { type ImModelChat } from 'im.v2.model';
import { MessageService } from 'im.v2.provider.service.message';

import { CommentsMessageMenu } from './comments';
import { MenuSectionCode, NestedMenuSectionCode } from './message-base';

/**
 * The menu of a reply in a thread. Inherits the discussion mechanics from the comments menu - the same
 * chat type, the same dispatch of a post above the discussion, the same forward gate - and adds the
 * actions a reply is missing (AC-033): going to the message, the read-later mark, copying the link and
 * the bulk selection.
 */
export class ThreadMessageMenu extends CommentsMessageMenu
{
	getDefaultMenuItems(): MenuItemOptions[]
	{
		const firstGroupItems = [
			this.getGoToMessageItem(),
			this.getReplyItem(),
			this.getCopyItem(),
			this.getEditItem(),
			this.getDownloadFileItem(),
			this.getForwardItem(),
			this.getAskCopilotItem(),
			this.getCreateTaskItem(),
			...this.getAdditionalItems(),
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

	// Pinning is left out on purpose: the pin panel of a thread is taken by its root message.
	getNestedItems(): MenuItemOptions[]
	{
		const firstGroupItems = [
			this.getCopyLinkItem(),
			this.getCopyFileItem(),
			this.getMarkItem(),
			this.getFavoriteItem(),
			this.getSaveToDiskItem(),
			this.getCreateMeetingItem(),
		];

		return this.groupItems(firstGroupItems, NestedMenuSectionCode.first);
	}

	/**
	 * The dispatch above is kept, so the root message of a thread collects the menu of a post of a
	 * discussion - and its channel item belongs to neither half of a thread. The wording is the one
	 * AC-006 keeps for channels alone, and the action closes the channel overlay, which the panel of a
	 * thread does not live on. Comments of a channel keep the item: only this class drops it.
	 */
	getOpenInChannelItem(): ?MenuItemOptions
	{
		return null;
	}

	/**
	 * The read-later mark of a thread. Overrides the base item rather than wrapping it, so no caller can
	 * reach the recent-based one: a thread has no recent row, and the base item would both fail on the
	 * server and read its availability from `markedId`, which stays zero here (CONTRACT-UNREAD-01).
	 * Availability repeats the base rule without that field: an own message is refused by the server,
	 * and a message that was never read has nothing to mark.
	 */
	getMarkItem(): ?MenuItemOptions
	{
		if (this.isDeletedMessage() || !this.isRealMessage() || this.isOwnMessage() || !this.context.viewed)
		{
			return null;
		}

		return {
			title: Loc.getMessage('IM_DIALOG_CHAT_MENU_MARK'),
			icon: OutlineIcons.NEW_MESSAGE,
			onClick: () => {
				Analytics.getInstance().messageContextMenu.onMark(this.context.dialogId);

				const messageService = new MessageService({ chatId: this.context.chatId });
				messageService.unreadFromMessage(this.context.id);
			},
		};
	}

	/**
	 * AC-033: from a reply the gesture leads to the message the discussion hangs on - in the wording of
	 * a thread the entries are replies and "the message" is its root. The panel floats over the parent
	 * chat, whose feed is not positioned on that message when the thread was opened from the thread
	 * list. The parent chat is the open layout, so the layout stays and its feed does the scrolling.
	 */
	getGoToMessageItem(): ?MenuItemOptions
	{
		const threadRoot = this.#getThreadRoot();
		if (!threadRoot)
		{
			return null;
		}

		return {
			title: Loc.getMessage('IM_LIB_MENU_GO_TO_MESSAGE'),
			icon: OutlineIcons.GO_TO_MESSAGE,
			onClick: () => {
				this.emitter.emit(EventType.dialog.goToMessageContext, {
					messageId: threadRoot.postId,
					dialogId: threadRoot.parentDialogId,
				});
			},
		};
	}

	/**
	 * LINK-01: the link names the parent chat and the root message of the thread and asks for the thread
	 * to be expanded there - a reply of its own is not addressable, a link to one is out of scope.
	 * `buildMessageLink` picks between the chat and the task addressing of the parent, and the flag of
	 * the thread applies over either of them.
	 */
	getCopyLinkItem(): ?MenuItemOptions
	{
		const threadRoot = this.#getThreadRoot();
		if (!threadRoot)
		{
			return null;
		}

		return {
			title: Loc.getMessage('IM_DIALOG_CHAT_MENU_COPY_LINK_MSGVER_1'),
			icon: OutlineIcons.LINK,
			onClick: () => {
				Analytics.getInstance().messageContextMenu.onCopyLink(this.context.dialogId);

				const link = new URL(ChatManager.buildMessageLink(threadRoot.parentDialogId, threadRoot.postId));
				link.searchParams.set(GetParameter.openThread, ThreadLinkFlag);

				if (BX.clipboard?.copy(link.toString()))
				{
					Notifier.message.onCopyLinkComplete();
				}
			},
		};
	}

	// Both the gesture out of the panel and the link name the same pair: the chat that carries the
	// thread and the message it hangs on. Neither item is offered while the pair is unknown.
	#getThreadRoot(): ?{ parentDialogId: string, postId: number }
	{
		const parentChat: ?ImModelChat = this.store.getters['chats/getParent'](this.context.dialogId);
		const postId: number = this.store.getters['messages/comments/getMessageIdByChatId'](this.context.chatId);
		if (!parentChat || !postId)
		{
			return null;
		}

		return { parentDialogId: parentChat.dialogId, postId };
	}
}
