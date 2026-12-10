/**
 * @module background/notifications/campaign-analytics
 */
jn.define('background/notifications/campaign-analytics', (require, exports, module) => {
	const { AnalyticsEvent } = require('analytics');
	const { Type } = require('type');

	/**
	 * Click event of a campaign push. The code and the category are authored in the campaign
	 * document and travel with the push itself: only the document knows its own series token
	 * and its own names for the steps (the help final is `help` there and `implementation_help`
	 * in the code). A click reported under a code the client invented cannot be joined to the
	 * send it is counted against.
	 *
	 * A push without that field belongs to the legacy series of a region: the event of the
	 * handler itself is used then.
	 *
	 * @param {object} message
	 * @param {string} fallbackEvent
	 * @param {string} fallbackCategory
	 * @return {AnalyticsEvent}
	 */
	function campaignClickEvent(message, fallbackEvent, fallbackCategory)
	{
		const declared = message?.payload?.analytics;
		const event = Type.isStringFilled(declared?.event) ? declared.event : fallbackEvent;
		const category = Type.isStringFilled(declared?.category) ? declared.category : fallbackCategory;

		return new AnalyticsEvent()
			.setEvent(event)
			.setCategory(category)
			.setTool('mobile');
	}

	module.exports = {
		campaignClickEvent,
	};
});
