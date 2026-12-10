/**
 * @module layout/ui/field-filter/analytics/src/sender
 */
jn.define('layout/ui/field-filter/analytics/src/sender', (require, exports, module) => {
	const { Type } = require('type');
	const { AnalyticsEvent } = require('analytics');
	const {
		FilterAnalyticsEvent,
		FilterAnalyticsElement,
	} = require('layout/ui/field-filter/analytics/src/dictionary');
	const {
		buildFilterAnalyticsData,
		carriesParameters,
	} = require('layout/ui/field-filter/analytics/src/event-data');

	/**
	 * Sends the events of the filter of one list. The list describes itself through the provider at
	 * the moment of the event, so a view switched after the drawer opened is still named right.
	 * Analytics never breaks the filter: whatever the provider throws is logged and dropped.
	 *
	 * @implements {IFieldFilterAnalytics}
	 */
	class FieldFilterAnalytics
	{
		/**
		 * @param {FilterAnalyticsProvider|null} provider
		 */
		constructor(provider)
		{
			/** @type {FilterAnalyticsProvider|null} */
			this.provider = Type.isFunction(provider) ? provider : null;
		}

		/**
		 * @return {Promise<void>}
		 */
		sendView()
		{
			return this.send({
				event: FilterAnalyticsEvent.VIEW,
				element: FilterAnalyticsElement.FILTER_BUTTON,
			});
		}

		/**
		 * @param {FilterApplyAnalyticsParams} params
		 * @return {Promise<void>}
		 */
		sendApply({ filterType, sortType, status })
		{
			return this.send({
				event: FilterAnalyticsEvent.APPLY,
				element: FilterAnalyticsElement.APPLY_BUTTON,
				filterType,
				sortType,
				status,
			});
		}

		/**
		 * @param {{ status: FilterAnalyticsStatus }} params
		 * @return {Promise<void>}
		 */
		sendSave({ status })
		{
			return this.send({
				event: FilterAnalyticsEvent.SAVE,
				element: FilterAnalyticsElement.SAVE_BUTTON,
				status,
			});
		}

		/**
		 * @private
		 * @param {FilterAnalyticsDataParams} params
		 * @return {Promise<void>}
		 */
		async send(params)
		{
			if (!this.provider)
			{
				return;
			}

			try
			{
				const context = await this.provider({ withParameters: carriesParameters(params.event) });
				const data = buildFilterAnalyticsData(context, params);

				if (data !== null)
				{
					new AnalyticsEvent(data).send();
				}
			}
			catch (error)
			{
				console.error('FieldFilterAnalytics: the event is not sent', error);
			}
		}
	}

	module.exports = { FieldFilterAnalytics };
});
