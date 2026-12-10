/**
 * @module background/notifications/open-invite
 */
jn.define('background/notifications/open-invite', (require, exports, module) => {
	const { BaseNotificationHandler } = require('background/notifications/base');
	const { campaignClickEvent } = require('background/notifications/campaign-analytics');
	const { NOTIFICATION_EVENTS, SUBSCRIPTION_EVENTS } = require('navigator/more-tab/meta');

	/**
	 * @class OpenInviteNotification
	 */
	class OpenInviteNotification extends BaseNotificationHandler
	{
		getNotificationType()
		{
			return 'MOBILE_OPEN_INVITE';
		}

		getNotificationEventName()
		{
			return NOTIFICATION_EVENTS.INVITE;
		}

		getSubscriptionEventName()
		{
			return SUBSCRIPTION_EVENTS.INVITE;
		}

		getAnalytics(message)
		{
			return campaignClickEvent(message, 'push_mobile_1-8d_invite', '1-8d');
		}
	}

	module.exports = {
		OpenInviteNotification,
	};
});
