import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';

import { bucketParts, bucketTotal } from '../../../lib/bucket';

/**
 * Period-column cell: a single projection bucket (COL-01). Renders the instance count
 * (`total`) + a stacked bar by status (completed/created/planned) + a red dot on error.
 * Event-driven future (`na`) shows an "n/a" icon without a number and a reason hint
 * (AC-S-069); an empty bucket shows a dash.
 * A populated bucket is activated as a button and opens the agenda detail popup, which the
 * grid binds by delegation ({@see App.requestHoverPopup}).
 */
// @vue/component
export const ScheduleCell = {
	name: 'ReplicationScheduleCell',
	components: {
		BIcon,
	},
	props: {
		bucket: {
			/** @type Bucket { key, total, completed, created, planned, error, na, isToday } */
			type: Object,
			default: null,
		},
	},
	setup(): Object
	{
		return {
			Outline,
		};
	},
	computed: {
		isNa(): boolean
		{
			return this.bucket?.na === true;
		},
		hasError(): boolean
		{
			return (this.bucket?.error ?? 0) > 0;
		},
		total(): number
		{
			return this.bucket ? bucketTotal(this.bucket) : 0;
		},
		isEmpty(): boolean
		{
			return this.total <= 0 && !this.hasError;
		},
		isInteractive(): boolean
		{
			return !this.isNa && !this.isEmpty;
		},
		parts(): Object[]
		{
			return this.bucket ? bucketParts(this.bucket) : [];
		},
		// AC-S-069: why an event-driven type has no future schedule
		naHint(): string
		{
			return this.loc('TASKS_V2_REPLICATION_BUCKET_NA_HINT');
		},
		accessibleLabel(): string
		{
			if (this.isNa)
			{
				return this.naHint;
			}

			if (this.isEmpty)
			{
				return this.loc('TASKS_V2_REPLICATION_BUCKET_EMPTY');
			}

			if (this.total <= 0)
			{
				return this.loc('TASKS_V2_REPLICATION_BUCKET_ERROR_COUNT', {
					'#COUNT#': this.bucket?.error ?? 0,
				});
			}

			const summary = this.loc('TASKS_V2_REPLICATION_BUCKET_SUMMARY', {
				'#TOTAL#': this.total,
				'#COMPLETED#': this.bucket?.completed ?? 0,
				'#CREATED#': this.bucket?.created ?? 0,
				'#PLANNED#': this.bucket?.planned ?? 0,
			});

			if (!this.hasError)
			{
				return summary;
			}

			return `${summary}. ${this.loc('TASKS_V2_REPLICATION_BUCKET_ERROR_COUNT', {
				'#COUNT#': this.bucket?.error ?? 0,
			})}`;
		},
	},
	template: `
		<div
			class="tasks-replication-cell"
			:role="isInteractive ? 'button' : undefined"
			:tabindex="isInteractive ? 0 : undefined"
			:aria-haspopup="isInteractive ? 'dialog' : undefined"
			:aria-label="accessibleLabel"
		>
			<span v-if="isNa" class="tasks-replication-cell__na" :title="naHint">
				<BIcon
					:name="Outline.HOURGLASS"
					:size="14"
					color="var(--ui-color-base-5)"
					aria-hidden="true"
				/>
			</span>
			<span v-else-if="isEmpty" class="tasks-replication-cell__empty">—</span>
			<template v-else>
				<span class="tasks-replication-cell__num">{{ total }}</span>
				<span class="tasks-replication-cell__bar" aria-hidden="true">
					<span
						v-for="(part, index) in parts"
						:key="index"
						class="tasks-replication-cell__bar-part"
						:style="{ flexGrow: part.value, background: part.color }"
					/>
				</span>
			</template>
			<span v-if="hasError" class="tasks-replication-cell__error-dot" aria-hidden="true"/>
		</div>
	`,
};
