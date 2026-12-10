/**
 * @module im/messenger/controller/sidebar-v2/user-actions/chat
 */
jn.define('im/messenger/controller/sidebar-v2/user-actions/chat', (require, exports, module) => {
	const { Type } = require('type');
	const { ChatService } = require('im/messenger/provider/services/chat');
	const { AnalyticsService } = require('im/messenger/provider/services/analytics');
	const { ClearChatHistory } = require('im/messenger/lib/clear-history');
	const { getLogger } = require('im/messenger/lib/logger');
	const { showClearHistoryChatAlert } = require('im/messenger/lib/ui/alert');
	const { Notification, ToastType } = require('im/messenger/lib/ui/notification');
	const { ChatDeletionOrigin, ChatDeletionReason } = require('im/messenger/application/lib/chat-deletion-manager');
	const {
		resolveDeleteDialogConfirmFn,
		resolveDeleteDialogToastType,
	} = require('im/messenger/controller/sidebar-v2/user-actions/alerts');
	const { SIDEBAR_DEFAULT_TOAST_OFFSET } = require('im/messenger/controller/sidebar-v2/const');

	const analyticsService = AnalyticsService.getInstance();
	const logger = getLogger('SidebarV2.UserActions.Chat');

	/**
	 * @param {Object} params
	 * @param {DialogId} params.dialogId
	 * @param {boolean} params.forAll
	 */
	function onClearHistoryChat({ dialogId, forAll })
	{
		showClearHistoryChatAlert({
			forAll,
			deleteCallback: () => onClearHistoryChatConfirmed(dialogId, forAll),
		});
	}

	/**
	 * @param {DialogId} dialogId
	 * @param {boolean} forAll
	 * @return {Promise<void>}
	 */
	async function onClearHistoryChatConfirmed(dialogId, forAll)
	{
		const { serviceLocator } = require('im/messenger/lib/di/service-locator');

		try
		{
			// the border of the local clear, taken before the request: the pull event of the same
			// cleanup brings the server one right after and finishes whatever arrived in between
			const dialog = serviceLocator.get('core').getStore().getters['dialoguesModel/getById'](dialogId);
			const lastMessageId = dialog?.lastMessageId;

			const chatService = new ChatService();
			if (forAll)
			{
				await chatService.clearChatHistoryForAll(dialogId);
			}
			else
			{
				await chatService.clearChatHistoryForSelf(dialogId);
			}

			// Without a border the local clear empties the whole chat, and a chat with no message the
			// app knows of has no border to take: a chat the server finds empty too is answered without
			// a cleanup and without an event, so a message that arrived during the request would be the
			// only thing the clear removes. A cleanup the server did run brings its own border by the event.
			if (Type.isNumber(lastMessageId) && lastMessageId > 0)
			{
				await ClearChatHistory.clear(dialogId, lastMessageId);
			}

			Notification.showToast(ToastType.clearMessagesHistory);
		}
		catch (error)
		{
			logger.error('onClearHistoryChat.error', error);
			Notification.showErrorToast({ offset: SIDEBAR_DEFAULT_TOAST_OFFSET });
		}
	}

	function onDeleteChat(dialogId, { onError } = {})
	{
		analyticsService.sendChatDeletePopupShown({ dialogId });

		const confirm = resolveDeleteDialogConfirmFn(dialogId);

		confirm({
			deleteCallback: () => onDeleteChatConfirmed(dialogId, onError),
			cancelCallback: () => {
				analyticsService.sendChatDeleteCanceled({ dialogId });
			},
		});
	}

	async function onDeleteChatConfirmed(dialogId, onError)
	{
		analyticsService.sendChatDeleteConfirmed({ dialogId });

		const { serviceLocator } = require('im/messenger/lib/di/service-locator');
		const toastType = resolveDeleteDialogToastType(dialogId);

		try
		{
			await (new ChatService()).deleteChat(dialogId);

			await serviceLocator.get('chat-deletion-manager').delete({
				dialogId,
				origin: ChatDeletionOrigin.local,
				reason: ChatDeletionReason.delete,
			});

			Notification.showToast(toastType);
		}
		catch (error)
		{
			logger.error(error);
			if (typeof onError === 'function')
			{
				onError(error);
			}
			else
			{
				Notification.showErrorToast({ offset: SIDEBAR_DEFAULT_TOAST_OFFSET });
			}
		}
	}

	module.exports = { onDeleteChat, onClearHistoryChat, onClearHistoryChatConfirmed };
});
