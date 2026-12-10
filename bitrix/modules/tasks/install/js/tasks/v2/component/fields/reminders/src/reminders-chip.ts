import { Dom } from 'main.core';
import { Chip, ChipDesign } from 'ui.system.chip.vue';
import { Outline } from 'ui.icon-set.api.vue';
import { defineComponent, inject, type Component, type PropType } from 'ui.vue3';
import 'ui.icon-set.outline';

import { type SheetBindProps } from 'tasks.v2.component.elements.bottom-sheet';
import { fieldHighlighter } from 'tasks.v2.lib.field-highlighter';
import { TaskStatus } from 'tasks.v2.const';
import { type TaskModel } from 'tasks.v2.model.tasks';

import { AsyncReminderSheet as ReminderSheet, loadReminderEditorExtension } from './lazy-components';
import { remindersMeta, type RemindersMeta } from './reminders-meta';

type RemindersChipSetup = {
	task: TaskModel,
	taskId: number,
	remindersMeta: RemindersMeta,
	Outline: typeof Outline,
};

// @vue/component
export const RemindersChip = defineComponent({
	name: 'TasksRemindersChip',
	components: {
		Chip,
		ReminderSheet,
	} as {
		Chip: typeof Chip,
		ReminderSheet: Component,
	},
	props: {
		isSheetShown: {
			type: Boolean,
			required: true,
		},
		sheetBindProps: {
			type: Object as PropType<SheetBindProps>,
			required: true,
		},
	},
	emits: ['update:isSheetShown'],
	setup(): RemindersChipSetup
	{
		return {
			task: inject<TaskModel>('task') as TaskModel,
			taskId: inject<number>('taskId') as number,
			remindersMeta,
			Outline,
		};
	},
	computed: {
		design(): string
		{
			return this.isSelected ? ChipDesign.ShadowAccent : ChipDesign.ShadowNoAccent;
		},
		isSelected(): boolean
		{
			return this.task.filledFields[remindersMeta.id];
		},
		isCompleted(): boolean
		{
			return this.task.status === TaskStatus.Completed;
		},
		opensSheet(): boolean
		{
			return !this.isSelected;
		},
	},
	watch: {
		isCompleted(completed: boolean): void
		{
			if (completed)
			{
				this.setSheetShown(false);
			}
		},
		isSheetShown(): void
		{
			this.syncAria();
		},
		opensSheet(): void
		{
			this.syncAria();
		},
	},
	mounted(): void
	{
		this.syncAria();
	},
	methods: {
		syncAria(): void
		{
			const el = (this.$refs.chip as { $el?: HTMLElement } | undefined)?.$el;
			if (!el)
			{
				return;
			}

			Dom.attr(el, 'role', 'button');
			Dom.attr(el, 'aria-haspopup', this.opensSheet ? 'dialog' : null);
			Dom.attr(el, 'aria-expanded', this.opensSheet ? String(this.isSheetShown) : null);
		},
		handleKeydown(event: KeyboardEvent): void
		{
			if (event.key !== ' ')
			{
				return;
			}

			event.preventDefault();

			void this.handleClick();
		},
		async handleClick(): Promise<void>
		{
			if (this.isSelected)
			{
				this.highlightField();

				return;
			}

			await this.openSheet();
		},
		async openSheet(): Promise<void>
		{
			await loadReminderEditorExtension();
			this.setSheetShown(true);
		},
		highlightField(): void
		{
			const root = this.$root?.$el as HTMLElement | undefined;
			if (root)
			{
				void fieldHighlighter.setContainer(root).highlight(remindersMeta.id);
			}
		},
		setSheetShown(isShown: boolean): void
		{
			this.$emit('update:isSheetShown', isShown);
		},
	},
	template: `
		<Chip
			v-if="!isCompleted && (isSelected || task.rights.reminder)"
			:design
			:icon="Outline.NOTIFICATION"
			:text="loc('TASKS_V2_REMINDERS_TITLE_CHIP')"
			:data-task-id="taskId"
			:data-task-chip-id="remindersMeta.id"
			data-testid="tasks-reminders-chip"
			ref="chip"
			@click="handleClick"
			@keydown="handleKeydown"
		/>
		<ReminderSheet
			v-if="isSheetShown && !isCompleted"
			:sheetBindProps
			@close="setSheetShown(false)"
		/>
	`,
});
