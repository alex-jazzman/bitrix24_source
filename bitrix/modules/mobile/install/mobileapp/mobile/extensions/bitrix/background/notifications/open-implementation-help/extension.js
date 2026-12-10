/**
 * @module background/notifications/open-implementation-help
 */
jn.define('background/notifications/open-implementation-help', (require, exports, module) => {
	const { BaseNotificationHandler } = require('background/notifications/base');
	const { campaignClickEvent } = require('background/notifications/campaign-analytics');
	const { NOTIFICATION_EVENTS, SUBSCRIPTION_EVENTS } = require('navigator/more-tab/meta');
	const { requireLazy } = require('require-lazy');
	const { openOnColdStart } = require('background/notifications/cold-start-open');

	/**
	 * The implementation-help final leads to the implementation specialists card, which lives
	 * in the "My company" section.
	 *
	 * The card is named by the campaign document and arrives in the payload of the push: the
	 * client cannot guess it, and a tap that merely brings the section up leaves the user
	 * looking for the card. When the document names none, the previous behaviour stands - the
	 * More-menu event, like the other finals.
	 *
	 * @class OpenImplementationHelpNotification
	 */
	class OpenImplementationHelpNotification extends BaseNotificationHandler
	{
		getNotificationType()
		{
			return 'MOBILE_OPEN_IMPLEMENTATION_HELP';
		}

		handleNotificationClick(message)
		{
			const target = message?.payload?.deeplink?.menuItemId;
			if (!target)
			{
				super.handleNotificationClick(message);

				return;
			}

			this.sendAnalytics(message);

			void this.openCompanySection(message?.payload?.deeplink);
		}

		/**
		 * @param {{menuItemId: string, highlight: boolean}} deeplink
		 */
		async openCompanySection(deeplink)
		{
			// requireLazy answers a failed import - and a loading indicator the user cancelled -
			// with undefined rather than with a rejection, so the two are one answer here
			const { MyCompany } = await requireLazy('my-company') ?? {};
			if (!MyCompany)
			{
				console.error('MOBILE_OPEN_IMPLEMENTATION_HELP: my-company did not load, or the user cancelled');

				return;
			}

			await openOnColdStart(
				() => MyCompany.open({
					highlight: deeplink.highlight === true ? deeplink.menuItemId : undefined,
					// the handler lives in the `background` component, which has no stack of its
					// own: a section opened from here goes where nobody sees it, and the native
					// side reports nothing at all - the tap simply does nothing
					canOpenInDefault: true,
				}),
				'MOBILE_OPEN_IMPLEMENTATION_HELP',
			);
		}

		getNotificationEventName()
		{
			return NOTIFICATION_EVENTS.IMPLEMENTATION_HELP;
		}

		getSubscriptionEventName()
		{
			return SUBSCRIPTION_EVENTS.IMPLEMENTATION_HELP;
		}

		getAnalytics(message)
		{
			return campaignClickEvent(message, 'push_mobile_1-8d_implementation_help', '1-8d');
		}
	}

	module.exports = {
		OpenImplementationHelpNotification,
	};
});
