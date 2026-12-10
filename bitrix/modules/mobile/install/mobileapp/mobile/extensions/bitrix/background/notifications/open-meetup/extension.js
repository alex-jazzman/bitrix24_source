/**
 * @module background/notifications/open-meetup
 */
jn.define('background/notifications/open-meetup', (require, exports, module) => {
	const { BaseNotificationHandler } = require('background/notifications/base');
	const { campaignClickEvent } = require('background/notifications/campaign-analytics');
	const { NOTIFICATION_EVENTS, SUBSCRIPTION_EVENTS } = require('navigator/more-tab/meta');

	/**
	 * The meetup final: opens the More menu, where the meetup banner awaits the user. The
	 * highlight of that banner arrives together with the banners themselves, which is a task of
	 * the menu team; until then the tap brings the section up and reports the analytics.
	 *
	 * @class OpenMeetupNotification
	 */
	class OpenMeetupNotification extends BaseNotificationHandler
	{
		getNotificationType()
		{
			return 'MOBILE_OPEN_MEETUP';
		}

		getNotificationEventName()
		{
			return NOTIFICATION_EVENTS.MEETUP;
		}

		getSubscriptionEventName()
		{
			return SUBSCRIPTION_EVENTS.MEETUP;
		}

		getAnalytics(message)
		{
			return campaignClickEvent(message, 'push_mobile_1-8d_meetup', '1-8d');
		}
	}

	module.exports = {
		OpenMeetupNotification,
	};
});
