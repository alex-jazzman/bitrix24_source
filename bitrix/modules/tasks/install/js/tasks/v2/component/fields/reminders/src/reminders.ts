import { hint, type HintParams } from 'ui.vue3.directives.hint';
import { TextMd } from 'ui.system.typography.vue';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import { defineComponent, inject, type Component, type PropType } from 'ui.vue3';
import 'ui.icon-set.outline';

import { type SheetBindProps } from 'tasks.v2.component.elements.bottom-sheet';
import { TaskStatus } from 'tasks.v2.const';
import { type TaskModel } from 'tasks.v2.model.tasks';

import { createReminderTooltip } from './reminder-tooltip';
import { remindersMeta, type RemindersMeta } from './reminders-meta';
import {
	AsyncRemindersSheet as RemindersSheet,
	AsyncReminderSheet as ReminderSheet,
	loadReminderEditorExtension,
} from './lazy-components';
import './reminders.css';

type RemindersSetup = {
	task: TaskModel,
	taskId: number,
	remindersMeta: RemindersMeta,
	Outline: typeof Outline,
};

type HintFactory = () => HintParams;

// @vue/component
export const Reminders = defineComponent({
	name: 'TasksReminders',
	components: {
		BIcon,
		TextMd,
		RemindersSheet,
		ReminderSheet,
	} as {
		BIcon: typeof BIcon,
		TextMd: typeof TextMd,
		RemindersSheet: typeof RemindersSheet,
		ReminderSheet: Component,
	},
	directives: { hint },
	props: {
		isSheetShown: {
			type: Boolean,
			required: true,
		},
		isListSheetShown: {
			type: Boolean,
			required: true,
		},
		sheetBindProps: {
			type: Object as PropType<SheetBindProps>,
			required: true,
		},
	},
	emits: ['update:isSheetShown', 'update:isListSheetShown'],
	setup(): RemindersSetup
	{
		return {
			task: inject<TaskModel>('task') as TaskModel,
			taskId: inject<number>('taskId') as number,
			remindersMeta,
			Outline,
		};
	},
	computed: {
		text(): string
		{
			return this.loc('TASKS_V2_REMINDERS_TITLE', {
				'#NUMBER#': this.task.numberOfReminders,
			});
		},
		readonly(): boolean
		{
			return !this.task.rights.reminder;
		},
		isCompleted(): boolean
		{
			return this.task.status === TaskStatus.Completed;
		},
		tooltip(): HintFactory
		{
			return (): HintParams => createReminderTooltip({
				text: this.loc('TASKS_V2_REMINDERS_ADD'),
				popupOptions: {
					offsetLeft: (this.$refs.add as HTMLElement).offsetWidth / 2,
				},
			});
		},
	},
	watch: {
		isCompleted(completed: boolean): void
		{
			if (completed)
			{
				this.setSheetShown(false);
				this.setListSheetShown(false);
			}
		},
	},
	methods: {
		async openSheet(): Promise<void>
		{
			await loadReminderEditorExtension();
			this.setSheetShown(true);
		},
		setSheetShown(isShown: boolean): void
		{
			this.$emit('update:isSheetShown', isShown);
		},
		setListSheetShown(isShown: boolean): void
		{
			this.$emit('update:isListSheetShown', isShown);
		},
	},
	template: `
		<div
			v-if="!isCompleted"
			class="tasks-field-reminders"
			:data-task-id="taskId"
			:data-task-field-id="remindersMeta.id"
			data-testid="tasks-reminders"
		>
			<div class="tasks-field-reminders-title">
				<button
					type="button"
					class="tasks-field-reminders-main"
					:class="{ '--readonly': readonly }"
					ref="title"
					aria-haspopup="dialog"
					:aria-expanded="isListSheetShown"
					data-testid="tasks-reminders-open-list-btn"
					@click="setListSheetShown(true)"
				>
					<BIcon :name="Outline.NOTIFICATION" aria-hidden="true"/>
					<TextMd accent>{{ text }}</TextMd>
				</button>
				<div
					v-if="!readonly"
					v-hint="tooltip"
					class="tasks-field-reminders-edit-container"
				>
					<button
						type="button"
						class="tasks-field-reminders-icon"
						ref="add"
						data-testid="tasks-reminders-add-btn"
						:aria-label="loc('TASKS_V2_REMINDERS_ADD')"
						aria-haspopup="dialog"
						:aria-expanded="isSheetShown"
						@click="openSheet"
					>
						<BIcon :name="Outline.PLUS_L" hoverable aria-hidden="true"/>
					</button>
				</div>
			</div>
		</div>
		<ReminderSheet
			v-if="isSheetShown && !isCompleted"
			:sheetBindProps
			@close="setSheetShown(false)"
		/>
		<RemindersSheet
			v-if="isListSheetShown && !isCompleted"
			:sheetBindProps
			@close="setListSheetShown(false)"
		/>
	`,
});
