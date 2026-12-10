import { Text2Xs } from 'ui.system.typography.vue';
import { defineComponent, inject } from 'ui.vue3';

import { type TaskModel } from 'tasks.v2.model.tasks';

import './list-header.css';

type ListHeaderSetup = {
	task: TaskModel,
};

// @vue/component
export const ListHeader = defineComponent({
	name: 'TasksRemindersListHeader',
	components: {
		Text2Xs,
	},
	setup(): ListHeaderSetup
	{
		return {
			task: inject<TaskModel>('task') as TaskModel,
		};
	},
	computed: {
		// The rows drop the action column under the same right, and the header has to follow:
		// a column of its own width left in place would shift the ones before it.
		hasActions(): boolean
		{
			return this.task.rights.reminder;
		},
	},
	template: `
		<div class="tasks-field-reminders-row --header" role="row">
			<div class="tasks-field-reminders-column --header --via" role="columnheader">
				<Text2Xs>{{ loc('TASKS_V2_REMINDERS_LIST_COLUMN_VIA') }}</Text2Xs>
			</div>
			<div class="tasks-field-reminders-column --header --date" role="columnheader">
				<Text2Xs>{{ loc('TASKS_V2_REMINDERS_LIST_COLUMN_DATE') }}</Text2Xs>
			</div>
			<div class="tasks-field-reminders-column --header --recipients" role="columnheader">
				<Text2Xs>{{ loc('TASKS_V2_REMINDERS_LIST_COLUMN_TO') }}</Text2Xs>
			</div>
			<div
				v-if="hasActions"
				class="tasks-field-reminders-column --header --action"
				role="columnheader"
				:aria-label="loc('TASKS_V2_REMINDERS_LIST_ACTION_EDIT') + ', ' + loc('TASKS_V2_REMINDERS_LIST_ACTION_REMOVE')"
			/>
		</div>
	`,
});
