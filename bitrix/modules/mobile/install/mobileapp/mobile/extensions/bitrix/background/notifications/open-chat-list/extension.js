/**
 * @module background/notifications/open-chat-list
 */
jn.define('background/notifications/open-chat-list', (require, exports, module) => {
	const { BaseNotificationHandler } = require('background/notifications/base');
	const { openMessengerTab } = require('background/notifications/messenger-tab');
	const { campaignClickEvent } = require('background/notifications/campaign-analytics');

	/**
	 * The "message" step of the activation series: the tap opens the chat list.
	 *
	 * @class OpenChatListNotification
	 */
	class OpenChatListNotification extends BaseNotificationHandler
	{
		getNotificationType()
		{
			return 'MOBILE_OPEN_CHAT_LIST';
		}

		handleNotificationClick(message)
		{
			this.sendAnalytics(message);

			void openMessengerTab('openChatsTab');
		}

		getAnalytics(message)
		{
			return campaignClickEvent(message, 'push_mobile_1-8d_message', '1-8d');
		}

		getNotificationEventName()
		{
			return '';
		}

		getSubscriptionEventName()
		{
			return '';
		}
	}

	module.exports = {
		OpenChatListNotification,
	};
});
