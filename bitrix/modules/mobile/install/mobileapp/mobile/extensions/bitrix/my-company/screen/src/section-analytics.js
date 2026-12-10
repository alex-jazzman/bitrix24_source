/**
 * @module my-company/screen/src/section-analytics
 */
jn.define('my-company/screen/src/section-analytics', (require, exports, module) => {
	const {
		Section,
		Element,
		buildViewMyCompany,
		buildClickEmployees,
		buildClickTariff,
		buildClickSubscription,
		buildClickPurchases,
		buildStartHrFlow,
		buildRequestHrData,
		buildViewHrResult,
	} = require('my-company/analytics');

	// Steps of the run of the HR flow, as the personal account card reports them.
	const HrFlowStep = {
		START: 'start',
		REQUEST: 'request',
		RESULT: 'result',
	};

	// The demo plate of the tariff block is the tariff promo, as in the menu, but of the section.
	const CARD_CLICK_EVENTS = {
		employees: {
			users: buildClickEmployees,
		},
		tariff: {
			tariff: () => buildClickTariff(Section.MY_COMPANY, Element.TARIFF_PLATE),
			demo: () => buildClickTariff(Section.MY_COMPANY, Element.TARIFF_PROMO),
			subscription: () => buildClickSubscription(Section.MY_COMPANY, Element.SUBSCRIPTION_PLATE),
		},
		purchases: buildClickPurchases,
	};

	const HR_FLOW_EVENTS = {
		[HrFlowStep.START]: buildStartHrFlow,
		[HrFlowStep.REQUEST]: buildRequestHrData,
		[HrFlowStep.RESULT]: buildViewHrResult,
	};

	/**
	 * The events of the section screen. Cards report what happened by callbacks, and this class turns
	 * those reports into the events of the section.
	 *
	 * @class SectionAnalytics
	 */
	class SectionAnalytics
	{
		/**
		 * @param {object} params
		 * @param {function(?AnalyticsDTO): void} params.send
		 */
		constructor({ send })
		{
			this.send = send;
			this.isOpenSent = false;
		}

		/**
		 * An open with no entry point (a push, an internal link) is not an event of the section.
		 *
		 * @param {{ entryPoint?: string, ahaType?: string }} [entry]
		 */
		sendOpen({ entryPoint, ahaType } = {})
		{
			if (this.isOpenSent)
			{
				return;
			}
			this.isOpenSent = true;

			this.#sendIfBuilt(buildViewMyCompany({ entryPoint, ahaType }));
		}

		/**
		 * @param {MyCompanyCardId} code
		 * @param {?string} [item] the row of the card that was tapped
		 */
		handleCardClick(code, item)
		{
			const byCard = CARD_CLICK_EVENTS[code];
			const build = typeof byCard === 'function' ? byCard : byCard?.[item];

			this.#sendIfBuilt(build?.());
		}

		/**
		 * @param {string} type
		 * @param {string} step
		 * @param {string} [status]
		 */
		handleHrFlowStep(type, step, status)
		{
			this.#sendIfBuilt(HR_FLOW_EVENTS[step]?.(type, status));
		}

		handleSubscriptionPromoOpen()
		{
			this.#sendIfBuilt(buildClickSubscription(Section.MY_COMPANY, Element.SUBSCRIPTION_PROMO));
		}

		#sendIfBuilt(dto)
		{
			if (dto)
			{
				this.send(dto);
			}
		}
	}

	module.exports = { SectionAnalytics };
});
