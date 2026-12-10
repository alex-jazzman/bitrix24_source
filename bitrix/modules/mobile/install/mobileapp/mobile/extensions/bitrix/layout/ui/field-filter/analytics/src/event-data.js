/**
 * @module layout/ui/field-filter/analytics/src/event-data
 */
jn.define('layout/ui/field-filter/analytics/src/event-data', (require, exports, module) => {
	const { Type } = require('type');
	const { pickBy } = require('utils/object');
	const {
		FILTER_ANALYTICS_CATEGORY,
		FilterAnalyticsEvent,
	} = require('layout/ui/field-filter/analytics/src/dictionary');

	/**
	 * @param {FilterAnalyticsContext} context
	 * @param {string|null|undefined} sortType
	 * @return {string|null}
	 */
	const resolveSortCode = (context, sortType) => {
		const { sortCodes, sortCode } = context;
		const mapped = (
			Type.isStringFilled(sortType) && Type.isPlainObject(sortCodes) && Object.hasOwn(sortCodes, sortType)
				? sortCodes[sortType]
				: null
		);

		return mapped ?? sortCode ?? null;
	};

	/**
	 * The parameters travel with `filter_apply` alone.
	 *
	 * @param {FilterAnalyticsEventType} event
	 * @return {boolean}
	 */
	const carriesParameters = (event) => event === FilterAnalyticsEvent.APPLY;

	/**
	 * The event of the filter in the words of the analytics markup. The parameters travel with
	 * `filter_apply` alone; nothing of the preset itself - its id, its name - is ever put in.
	 *
	 * @param {FilterAnalyticsContext|null} context
	 * @param {FilterAnalyticsDataParams} params
	 * @return {AnalyticsDTO|null} null when the list gives no context
	 */
	const buildFilterAnalyticsData = (context, params) => {
		if (!Type.isPlainObject(context))
		{
			return null;
		}

		const { event, element, filterType, sortType, status } = params;
		const parameters = (
			carriesParameters(event)
				? { p1: context.p1, p2: filterType, p3: resolveSortCode(context, sortType) }
				: {}
		);

		return {
			tool: context.tool,
			category: FILTER_ANALYTICS_CATEGORY,
			event,
			// an empty field is left out of the event, not sent as an empty string
			...pickBy({
				c_section: context.section,
				c_sub_section: context.subSection,
				c_element: element,
				status,
				...parameters,
			}, (value) => Type.isStringFilled(value)),
		};
	};

	module.exports = { buildFilterAnalyticsData, carriesParameters };
});
