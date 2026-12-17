/* eslint-disable */
this.BX = this.BX || {};
this.BX.Tasks = this.BX.Tasks || {};
this.BX.Tasks.V2 = this.BX.Tasks.V2 || {};
(function (exports, main_core, ui_vue3_vuex, ui_vue3_components_button, ui_vue3_components_popup, ui_iconSet_api_vue, ui_iconSet_outline, tasks_v2_const, tasks_v2_component_elements_questionMark, tasks_v2_lib_calendar, tasks_v2_provider_service_deadlineService, tasks_v2_provider_service_taskService, tasks_v2_provider_service_stateService, main_date, tasks_v2_core, ui_system_typography_vue, ui_switcher, ui_vue3_components_switcher, tasks_v2_lib_showLimit, ui_forms, ui_datePicker, ui_vue3_components_richLoc, ui_system_input_vue) {
	'use strict';

	// @vue/component
	const TaskSetting = {
		name: 'TasksTaskSetting',
		components: {
			Switcher: ui_vue3_components_switcher.Switcher,
			TextSm: ui_system_typography_vue.TextSm,
			QuestionMark: tasks_v2_component_elements_questionMark.QuestionMark,
			BIcon: ui_iconSet_api_vue.BIcon
		},
		props: {
			modelValue: {
				type: Boolean,
				required: true
			},
			hasContent: {
				type: Boolean,
				default: true
			},
			label: {
				type: String,
				default: ''
			},
			questionMarkHint: {
				type: String,
				default: ''
			},
			lock: {
				type: Boolean,
				default: false
			},
			featureId: {
				type: String,
				default: ''
			}
		},
		emits: ['update:modelValue'],
		setup() {
			return {
				Outline: ui_iconSet_api_vue.Outline
			};
		},
		computed: {
			switcherOptions() {
				return {
					size: ui_switcher.SwitcherSize.small,
					useAirDesign: true
				};
			},
			hasLabelSlot() {
				return Boolean(this.$slots.label);
			}
		},
		methods: {
			handleContainerClick() {
				if (this.lock) {
					this.handleLockClick();
					return;
				}
				this.$emit('update:modelValue', !this.modelValue);
			},
			handleLockClick() {
				if (!this.featureId) {
					return;
				}
				void tasks_v2_lib_showLimit.showLimit({
					featureId: this.featureId
				});
			}
		},
		template: `
		<div class="tasks-task-setting">
			<div class="tasks-task-setting-switcher">
				<Switcher
					:isChecked="modelValue"
					:options="switcherOptions"
					@click="handleContainerClick"
				/>
				<slot v-if="hasLabelSlot" name="label"/>
				<TextSm
					v-else
					class="tasks-task-setting-switcher-label"
					@click="handleContainerClick"
				>{{ label }}</TextSm>
				<QuestionMark v-if="questionMarkHint" :hintText="questionMarkHint"/>
				<BIcon 
					v-if="lock"
					:name="Outline.LOCK_M"
					class="tasks-task-setting-switcher-lock"
					@click="handleLockClick"
				/>
			</div>
			<div v-if="modelValue && hasContent" class="tasks-task-setting-content">
				<slot/>
			</div>
		</div>
	`
	};

	// @vue/component
	const TaskDeadlineDefaultSetting = {
		name: 'TasksTaskDeadlineDefaultSetting',
		props: {
			modelValue: {
				type: Number,
				required: true,
				default: 0
			}
		},
		emits: ['update:modelValue', 'updateDeadlineUserOption'],
		data() {
			return {
				selectedPeriod: tasks_v2_const.DurationUnit.Days,
				localValue: ''
			};
		},
		computed: {
			periodOptions() {
				const count = parseFloat(this.localValue);
				// an empty field has no number to agree with: ask for the base phrase explicitly so the
				// keys stay visible to phrase cleanup
				const hasNoCount = !main_core.Type.isNumber(count);
				return [{
					value: tasks_v2_const.DurationUnit.Hours,
					messageId: 'TASKS_V2_TASK_SETTINGS_POPUP_DEADLINE_PERIOD_HOUR'
				}, {
					value: tasks_v2_const.DurationUnit.Days,
					messageId: 'TASKS_V2_TASK_SETTINGS_POPUP_DEADLINE_PERIOD_DAY'
				}, {
					value: tasks_v2_const.DurationUnit.Weeks,
					messageId: 'TASKS_V2_TASK_SETTINGS_POPUP_DEADLINE_PERIOD_WEEK'
				}, {
					value: tasks_v2_const.DurationUnit.Months,
					messageId: 'TASKS_V2_TASK_SETTINGS_POPUP_DEADLINE_PERIOD_MONTH'
				}].map(({
					value,
					messageId
				}) => ({
					value,
					// a locale without plural keys gets no form from getMessagePlural: it falls back to
					// the first plural form, which such a locale has no key for either, and returns empty
					label: hasNoCount ? main_core.Loc.getMessage(messageId) : main_core.Loc.getMessagePlural(messageId, count) || main_core.Loc.getMessage(messageId)
				}));
			}
		},
		watch: {
			modelValue: {
				immediate: true,
				handler(newValue) {
					if (newValue <= 0) {
						this.localValue = '';
						return;
					}
					const bestPeriod = this.findBestPeriod(newValue);
					this.selectedPeriod = bestPeriod.period;
					const periodInSeconds = this.getPeriodInSeconds(bestPeriod.period);
					const valueInPeriod = newValue / periodInSeconds;
					this.localValue = this.formatValue(valueInPeriod, bestPeriod.period);
				}
			}
		},
		methods: {
			handleBlur() {
				this.updateModelValue();
			},
			findBestPeriod(seconds) {
				const periods = [{
					period: tasks_v2_const.DurationUnit.Months,
					duration: this.getPeriodInSeconds(tasks_v2_const.DurationUnit.Months)
				}, {
					period: tasks_v2_const.DurationUnit.Weeks,
					duration: this.getPeriodInSeconds(tasks_v2_const.DurationUnit.Weeks)
				}, {
					period: tasks_v2_const.DurationUnit.Days,
					duration: this.getPeriodInSeconds(tasks_v2_const.DurationUnit.Days)
				}, {
					period: tasks_v2_const.DurationUnit.Hours,
					duration: this.getPeriodInSeconds(tasks_v2_const.DurationUnit.Hours)
				}].sort((a, b) => b.duration - a.duration);
				for (const {
					period,
					duration
				} of periods) {
					const value = seconds / duration;
					if (Number.isInteger(value) && value >= 1) {
						return {
							period,
							value
						};
					}
				}
				for (const {
					period,
					duration
				} of periods) {
					const value = seconds / duration;
					if (value >= 1 && value < 1000) {
						return {
							period,
							value
						};
					}
				}
				return {
					period: tasks_v2_const.DurationUnit.Hours,
					value: seconds / this.getPeriodInSeconds(tasks_v2_const.DurationUnit.Hours)
				};
			},
			formatValue(value, period) {
				if (period === tasks_v2_const.DurationUnit.Hours && value >= 24) {
					const days = value / 24;
					if (days === Math.floor(days)) {
						return days.toString();
					}
				}
				if (value % 1 !== 0) {
					return value.toFixed(2).replace(/\.?0+$/, '');
				}
				return value.toString();
			},
			updateSelectedPeriod(event) {
				this.selectedPeriod = event.target.value;
				this.updateModelValue();
			},
			updateModelValue() {
				if (!this.localValue || Number.isNaN(parseFloat(this.localValue))) {
					this.$emit('update:modelValue', 0);
					return;
				}
				const numericValue = parseFloat(this.localValue);
				if (numericValue <= 0) {
					this.$emit('update:modelValue', 0);
					return;
				}
				this.emitDeadlineUserOptionUpdate(this.selectedPeriod);
				const periodInSeconds = this.getPeriodInSeconds(this.selectedPeriod);
				const seconds = numericValue * periodInSeconds;
				this.$emit('update:modelValue', Math.round(seconds));
			},
			getPeriodInSeconds(selectedPeriod) {
				const unitDurations = main_date.DurationFormat.getUnitDurations();
				switch (selectedPeriod) {
					case tasks_v2_const.DurationUnit.Hours:
						return unitDurations.H / 1000;
					case tasks_v2_const.DurationUnit.Days:
						return unitDurations.d / 1000;
					case tasks_v2_const.DurationUnit.Weeks:
						return unitDurations.d * 7 / 1000;
					case tasks_v2_const.DurationUnit.Months:
						return unitDurations.d * 30 / 1000;
					default:
						return unitDurations.H / 1000;
				}
			},
			emitDeadlineUserOptionUpdate(selectedPeriod) {
				this.$emit('updateDeadlineUserOption', {
					isExactDeadlineTime: selectedPeriod === tasks_v2_const.DurationUnit.Hours
				});
			}
		},
		template: `
		<div class="tasks-task-deadline-setting" data-testid="tasks-task-deadline-setting">
			<div class="ui-ctl ui-ctl-textbox">
				<input
					type="number"
					class="ui-ctl-element"
					v-model.trim="localValue"
					data-id="tasks-task-deadline-setting-value"
					data-testid="tasks-task-deadline-setting-value-input"
					@blur="handleBlur"
				/>
			</div>
			<div class="ui-ctl ui-ctl-after-icon ui-ctl-dropdown">
				<div class="ui-ctl-after ui-ctl-icon-angle"/>
				<select
					class="ui-ctl-element"
					data-testid="tasks-task-deadline-setting-period-select"
					:value="selectedPeriod"
					@change="updateSelectedPeriod"
				>
					<option
						v-for="option in periodOptions"
						:key="option.value"
						:value="option.value"
					>
						{{ option.label }}
					</option>
				</select>
			</div>
		</div>
	`
	};

	const limitType = Object.freeze({
		date: 'date',
		count: 'count'
	});

	// @vue/component
	const TaskDeadlineSettings = {
		name: 'TasksTaskDeadlineSettings',
		components: {
			BInput: ui_system_input_vue.BInput,
			TaskSetting,
			TextSm: ui_system_typography_vue.TextSm,
			RichLoc: ui_vue3_components_richLoc.RichLoc
		},
		inject: {
			task: {},
			taskId: {},
			isEdit: {}
		},
		emits: ['updateDeadlineUserOption', 'freeze', 'unfreeze'],
		setup() {
			return {
				InputDesign: ui_system_input_vue.InputDesign,
				Outline: ui_iconSet_api_vue.Outline
			};
		},
		data() {
			return {
				limitDeadline: false,
				limitType: limitType.date,
				isCalendarShown: false,
				localDeadlineUserOption: {
					requireDeadlineChangeReason: false,
					maxDeadlineChangeDate: this.formatDate(this.getDefaultDate()),
					maxDeadlineChanges: 1
				}
			};
		},
		computed: {
			...ui_vue3_vuex.mapGetters({
				deadlineUserOption: `${tasks_v2_const.Model.Interface}/deadlineUserOption`
			}),
			requireDeadlineChangeReason: {
				get() {
					return this.localDeadlineUserOption.requireDeadlineChangeReason === true;
				},
				set(value) {
					this.localDeadlineUserOption.requireDeadlineChangeReason = value;
					this.emitDeadlineUserOptionUpdate();
				}
			},
			localMaxDeadlineChangeDate: {
				get() {
					return main_date.DateTimeFormat.parse(this.localDeadlineUserOption.maxDeadlineChangeDate);
				},
				set(date) {
					this.localDeadlineUserOption.maxDeadlineChangeDate = this.formatDate(date);
					this.emitDeadlineUserOptionUpdate();
				}
			},
			localMaxDeadlineChanges: {
				get() {
					return String(this.localDeadlineUserOption.maxDeadlineChanges ?? '');
				},
				set(value) {
					this.localDeadlineUserOption.maxDeadlineChanges = value === '' ? 1 : value;
					this.emitDeadlineUserOptionUpdate();
				}
			},
			limitByDate() {
				return this.limitType === limitType.date;
			},
			limitByCount() {
				return this.limitType === limitType.count;
			}
		},
		watch: {
			isCalendarShown(value) {
				if (value) {
					this.datePicker.show();
				} else {
					this.datePicker.hide();
				}
				this.$emit(value ? 'freeze' : 'unfreeze');
			}
		},
		created() {
			const isCreationByTemplate = Boolean(this.task.templateId);
			if (this.isEdit || isCreationByTemplate) {
				this.localDeadlineUserOption.requireDeadlineChangeReason = this.task.requireDeadlineChangeReason;
				this.localDeadlineUserOption.maxDeadlineChangeDate = this.task.maxDeadlineChangeDate;
				this.localDeadlineUserOption.maxDeadlineChanges = this.task.maxDeadlineChanges;
			} else {
				this.localDeadlineUserOption.requireDeadlineChangeReason = this.deadlineUserOption.requireDeadlineChangeReason;
				this.localDeadlineUserOption.maxDeadlineChangeDate = this.deadlineUserOption.maxDeadlineChangeDate;
				this.localDeadlineUserOption.maxDeadlineChanges = this.deadlineUserOption.maxDeadlineChanges;
			}
			if (this.localDeadlineUserOption.maxDeadlineChangeDate) {
				void this.switchToDateLimit();
			}
			if (this.localDeadlineUserOption.maxDeadlineChanges) {
				this.switchToCountLimit();
			}
			this.limitDeadline = Boolean(this.localMaxDeadlineChangeDate || this.localMaxDeadlineChanges);
		},
		unmounted() {
			this.datePicker?.destroy();
		},
		methods: {
			createDatePicker() {
				const selectedDateTs = this.localMaxDeadlineChangeDate ? this.localMaxDeadlineChangeDate.getTime() : null;
				return new ui_datePicker.DatePicker({
					popupOptions: {
						id: `tasks-deadline-settings-calendar-popup-${main_core.Text.getRandom()}`,
						bindElement: this.$refs.calendarInput.$el,
						offsetTop: -8,
						bindOptions: {
							forceBindPosition: true,
							forceTop: true,
							position: 'top'
						}
					},
					selectedDates: selectedDateTs ? [selectedDateTs] : null,
					enableTime: false,
					events: {
						[ui_datePicker.DatePickerEvent.SELECT]: event => {
							const {
								date
							} = event.getData();
							this.localMaxDeadlineChangeDate = tasks_v2_lib_calendar.calendar.createDateFromUtc(date);
							this.isCalendarShown = false;
						}
					}
				});
			},
			emitDeadlineUserOptionUpdate() {
				const maxDeadlineChangeDate = this.limitByDate ? this.localDeadlineUserOption.maxDeadlineChangeDate : null;
				const maxDeadlineChanges = this.limitByDate ? null : this.localDeadlineUserOption.maxDeadlineChanges;
				this.$emit('updateDeadlineUserOption', {
					requireDeadlineChangeReason: this.localDeadlineUserOption.requireDeadlineChangeReason,
					maxDeadlineChangeDate: this.limitDeadline ? maxDeadlineChangeDate : null,
					maxDeadlineChanges: this.limitDeadline ? maxDeadlineChanges : null
				});
			},
			toggleLimit() {
				this.limitDeadline = !this.limitDeadline;
				if (this.limitDeadline && !this.localDeadlineUserOption.maxDeadlineChangeDate && !this.localDeadlineUserOption.maxDeadlineChanges) {
					void this.switchToDateLimit();
				}
				this.emitDeadlineUserOptionUpdate();
			},
			async switchToDateLimit() {
				if (!this.limitDeadline) {
					this.limitDeadline = true;
				}
				if (!this.localDeadlineUserOption.maxDeadlineChangeDate) {
					this.localMaxDeadlineChangeDate = this.getDefaultDate();
				}
				this.limitType = limitType.date;
				await this.$nextTick();
				this.datePicker = this.createDatePicker();
				this.emitDeadlineUserOptionUpdate();
			},
			switchToCountLimit() {
				if (!this.limitDeadline) {
					this.limitDeadline = true;
				}
				if (!this.localDeadlineUserOption.maxDeadlineChanges) {
					this.localMaxDeadlineChanges = 1;
				}
				this.limitType = limitType.count;
				this.emitDeadlineUserOptionUpdate();
			},
			getDefaultDate() {
				const now = new Date();
				return new Date(now.getFullYear(), now.getMonth() + 1, now.getDate());
			},
			formatDate(date) {
				if (!date) {
					return null;
				}
				return main_date.DateTimeFormat.format(main_date.DateTimeFormat.getFormat('SHORT_DATE_FORMAT'), date);
			}
		},
		template: `
		<div class="tasks-task-deadline-settings">
			<div class="tasks-task-deadline-settings-line"/>
			<TaskSetting
				v-model="requireDeadlineChangeReason"
				:label="loc('TASKS_V2_TASK_SETTINGS_POPUP_DEADLINE_REASON_LABEL')"
				:questionMarkHint="loc('TASKS_V2_TASK_SETTINGS_POPUP_DEADLINE_REASON_HINT')"
			/>
			<TaskSetting :modelValue="limitDeadline" @update:modelValue="toggleLimit">
				<template #label>
					<TextSm class="tasks-task-deadline-settings-label">
						<div class="tasks-task-deadline-settings-label-text" @click="toggleLimit">
							{{ loc('TASKS_V2_TASK_SETTINGS_POPUP_DEADLINE_LIMIT_LABEL') }}
						</div>
						<div class="tasks-task-deadline-settings-label-filter">
							<span :class="{'--active': limitByDate}" @click="switchToDateLimit">
							{{ loc('TASKS_V2_TASK_SETTINGS_POPUP_DEADLINE_LIMIT_BY_DATE') }}
						</span>
							<span :class="{'--active': limitByCount}" @click="switchToCountLimit">
							{{ loc('TASKS_V2_TASK_SETTINGS_POPUP_DEADLINE_LIMIT_BY_COUNT') }}
						</span>
						</div>
					</TextSm>
				</template>
				<RichLoc
					v-if="limitByDate"
					class="tasks-task-deadline-settings-content --date"
					:text="loc('TASKS_V2_TASK_SETTINGS_POPUP_DEADLINE_BEFORE')"
					placeholder="[date/]"
				>
					<template #date>
						<BInput
							ref="calendarInput"
							:modelValue="formatDate(localMaxDeadlineChangeDate)"
							:design="InputDesign.LightGrey"
							:icon="Outline.CALENDAR_WITH_SLOTS"
							hoverable
							data-id="tasks-task-deadline-settings-max-date"
							@click="isCalendarShown = !isCalendarShown"
						/>
					</template>
				</RichLoc>
				<RichLoc
					v-else
					class="tasks-task-deadline-settings-content --count"
					:text="loc('TASKS_V2_TASK_SETTINGS_POPUP_DEADLINE_NOT_GREATER_THAN')"
					placeholder="[count/]"
				>
					<template #count>
						<div class="ui-ctl ui-ctl-textbox">
							<input
								type="number"
								min="1"
								required
								class="ui-ctl-element"
								v-model.trim="localMaxDeadlineChanges"
								data-id="tasks-task-deadline-settings-max-changes"
							/>
						</div>
					</template>
				</RichLoc>
			</TaskSetting>
		</div>
	`
	};

	// @vue/component
	const TaskSettings = {
		name: 'TasksTaskSettings',
		components: {
			TaskSetting,
			TaskDeadlineDefaultSetting,
			TaskDeadlineSettings
		},
		inject: {
			task: {},
			taskId: {},
			isEdit: {},
			isTemplate: {}
		},
		emits: ['updateFlags', 'updateDeadlineUserOption', 'freeze', 'unfreeze'],
		setup() {},
		data() {
			return {
				localFlags: {
					needsControl: false,
					matchesWorkTime: false
				},
				localDeadlineUserOption: {
					defaultDeadlineInSeconds: 0,
					canChangeDeadline: false,
					maxDeadlineChangeDate: null,
					maxDeadlineChanges: null
				},
				localAutocompleteSubTasks: false
			};
		},
		computed: {
			...ui_vue3_vuex.mapGetters({
				stateFlags: `${tasks_v2_const.Model.Interface}/stateFlags`,
				templateStateFlags: `${tasks_v2_const.Model.Interface}/templateStateFlags`,
				deadlineUserOption: `${tasks_v2_const.Model.Interface}/deadlineUserOption`
			}),
			isDefaultDeadlineActive: {
				get() {
					return this.localDeadlineUserOption.defaultDeadlineInSeconds > 0;
				},
				set(value) {
					this.localDeadlineUserOption.defaultDeadlineInSeconds = value ? this.defaultDeadlineSeconds : 0;
					this.emitDeadlineUserOptionUpdate({
						defaultDeadlineInSeconds: this.localDeadlineUserOption.defaultDeadlineInSeconds
					});
				}
			},
			defaultDeadlineSeconds: {
				get() {
					if (!this.localDeadlineUserOption.defaultDeadlineInSeconds) {
						const unitDurations = main_date.DurationFormat.getUnitDurations();
						return unitDurations.d * 5 / 1000;
					}
					return this.localDeadlineUserOption.defaultDeadlineInSeconds;
				},
				set(value) {
					this.localDeadlineUserOption.defaultDeadlineInSeconds = value;
					this.emitDeadlineUserOptionUpdate({
						defaultDeadlineInSeconds: this.localDeadlineUserOption.defaultDeadlineInSeconds
					});
				}
			},
			autocompleteSubTasks: {
				get() {
					return this.localAutocompleteSubTasks === true;
				},
				set(value) {
					this.localAutocompleteSubTasks = value;
					this.emitFlagsUpdate({
						autocompleteSubTasks: value
					});
				}
			},
			taskControl: {
				get() {
					return this.localFlags.needsControl === true;
				},
				set(value) {
					this.localFlags.needsControl = value;
					this.emitFlagsUpdate({
						needsControl: value
					});
				}
			},
			canChangeDeadline: {
				get() {
					return this.localDeadlineUserOption.canChangeDeadline === true;
				},
				set(value) {
					this.localDeadlineUserOption.canChangeDeadline = value;
					if (!value) {
						this.localDeadlineUserOption.maxDeadlineChangeDate = null;
						this.localDeadlineUserOption.maxDeadlineChanges = null;
					}
					this.emitDeadlineUserOptionUpdate({
						allowsChangeDeadline: value,
						canChangeDeadline: value,
						maxDeadlineChangeDate: null,
						maxDeadlineChanges: null
					});
				}
			},
			matchesWorkTime: {
				get() {
					return this.localFlags.matchesWorkTime === true;
				},
				set(value) {
					this.localFlags.matchesWorkTime = value;
					this.emitFlagsUpdate({
						matchesWorkTime: value
					});
				}
			},
			isMatchesWorkTimeLocked() {
				return !tasks_v2_core.Core.getParams().restrictions.skipWeekends.available;
			},
			matchesWorkTimeFeatureId() {
				return tasks_v2_core.Core.getParams().restrictions.skipWeekends.featureId;
			},
			isTaskControlLocked() {
				return !tasks_v2_core.Core.getParams().restrictions.control.available;
			},
			taskControlFeatureId() {
				return tasks_v2_core.Core.getParams().restrictions.control.featureId;
			},
			isAutocompleteSubTasksLocked() {
				return !tasks_v2_core.Core.getParams().restrictions.relatedSubtaskDeadlines.available;
			},
			autocompleteSubTasksFeatureId() {
				return tasks_v2_core.Core.getParams().restrictions.relatedSubtaskDeadlines.featureId;
			}
		},
		created() {
			this.localDeadlineUserOption.defaultDeadlineInSeconds = this.deadlineUserOption.defaultDeadlineInSeconds;
			const isCreationByTemplate = Boolean(this.task.templateId);
			if (this.isEdit || isCreationByTemplate) {
				this.localFlags.needsControl = this.isTaskControlLocked ? false : this.task.needsControl;
				this.localFlags.matchesWorkTime = this.isMatchesWorkTimeLocked ? false : this.task.matchesWorkTime;
				this.localDeadlineUserOption.canChangeDeadline = this.task.allowsChangeDeadline;
				this.localDeadlineUserOption.maxDeadlineChangeDate = this.task.maxDeadlineChangeDate;
				this.localDeadlineUserOption.maxDeadlineChanges = this.task.maxDeadlineChanges;
			} else if (this.isTemplate) {
				this.localFlags.needsControl = this.isTaskControlLocked ? false : this.templateStateFlags.needsControl ?? false;
				// The replication sheet's skip-weekends toggle reads/writes task.matchesWorkTime, so seed
				// from the task to keep both surfaces in sync. On template create the task is already
				// initialized from templateStateFlags, so the default value is unchanged.
				this.localFlags.matchesWorkTime = this.isMatchesWorkTimeLocked ? false : this.task.matchesWorkTime ?? false;
			} else {
				this.localFlags.needsControl = this.stateFlags.needsControl;
				this.localFlags.matchesWorkTime = this.stateFlags.matchesWorkTime;
				this.localDeadlineUserOption.canChangeDeadline = this.deadlineUserOption.canChangeDeadline;
				this.localDeadlineUserOption.maxDeadlineChangeDate = this.deadlineUserOption.maxDeadlineChangeDate;
				this.localDeadlineUserOption.maxDeadlineChanges = this.deadlineUserOption.maxDeadlineChanges;
			}
			this.localAutocompleteSubTasks = this.task.autocompleteSubTasks;
		},
		methods: {
			emitFlagsUpdate(updatedData) {
				this.$emit('updateFlags', updatedData);
			},
			emitDeadlineUserOptionUpdate(updatedData) {
				this.$emit('updateDeadlineUserOption', updatedData);
			}
		},
		template: `
		<div class="tasks-task-settings" data-testid="tasks-task-settings">
			<TaskSetting
				v-model="taskControl"
				:label="loc('TASKS_V2_TASK_SETTINGS_POPUP_CONTROL_LABEL')"
				:questionMarkHint="loc('TASKS_V2_TASK_SETTINGS_POPUP_CONTROL_HINT')"
				:lock="isTaskControlLocked"
				:featureId="taskControlFeatureId"
			/>
			<TaskSetting
				v-if="!isTemplate"
				v-model="isDefaultDeadlineActive"
				:label="loc('TASKS_V2_TASK_SETTINGS_POPUP_DEADLINE_LABEL_MSGVER_1')"
				:questionMarkHint="loc('TASKS_V2_TASK_SETTINGS_POPUP_DEADLINE_HINT')"
				data-testid="tasks-task-settings-deadline"
			>
				<TaskDeadlineDefaultSetting
					v-if="isDefaultDeadlineActive"
					v-model="defaultDeadlineSeconds"
					@updateDeadlineUserOption="(data) => $emit('updateDeadlineUserOption', data)"
				/>
			</TaskSetting>
			<TaskSetting
				v-model="canChangeDeadline"
				:hasContent="canChangeDeadline && !isTemplate"
				:label="loc('TASKS_V2_TASK_SETTINGS_POPUP_DEADLINES_LABEL')"
			>
				<TaskDeadlineSettings
					v-if="canChangeDeadline && !isTemplate"
					@updateDeadlineUserOption="(data) => $emit('updateDeadlineUserOption', data)"
					@freeze="$emit('freeze')"
					@unfreeze="$emit('unfreeze')"
				/>
			</TaskSetting>
			<TaskSetting
				v-model="matchesWorkTime"
				:hasContent="false"
				:label="loc('TASKS_V2_TASK_SETTINGS_POPUP_WORK_TIME_LABEL')"
				:questionMarkHint="loc('TASKS_V2_TASK_SETTINGS_POPUP_WORK_TIME_HINT_MSGVER_1')"
				:lock="isMatchesWorkTimeLocked"
				:featureId="matchesWorkTimeFeatureId"
				data-testid="tasks-task-settings-work-time"
			/>
			<TaskSetting
				v-if="!isTemplate"
				v-model="autocompleteSubTasks"
				:label="loc('TASKS_V2_TASK_SETTINGS_POPUP_AUTO_COMPLETE_SUBTASKS_LABEL')"
				:lock="isAutocompleteSubTasksLocked"
				:featureId="autocompleteSubTasksFeatureId"
			/>
		</div>
	`
	};

	const normalizeDeadlineUserOption = pendingDeadlineUserOption => {
		return pendingDeadlineUserOption.defaultDeadlineInSeconds === 0 ? {
			...pendingDeadlineUserOption,
			defaultDeadlineDate: ''
		} : pendingDeadlineUserOption;
	};

	// A setting lands in the pending option only from a setter, so a key present here means the user
	// touched that control - but a control put back to the value already in force is nothing to save.
	// The keys to compare are listed rather than walked: the pending option also carries settings of
	// the task itself, such as allowsChangeDeadline, which no value of the stored setting could match.
	const hasDeadlineUserOptionChanges = (pendingDeadlineUserOption, deadlineUserOption, keys) => {
		return keys.some(key => key in pendingDeadlineUserOption && pendingDeadlineUserOption[key] !== deadlineUserOption?.[key]);
	};

	// The date of the default deadline is calculated from these two settings and from the work-time
	// mode saved next to them - by the server in DeadlineUserOption::getDefaultDeadlineDate() and on
	// the client in the defaultDeadlineTs getter. Nothing else can make the date in force stale.
	const hasDefaultDeadlineChanges = (pendingDeadlineUserOption, deadlineUserOption) => {
		return hasDeadlineUserOptionChanges(pendingDeadlineUserOption, deadlineUserOption, ['defaultDeadlineInSeconds', 'isExactDeadlineTime']);
	};

	// The rest of the stored setting (DeadlineUserOption::toArray()) - the limits on the executor
	// changing the deadline. They are saved as before, but they leave the calculated date where it is.
	const hasDeadlineLimitChanges = (pendingDeadlineUserOption, deadlineUserOption) => {
		return hasDeadlineUserOptionChanges(pendingDeadlineUserOption, deadlineUserOption, ['canChangeDeadline', 'maxDeadlineChangeDate', 'maxDeadlineChanges', 'requireDeadlineChangeReason']);
	};
	const mergeSavedDeadlineUserOption = (pendingDeadlineUserOption, savedState) => {
		const savedDeadlineUserOption = savedState?.deadlineUserOption ?? savedState;
		if (main_core.Type.isPlainObject(savedDeadlineUserOption) && savedDeadlineUserOption.defaultDeadlineDate !== undefined) {
			return {
				...pendingDeadlineUserOption,
				defaultDeadlineDate: savedDeadlineUserOption.defaultDeadlineDate
			};
		}
		return pendingDeadlineUserOption;
	};

	// @vue/component
	const TaskSettingsPopup = {
		name: 'TaskSettingsPopup',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			UiButton: ui_vue3_components_button.Button,
			QuestionMark: tasks_v2_component_elements_questionMark.QuestionMark,
			Popup: ui_vue3_components_popup.Popup,
			TaskSettings
		},
		inject: {
			task: {},
			taskId: {},
			isEdit: {},
			isTemplate: {}
		},
		props: {
			bindElement: {
				type: HTMLElement,
				default: null
			}
		},
		emits: ['close', 'saved'],
		setup() {
			return {
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize,
				Outline: ui_iconSet_api_vue.Outline
			};
		},
		data() {
			return {
				pendingFlagsData: {},
				pendingDeadlineUserOption: {},
				saving: false
			};
		},
		computed: {
			...ui_vue3_vuex.mapGetters({
				stateFlags: `${tasks_v2_const.Model.Interface}/stateFlags`,
				templateStateFlags: `${tasks_v2_const.Model.Interface}/templateStateFlags`,
				deadlineUserOption: `${tasks_v2_const.Model.Interface}/deadlineUserOption`
			}),
			options() {
				return {
					id: `tasks-settings-popup-${this.taskId}`,
					className: 'tasks-task-settings-popup',
					bindElement: this.bindElement,
					width: 530,
					targetContainer: document.body
				};
			}
		},
		methods: {
			handleClose() {
				this.$emit('close');
			},
			async handleSave() {
				this.saving = true;
				try {
					const isMaxDeadlineChangesChanged = 'maxDeadlineChanges' in this.pendingDeadlineUserOption && String(this.task.maxDeadlineChanges) !== String(this.pendingDeadlineUserOption.maxDeadlineChanges);
					if (this.isEdit) {
						if (!main_core.Type.isNil(this.pendingDeadlineUserOption.defaultDeadlineInSeconds)) {
							let pendingDeadlineUserOption = normalizeDeadlineUserOption({
								defaultDeadlineInSeconds: this.pendingDeadlineUserOption.defaultDeadlineInSeconds
							});
							const nextDeadlineUserOption = {
								...this.deadlineUserOption,
								...pendingDeadlineUserOption
							};
							if (!this.isTemplate) {
								const savedState = await tasks_v2_provider_service_stateService.stateService.set({
									defaultDeadline: nextDeadlineUserOption
								});
								pendingDeadlineUserOption = mergeSavedDeadlineUserOption(pendingDeadlineUserOption, savedState);
							}
							await this.$store.dispatch(`${tasks_v2_const.Model.Interface}/updateDeadlineUserOption`, pendingDeadlineUserOption);
						}
					} else if (this.isTemplate) {
						const nextTemplateStateFlags = {
							...this.templateStateFlags,
							...this.pendingFlagsData
						};
						await tasks_v2_provider_service_stateService.stateService.setTemplateFlags(nextTemplateStateFlags);
						await this.$store.dispatch(`${tasks_v2_const.Model.Interface}/updateTemplateStateFlags`, this.pendingFlagsData);
					} else {
						const nextStateFlags = {
							...this.stateFlags,
							...this.pendingFlagsData
						};
						const pendingDeadlineUserOption = normalizeDeadlineUserOption(this.pendingDeadlineUserOption);
						// Sending the deadline setting makes the server recalculate defaultDeadlineDate
						// from the current moment and push it to every tab of this user, so the deadline
						// of an open form follows it only when the date itself changed. The work-time
						// toggle is part of that change: the date is calculated by the mode saved
						// alongside it (StateService::set).
						const isDefaultDeadlineChanged = hasDefaultDeadlineChanges(pendingDeadlineUserOption, this.deadlineUserOption) || nextStateFlags.matchesWorkTime !== this.stateFlags.matchesWorkTime;
						// A changed limit is saved just like before - it travels in the same request and
						// belongs to the same stored setting, it just moves no deadline.
						const isDeadlineUserOptionChanged = isDefaultDeadlineChanged || hasDeadlineLimitChanges(pendingDeadlineUserOption, this.deadlineUserOption);
						const state = {
							needsControl: nextStateFlags.needsControl,
							matchesWorkTime: nextStateFlags.matchesWorkTime,
							defaultRequireResult: nextStateFlags.defaultRequireResult,
							allowsTimeTracking: nextStateFlags.allowsTimeTracking
						};
						if (isDeadlineUserOptionChanged) {
							state.defaultDeadline = {
								...this.deadlineUserOption,
								...pendingDeadlineUserOption
							};
						}
						const savedState = await tasks_v2_provider_service_stateService.stateService.set(state);
						await this.$store.dispatch(`${tasks_v2_const.Model.Interface}/updateStateFlags`, this.pendingFlagsData);
						if (isDeadlineUserOptionChanged) {
							// The server recalculates the date on every save, but the store takes it only
							// when the date was the thing that changed - the field follows the store.
							await this.$store.dispatch(`${tasks_v2_const.Model.Interface}/updateDeadlineUserOption`, isDefaultDeadlineChanged ? mergeSavedDeadlineUserOption(pendingDeadlineUserOption, savedState) : pendingDeadlineUserOption);
						}
						if (isDefaultDeadlineChanged) {
							// The field reads the setting from the store, so emit only after the store is updated
							this.$emit('saved');
						}
					}
					const updateFields = {
						...this.pendingFlagsData,
						...this.pendingDeadlineUserOption
					};
					const isMatchesWorkTimeChanged = !main_core.Type.isNil(this.pendingFlagsData.matchesWorkTime) && this.task.matchesWorkTime !== this.pendingFlagsData.matchesWorkTime;
					if (this.isTemplate && this.task.deadlineAfter && isMatchesWorkTimeChanged) {
						updateFields.deadlineAfter = tasks_v2_lib_calendar.calendar.recalculateDurationByMatchWorkTime(this.task.deadlineAfter, this.task.matchesWorkTime, this.pendingFlagsData.matchesWorkTime);
					}
					const updatePromise = tasks_v2_provider_service_taskService.taskService.update(this.taskId, updateFields);
					this.$emit('close');
					const updateResult = await updatePromise;
					if (this.isEdit && !this.isTemplate && isMaxDeadlineChangesChanged && tasks_v2_provider_service_taskService.taskService.isUpdateConfirmed(this.taskId, updateResult, tasks_v2_const.Endpoint.TaskUpdate)) {
						try {
							await tasks_v2_provider_service_deadlineService.deadlineService.updateDeadlineChangeCount(this.taskId);
						} catch (error) {
							console.error(tasks_v2_const.Endpoint.TaskDeadlineGetDeadlineChangeCount, error);
						}
					}
				} finally {
					this.saving = false;
				}
			},
			handleFlagsUpdate(updatedData) {
				this.pendingFlagsData = {
					...this.pendingFlagsData,
					...updatedData
				};
			},
			handleDeadlineUserOptionUpdate(updatedData) {
				this.pendingDeadlineUserOption = {
					...this.pendingDeadlineUserOption,
					...updatedData
				};
			},
			freeze() {
				this.$refs.popup?.freeze();
			},
			unfreeze() {
				this.$refs.popup?.unfreeze();
			}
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
	`
	};

	exports.TaskSettingsPopup = TaskSettingsPopup;

})(this.BX.Tasks.V2.Component = this.BX.Tasks.V2.Component || {}, BX, BX.Vue3.Vuex, BX.Vue3.Components, BX.UI.Vue3.Components, BX.UI.IconSet, window, BX.Tasks.V2.Const, BX.Tasks.V2.Component.Elements, BX.Tasks.V2.Lib, BX.Tasks.V2.Provider.Service, BX.Tasks.V2.Provider.Service, BX.Tasks.V2.Provider.Service, BX.Main, BX.Tasks.V2, BX.UI.System.Typography.Vue, BX.UI, BX.UI.Vue3.Components, BX.Tasks.V2.Lib, BX, BX.UI.DatePicker, BX.UI.Vue3.Components, BX.UI.System.Input.Vue);
//# sourceMappingURL=task-settings-popup.bundle.js.map
