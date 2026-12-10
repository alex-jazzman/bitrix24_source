/**
 * @module im/messenger/controller/dialog/lib/header/buttons/buttons/thread-menu
 */
jn.define('im/messenger/controller/dialog/lib/header/buttons/buttons/thread-menu', (require, exports, module) => {
	const { isOnline } = require('device/connection');

	const { Type } = require('type');

	const { Icon } = require('assets/icons');
	const {
		PopupMenu,
		PopupMenuPosition,
	} = require('ui-system/popups/popup-menu');

	const { Loc } = require('im/messenger/loc');
	const {
		CommentSubscriptionSource,
		OpenDialogContextType,
		UserRole,
	} = require('im/messenger/const');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const {
		DialogHelper,
		MessageHelper,
	} = require('im/messenger/lib/helper');
	const {
		Notification,
		ToastType,
	} = require('im/messenger/lib/ui/notification');
	const { DialogTextHelper } = require('im/messenger/controller/dialog/lib/helper/text');
	const { AnalyticsService } = require('im/messenger/provider/services/analytics');
	const { Logger } = require('im/messenger/lib/logger');

	const ThreadMenuActionId = Object.freeze({
		follow: 'thread-follow',
		goToMessage: 'thread-go-to-message',
		mark: 'thread-mark',
		copyLink: 'thread-copy-link',
		copyId: 'thread-copy-id',
	});

	/**
	 * @class ThreadHeaderMenu
	 *
	 * The menu behind the "..." of the thread header. Its items address the thread as a whole and
	 * not a single reply, so each of them speaks about the pair the thread hangs on: the parent chat
	 * and the message the discussion grew from. The set repeats the web menu of the same gesture, so
	 * that one thread offers one list of actions on either surface.
	 *
	 * An item the server or the state would refuse is not drawn at all (AC-045), which is why every
	 * builder may answer null.
	 */
	class ThreadHeaderMenu
	{
		/**
		 * @param {string} dialogId
		 * @param {IServiceLocator<DialogLocatorServices>|null} dialogLocator
		 * @return {ThreadHeaderMenu}
		 */
		static create({ dialogId, dialogLocator })
		{
			return new this({ dialogId, dialogLocator });
		}

		/**
		 * @param {string} dialogId
		 * @param {IServiceLocator<DialogLocatorServices>|null} dialogLocator
		 */
		constructor({ dialogId, dialogLocator })
		{
			/** @private */
			this.dialogId = dialogId;

			/** @private */
			this.dialogLocator = dialogLocator;

			/** @private */
			this.store = serviceLocator.get('core').getStore();

			/** @private */
			this.menu = null;
		}

		/**
		 * The menu of the mock-up is a popup beside the "..." it belongs to and not a sheet from the
		 * bottom of the screen. A popup with no target of its own opens in the top right corner,
		 * which is where the button of the header stands: the native bar button is no view of the
		 * layout, so there is no ref to anchor to.
		 *
		 * @void
		 */
		open()
		{
			const items = this.getActions();
			if (!Type.isArrayFilled(items))
			{
				Logger.warn('ThreadHeaderMenu: no action is available for', this.dialogId);

				return;
			}

			this.menu = new PopupMenu({ items });

			this.menu.show({ position: PopupMenuPosition.TOP_RIGHT });
		}

		/**
		 * @private
		 * @return {Array<Object>}
		 */
		getActions()
		{
			return [
				this.getFollowAction(),
				this.getGoToMessageAction(),
				this.getMarkAction(),
				this.getCopyLinkAction(),
				this.getCopyIdAction(),
			].filter(Boolean);
		}

		/**
		 * The item and the toggle of the header switch one state: both read isUserSubscribed of the
		 * discussion and both write through the chat service, so a change made by either of them is
		 * the change the other shows (AC-017).
		 *
		 * @private
		 * @return {?Object}
		 */
		getFollowAction()
		{
			const isSubscribed = this.isUserSubscribed();

			return {
				id: ThreadMenuActionId.follow,
				testId: 'dialog-header-thread-menu-follow',
				title: isSubscribed
					? Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_HEADER_THREAD_MENU_UNFOLLOW')
					: Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_HEADER_THREAD_MENU_FOLLOW'),
				// the icon speaks of the action the item performs, not of the state it is read in:
				// the open eye offers to follow, the crossed out one offers to stop
				icon: isSubscribed ? Icon.CROSSED_EYE : Icon.OBSERVER,
				onItemSelected: () => this.toggleFollow(isSubscribed),
			};
		}

		/**
		 * The gesture out of the thread leads to the message it grew from, in the parent chat. The
		 * wording is the one the same action carries in the menu of a message: the phrase is shared
		 * with the chats and belongs to neither of them alone.
		 *
		 * @private
		 * @return {?Object}
		 */
		getGoToMessageAction()
		{
			const threadRoot = this.getThreadRoot();
			if (!threadRoot)
			{
				return null;
			}

			return {
				id: ThreadMenuActionId.goToMessage,
				testId: 'dialog-header-thread-menu-go-to-message',
				title: Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_HEADER_THREAD_MENU_GO_TO_MESSAGE'),
				icon: Icon.GO_TO_MESSAGE,
				onItemSelected: () => this.goToRootMessage(threadRoot),
			};
		}

		/**
		 * The read-later gesture of the thread as a whole (AC-029). The mark has to create a real
		 * unread inside the thread: the indicator of the discussion plate is built from the counter
		 * of the thread chat, so marking the root message in the parent chat would light the parent
		 * feed up and leave the plate exactly as it was (CONTRACT-UNREAD-01).
		 *
		 * @private
		 * @return {?Object}
		 */
		getMarkAction()
		{
			if (this.isGuest())
			{
				return null;
			}

			const messageId = this.getMessageToUnreadFrom();
			if (!messageId)
			{
				return null;
			}

			return {
				id: ThreadMenuActionId.mark,
				testId: 'dialog-header-thread-menu-mark',
				title: Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_HEADER_THREAD_MENU_MARK'),
				icon: Icon.NEW_MESSAGE,
				onItemSelected: () => this.unreadFromMessage(messageId),
			};
		}

		/**
		 * The link names the parent chat and the root message and asks for the thread to be expanded
		 * there (LINK-01). The address is built by the message helper, which already knows the form
		 * for a message inside a thread; any reply of the thread yields the same thread link, so the
		 * last one loaded is taken.
		 *
		 * @private
		 * @return {?Object}
		 */
		getCopyLinkAction()
		{
			const link = this.getLinkToThread();
			if (!Type.isStringFilled(link))
			{
				return null;
			}

			return {
				id: ThreadMenuActionId.copyLink,
				testId: 'dialog-header-thread-menu-copy-link',
				title: Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_HEADER_THREAD_MENU_COPY_LINK'),
				icon: Icon.LINK,
				onItemSelected: () => this.copyLink(link),
			};
		}

		/**
		 * @private
		 * @return {?Object}
		 */
		getCopyIdAction()
		{
			if (this.isGuest())
			{
				return null;
			}

			return {
				id: ThreadMenuActionId.copyId,
				testId: 'dialog-header-thread-menu-copy-id',
				title: Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_HEADER_THREAD_MENU_COPY_ID'),
				icon: Icon.COPY,
				onItemSelected: () => this.copyDialogId(),
			};
		}

		/**
		 * @private
		 * @param {boolean} isSubscribed
		 * @void
		 */
		toggleFollow(isSubscribed)
		{
			if (!this.checkOnline())
			{
				return;
			}

			const chatService = this.dialogLocator?.get('chat-service');
			if (!chatService)
			{
				return;
			}

			if (isSubscribed)
			{
				Notification.showToast(ToastType.unsubscribeFromComments, this.getParentWidget());
				chatService.unsubscribeFromComments(this.dialogId, CommentSubscriptionSource.threadContextMenu);

				return;
			}

			Notification.showToast(ToastType.subscribeToComments, this.getParentWidget());
			chatService.subscribeToComments(this.dialogId, CommentSubscriptionSource.threadContextMenu);
		}

		/**
		 * @private
		 * @param {{ parentDialogId: string, rootMessageId: number }} threadRoot
		 * @return {Promise}
		 */
		goToRootMessage(threadRoot)
		{
			if (!this.checkOnline())
			{
				return Promise.resolve();
			}

			AnalyticsService.getInstance().threadActionsAnalytics.sendOpenSourceMessage(this.dialogId);

			return this.dialogLocator?.get('context-manager').goToMessageContext({
				dialogId: threadRoot.parentDialogId,
				messageId: threadRoot.rootMessageId,
				context: OpenDialogContextType.sourceMessage,
			});
		}

		/**
		 * The mark service synchronizes the open dialog immediately; the chatUnread event still supplies
		 * the authoritative counter. Every refusal is shown the same way as in the menu of a single reply.
		 *
		 * @private
		 * @param {number} messageId
		 * @return {Promise}
		 */
		async unreadFromMessage(messageId)
		{
			if (!this.checkOnline())
			{
				return;
			}

			AnalyticsService.getInstance().threadActionsAnalytics.sendSeeLaterThread(this.dialogId);

			try
			{
				await this.dialogLocator?.get('mark-service')?.unreadFromMessage(messageId);
			}
			catch (error)
			{
				Logger.error('ThreadHeaderMenu.unreadFromMessage.catch:', error);
				Notification.showErrorToast();
			}
		}

		/**
		 * @private
		 * @param {string} link
		 * @void
		 */
		copyLink(link)
		{
			AnalyticsService.getInstance().threadActionsAnalytics.sendCopyThreadLink(this.dialogId);

			DialogTextHelper.copyToClipboard(
				link,
				{
					notificationText: Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_HEADER_THREAD_MENU_COPY_LINK_SUCCESS'),
					notificationIcon: Icon.LINK,
					parentWidget: this.getParentWidget(),
				},
				true,
			);
		}

		/**
		 * @private
		 * @void
		 */
		copyDialogId()
		{
			AnalyticsService.getInstance().threadActionsAnalytics.sendCopyThreadId(this.dialogId);

			DialogTextHelper.copyToClipboard(
				this.dialogId,
				{
					notificationText: Loc.getMessage('IMMOBILE_MESSENGER_DIALOG_HEADER_THREAD_MENU_COPY_ID_SUCCESS'),
					notificationIcon: Icon.COPY,
					parentWidget: this.getParentWidget(),
				},
				true,
			);
		}

		/**
		 * The reply the unread range starts at. A thread that still holds unread replies keeps its
		 * own border: marking from a later message would narrow the range and shrink the counter the
		 * plate already shows. A thread read to the end takes its last foreign reply, the form the
		 * gesture carries everywhere else: an own message is never sent to the server, so a thread
		 * the reader answered alone is left without the item instead of an error after the tap.
		 *
		 * @private
		 * @return {?number}
		 */
		getMessageToUnreadFrom()
		{
			const chatId = this.getChatId();
			if (!chatId)
			{
				return null;
			}

			const userId = serviceLocator.get('core').getUserId();
			const replies = this.store.getters['messagesModel/getByChatId'](chatId).filter((message) => {
				return Type.isNumber(message.id)
					&& message.id > 0
					&& message.authorId > 0
					&& message.authorId !== userId
					&& !MessageHelper.createByModel(message).isDeleted
				;
			});
			const dialog = this.store.getters['dialoguesModel/getByChatId'](chatId);
			const firstUnreadReply = replies.find((message) => {
				return message.id >= dialog.lastReadId && (!message.viewed || message.unread);
			});

			return firstUnreadReply?.id ?? replies[replies.length - 1]?.id ?? null;
		}

		/**
		 * @private
		 * @return {?string}
		 */
		getLinkToThread()
		{
			const chatId = this.getChatId();
			if (!chatId)
			{
				return null;
			}

			const lastMessageId = this.store.getters['messagesModel/getLastId'](chatId);
			if (!Type.isNumber(lastMessageId) || lastMessageId <= 0)
			{
				return null;
			}

			return MessageHelper.createById(lastMessageId)?.getLinkToMessage();
		}

		/**
		 * The parent chat that carries the thread and the message it hangs on. Null wherever the pair
		 * cannot be told yet: the header outlives the loading of its chat.
		 *
		 * @private
		 * @return {?{ parentDialogId: string, rootMessageId: number }}
		 */
		getThreadRoot()
		{
			const helper = DialogHelper.createByDialogId(this.dialogId);
			const settingsOwner = helper?.threadSettingsOwner;
			const rootMessageId = Number(helper?.dialogModel?.parentMessageId);
			if (!settingsOwner || !Type.isNumber(rootMessageId) || rootMessageId <= 0)
			{
				return null;
			}

			return {
				parentDialogId: settingsOwner.dialogModel.dialogId,
				rootMessageId,
			};
		}

		/**
		 * @private
		 * @return {boolean}
		 */
		isUserSubscribed()
		{
			const commentInfo = this.store.getters['commentModel/getByDialogId'](this.dialogId);
			if (Type.isPlainObject(commentInfo))
			{
				return commentInfo.isUserSubscribed === true;
			}

			// before the discussion is known the author of the root message is its only subscriber,
			// the same answer the header toggle gives in that moment
			const threadRoot = this.getThreadRoot();
			if (!threadRoot)
			{
				return false;
			}

			const messageModel = this.store.getters['messagesModel/getById'](threadRoot.rootMessageId);

			return 'id' in messageModel && messageModel.authorId === serviceLocator.get('core').getUserId();
		}

		/**
		 * @private
		 * @return {boolean}
		 */
		isGuest()
		{
			const dialog = this.store.getters['dialoguesModel/getById'](this.dialogId);

			return dialog?.role === UserRole.guest;
		}

		/**
		 * @private
		 * @return {?number}
		 */
		getChatId()
		{
			const dialog = this.store.getters['dialoguesModel/getById'](this.dialogId);
			const chatId = Number(dialog?.chatId);

			return Type.isNumber(chatId) && chatId > 0 ? chatId : null;
		}

		/**
		 * @private
		 * @return {boolean}
		 */
		checkOnline()
		{
			if (isOnline())
			{
				return true;
			}

			Notification.showOfflineToast();

			return false;
		}

		/**
		 * @private
		 * @return {Object|undefined}
		 */
		getParentWidget()
		{
			return this.dialogLocator?.get('view')?.ui;
		}
	}

	module.exports = { ThreadHeaderMenu };
});
