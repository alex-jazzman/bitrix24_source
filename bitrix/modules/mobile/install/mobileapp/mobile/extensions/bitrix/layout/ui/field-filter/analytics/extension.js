/**
 * @module layout/ui/field-filter/analytics
 */
jn.define('layout/ui/field-filter/analytics', (require, exports, module) => {
	const {
		FILTER_ANALYTICS_CATEGORY,
		FilterAnalyticsEvent,
		FilterAnalyticsElement,
		FilterAnalyticsStatus,
	} = require('layout/ui/field-filter/analytics/src/dictionary');
	const {
		FilterType,
		isCustomPresetId,
		classifyFilterType,
	} = require('layout/ui/field-filter/analytics/src/filter-type');
	const { buildFilterAnalyticsData } = require('layout/ui/field-filter/analytics/src/event-data');
	const { FieldFilterAnalytics } = require('layout/ui/field-filter/analytics/src/sender');

	/**
	 * Analytics of the unified filter: the words of the markup and the pure logic behind them. Kept
	 * apart from the drawer so that a consumer describing its context loads no UI.
	 */
	module.exports = {
		FILTER_ANALYTICS_CATEGORY,
		FilterAnalyticsEvent,
		FilterAnalyticsElement,
		FilterAnalyticsStatus,
		FilterType,
		isCustomPresetId,
		classifyFilterType,
		buildFilterAnalyticsData,
		FieldFilterAnalytics,
	};
});
