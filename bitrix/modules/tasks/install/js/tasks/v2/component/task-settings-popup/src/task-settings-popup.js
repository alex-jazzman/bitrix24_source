import { Type } from 'main.core';
import type { PopupOptions } from 'main.popup';

import { mapGetters } from 'ui.vue3.vuex';
import { AirButtonStyle, Button as UiButton, ButtonSize } from 'ui.vue3.components.button';
import { Popup } from 'ui.vue3.components.popup';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';

import { Endpoint, Model } from 'tasks.v2.const';
import { QuestionMark } from 'tasks.v2.component.elements.question-mark';
import { calendar } from 'tasks.v2.lib.calendar';
import { deadlineService } from 'tasks.v2.provider.service.deadline-service';
import { taskService } from 'tasks.v2.provider.service.task-service';
import { stateService } from 'tasks.v2.provider.service.state-service';
import type { DeadlineUserOption } from 'tasks.v2.model.interface';
import type { TaskModel } from 'tasks.v2.model.tasks';

import { TaskSettings } from './component/task-settings';

import './task-settings-popup.css';

const normalizeDeadlineUserOption = (
	pendingDeadlineUserOption: Partial<DeadlineUserOption>,
): Partial<DeadlineUserOption> => {
	return pendingDeadlineUserOption.defaultDeadlineInSeconds === 0
		? { ...pendingDeadlineUserOption, defaultDeadlineDate: '' }
		: pendingDeadlineUserOption
	;
};

// A setting lands in the pending option only from a setter, so a key present here means the user
// touched that control - but a control put back to the value already in force is nothing to save.
// The keys to compare are listed rather than walked: the pending option also carries settings of
// the task itself, such as allowsChangeDeadline, which no value of the stored setting could match.
const hasDeadlineUserOptionChanges = (
	pendingDeadlineUserOption: Partial<DeadlineUserOption>,
	deadlineUserOption: DeadlineUserOption,
	keys: string[],
): boolean => {
	return keys.some(
		(key) => key in pendingDeadlineUserOption
			&& pendingDeadlineUserOption[key] !== deadlineUserOption?.[key],
	);
};

// The date of the default deadline is calculated from these two settings and from the work-time
// mode saved next to them - by the server in DeadlineUserOption::getDefaultDeadlineDate() and on
// the client in the defaultDeadlineTs getter. Nothing else can make the date in force stale.
const hasDefaultDeadlineChanges = (
	pendingDeadlineUserOption: Partial<DeadlineUserOption>,
	deadlineUserOption: DeadlineUserOption,
): boolean => {
	return hasDeadlineUserOptionChanges(pendingDeadlineUserOption, deadlineUserOption, [
		'defaultDeadlineInSeconds',
		'isExactDeadlineTime',
	]);
};

// The rest of the stored setting (DeadlineUserOption::toArray()) - the limits on the executor
// changing the deadline. They are saved as before, but they leave the calculated date where it is.
const hasDeadlineLimitChanges = (
	pendingDeadlineUserOption: Partial<DeadlineUserOption>,
	deadlineUserOption: DeadlineUserOption,
): boolean => {
	return hasDeadlineUserOptionChanges(pendingDeadlineUserOption, deadlineUserOption, [
		'canChangeDeadline',
		'maxDeadlineChangeDate',
		'maxDeadlineChanges',
		'requireDeadlineChangeReason',
	]);
};

const mergeSavedDeadlineUserOption = (
	pendingDeadlineUserOption: Partial<DeadlineUserOption>,
	savedState: any,
): Partial<DeadlineUserOption> => {
	const savedDeadlineUserOption = savedState?.deadlineUserOption ?? savedState;
	if (
		Type.isPlainObject(savedDeadlineUserOption)
		&& savedDeadlineUserOption.defaultDeadlineDate !== undefined
	)
	{
		return {
			...pendingDeadlineUserOption,
			defaultDeadlineDate: savedDeadlineUserOption.defaultDeadlineDate,
		};
	}

	return pendingDeadlineUserOption;
};

// @vue/component
export const TaskSettingsPopup = {
	name: 'TaskSettingsPopup',
	components: {
		BIcon,
		UiButton,
		QuestionMark,
		Popup,
		TaskSettings,
	},
	inject: {
		task: {},
		taskId: {},
		isEdit: {},
		isTemplate: {},
	},
	props: {
		bindElement: {
			type: HTMLElement,
			default: null,
		},
	},
	emits: ['close', 'saved'],
	setup(): { task: TaskModel }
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
			pendingFlagsData: {},
			pendingDeadlineUserOption: {},
			saving: false,
		};
	},
	computed: {
		...mapGetters({
			stateFlags: `${Model.Interface}/stateFlags`,
			templateStateFlags: `${Model.Interface}/templateStateFlags`,
			deadlineUserOption: `${Model.Interface}/deadlineUserOption`,
		}),
		options(): PopupOptions
		{
			return {
				id: `tasks-settings-popup-${this.taskId}`,
				className: 'tasks-task-settings-popup',
				bindElement: this.bindElement,
				width: 530,
				targetContainer: document.body,
			};
		},
	},
	methods: {
		handleClose(): void
		{
			this.$emit('close');
		},
		async handleSave(): void
		{
			this.saving = true;

			try
			{
				const isMaxDeadlineChangesChanged = (
					'maxDeadlineChanges' in this.pendingDeadlineUserOption
					&& String(this.task.maxDeadlineChanges)
						!== String(this.pendingDeadlineUserOption.maxDeadlineChanges)
				);

				if (this.isEdit)
				{
					if (!Type.isNil(this.pendingDeadlineUserOption.defaultDeadlineInSeconds))
					{
						let pendingDeadlineUserOption = normalizeDeadlineUserOption(
							{ defaultDeadlineInSeconds: this.pendingDeadlineUserOption.defaultDeadlineInSeconds },
						);
						const nextDeadlineUserOption = {
							...this.deadlineUserOption,
							...pendingDeadlineUserOption,
						};

						if (!this.isTemplate)
						{
							const savedState = await stateService.set({
								defaultDeadline: nextDeadlineUserOption,
							});

							pendingDeadlineUserOption = mergeSavedDeadlineUserOption(
								pendingDeadlineUserOption,
								savedState,
							);
						}

						await this.$store.dispatch(
							`${Model.Interface}/updateDeadlineUserOption`,
							pendingDeadlineUserOption,
						);
					}
				}
				else if (this.isTemplate)
				{
					const nextTemplateStateFlags = {
						...this.templateStateFlags,
						...this.pendingFlagsData,
					};

					await stateService.setTemplateFlags(nextTemplateStateFlags);
					await this.$store.dispatch(
						`${Model.Interface}/updateTemplateStateFlags`,
						this.pendingFlagsData,
					);
				}
				else
				{
					const nextStateFlags = {
						...this.stateFlags,
						...this.pendingFlagsData,
					};
					const pendingDeadlineUserOption = normalizeDeadlineUserOption(
						this.pendingDeadlineUserOption,
					);
					// Sending the deadline setting makes the server recalculate defaultDeadlineDate
					// from the current moment and push it to every tab of this user, so the deadline
					// of an open form follows it only when the date itself changed. The work-time
					// toggle is part of that change: the date is calculated by the mode saved
					// alongside it (StateService::set).
					const isDefaultDeadlineChanged = (
						hasDefaultDeadlineChanges(pendingDeadlineUserOption, this.deadlineUserOption)
						|| nextStateFlags.matchesWorkTime !== this.stateFlags.matchesWorkTime
					);
					// A changed limit is saved just like before - it travels in the same request and
					// belongs to the same stored setting, it just moves no deadline.
					const isDeadlineUserOptionChanged = (
						isDefaultDeadlineChanged
						|| hasDeadlineLimitChanges(pendingDeadlineUserOption, this.deadlineUserOption)
					);
					const state = {
						needsControl: nextStateFlags.needsControl,
						matchesWorkTime: nextStateFlags.matchesWorkTime,
						defaultRequireResult: nextStateFlags.defaultRequireResult,
						allowsTimeTracking: nextStateFlags.allowsTimeTracking,
					};

					if (isDeadlineUserOptionChanged)
					{
						state.defaultDeadline = {
							...this.deadlineUserOption,
							...pendingDeadlineUserOption,
						};
					}

					const savedState = await stateService.set(state);

					await this.$store.dispatch(
						`${Model.Interface}/updateStateFlags`,
						this.pendingFlagsData,
					);

					if (isDeadlineUserOptionChanged)
					{
						// The server recalculates the date on every save, but the store takes it only
						// when the date was the thing that changed - the field follows the store.
						await this.$store.dispatch(
							`${Model.Interface}/updateDeadlineUserOption`,
							isDefaultDeadlineChanged
								? mergeSavedDeadlineUserOption(pendingDeadlineUserOption, savedState)
								: pendingDeadlineUserOption,
						);
					}

					if (isDefaultDeadlineChanged)
					{
						// The field reads the setting from the store, so emit only after the store is updated
						this.$emit('saved');
					}
				}

				const updateFields = {
					...this.pendingFlagsData,
					...this.pendingDeadlineUserOption,
				};

				const isMatchesWorkTimeChanged = (
					!Type.isNil(this.pendingFlagsData.matchesWorkTime)
					&& this.task.matchesWorkTime !== this.pendingFlagsData.matchesWorkTime
				);

				if (
					this.isTemplate
					&& this.task.deadlineAfter
					&& isMatchesWorkTimeChanged
				)
				{
					updateFields.deadlineAfter = calendar.recalculateDurationByMatchWorkTime(
						this.task.deadlineAfter,
						this.task.matchesWorkTime,
						this.pendingFlagsData.matchesWorkTime,
					);
				}

				const updatePromise = taskService.update(this.taskId, updateFields);
				this.$emit('close');
				const updateResult = await updatePromise;

				if (
					this.isEdit
					&& !this.isTemplate
					&& isMaxDeadlineChangesChanged
					&& taskService.isUpdateConfirmed(this.taskId, updateResult, Endpoint.TaskUpdate)
				)
				{
					try
					{
						await deadlineService.updateDeadlineChangeCount(this.taskId);
					}
					catch (error)
					{
						console.error(Endpoint.TaskDeadlineGetDeadlineChangeCount, error);
					}
				}
			}
			finally
			{
				this.saving = false;
			}
		},
		handleFlagsUpdate(updatedData: Object): void
		{
			this.pendingFlagsData = {
				...this.pendingFlagsData,
				...updatedData,
			};
		},
		handleDeadlineUserOptionUpdate(updatedData: Object): void
		{
			this.pendingDeadlineUserOption = {
				...this.pendingDeadlineUserOption,
				...updatedData,
			};
		},
		freeze(): void
		{
			this.$refs.popup?.freeze();
		},
		unfreeze(): void
		{
			this.$refs.popup?.unfreeze();
		},
	},
	template: `
		<Popup ref="popup" :options @close="handleClose">
			<div class="tasks-task-settings-popup-header" data-testid="tasks-task-settings-popup-header">
				<div class="tasks-task-settings-popup-title-container">
					<div class="tasks-task-settings-popup-title">
						{{ loc('TASKS_V2_TASK_SETTINGS_POPUP_TITLE') }}
					</div>
					<QuestionMark v-if="!isTemplate" :hintText="loc('TASKS_V2_TASK_SETTINGS_POPUP_TITLE_HINT')"/>
				</div>
				<BIcon
					:name="Outline.CROSS_L"
					hoverable
					class="tasks-task-settings-popup-close-icon"
					data-testid="tasks-task-settings-popup-close-btn"
					@click="handleClose"
				/>
			</div>
			<div class="tasks-task-settings-popup-content" data-testid="tasks-task-settings-popup-content">
				<TaskSettings
					@updateFlags="handleFlagsUpdate"
					@updateDeadlineUserOption="handleDeadlineUserOptionUpdate"
					@freeze="freeze"
					@unfreeze="unfreeze"
				/>
			</div>
			<div class="tasks-task-settings-popup-footer" data-testid="tasks-task-settings-popup-footer">
				<UiButton
					:text="loc('TASKS_V2_TASK_SETTINGS_POPUP_BTN_CANCEL')"
					:size="ButtonSize.MEDIUM"
					:style="AirButtonStyle.PLAIN"
					:dataset="{
						taskSettingsButtonId: 'cancel',
						testid: 'tasks-task-settings-popup-cancel-btn',
					}"
					@click="handleClose"
				/>
				<UiButton
					:text="loc('TASKS_V2_TASK_SETTINGS_POPUP_BTN_SAVE')"
					:size="ButtonSize.MEDIUM"
					:style="AirButtonStyle.FILLED"
					:dataset="{
						taskSettingsButtonId: 'save',
						testid: 'tasks-task-settings-popup-save-btn',
					}"
					:loading="saving"
					@click="handleSave"
				/>
			</div>
		</Popup>
	`,
};
