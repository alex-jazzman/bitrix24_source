import { Text } from 'main.core';
import { RichLoc } from 'ui.vue3.components.rich-loc';
import { Button as UiButton, AirButtonStyle, ButtonSize } from 'ui.vue3.components.button';
import { BInput } from 'ui.system.input.vue';
import { HeadlineMd, TextMd, TextXs } from 'ui.system.typography.vue';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';

import { Core } from 'tasks.v2.core';
import { CardType, GroupType, Model, TaskField } from 'tasks.v2.const';
import { analytics } from 'tasks.v2.lib.analytics';
import { restoreOpenerFocus, type Item } from 'tasks.v2.lib.entity-selector-dialog';
import { relationError } from 'tasks.v2.lib.relation-error';
import { ganttDialog } from 'tasks.v2.lib.relation-tasks-dialog';
import { ganttService } from 'tasks.v2.provider.service.relation-service';
import { taskService } from 'tasks.v2.provider.service.task-service';

import { GanttMenu } from './gantt-menu';
import './gantt-popup.css';

export const ganttPopupTaskFieldSelector = '[data-gantt-popup-task-field]';

// @vue/component
export const GanttPopupContent = {
	components: {
		RichLoc,
		UiButton,
		BIcon,
		BInput,
		HeadlineMd,
		TextMd,
		TextXs,
		GanttMenu,
	},
	inject: {
		// The popup is also mounted as a standalone app by GanttPopupApi, which provides nothing.
		analytics: { default: () => ({}) },
		cardType: { default: CardType.Full },
		embedded: { default: false },
	},
	props: {
		taskId: {
			type: [Number, String],
			required: true,
		},
		close: {
			type: Function,
			required: true,
		},
		freeze: {
			type: Function,
			required: true,
		},
		unfreeze: {
			type: Function,
			required: true,
		},
		updated: {
			type: Function,
			default: null,
		},
	},
	setup(): Object
	{
		return {
			AirButtonStyle,
			ButtonSize,
			Outline,
		};
	},
	data(): Object
	{
		return {
			task: null,
			type: 'finish_start',
			taskDialogId: `tasks-v2-gantt-popup-task-dialog-${Text.getRandom(8).toLowerCase()}`,
			typeMenuId: `tasks-v2-gantt-popup-type-menu-${Text.getRandom(8).toLowerCase()}`,
			taskErrorId: `tasks-v2-gantt-popup-task-error-${Text.getRandom(8).toLowerCase()}`,
			isDialogShown: false,
			isMenuShown: false,
			error: null,
		};
	},
	computed: {
		taskAriaLabel(): string
		{
			if (!this.task)
			{
				return this.loc('TASKS_V2_GANTT_POPUP_TASK');
			}

			return this.loc('TASKS_V2_GANTT_POPUP_TASK_ARIA_LABEL', {
				'#VALUE#': this.task.title,
			});
		},
		typeTitle(): string
		{
			return {
				finish_start: this.loc('TASKS_V2_GANTT_FINISH_START'),
				start_start: this.loc('TASKS_V2_GANTT_START_START'),
				start_finish: this.loc('TASKS_V2_GANTT_START_FINISH'),
				finish_finish: this.loc('TASKS_V2_GANTT_FINISH_FINISH'),
			}[this.type];
		},
		typeAriaLabel(): string
		{
			return this.loc('TASKS_V2_GANTT_POPUP_TYPE_ARIA_LABEL', {
				'#VALUE#': this.typeTitle,
			});
		},
	},
	mounted(): void
	{
		this.syncFieldAccessibility();
	},
	updated(): void
	{
		this.syncFieldAccessibility();
	},
	beforeUnmount(): void
	{
		this.handleClose = null;
		if (this.isDialogShown)
		{
			this.isDialogShown = false;
			ganttDialog.dialog.hide();
		}
	},
	methods: {
		showDialog(): void
		{
			if (this.isDialogShown)
			{
				return;
			}

			this.isDialogShown = true;
			this.freeze();
			this.handleClose = this.handleDialogClose;
			ganttDialog.show({
				targetNode: this.$refs.task.$el,
				targetContainer: this.$refs.task.$el.closest('body'),
				taskId: this.taskId,
				ids: this.task ? [this.task.id] : [],
				analyticsContext: {
					params: this.analytics,
					cardType: this.cardType,
					embedded: this.embedded,
				},
				onClose: (items: Item[]) => this.handleClose?.(items[0]),
			});
			ganttDialog.dialog.getPopup().getPopupContainer().id = this.taskDialogId;
		},
		clearTask(): void
		{
			const taskField = this.$refs.task.$el;
			this.handleClose = null;
			this.task = null;
			this.error = null;
			this.$nextTick(() => taskField.focus());
		},
		handleDialogClose(item: Item): void
		{
			const taskField = this.$refs.task?.$el;
			if (!taskField)
			{
				return;
			}

			this.isDialogShown = false;
			this.unfreeze();
			restoreOpenerFocus(taskField);
			if (this.task && item && this.task.id === item.getId())
			{
				return;
			}

			this.task = item ? { id: item.getId(), title: item.getTitle() } : null;

			this.error = null;
			if (this.task)
			{
				void this.checkDependence(this.task.id);
			}
		},
		showMenu(): void
		{
			if (this.isMenuShown)
			{
				return;
			}

			this.isMenuShown = true;
			this.freeze();
		},
		hideMenu(): void
		{
			this.isMenuShown = false;
			this.unfreeze();
		},
		showHelpDesk(): void
		{
			top.BX.Helper.show('redirect=detail&code=18127718');
		},
		handleTaskKeyDown(event: KeyboardEvent): void
		{
			if (!['Enter', ' ', 'ArrowDown'].includes(event.key))
			{
				return;
			}

			event.preventDefault();
			this.showDialog();
		},
		handleTypeKeyDown(event: KeyboardEvent): void
		{
			if (!['Enter', ' ', 'ArrowDown'].includes(event.key))
			{
				return;
			}

			event.preventDefault();
			this.showMenu();
		},
		syncFieldAccessibility(): void
		{
			this.syncField(this.$refs.task, this.taskAriaLabel);
			this.syncField(this.$refs.type, this.typeAriaLabel);

			const error = this.$refs.task.$el.querySelector('.ui-system-input-label.--error');
			if (error)
			{
				error.id = this.taskErrorId;
			}
		},
		syncField(field: Object, ariaLabel: string): void
		{
			field.$el.setAttribute('aria-label', ariaLabel);
			field.$refs.input.setAttribute('tabindex', '-1');
		},
		async checkDependence(dependentId: number): Promise<void>
		{
			this.error = await ganttService.checkDependence({
				taskId: this.taskId,
				dependentId,
			});
		},
		async handleAdd(): Promise<void>
		{
			this.close();

			const error = await ganttService.addDependence({
				taskId: this.taskId,
				dependentId: this.task.id,
				type: this.type,
			});

			this.sendAnalytics(!error);

			if (error)
			{
				void relationError.setTaskId(this.taskId).showError(error, TaskField.Gantt);

				return;
			}

			this.updated?.();
		},
		// The component `task` is the dependent task, so the counters come from the store.
		sendAnalytics(isSuccess: boolean): void
		{
			const task = taskService.getStoreTask(this.taskId);
			const group = Core.getStore().getters[`${Model.Groups}/getById`](task?.groupId);

			analytics.sendGanttAdd(this.analytics, {
				cardType: this.cardType,
				embedded: this.embedded,
				isSuccess,
				taskId: this.taskId,
				viewersCount: task?.auditorsIds?.length ?? 0,
				coexecutorsCount: task?.accomplicesIds?.length ?? 0,
				collabId: group?.type === GroupType.Collab ? group.id : null,
			});
		},
	},
	template: `
		<div class="tasks-field-gantt-popup" :data-testid="'tasks-gantt-popup-content-' + taskId">
			<div class="tasks-field-gantt-popup-header">
				<HeadlineMd>{{ loc('TASKS_V2_GANTT_POPUP_TITLE') }}</HeadlineMd>
				<button
					type="button"
					class="tasks-field-gantt-popup-icon-button"
					:data-testid="'tasks-gantt-popup-close-btn-' + taskId"
					:aria-label="loc('TASKS_V2_GANTT_POPUP_CLOSE_ARIA_LABEL')"
					@click="close"
				>
					<BIcon :name="Outline.CROSS_L" hoverable aria-hidden="true"/>
				</button>
			</div>
			<TextMd className="tasks-field-gantt-popup-description">
				<RichLoc :text="loc('TASKS_V2_GANTT_POPUP_DESCRIPTION')" placeholder="[helpdesk]">
					<template #helpdesk="{ text }">
						<button
							type="button"
							class="tasks-field-gantt-popup-description-help"
							:data-testid="'tasks-gantt-popup-help-btn-' + taskId"
							@click="showHelpDesk"
						>
							<BIcon :name="Outline.KNOWLEDGE_BASE" aria-hidden="true"/>
							<TextXs>{{ text }}</TextXs>
						</button>
					</template>
				</RichLoc>
			</TextMd>
			<div class="tasks-field-gantt-popup-task-field">
				<BInput
					:modelValue="task?.title ?? ''"
					:label="loc('TASKS_V2_GANTT_POPUP_TASK')"
					:ariaLabel="taskAriaLabel"
					dropdown
					clickable
					:error
					ref="task"
					:data-testid="'tasks-gantt-popup-task-field-' + taskId"
					role="combobox"
					aria-haspopup="dialog"
					:aria-expanded="String(isDialogShown)"
					:aria-controls="taskDialogId"
					tabindex="0"
					:data-gantt-popup-task-field="true"
					:aria-invalid="error ? 'true' : null"
					:aria-describedby="error ? taskErrorId : null"
					@click="showDialog"
					@keydown="handleTaskKeyDown"
				/>
				<button
					v-if="task"
					type="button"
					class="tasks-field-gantt-popup-task-clear"
					:data-testid="'tasks-gantt-popup-task-clear-btn-' + taskId"
					:aria-label="loc('TASKS_V2_GANTT_POPUP_TASK_CLEAR_ARIA_LABEL')"
					@click="clearTask"
				>
					<BIcon :name="Outline.CROSS_L" aria-hidden="true"/>
				</button>
			</div>
			<BInput
				:modelValue="typeTitle"
				:label="loc('TASKS_V2_GANTT_POPUP_TYPE')"
				:ariaLabel="typeAriaLabel"
				dropdown
				clickable
				:active="isMenuShown"
				ref="type"
				:data-testid="'tasks-gantt-popup-type-field-' + taskId"
				role="combobox"
				aria-haspopup="menu"
				aria-expanded="false"
				:aria-controls="typeMenuId"
				tabindex="0"
				:data-gantt-popup-type-field="true"
				@click="showMenu"
				@keydown="handleTypeKeyDown"
			/>
			<div class="tasks-field-gantt-popup-buttons">
				<UiButton
					:text="loc('TASKS_V2_GANTT_POPUP_ADD')"
					:style="AirButtonStyle.PRIMARY"
					:size="ButtonSize.LARGE"
					:disabled="Boolean(!task || error)"
					:data-testid="'tasks-gantt-popup-add-btn-' + taskId"
					@click="handleAdd"
				/>
				<UiButton
					:text="loc('TASKS_V2_GANTT_POPUP_CANCEL')"
					:style="AirButtonStyle.OUTLINE"
					:size="ButtonSize.LARGE"
					:data-testid="'tasks-gantt-popup-cancel-btn-' + taskId"
					@click="close"
				/>
			</div>
		</div>
		<GanttMenu
			v-if="isMenuShown"
			v-model:type="type"
			:id="typeMenuId"
			:bindElement="$refs.type.$el"
			@close="hideMenu"
		/>
	`,
};
