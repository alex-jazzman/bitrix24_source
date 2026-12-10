/**
 * @module layout/ui/field-filter/analytics/src/dictionary
 */
jn.define('layout/ui/field-filter/analytics/src/dictionary', (require, exports, module) => {
	/**
	 * Words of the analytics markup the filter speaks. Every value keeps a single underscore: the
	 * analytics service splits the parameters by it.
	 * @type {string}
	 */
	const FILTER_ANALYTICS_CATEGORY = 'filter_operations';

	const FilterAnalyticsEvent = Object.freeze({
		VIEW: 'filter_view',
		APPLY: 'filter_apply',
		SAVE: 'filter_save',
	});

	const FilterAnalyticsElement = Object.freeze({
		FILTER_BUTTON: 'filter_button',
		APPLY_BUTTON: 'apply_button',
		SAVE_BUTTON: 'save_button',
	});

	const FilterAnalyticsStatus = Object.freeze({
		SUCCESS: 'success',
		ERROR: 'error',
	});

	module.exports = {
		FILTER_ANALYTICS_CATEGORY,
		FilterAnalyticsEvent,
		FilterAnalyticsElement,
		FilterAnalyticsStatus,
	};
});
