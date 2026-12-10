import { DateTimeFormat } from 'main.date';

import { TextSm, Text2Xs } from 'ui.system.typography.vue';

import { Period } from '../../lib/period';

/**
 * Top "Periods" row - the schedule column headers (first grid row, outside pagination).
 * Mounted on the server anchor `[data-replication-periods]`; the columns follow the same buckets
 * of the aggregate slice (`store.state.load.buckets`, API-S4) as the bottom "Workload" row and the
 * schedule cells, so the labels align with the task-instance columns.
 *
 * The label depends on the scale (day/week/month/year). A bucket carries only the `Y-m-d` key -
 * the human-readable label is built here via `main.date` (P2).
 */
// @vue/component
export const PeriodsRow = {
	name: 'ReplicationPeriodsRow',
	components: {
		TextSm,
		Text2Xs,
	},
	props: {
		store: {
			type: Object,
			required: true,
		},
	},
	computed: {
		period(): string
		{
			return this.store.state.period;
		},
		buckets(): Object[]
		{
			return this.store.state.load.buckets ?? [];
		},
		gridStyle(): Object
		{
			return {
				gridTemplateColumns: `repeat(${Math.max(this.buckets.length, 1)}, minmax(0, 1fr))`,
			};
		},
	},
	methods: {
		// key = 'Y-m-d' -> local date (midnight); used only for formatting the label
		parseKey(key: string): Date
		{
			const [year, month, day] = String(key).split('-').map((part: string) => Number.parseInt(part, 10));

			return new Date(year, (month || 1) - 1, day || 1);
		},
		// bottom (accent) line of the label
		mainLabel(bucket: Object): string
		{
			const date = this.parseKey(bucket.key);

			switch (this.period)
			{
				case Period.Month:
					return DateTimeFormat.format('M', date);
				case Period.Year:
					return DateTimeFormat.format('Y', date);
				default:
					return DateTimeFormat.format('j', date);
			}
		},
		// top (muted) context label
		captionLabel(bucket: Object): string
		{
			const date = this.parseKey(bucket.key);

			switch (this.period)
			{
				case Period.Day:
					return DateTimeFormat.format('D', date);
				case Period.Week:
					return DateTimeFormat.format('M', date);
				case Period.Month:
					return DateTimeFormat.format('Y', date);
				default:
					return '';
			}
		},
		// the schedule window starts "now", so the current period is always the first bucket
		isCurrent(index: number): boolean
		{
			return index === 0;
		},
	},
	template: `
		<div v-if="buckets.length > 0" class="tasks-replication-periods-row" :style="gridStyle">
			<div
				v-for="(bucket, index) in buckets"
				:key="bucket.key ?? index"
				class="tasks-replication-periods-row__col"
				:class="{ '--current': isCurrent(index) }"
			>
				<Text2Xs v-if="captionLabel(bucket)" class="tasks-replication-periods-row__caption">{{ captionLabel(bucket) }}</Text2Xs>
				<TextSm class="tasks-replication-periods-row__main" accent>{{ mainLabel(bucket) }}</TextSm>
			</div>
		</div>
	`,
};
