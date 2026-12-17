/**
 * @module layout/ui/banner-slot/src/analytics
 */
jn.define('layout/ui/banner-slot/src/analytics', (require, exports, module) => {
	const { AnalyticsEvent } = require('analytics');
	const { Type } = require('type');

	const BannerSlotEvent = {
		SHOWN: 'banner_shown',
		DISMISSED: 'banner_dismissed',
		CTA_CLICKED: 'banner_cta_clicked',
	};

	const ELEMENT = 'banner_slot';

	/**
	 * The events of a banner slot. The tool, the category and the section come from the banner itself, the
	 * step and the day of the portal travel in `p1` and `p2`; an analytics failure never reaches the slot.
	 */
	class BannerSlotAnalytics
	{
		/**
		 * @param {BannerSlotEventName} event
		 * @param {BannerSlotBanner} banner
		 * @return {boolean} whether the event was handed to the analytics
		 */
		static send(event, banner)
		{
			try
			{
				const { tool, category, section, step, day } = banner.analytics;

				new AnalyticsEvent({
					tool,
					category,
					event,
					type: banner.code,
					c_section: section,
					c_element: ELEMENT,
					p1: Type.isNumber(step) ? `step_${step}` : null,
					p2: Type.isNumber(day) ? `day_${day}` : null,
				}).send();

				return true;
			}
			catch (error)
			{
				console.error(error);

				return false;
			}
		}
	}

	module.exports = { BannerSlotAnalytics, BannerSlotEvent };
});
