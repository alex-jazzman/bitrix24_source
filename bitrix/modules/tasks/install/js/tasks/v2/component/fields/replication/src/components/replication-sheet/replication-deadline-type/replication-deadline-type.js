import { Type } from 'main.core';

import { HeadlineXs, TextXs } from 'ui.system.typography.vue';

import { ReplicationPeriod } from 'tasks.v2.const';
import type { TaskReplicateParams } from 'tasks.v2.model.tasks';

import { ReplicationCreateOffset } from '../replication-create-offset/replication-create-offset';
import { ReplicationSettings } from '../replication-settings/replication-settings';

import './replication-deadline-type.css';

// @vue/component
export const ReplicationDeadlineType = {
	name: 'ReplicationDeadlineType',
	components: {
		HeadlineXs,
		TextXs,
		ReplicationCreateOffset,
		ReplicationSettings,
	},
	inject: {
		replicateParams: {},
	},
	props: {
		error: {
			type: String,
			default: '',
		},
	},
	emits: ['update'],
	computed: {
		createOffset(): number
		{
			return Type.isNumber(this.replicateParams.createOffset) ? this.replicateParams.createOffset : 0;
		},
		periodIntervalDays(): number
		{
			const params = this.replicateParams;

			switch (params.period)
			{
				case ReplicationPeriod.Weekly:
					return (params.everyWeek || 1) * 7;
				case ReplicationPeriod.Monthly:
					return (params.monthlyMonthNum1 || params.monthlyMonthNum2 || 1) * 30;
				case ReplicationPeriod.Yearly:
					return 365;
				default:
					return params.everyDay || 1;
			}
		},
		showOverlapWarning(): boolean
		{
			return this.createOffset > 0 && this.createOffset >= this.periodIntervalDays;
		},
	},
	methods: {
		update(params: Partial<TaskReplicateParams>): void
		{
			this.$emit('update', params);
		},
	},
	template: `
		<div class="tasks-field-replication-deadline-type">
			<ReplicationSettings
				titleBaseKey="TASKS_V2_REPLICATION_DEADLINE_RHYTHM_EVERY"
				@update="update"
			/>
			<div class="tasks-field-replication-settings">
				<div class="tasks-field-replication-section">
					<HeadlineXs tag="h4" className="tasks-field-replication-card-title">
						{{ loc('TASKS_V2_REPLICATION_SECTION_TASK_TIME') }}
					</HeadlineXs>
					<ReplicationCreateOffset @update="update"/>
					<div v-if="showOverlapWarning" role="status" class="tasks-field-replication-deadline-type-warning">
						<TextXs>{{ loc('TASKS_V2_REPLICATION_OVERLAP_WARNING') }}</TextXs>
					</div>
				</div>
			</div>
			<div v-if="error" role="alert" class="tasks-field-replication-deadline-type-error">
				<TextXs>{{ error }}</TextXs>
			</div>
		</div>
	`,
};
