/**
 * @module background/notifications/open-copilot-chat-tab
 */
jn.define('background/notifications/open-copilot-chat-tab', (require, exports, module) => {
	const { BaseNotificationHandler } = require('background/notifications/base');
	const { openMessengerTab } = require('background/notifications/messenger-tab');
	const { AnalyticsEvent } = require('analytics');

	/**
	 * @class OpenCopilotChatTabNotification
	 */
	class OpenCopilotChatTabNotification extends BaseNotificationHandler
	{
		getNotificationType()
		{
			return 'MOBILE_OPEN_COPILOT_CHAT';
		}

		handleNotificationClick(message)
		{
			this.sendAnalytics(message);

			void openMessengerTab('openCopilotTab');
		}

		getAnalytics()
		{
			return new AnalyticsEvent()
				.setEvent('push_mobile_1-8d_copilot')
				.setCategory('1-8d')
				.setTool('mobile');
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
		OpenCopilotChatTabNotification,
	};
});
