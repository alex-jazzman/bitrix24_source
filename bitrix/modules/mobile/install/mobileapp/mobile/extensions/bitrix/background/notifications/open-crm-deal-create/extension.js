/**
 * @module background/notifications/open-crm-deal-create
 */
jn.define('background/notifications/open-crm-deal-create', (require, exports, module) => {
	const { BaseNotificationHandler } = require('background/notifications/base');
	const { campaignClickEvent } = require('background/notifications/campaign-analytics');
	const { requireLazyBatch } = require('require-lazy');

	/**
	 * The "create a deal" step of the activation series: the tap opens the deal create form
	 * rather than the deal list - the push calls to create, and that is where it leads.
	 *
	 * The form is opened by the CRM module itself: `EntityDetailOpener` checks the availability
	 * of the entity type and shows the plan restriction on its own. The module may be absent
	 * from the portal - the lazy load is then rejected and the tap does nothing but write the
	 * reason to the log.
	 *
	 * @class OpenCrmDealCreateNotification
	 */
	class OpenCrmDealCreateNotification extends BaseNotificationHandler
	{
		getNotificationType()
		{
			return 'MOBILE_OPEN_CRM_DEAL_CREATE';
		}

		handleNotificationClick(message)
		{
			this.sendAnalytics(message);

			void this.openDealCreation();
		}

		async openDealCreation()
		{
			// requireLazyBatch leaves a failed import out of its Map - and a loading indicator
			// the user cancelled looks exactly the same from here
			const extensions = await requireLazyBatch(['crm:entity-detail/opener', 'crm:type']);
			const { EntityDetailOpener } = extensions?.get('crm:entity-detail/opener') ?? {};
			const { TypeId } = extensions?.get('crm:type') ?? {};
			if (!EntityDetailOpener || !TypeId)
			{
				console.error('MOBILE_OPEN_CRM_DEAL_CREATE: the crm modules did not load, or the user cancelled');

				return;
			}

			// No cold-start retry here, unlike the task step: `EntityDetailOpener.open()` returns
			// nothing and ends its own chain with a catch that logs and shows an alert, so a failed
			// open is neither observable from here nor silent for the user. Retrying it would need
			// the opener to hand back its promise - a change in `crmmobile`.
			//
			EntityDetailOpener.open({
				// no entityId in the payload is what makes it the create form rather than a card
				payload: { entityTypeId: TypeId.Deal },
				// the handler lives in the `background` component, which has no stack of its own:
				// a form opened from here goes where nobody sees it, and the native side reports
				// nothing at all - the tap simply does nothing
				canOpenInDefault: true,
			});
		}

		getAnalytics(message)
		{
			return campaignClickEvent(message, 'push_mobile_1-8d_crm', '1-8d');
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
		OpenCrmDealCreateNotification,
	};
});
