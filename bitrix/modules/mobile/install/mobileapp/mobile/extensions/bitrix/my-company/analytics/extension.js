/**
 * @module my-company/analytics
 */
jn.define('my-company/analytics', (require, exports, module) => {
	const events = require('my-company/analytics/src/events');
	const { MenuAnalytics, isMenuOnScreen } = require('my-company/analytics/src/menu-analytics');
	const {
		resolveMenuEntry,
		setActiveAhaMoment,
		clearActiveAhaMoment,
	} = require('my-company/analytics/src/entry-attribution');

	/**
	 * The only place the events of the section are sent from. `analytics` is required on the call so that
	 * the catalog itself stays free of it.
	 *
	 * @param {?AnalyticsDTO} dto
	 */
	const sendMyCompanyEvent = (dto) => {
		if (!dto)
		{
			return;
		}

		const { AnalyticsEvent } = require('analytics');

		new AnalyticsEvent(dto).send();
	};

	/**
	 * @param {object} params
	 * @param {function(): boolean} params.isMenuVisible
	 * @return {MenuAnalytics}
	 */
	const createMenuAnalytics = ({ isMenuVisible }) => new MenuAnalytics({
		send: sendMyCompanyEvent,
		isMenuVisible,
	});

	module.exports = {
		...events,
		sendMyCompanyEvent,
		createMenuAnalytics,
		isMenuOnScreen,
		resolveMenuEntry,
		setActiveAhaMoment,
		clearActiveAhaMoment,
	};
});
