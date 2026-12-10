import { Loc } from 'main.core';
import { type EventEmitter } from 'main.core.events';
import { Outline as OutlineIcons } from 'ui.icon-set.api.core';
import { type MenuItemOptions, type MenuSectionOptions } from 'ui.system.menu';

import { EventType, GetParameter, ThreadLinkFlag, type ApplicationContext } from 'im.v2.const';
import { Analytics } from 'im.v2.lib.analytics';
import { ThreadManager } from 'im.v2.lib.channel';
import { ChatManager } from 'im.v2.lib.chat';
import { Notifier } from 'im.v2.lib.notifier';
import { Utils } from 'im.v2.lib.utils';
import { type ImModelChat } from 'im.v2.model';
import { CommentsService, CommentSubscriptionSource } from 'im.v2.provider.service.comments';
import { MessageService } from 'im.v2.provider.service.message';

import { BaseMenu } from '../base/base';

type ThreadMenuContext = {
	dialogId: string,
};

const MenuSectionCode = {
	first: 'first',
	second: 'second',
};

/**
 * The menu of a thread as a whole - the "..." of its header on every surface a thread is shown on: the
 * docked panel, the expanded one and the panel of the sidebar. Its items address the thread itself and
 * not a single reply of it, so each of them speaks about the pair the thread hangs on: the parent chat
 * and the message the discussion grew from.
 */
export class ThreadMenu extends BaseMenu
{
	emitter: EventEmitter;
	context: ThreadMenuContext;

	constructor(applicationContext: ApplicationContext)
	{
		super();

		this.id = 'im-thread-context-menu';

		const { emitter } = applicationContext;
		this.emitter = emitter;
	}

	getMenuItems(): MenuItemOptions[]
	{
		const firstGroupItems = [
			this.getFollowItem(),
			this.getGoToMessageItem(),
			this.getMarkItem(),
			this.getCopyLinkItem(),
		];

		return [
			...this.groupItems(firstGroupItems, MenuSectionCode.first),
			...this.groupItems([this.getCopyIdItem()], MenuSectionCode.second),
		];
	}

	getMenuGroups(): MenuSectionOptions[]
	{
		return [
			{ code: MenuSectionCode.first },
			{ code: MenuSectionCode.second },
		];
	}

	/**
	 * AC-017: the item and the toggle of the header switch one state. Both read
	 * `messages/comments/isUserSubscribed` of the root post and both write through `CommentsService`,
	 * so a change made by either of them is the change the other shows.
	 */
	getFollowItem(): ?MenuItemOptions
	{
		const threadRoot = this.#getThreadRoot();
		if (!threadRoot || !ThreadManager.canSubscribe(threadRoot.parentDialogId))
		{
			return null;
		}

		const { postId } = threadRoot;
		const isSubscribed = this.store.getters['messages/comments/isUserSubscribed'](postId);

		return {
			title: isSubscribed
				? Loc.getMessage('IM_LIB_MENU_THREAD_UNFOLLOW')
				: Loc.getMessage('IM_LIB_MENU_THREAD_FOLLOW'),
			// the icon speaks of the action the item performs, not of the state it is read in: the
			// open eye offers to follow, the crossed out one offers to stop
			icon: isSubscribed ? OutlineIcons.CROSSED_EYE : OutlineIcons.OBSERVER,
			dataset: { testid: 'im-thread-menu-follow' },
			onClick: () => {
				if (isSubscribed)
				{
					CommentsService.unsubscribe(postId, CommentSubscriptionSource.threadContextMenu);

					return;
				}

				CommentsService.subscribe(postId, CommentSubscriptionSource.threadContextMenu);
			},
		};
	}

	/**
	 * The gesture out of the thread leads to the message it grew from, in the parent chat. The wording
	 * is the one the same action carries in the menu of a message - the mock-up calls it differently,
	 * but the phrase is shared with the chats and belongs to neither of them alone.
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
			dataset: { testid: 'im-thread-menu-go-to-message' },
			onClick: () => {
				Analytics.getInstance().thread.onGoToSourceMessage(this.context.dialogId);

				this.emitter.emit(EventType.dialog.goToMessageContext, {
					messageId: threadRoot.postId,
					dialogId: threadRoot.parentDialogId,
				});
			},
		};
	}

	/**
	 * AC-029: the read-later gesture of the thread as a whole. The plate of the thread lights up from
	 * the counter of the thread chat (`counters/getCounterByChatId`, `comments-panel.ts:99-101`), so the
	 * mark has to create a real unread inside the thread: marking the root post in the parent chat would
	 * light the parent feed up and leave the plate exactly as it was. `im.v2.Chat.Message.mark` is no
	 * option either - it writes `markedId` of a recent row, and a thread has none (CONTRACT-UNREAD-01).
	 * Guests are refused the gesture, the way the menu of a recent row refuses it (`recent.js:145`).
	 */
	getMarkItem(): ?MenuItemOptions
	{
		if (this.store.getters['users/isGuest'](this.getCurrentUserId()))
		{
			return null;
		}

		const { chatId }: ImModelChat = this.store.getters['chats/get'](this.context.dialogId, true);
		const messageId = this.#getMessageToUnreadFrom(chatId);
		if (!messageId)
		{
			return null;
		}

		return {
			title: Loc.getMessage('IM_LIB_MENU_UNREAD'),
			icon: OutlineIcons.NEW_MESSAGE,
			dataset: { testid: 'im-thread-menu-unread' },
			onClick: () => {
				// AC-029: the same gesture on a single reply keeps the sub-section of the menu of a
				// message; this one names the menu of the thread and speaks about the thread as a whole
				Analytics.getInstance().thread.onMark(this.context.dialogId);

				const messageService = new MessageService({ chatId });
				messageService.unreadFromMessage(messageId);
			},
		};
	}

	// LINK-01: the link names the parent chat and the root message and asks for the thread to be
	// expanded there - the same address the menu of a reply builds, because a thread has no other one.
	getCopyLinkItem(): ?MenuItemOptions
	{
		const threadRoot = this.#getThreadRoot();
		if (!threadRoot)
		{
			return null;
		}

		return {
			title: Loc.getMessage('IM_LIB_MENU_THREAD_COPY_LINK'),
			icon: OutlineIcons.LINK,
			dataset: { testid: 'im-thread-menu-copy-link' },
			onClick: () => {
				Analytics.getInstance().thread.onCopyLink(this.context.dialogId);

				const link = new URL(ChatManager.buildMessageLink(threadRoot.parentDialogId, threadRoot.postId));
				link.searchParams.set(GetParameter.openThread, ThreadLinkFlag);

				if (BX.clipboard?.copy(link.toString()))
				{
					Notifier.message.onCopyLinkComplete();
				}
			},
		};
	}

	// AC-031 offers the identifier of the thread in its sidebar; the header of the thread reaches the
	// same action without opening one. Guests are refused it, as everywhere else in the messenger.
	getCopyIdItem(): ?MenuItemOptions
	{
		if (this.store.getters['users/isGuest'](this.getCurrentUserId()))
		{
			return null;
		}

		return {
			title: Loc.getMessage('IM_LIB_MENU_THREAD_COPY_ID'),
			icon: OutlineIcons.COPY,
			dataset: { testid: 'im-thread-menu-copy-id' },
			onClick: async () => {
				Analytics.getInstance().thread.onCopyId(this.context.dialogId);

				await Utils.text.copyToClipboard(this.context.dialogId);

				Notifier.chat.onCopyIdComplete();
			},
		};
	}

	/**
	 * The reply the unread range starts at. A thread that still holds unread replies keeps its own
	 * border: marking from a later message would narrow the range and shrink the counter the plate
	 * already shows (CONTRACT-UNREAD-01). A thread read to the end takes its last foreign reply - the
	 * form the ADR names for this gesture, "the last reply becomes unread again".
	 */
	#getMessageToUnreadFrom(chatId: number): number
	{
		const firstUnread: number = this.store.getters['messages/getFirstUnread'](chatId);
		if (firstUnread > 0)
		{
			return firstUnread;
		}

		/**
		 * An own message is never sent to the server: `Unreader::unreadTo` excludes the author from the
		 * insert and refuses a range made of own messages alone with `NOTHING_TO_UNREAD`. A thread the
		 * user answered by themselves is left without the item instead of an error after the click
		 * (AC-045). The search itself belongs to the model, next to `getLastOwnMessageId` - it knows
		 * the collection and skips the drafts of the sending queue on its own.
		 */
		return this.store.getters['messages/getLastForeignMessageId'](chatId);
	}

	// Every item but the identifier and the read-later mark speaks about the pair the thread hangs on,
	// and those items are not offered while the pair is unknown - the panel outlives the loading of its
	// chat.
	#getThreadRoot(): ?{ parentDialogId: string, postId: number }
	{
		const parentChat: ?ImModelChat = this.store.getters['chats/getParent'](this.context.dialogId);
		const { chatId }: ImModelChat = this.store.getters['chats/get'](this.context.dialogId, true);
		const postId: number = this.store.getters['messages/comments/getMessageIdByChatId'](chatId);
		if (!parentChat || !postId)
		{
			return null;
		}

		return { parentDialogId: parentChat.dialogId, postId };
	}
}
