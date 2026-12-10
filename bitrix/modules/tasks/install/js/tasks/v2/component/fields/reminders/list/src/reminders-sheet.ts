import { Button as UiButton, AirButtonStyle, ButtonColor, ButtonIcon, ButtonSize } from 'ui.vue3.components.button';
import { HeadlineMd } from 'ui.system.typography.vue';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import { LiveAnnouncer } from 'ui.a11y';
import { defineComponent, inject, type Component, type PropType } from 'ui.vue3';
import 'ui.icon-set.outline';

import { BottomSheet, type SheetBindProps } from 'tasks.v2.component.elements.bottom-sheet';
import { AsyncReminderSheet as ReminderSheet } from 'tasks.v2.component.fields.reminders';
import { remindersService } from 'tasks.v2.provider.service.reminders-service';
import { type TaskModel } from 'tasks.v2.model.tasks';

import { List } from './components/list/list';
import './reminders-sheet.css';

type RemindersSheetSetup = {
	task: TaskModel,
	taskId: number,
	AirButtonStyle: typeof AirButtonStyle,
	ButtonSize: typeof ButtonSize,
	ButtonIcon: typeof ButtonIcon,
	ButtonColor: typeof ButtonColor,
	Outline: typeof Outline,
};

type RemindersSheetData = {
	isLoading: boolean,
	isLoadError: boolean,
	isSheetShown: boolean,
	remindersNumberBeforeAdd: number,
};

// @vue/component
export const RemindersSheet = defineComponent({
	name: 'TasksRemindersSheet',
	components: {
		BIcon,
		BottomSheet,
		HeadlineMd,
		List,
		UiButton,
		ReminderSheet,
	} as {
		BIcon: typeof BIcon,
		BottomSheet: typeof BottomSheet,
		HeadlineMd: typeof HeadlineMd,
		List: Component,
		UiButton: typeof UiButton,
		ReminderSheet: Component,
	},
	props: {
		sheetBindProps: {
			type: Object as PropType<SheetBindProps>,
			required: true,
		},
	},
	emits: ['close'],
	setup(): RemindersSheetSetup
	{
		return {
			task: inject<TaskModel>('task') as TaskModel,
			taskId: inject<number>('taskId') as number,
			AirButtonStyle,
			ButtonSize,
			ButtonIcon,
			ButtonColor,
			Outline,
		};
	},
	data(): RemindersSheetData
	{
		return {
			isLoading: true,
			isLoadError: false,
			isSheetShown: false,
			remindersNumberBeforeAdd: 0,
		};
	},
	async mounted(): Promise<void>
	{
		await this.load();
	},
	methods: {
		async load(force: boolean = false): Promise<void>
		{
			this.isLoading = true;
			this.isLoadError = false;

			try
			{
				await remindersService.list(this.taskId, { force });
			}
			catch
			{
				this.isLoadError = true;
			}
			finally
			{
				this.isLoading = false;
			}
		},
		showAddSheet(): void
		{
			this.remindersNumberBeforeAdd = this.task.numberOfReminders;
			this.isSheetShown = true;
		},
		// An addition is announced from the only place that knows whether it happened: the editor
		// closes on a successful save, and by then the counter of the task is already rewritten.
		// The row count on its own says nothing — every mutation refills the whole list.
		closeAddSheet(): void
		{
			this.isSheetShown = false;

			if (this.task.numberOfReminders > this.remindersNumberBeforeAdd)
			{
				LiveAnnouncer.announce(this.loc('TASKS_V2_REMINDERS_ADDED_NOTICE'), 'polite');
			}
		},
	},
	template: `
		<BottomSheet
			:sheetBindProps
			:ariaLabel="loc('TASKS_V2_REMINDERS_TITLE_SHEET')"
			@close="$emit('close')"
		>
			<div
				class="tasks-field-reminders-sheet"
				data-testid="tasks-reminders-list-sheet"
				:aria-busy="String(isLoading)"
			>
				<div class="tasks-field-reminders-sheet-header">
					<HeadlineMd>{{ loc('TASKS_V2_REMINDERS_TITLE_SHEET') }}</HeadlineMd>
					<button
						type="button"
						class="tasks-field-reminders-sheet-close"
						data-testid="tasks-reminders-close-list-btn"
						:aria-label="loc('TASKS_V2_REMINDERS_CLOSE_ARIA_LABEL')"
						@click="$emit('close')"
					>
						<BIcon :name="Outline.CROSS_L" hoverable aria-hidden="true"/>
					</button>
				</div>
				<div class="tasks-field-reminders-sheet-content">
					<div
						v-if="isLoadError"
						class="tasks-field-reminder-error"
						role="alert"
						data-testid="tasks-reminders-load-error"
					>
						{{ loc('TASKS_V2_REMINDERS_LOAD_ERROR') }}
						<UiButton
							:text="loc('TASKS_V2_REMINDERS_RETRY')"
							:size="ButtonSize.SMALL"
							:style="AirButtonStyle.PLAIN"
							:dataset="{ testid: 'tasks-reminders-retry-btn' }"
							@click="load(true)"
						/>
					</div>
					<List
						v-else
						:numbers="task.numberOfReminders"
						:loading="isLoading"
						:sheetBindProps
					/>
				</div>
				<div
					v-if="task.rights.reminder"
					class="tasks-field-reminders-sheet-footer"
				>
					<UiButton
						:text="loc('TASKS_V2_REMINDERS_ADD')"
						:size="ButtonSize.SMALL"
						:leftIcon="ButtonIcon.ADD"
						:style="AirButtonStyle.TINTED"
						:dataset="{ testid: 'tasks-reminders-add-from-list-btn' }"
						@click="showAddSheet"
					/>
				</div>
			</div>
		</BottomSheet>
		<ReminderSheet
			v-if="isSheetShown && task.rights.reminder"
			:sheetBindProps
			@close="closeAddSheet"
		/>
	`,
});
