import
{
	Loc,
}
	from 'main.core';
import
{
	DatePeriod,
}
	from '../const';
import
{
	getDateInputValue,
}
	from '../date-periods';
export const DatePopup = {
	name: 'CrmTimelineNavigationDatePopup',
	props:
	{
		fields:
		{
			type: Object,
			default: () => (
				{}),
		},
	},
	emits: ['change'],
	data()
	{
		return {
			from: getDateInputValue(this.fields.CREATED_from),
			to: getDateInputValue(this.fields.CREATED_to),
		};
	},
	methods:
	{
		loc(code)
		{
			return Loc.getMessage(code);
		},
	},
	template: `
		<div class="crm-timeline-navigation__date-controls">
			<button type="button" @click="$emit('change', { period: DatePeriod.Last7Days })">
				{{ loc('CRM_TIMELINE_NAV_PERIOD_LAST_7_DAYS') }}
			</button>
			<label>{{ loc('CRM_TIMELINE_NAV_PERIOD_FROM') }}<input v-model="from" type="date"></label>
			<label>{{ loc('CRM_TIMELINE_NAV_PERIOD_TO') }}<input v-model="to" type="date"></label>
			<button type="button" @click="$emit('change', { from, to })">
				{{ loc('CRM_TIMELINE_NAV_PERIOD_APPLY') }}
			</button>
		</div>
	`,
	setup()
	{
		return {
			DatePeriod,
		};
	},
};
