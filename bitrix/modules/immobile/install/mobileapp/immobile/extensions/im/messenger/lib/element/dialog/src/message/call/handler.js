/**
 * @module im/messenger/lib/element/dialog/message/call/handler
 */
jn.define('im/messenger/lib/element/dialog/message/call/handler', (require, exports, module) => {
	const { Type } = require('type');
	const { EventType, Analytics } = require('im/messenger/const');
	const { CustomMessageHandler } = require('im/messenger/lib/element/dialog/message/custom/handler');
	const { CallMessage } = require('im/messenger/lib/element/dialog/message/call/message');
	const { CallMessageType } = require('im/messenger/lib/element/dialog/message/call/const/type');
	const { CallMessageConfiguration } = require('im/messenger/lib/element/dialog/message/call/configuration');
	const { CallManager } = require('im/messenger/lib/integration/callmobile/call-manager');

	const SYNC_PROVIDER = 'Sync';
	const ROOM_URL_PATTERN = /^https?:\/\//i;

	/**
	 * @class CallMessageHandler
	 */
	class CallMessageHandler extends CustomMessageHandler
	{
		/**
		 * @return {void}
		 */
		bindMethods()
		{
			this.messageCallTapHandler = this.messageCallTapHandler.bind(this);
		}

		/**
		 * @return {void}
		 */
		subscribeEvents()
		{
			this.dialogLocator.get('view')
				.on(EventType.dialog.messageTap, this.messageCallTapHandler)
			;
		}

		/**
		 * @return {void}
		 */
		unsubscribeEvents()
		{
			this.dialogLocator.get('view')
				.off(EventType.dialog.messageTap, this.messageCallTapHandler)
			;
		}

		/**
		 * @param messageIndex
		 * @param message
		 * @return {void}
		 */
		messageCallTapHandler(messageIndex, message)
		{
			const store = this.serviceLocator.get('core').getStore();
			const modelMessage = store.getters['messagesModel/getById'](message.id);
			if (!modelMessage.id || modelMessage.params?.componentId !== CallMessage.getComponentId())
			{
				return;
			}

			const dialog = store.getters['dialoguesModel/getByChatId'](modelMessage.chatId);
			if (!dialog)
			{
				return;
			}

			const configuration = new CallMessageConfiguration(message.id);
			const componentParams = configuration.getMessage().params.COMPONENT_PARAMS;
			if (componentParams?.provider === SYNC_PROVIDER)
			{
				this.openSyncCall(componentParams, dialog);

				return;
			}

			if (!CallManager.getInstance().hasActiveCallInDialog(dialog.dialogId))
			{
				return;
			}

			const callMessageType = configuration.getMessage().params.COMPONENT_PARAMS.messageType;
			const analyticsElement = callMessageType === CallMessageType.START
				? Analytics.Element.startMessage
				: Analytics.Element.finishMessage
			;

			CallManager.getInstance().sendAnalyticsEvent(dialog.dialogId, analyticsElement, Analytics.Section.callMessage);
			void CallManager.getInstance().createVideoCall(dialog.dialogId);
		}

		/**
		 * A message of a call of Sync (spec syncconnector 2026-10-30, section 4): the start of a group chat opens its
		 * room in the browser, anything else does nothing - this app has no web SDK of Sync, and a call of call is
		 * never started from it.
		 *
		 * @param {object} componentParams
		 * @param {object} dialog
		 * @return {void}
		 */
		openSyncCall(componentParams, dialog)
		{
			const isGroupChat = String(dialog.dialogId).startsWith('chat');
			const { messageType, roomUrl } = componentParams;
			if (
				messageType !== CallMessageType.START
				|| !isGroupChat
				|| !Type.isStringFilled(roomUrl)
				|| !ROOM_URL_PATTERN.test(roomUrl)
			)
			{
				return;
			}

			Application.openUrl(roomUrl);
		}
	}

	module.exports = {
		CallMessageHandler,
	};
});
