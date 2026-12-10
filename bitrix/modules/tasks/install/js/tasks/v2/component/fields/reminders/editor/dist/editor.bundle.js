/* eslint-disable */
this.BX = this.BX || {};
this.BX.Tasks = this.BX.Tasks || {};
this.BX.Tasks.V2 = this.BX.Tasks.V2 || {};
this.BX.Tasks.V2.Component = this.BX.Tasks.V2.Component || {};
this.BX.Tasks.V2.Component.Fields = this.BX.Tasks.V2.Component.Fields || {};
(function (exports, ui_vue3, tasks_v2_component_elements_bottomSheet, main_core, spotlight, ui_datePicker, ui_switcher, ui_vue3_components_button, ui_vue3_components_switcher, ui_system_chip_vue, ui_system_input_vue, ui_system_menu_vue, ui_system_typography_vue, ui_iconSet_api_vue, ui_iconSet_outline, tasks_v2_core, tasks_v2_const, tasks_v2_lib_entitySelectorDialog, tasks_v2_lib_ahaMoments, tasks_v2_lib_analytics, tasks_v2_lib_calendar, tasks_v2_lib_timezone, tasks_v2_provider_service_remindersService, tasks_v2_component_elements_hint, tasks_v2_component_fields_reminders, ui_buttons, ui_dialogs_messagebox, tasks_v2_component_elements_duration, main_date, ui_vue3_components_richLoc, tasks_v2_component_elements_hoverPill, tasks_v2_component_elements_radio, tasks_v2_component_elements_select) {
	'use strict';

	const scopeDialogId = 'tasks-v2-reminders-scope-dialog';
	const clearExceptionsDialogId = 'tasks-v2-reminders-clear-exceptions-dialog';
	function createDialogButton(ButtonClass, {
		onclick,
		...options
	}) {
		const buttonOptions = {
			size: ui_buttons.ButtonSize.MEDIUM,
			useAirDesign: true,
			wide: true,
			...options,
			onclick: () => {
				onclick();
				return {};
			}
		};
		return new ButtonClass(buttonOptions);
	}
	function createButton(options) {
		return createDialogButton(ui_buttons.Button, options);
	}
	function createCancelButton(options) {
		return createDialogButton(ui_buttons.CancelButton, options);
	}
	function createPopupOptions({
		id,
		title,
		onClose
	}) {
		return {
			...(id ? {
				id
			} : {}),
			closeIcon: true,
			closeIconSize: 'large',
			closeByEsc: true,
			ariaLabel: title,
			focusTrap: true,
			events: {
				onClose
			}
		};
	}
	function showScopeDialog({
		action,
		allowOccurrence = true,
		allowSeries = true
	}) {
		return new Promise(resolve => {
			const complete = createSingleResolver(resolve);
			const title = main_core.Loc.getMessage(`TASKS_V2_REMINDERS_SCOPE_${action.toUpperCase()}_TITLE`) ?? '';
			const box = ui_dialogs_messagebox.MessageBox.create({
				title,
				message: getScopeMessage(allowOccurrence, allowSeries),
				useAirDesign: true,
				popupOptions: createPopupOptions({
					id: scopeDialogId,
					title,
					onClose: () => complete(null)
				}),
				buttons: [createButton({
					text: main_core.Loc.getMessage('TASKS_V2_REMINDERS_SCOPE_OCCURRENCE') ?? '',
					color: ui_buttons.ButtonColor.PRIMARY,
					...(allowOccurrence ? {} : {
						state: ui_buttons.ButtonState.DISABLED
					}),
					dataset: {
						testid: 'tasks-reminders-scope-occurrence-btn'
					},
					onclick: () => {
						if (!allowOccurrence) {
							return;
						}
						complete('occurrence');
						box.close();
					}
				}), createButton({
					text: main_core.Loc.getMessage(action === 'delete' ? 'TASKS_V2_REMINDERS_SCOPE_SERIES_DELETE' : 'TASKS_V2_REMINDERS_SCOPE_SERIES') ?? '',
					color: ui_buttons.ButtonColor.LIGHT_BORDER,
					style: ui_buttons.AirButtonStyle.OUTLINE,
					...(allowSeries ? {} : {
						state: ui_buttons.ButtonState.DISABLED
					}),
					dataset: {
						testid: 'tasks-reminders-scope-series-btn'
					},
					onclick: () => {
						if (!allowSeries) {
							return;
						}
						complete('series');
						box.close();
					}
				}), createCancelButton({
					text: main_core.Loc.getMessage('TASKS_V2_REMINDERS_CANCEL') ?? '',
					style: ui_buttons.AirButtonStyle.PLAIN,
					dataset: {
						testid: 'tasks-reminders-scope-cancel-btn'
					},
					onclick: () => {
						complete(null);
						box.close();
					}
				})]
			});
			box.show();
		});
	}
	function showClearFutureExceptionsDialog() {
		return new Promise(resolve => {
			const complete = createSingleResolver(resolve);
			const title = main_core.Loc.getMessage('TASKS_V2_REMINDERS_CLEAR_EXCEPTIONS_TITLE') ?? '';
			const box = ui_dialogs_messagebox.MessageBox.create({
				title,
				message: main_core.Loc.getMessage('TASKS_V2_REMINDERS_CLEAR_EXCEPTIONS_MESSAGE') ?? '',
				useAirDesign: true,
				popupOptions: createPopupOptions({
					id: clearExceptionsDialogId,
					title,
					onClose: () => complete(false)
				}),
				buttons: [createButton({
					text: main_core.Loc.getMessage('TASKS_V2_REMINDERS_CLEAR_EXCEPTIONS_CONFIRM') ?? '',
					color: ui_buttons.ButtonColor.PRIMARY,
					dataset: {
						testid: 'tasks-reminders-clear-exceptions-confirm-btn'
					},
					onclick: () => {
						complete(true);
						box.close();
					}
				}), createCancelButton({
					text: main_core.Loc.getMessage('TASKS_V2_REMINDERS_CANCEL') ?? '',
					style: ui_buttons.AirButtonStyle.OUTLINE,
					dataset: {
						testid: 'tasks-reminders-clear-exceptions-cancel-btn'
					},
					onclick: () => {
						complete(false);
						box.close();
					}
				})]
			});
			box.show();
		});
	}
	function createSingleResolver(resolve) {
		let isResolved = false;
		return value => {
			if (isResolved) {
				return;
			}
			isResolved = true;
			resolve(value);
		};
	}
	function getScopeMessage(allowOccurrence, allowSeries) {
		if (!allowOccurrence) {
			return main_core.Loc.getMessage('TASKS_V2_REMINDERS_SCOPE_SERIES_ONLY_HINT') ?? '';
		}
		if (!allowSeries) {
			return main_core.Loc.getMessage('TASKS_V2_REMINDERS_SCOPE_OCCURRENCE_ONLY_HINT') ?? '';
		}
		return main_core.Loc.getMessage('TASKS_V2_REMINDERS_SCOPE_MESSAGE') ?? '';
	}

	const DeadlineIntervals = ui_vue3.defineComponent({
		name: 'TasksReminderDeadlineIntervals',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			Duration: tasks_v2_component_elements_duration.Duration,
			UiButton: ui_vue3_components_button.Button
		},
		props: {
			modelValue: {
				type: Array,
				required: true
			},
			error: {
				type: Object,
				default: () => ({})
			},
			canManageIntervals: {
				type: Boolean,
				default: true
			},
			occupiedIntervals: {
				type: Array,
				default: () => []
			}
		},
		emits: ['update:modelValue'],
		setup() {
			return {
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonIcon: ui_vue3_components_button.ButtonIcon,
				ButtonSize: ui_vue3_components_button.ButtonSize,
				Outline: ui_iconSet_api_vue.Outline
			};
		},
		computed: {
			duplicateIndexes() {
				const indexesByValue = new Map();
				this.modelValue.forEach((value, index) => {
					if (value > 0) {
						indexesByValue.set(value, [...(indexesByValue.get(value) ?? []), index]);
					}
				});
				return new Set([...indexesByValue.values()].filter(indexes => indexes.length > 1).flat());
			},
			canRemove() {
				return this.modelValue.length > 1;
			}
		},
		methods: {
			getError(index) {
				if (this.duplicateIndexes.has(index)) {
					return this.loc('TASKS_V2_REMINDERS_DEADLINE_INTERVAL_DUPLICATE');
				}
				const value = this.modelValue[index];
				if (value > 0 && this.occupiedIntervals.includes(value)) {
					return this.loc('TASKS_V2_REMINDERS_DEADLINE_INTERVAL_EXISTS');
				}
				return this.error[index] ?? '';
			},
			update(index, value) {
				const intervals = [...this.modelValue];
				intervals[index] = value;
				this.$emit('update:modelValue', intervals);
			},
			add() {
				this.$emit('update:modelValue', [...this.modelValue, 0]);
			},
			async remove(index) {
				if (!this.canRemove) {
					return;
				}
				this.$emit('update:modelValue', this.modelValue.filter((value, itemIndex) => {
					return itemIndex !== index;
				}));
				await this.$nextTick();
				const removeButtons = this.$refs.removeButtons;
				const rendered = Array.isArray(removeButtons) ? removeButtons : [removeButtons].filter(Boolean);
				const buttons = rendered.filter(button => button?.disabled === false);
				const nextButton = buttons[Math.min(index, buttons.length - 1)];
				const addButton = this.$refs.addButton?.$el;
				(nextButton ?? addButton)?.focus();
			}
		},
		template: `
		<div
			class="tasks-field-reminder-deadline-intervals"
			data-testid="tasks-reminders-field-deadline-intervals"
		>
			<div
				v-for="(interval, index) in modelValue"
				:key="index"
				class="tasks-field-reminder-deadline-interval"
				:data-testid="'tasks-reminders-interval-' + index"
			>
				<Duration
					:modelValue="interval"
					:label="index === 0 ? loc('TASKS_V2_REMINDERS_REMIND_BY_DEADLINE_TITLE') : null"
					:ariaLabel="loc('TASKS_V2_REMINDERS_REMIND_BY_DEADLINE_TITLE') + ' ' + (index + 1)"
					:unitAriaLabel="loc('TASKS_V2_REMINDERS_DURATION_UNIT_ARIA_LABEL')"
					:error="getError(index)"
					@update:modelValue="update(index, $event)"
				/>
				<div
					v-if="canManageIntervals"
					class="tasks-field-reminder-deadline-interval-remove-container"
					:class="{ '--with-label': index === 0 }"
				>
					<button
						type="button"
						class="tasks-field-reminder-deadline-interval-remove"
						ref="removeButtons"
						data-testid="tasks-reminders-remove-interval-btn"
						:disabled="!canRemove"
						:aria-label="loc('TASKS_V2_REMINDERS_DEADLINE_INTERVAL_REMOVE')"
						@click="remove(index)"
					>
						<BIcon :name="Outline.TRASHCAN" :hoverable="canRemove" aria-hidden="true"/>
					</button>
				</div>
			</div>
			<UiButton
				v-if="canManageIntervals"
				ref="addButton"
				:text="loc('TASKS_V2_REMINDERS_DEADLINE_INTERVAL_ADD')"
				:leftIcon="ButtonIcon.ADD"
				:style="AirButtonStyle.PLAIN"
				:size="ButtonSize.SMALL"
				:dataset="{ testid: 'tasks-reminders-add-interval-btn' }"
				@click="add"
			/>
		</div>
	`
	});

	const endTypes = ['taskDeadline', 'count', 'date'];
	const defaultEndCount = 1;
	const FinishSettings = ui_vue3.defineComponent({
		name: 'TasksReminderFinishSettings',
		components: {
			BInput: ui_system_input_vue.BInput,
			HoverPill: tasks_v2_component_elements_hoverPill.HoverPill,
			RichLoc: ui_vue3_components_richLoc.RichLoc,
			TextMd: ui_system_typography_vue.TextMd,
			TextXs: ui_system_typography_vue.TextXs,
			UiRadio: tasks_v2_component_elements_radio.UiRadio
		},
		props: {
			modelValue: {
				type: Object,
				required: true
			},
			hasTaskDeadline: {
				type: Boolean,
				required: true
			},
			error: {
				type: String,
				default: ''
			}
		},
		emits: ['update:modelValue'],
		setup() {
			return {
				endTypes,
				InputDesign: ui_system_input_vue.InputDesign,
				InputSize: ui_system_input_vue.InputSize
			};
		},
		data() {
			return {
				datePicker: null,
				defaultEndDate: tasks_v2_component_fields_reminders.formatProfileDate(tasks_v2_component_fields_reminders.getProfileDate(Date.now()))
			};
		},
		computed: {
			endType: {
				get() {
					return this.modelValue.type;
				},
				set(type) {
					if (type === 'taskDeadline' && !this.hasTaskDeadline) {
						return;
					}
					this.update({
						type,
						date: type === 'date' ? this.modelValue.date ?? this.defaultEndDate : null,
						count: type === 'count' ? this.endCount : null
					});
				}
			},
			endCount() {
				return this.modelValue.count ?? defaultEndCount;
			},
			endCountText() {
				return main_core.Loc.getMessagePlural('TASKS_V2_REMINDERS_RECURRENCE_END_COUNT', this.endCount) ?? '';
			},
			endDateTitle() {
				const endDate = this.modelValue.date ?? this.defaultEndDate;
				return formatDateTitle(endDate);
			},
			endDateAriaLabel() {
				return this.endType === 'date' ? `${this.loc('TASKS_V2_REMINDERS_RECURRENCE_END_DATE')}: ${this.endDateTitle}` : '';
			}
		},
		beforeUnmount() {
			this.datePicker?.destroy();
		},
		methods: {
			update(fields) {
				this.$emit('update:modelValue', {
					...this.modelValue,
					...fields
				});
			},
			updateCount(value) {
				this.update({
					count: parseInt(value.replaceAll(/\D/g, ''), 10) || 0
				});
			},
			selectEndTypeFromRow(event, type) {
				const target = event.target instanceof Element ? event.target : null;
				if (target?.closest?.('[data-reminder-row-radio]')) {
					return;
				}
				const isControlClick = Boolean(target?.closest?.('[data-reminder-row-control]'));
				if (isControlClick && this.endType === type) {
					return;
				}
				this.endType = type;
			},
			showDatePicker({
				currentTarget
			}) {
				if (this.endType !== 'date') {
					return;
				}
				this.datePicker ??= ui_vue3.markRaw(this.createDatePicker());
				this.datePicker.setTargetNode(currentTarget);
				this.datePicker.show();
			},
			createDatePicker() {
				return new ui_datePicker.DatePicker({
					targetNode: document.body,
					selectionMode: 'single',
					selectedDates: [toLocalDate(this.modelValue.date ?? this.defaultEndDate)],
					events: {
						[ui_datePicker.DatePickerEvent.SELECT]: this.handleDateSelect
					},
					popupOptions: {
						targetContainer: document.body
					}
				});
			},
			handleDateSelect(event) {
				const {
					date
				} = event.getData();
				const selectedDate = tasks_v2_lib_calendar.calendar.createDateFromUtc(date);
				this.update({
					date: tasks_v2_component_fields_reminders.formatProfileDate(selectedDate)
				});
				this.datePicker?.hide();
			},
			getEndTypeAriaLabel(type) {
				if (type === 'count') {
					return this.endCountText.replace('[count/]', String(this.endCount));
				}
				return this.loc(type === 'date' ? 'TASKS_V2_REMINDERS_RECURRENCE_END_DATE' : 'TASKS_V2_REMINDERS_RECURRENCE_END_TASKDEADLINE');
			}
		},
		template: `
		<div
			class="tasks-field-reminder-recurrence-card"
			role="group"
			:aria-label="loc('TASKS_V2_REMINDERS_RECURRENCE_END')"
			data-testid="tasks-reminders-field-end"
		>
			<div class="tasks-field-reminder-section">
				<TextMd
					tag="div"
					className="tasks-field-reminder-row tasks-field-reminder-recurrence-end-title"
				>
					<span class="tasks-field-reminder-secondary">
						{{ loc('TASKS_V2_REMINDERS_RECURRENCE_END') }}
					</span>
				</TextMd>
				<div class="tasks-field-reminder-recurrence-end-stack tasks-field-reminder-sheet__stack">
					<div
						v-for="type in endTypes"
						:key="type"
						class="tasks-field-reminder-recurrence-end-row tasks-field-reminder-action-row --selectable"
						:class="{
							'--active': endType === type,
							'--disabled': type === 'taskDeadline' && !hasTaskDeadline,
						}"
						:data-testid="'tasks-reminders-end-type-' + type"
						@click="selectEndTypeFromRow($event, type)"
					>
					<UiRadio
						tag="label"
						v-model="endType"
						:value="type"
						:disabled="type === 'taskDeadline' && !hasTaskDeadline"
						inputName="tasks-reminder-recurrence-end"
						:ariaLabel="getEndTypeAriaLabel(type)"
						data-reminder-row-radio
					/>
					<TextXs
						v-if="type === 'taskDeadline'"
						className="tasks-field-reminder-recurrence-end-row-text tasks-field-reminder-action-row__text"
					>
						{{ loc('TASKS_V2_REMINDERS_RECURRENCE_END_TASKDEADLINE') }}
					</TextXs>
					<RichLoc
						v-if="type === 'count'"
						class="tasks-field-reminder-row"
						:text="endCountText"
						placeholder="[count/]"
					>
						<template #count>
							<BInput
								:modelValue="String(endCount)"
								:size="InputSize.Sm"
								:design="endType === 'count' ? InputDesign.Grey : InputDesign.Disabled"
								:disabled="endType !== 'count'"
								:ariaLabel="getEndTypeAriaLabel('count')"
								data-testid="tasks-reminders-field-end-count"
								data-reminder-row-control
								class="tasks-field-reminder-row-number"
								@update:modelValue="updateCount"
							/>
						</template>
					</RichLoc>
					<TextXs
						v-if="type === 'date'"
						className="tasks-field-reminder-recurrence-end-row-text tasks-field-reminder-action-row__text"
					>
						{{ loc('TASKS_V2_REMINDERS_RECURRENCE_END_DATE') }}
					</TextXs>
					<HoverPill
						v-if="type === 'date'"
						:readonly="endType !== 'date'"
						textOnly
						noOffset
						:ariaLabel="endDateAriaLabel"
						:ariaHaspopup="endType === 'date' ? 'dialog' : ''"
						:tabindex="endType === 'date' ? null : -1"
						data-testid="tasks-reminders-field-end-date"
						data-reminder-row-control
						@click="showDatePicker"
					>
						<span class="tasks-field-reminder-recurrence-link">
							{{ endDateTitle }}
						</span>
					</HoverPill>
					</div>
				</div>
			</div>
			<div
				v-if="error"
				class="tasks-field-reminder-error"
				role="alert"
				data-testid="tasks-reminders-end-error"
			>
				{{ error }}
			</div>
		</div>
	`
	});
	function formatDateTitle(date) {
		return main_date.DateTimeFormat.format(main_date.DateTimeFormat.getFormat('LONG_DATE_FORMAT'), toLocalDate(date).getTime() / 1000);
	}
	function toLocalDate(date) {
		const [year, month, day] = date.split('-').map(Number);
		return new Date(year, month - 1, day);
	}

	const frequencies = ['daily', 'weekly', 'monthly'];
	const week = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
	const weekValues = {
		Mon: 'mon',
		Tue: 'tue',
		Wed: 'wed',
		Thu: 'thu',
		Fri: 'fri',
		Sat: 'sat',
		Sun: 'sun'
	};
	const orderedWeekValues = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
	const monthlyWeekValues = {
		Mon: tasks_v2_const.ReplicationWeekDayIndex.Monday,
		Tue: tasks_v2_const.ReplicationWeekDayIndex.Tuesday,
		Wed: tasks_v2_const.ReplicationWeekDayIndex.Wednesday,
		Thu: tasks_v2_const.ReplicationWeekDayIndex.Thursday,
		Fri: tasks_v2_const.ReplicationWeekDayIndex.Friday,
		Sat: tasks_v2_const.ReplicationWeekDayIndex.Saturday,
		Sun: tasks_v2_const.ReplicationWeekDayIndex.Sunday
	};
	const weekStartIndices = {
		SU: 0,
		MO: 1,
		TU: 2,
		WE: 3,
		TH: 4,
		FR: 5,
		SA: 6
	};
	const PeriodSettings = ui_vue3.defineComponent({
		name: 'TasksReminderPeriodSettings',
		components: {
			BInput: ui_system_input_vue.BInput,
			Chip: ui_system_chip_vue.Chip,
			RichLoc: ui_vue3_components_richLoc.RichLoc,
			Text2Xs: ui_system_typography_vue.Text2Xs,
			TextMd: ui_system_typography_vue.TextMd,
			UiRadio: tasks_v2_component_elements_radio.UiRadio,
			UiSelect: tasks_v2_component_elements_select.UiSelect
		},
		props: {
			modelValue: {
				type: Object,
				required: true
			},
			error: {
				type: String,
				default: ''
			}
		},
		emits: ['update:modelValue'],
		setup() {
			return {
				ChipDesign: ui_system_chip_vue.ChipDesign,
				ChipSize: ui_system_chip_vue.ChipSize,
				InputDesign: ui_system_input_vue.InputDesign,
				InputSize: ui_system_input_vue.InputSize,
				ReplicationMonthlyType: tasks_v2_const.ReplicationMonthlyType
			};
		},
		data() {
			return {
				prevMonthDay: 1
			};
		},
		computed: {
			title() {
				return this.loc('TASKS_V2_REMINDERS_RECURRENCE_REPEAT');
			},
			periodLabel() {
				return this.loc('TASKS_V2_REMINDERS_RECURRENCE_PERIOD_LABEL');
			},
			frequencyItems() {
				return frequencies.map(frequency => ({
					id: frequency,
					title: main_core.Loc.getMessagePlural(`TASKS_V2_REMINDERS_RECURRENCE_FREQUENCY_${frequency.toUpperCase()}`, this.modelValue.interval) ?? ''
				}));
			},
			frequencyItem() {
				return this.frequencyItems.find(({
					id
				}) => id === this.modelValue.frequency) ?? this.frequencyItems[0];
			},
			frequencyMenuOptions() {
				return {
					width: 160
				};
			},
			weekDays() {
				return this.orderedWeek.map(day => ({
					label: main_date.DateTimeFormat.format('D', getNearestWeekDayDate(day)).toLocaleLowerCase(),
					value: weekValues[day]
				}));
			},
			orderedWeek() {
				const weekStartIndex = weekStartIndices[tasks_v2_lib_calendar.calendar.weekStart] ?? 0;
				return [week.slice(weekStartIndex), week.slice(0, weekStartIndex)].flat(1);
			},
			monthlyType() {
				return this.modelValue.monthlyType ?? tasks_v2_const.ReplicationMonthlyType.Absolute;
			},
			monthDay() {
				return this.modelValue.monthDay ?? this.getStartDate().getUTCDate();
			},
			monthlyWeekDayNumberLocaleAlt() {
				if (this.monthlyWeekDay === tasks_v2_const.ReplicationWeekDayIndex.Sunday) {
					return '_ALT_1';
				}
				if (this.monthlyWeekDay === tasks_v2_const.ReplicationWeekDayIndex.Wednesday || this.monthlyWeekDay === tasks_v2_const.ReplicationWeekDayIndex.Friday || this.monthlyWeekDay === tasks_v2_const.ReplicationWeekDayIndex.Saturday) {
					return '_ALT_0';
				}
				return '';
			},
			monthlyWeekDayNumberItems() {
				const suffix = this.monthlyWeekDayNumberLocaleAlt;
				return [{
					id: tasks_v2_const.ReplicationWeekDayNum.First,
					title: this.loc(`TASKS_V2_REMINDERS_RECURRENCE_WEEK_DAY_NUMBER_FIRST${suffix}`)
				}, {
					id: tasks_v2_const.ReplicationWeekDayNum.Second,
					title: this.loc(`TASKS_V2_REMINDERS_RECURRENCE_WEEK_DAY_NUMBER_SECOND${suffix}`)
				}, {
					id: tasks_v2_const.ReplicationWeekDayNum.Third,
					title: this.loc(`TASKS_V2_REMINDERS_RECURRENCE_WEEK_DAY_NUMBER_THIRD${suffix}`)
				}, {
					id: tasks_v2_const.ReplicationWeekDayNum.Fourth,
					title: this.loc(`TASKS_V2_REMINDERS_RECURRENCE_WEEK_DAY_NUMBER_FOURTH${suffix}`)
				}, {
					id: tasks_v2_const.ReplicationWeekDayNum.Last,
					title: this.loc(`TASKS_V2_REMINDERS_RECURRENCE_WEEK_DAY_NUMBER_LAST${suffix}`)
				}];
			},
			monthlyWeekDayNumberItem() {
				return this.monthlyWeekDayNumberItems.find(({
					id
				}) => id === this.monthlyWeekDayNum) ?? this.monthlyWeekDayNumberItems[0];
			},
			monthlyWeekDayItems() {
				return this.orderedWeek.map(day => ({
					id: monthlyWeekValues[day],
					title: main_date.DateTimeFormat.format('l', getNearestWeekDayDate(day))
				}));
			},
			monthlyWeekDayItem() {
				return this.monthlyWeekDayItems.find(({
					id
				}) => id === this.monthlyWeekDay) ?? this.monthlyWeekDayItems[0];
			},
			monthlyWeekDayNum() {
				return this.modelValue.monthlyWeekDayNum ?? tasks_v2_const.ReplicationWeekDayNum.First;
			},
			monthlyWeekDay() {
				return this.modelValue.monthlyWeekDay ?? tasks_v2_const.ReplicationWeekDayIndex.Monday;
			},
			monthlyAbsoluteAriaLabel() {
				return this.loc('TASKS_V2_REMINDERS_RECURRENCE_MONTH_DAY').replace('[day/]', String(this.monthDay));
			},
			monthlyRelativeAriaLabel() {
				return `${this.monthlyWeekDayNumberItem.title} ${this.monthlyWeekDayItem.title}`;
			}
		},
		mounted() {
			this.prevMonthDay = this.monthDay;
		},
		methods: {
			update(fields) {
				this.$emit('update:modelValue', {
					...this.modelValue,
					...fields
				});
			},
			updateInterval(value) {
				this.update({
					interval: parseInt(value.replaceAll(/\D/g, ''), 10) || 0
				});
			},
			updateMonthDay(value) {
				let monthDay = parseInt(value.replaceAll(/\D/g, ''), 10) || 0;
				if (!Number.isInteger(monthDay) || monthDay < 1 || monthDay > 31) {
					monthDay = this.prevMonthDay;
				}
				this.prevMonthDay = monthDay;
				this.update({
					monthDay
				});
			},
			selectMonthlyType(monthlyType) {
				if (monthlyType === tasks_v2_const.ReplicationMonthlyType.Absolute) {
					this.update({
						monthlyType,
						monthDay: this.monthDay,
						monthlyWeekDayNum: null,
						monthlyWeekDay: null
					});
					return;
				}
				this.update({
					monthlyType,
					monthDay: null,
					monthlyWeekDayNum: this.monthlyWeekDayNum,
					monthlyWeekDay: this.monthlyWeekDay
				});
			},
			selectMonthlyTypeFromRow(event, monthlyType) {
				const target = event.target instanceof Element ? event.target : null;
				if (target?.closest?.('[data-reminder-row-radio]')) {
					return;
				}
				const isControlClick = Boolean(target?.closest?.('[data-reminder-row-control]'));
				if (isControlClick && this.monthlyType === monthlyType) {
					return;
				}
				this.selectMonthlyType(monthlyType);
			},
			selectMonthlyWeekDayNumber(item) {
				this.update({
					monthlyWeekDayNum: item.id
				});
			},
			selectMonthlyWeekDay(item) {
				this.update({
					monthlyWeekDay: item.id
				});
			},
			toggleWeekDay(day) {
				const weekDays = this.modelValue.weekDays.includes(day) ? this.modelValue.weekDays.filter(value => value !== day) : [...this.modelValue.weekDays, day].sort((first, second) => orderedWeekValues.indexOf(first) - orderedWeekValues.indexOf(second));
				this.update({
					weekDays
				});
			},
			defaultWeekDays() {
				const day = week[this.getStartDate().getUTCDay()];
				return [weekValues[day]];
			},
			selectFrequency(item) {
				const frequency = item.id;
				const isMonthly = frequency === 'monthly';
				const monthlyType = this.modelValue.monthlyType ?? tasks_v2_const.ReplicationMonthlyType.Absolute;
				this.update({
					frequency,
					weekDays: frequency === 'weekly' ? this.defaultWeekDays() : [],
					monthlyType: isMonthly ? monthlyType : null,
					monthDay: isMonthly && monthlyType === tasks_v2_const.ReplicationMonthlyType.Absolute ? this.modelValue.monthDay ?? this.getStartDate().getUTCDate() : null,
					monthlyWeekDayNum: isMonthly && monthlyType === tasks_v2_const.ReplicationMonthlyType.Relative ? this.monthlyWeekDayNum : null,
					monthlyWeekDay: isMonthly && monthlyType === tasks_v2_const.ReplicationMonthlyType.Relative ? this.monthlyWeekDay : null
				});
			},
			getStartDate() {
				return new Date(`${this.modelValue.startDate}T00:00:00Z`);
			}
		},
		template: `
		<div
			class="tasks-field-reminder-period-settings"
			data-testid="tasks-reminders-field-period"
		>
			<div class="tasks-field-reminder-repeat-select">
				<TextMd tag="div" className="tasks-field-reminder-secondary">
					{{ periodLabel }}
				</TextMd>
				<div class="tasks-field-reminder-interval">
					<BInput
						:modelValue="String(modelValue.interval)"
						:size="InputSize.Md"
						:design="InputDesign.Grey"
						:ariaLabel="periodLabel"
						data-testid="tasks-reminders-field-interval"
						@update:modelValue="updateInterval"
					/>
				</div>
				<div class="tasks-field-reminder-period-select">
					<UiSelect
						:item="frequencyItem"
						:items="frequencyItems"
						:size="InputSize.Md"
						:menuOptions="frequencyMenuOptions"
						:ariaLabel="periodLabel"
						data-testid="tasks-reminders-field-frequency"
						@update:item="selectFrequency"
					/>
				</div>
			</div>
			<div
				v-if="error"
				class="tasks-field-reminder-error"
				role="alert"
				data-testid="tasks-reminders-period-error"
			>
				{{ error }}
			</div>
			<div
				v-if="modelValue.frequency === 'weekly'"
				class="tasks-field-reminder-week"
				role="group"
				:aria-label="loc('TASKS_V2_REMINDERS_RECURRENCE_WEEK_DAYS')"
				data-testid="tasks-reminders-field-week-days"
			>
				<Text2Xs tag="div" className="tasks-field-reminder-week-title">
					{{ loc('TASKS_V2_REMINDERS_RECURRENCE_WEEK_DAYS') }}
				</Text2Xs>
				<div class="tasks-field-reminder-weekdays">
					<Chip
						v-for="day in weekDays"
						:key="day.value"
						class="tasks-field-reminder-weekday-chip"
						:text="day.label"
						:size="ChipSize.Md"
						:design="modelValue.weekDays.includes(day.value)
							? ChipDesign.Filled
							: ChipDesign.Outline"
						rounded
						role="checkbox"
						:aria-checked="modelValue.weekDays.includes(day.value)"
						:data-testid="'tasks-reminders-week-day-' + day.value"
						@click="toggleWeekDay(day.value)"
						@keydown.space.prevent="toggleWeekDay(day.value)"
					/>
				</div>
			</div>
			<div
				v-if="modelValue.frequency === 'monthly'"
				class="tasks-field-reminder-month"
				role="group"
				:aria-label="loc('TASKS_V2_REMINDERS_RECURRENCE_MONTH_DAY_ARIA_LABEL')"
				data-testid="tasks-reminders-field-month-day"
			>
				<div
					class="tasks-field-reminder-action-row --selectable"
					:class="{ '--active': monthlyType === ReplicationMonthlyType.Absolute }"
					data-testid="tasks-reminders-monthly-type-absolute"
					@click="selectMonthlyTypeFromRow($event, ReplicationMonthlyType.Absolute)"
				>
					<UiRadio
						:modelValue="monthlyType"
						:value="ReplicationMonthlyType.Absolute"
						inputName="tasks-field-reminder-monthly-type"
						:ariaLabel="monthlyAbsoluteAriaLabel"
						data-reminder-row-radio
						@update:modelValue="selectMonthlyType"
					/>
					<RichLoc
						class="tasks-field-reminder-row"
						:text="loc('TASKS_V2_REMINDERS_RECURRENCE_MONTH_DAY')"
						placeholder="[day/]"
					>
						<template #day>
							<BInput
								:modelValue="String(monthDay)"
								:size="InputSize.Md"
								:design="monthlyType === ReplicationMonthlyType.Absolute
									? InputDesign.Grey
									: InputDesign.Disabled"
								:disabled="monthlyType !== ReplicationMonthlyType.Absolute"
								stretched
								:ariaLabel="monthlyAbsoluteAriaLabel"
								data-testid="tasks-reminders-field-month-day-value"
								data-reminder-row-control
								class="tasks-field-reminder-row-number"
								@update:modelValue="updateMonthDay"
							/>
						</template>
					</RichLoc>
				</div>
				<div
					class="tasks-field-reminder-action-row --selectable"
					:class="{ '--active': monthlyType === ReplicationMonthlyType.Relative }"
					data-testid="tasks-reminders-monthly-type-relative"
					@click="selectMonthlyTypeFromRow($event, ReplicationMonthlyType.Relative)"
				>
					<UiRadio
						:modelValue="monthlyType"
						:value="ReplicationMonthlyType.Relative"
						inputName="tasks-field-reminder-monthly-type"
						:ariaLabel="monthlyRelativeAriaLabel"
						data-reminder-row-radio
						@update:modelValue="selectMonthlyType"
					/>
					<TextMd tag="span" className="tasks-field-reminder-month-relative-prefix">
						{{ loc('TASKS_V2_REMINDERS_RECURRENCE_MONTH_RELATIVE_PREFIX') }}
					</TextMd>
					<UiSelect
						class="tasks-field-reminder-monthly-select --number"
						:item="monthlyWeekDayNumberItem"
						:items="monthlyWeekDayNumberItems"
						:size="InputSize.Md"
						:disabled="monthlyType !== ReplicationMonthlyType.Relative"
						:ariaLabel="monthlyRelativeAriaLabel"
						data-testid="tasks-reminders-field-monthly-week-num"
						data-reminder-row-control
						@update:item="selectMonthlyWeekDayNumber"
					/>
					<UiSelect
						class="tasks-field-reminder-monthly-select --weekday"
						:item="monthlyWeekDayItem"
						:items="monthlyWeekDayItems"
						:size="InputSize.Md"
						:disabled="monthlyType !== ReplicationMonthlyType.Relative"
						:ariaLabel="monthlyRelativeAriaLabel"
						data-testid="tasks-reminders-field-monthly-week-day"
						data-reminder-row-control
						@update:item="selectMonthlyWeekDay"
					/>
				</div>
			</div>
		</div>
	`
	});
	function getNearestWeekDayDate(day) {
		const date = new Date();
		date.setDate(date.getDate() + (week.indexOf(day) - date.getDay()) % 7);
		return date;
	}

	const RecurrenceSettings = ui_vue3.defineComponent({
		name: 'TasksReminderRecurrenceSettings',
		components: {
			FinishSettings,
			PeriodSettings
		},
		props: {
			modelValue: {
				type: Object,
				required: true
			},
			taskDeadlineTs: {
				type: Number,
				default: 0
			},
			errors: {
				type: Object,
				default: () => ({})
			}
		},
		emits: ['update:modelValue', 'clearError'],
		methods: {
			update(fields, errorSection) {
				this.$emit('update:modelValue', {
					...this.modelValue,
					...fields
				});
				this.$emit('clearError', errorSection);
			}
		},
		template: `
		<div
			class="tasks-field-reminder-recurrence-settings"
			data-testid="tasks-reminders-field-recurrence"
		>
			<PeriodSettings
				:modelValue
				:error="errors.period"
				@update:modelValue="update($event, 'period')"
			/>
			<FinishSettings
				:modelValue="modelValue.end"
				:hasTaskDeadline="taskDeadlineTs > 0"
				:error="errors.end"
				@update:modelValue="update({ end: $event }, 'end')"
			/>
		</div>
	`
	});
	function createDefaultRecurrence(taskDeadlineTs = 0, profileTimeZone = tasks_v2_component_fields_reminders.getProfileTimeZone()) {
		const now = Date.now();
		const minuteDuration = 60 * 1000;
		const nextMinuteTs = Math.floor(now / minuteDuration) * minuteDuration + minuteDuration;
		const date = tasks_v2_component_fields_reminders.getProfileDate(nextMinuteTs, profileTimeZone);
		return {
			startDate: tasks_v2_component_fields_reminders.formatProfileDate(date),
			time: tasks_v2_component_fields_reminders.formatProfileTime(date),
			frequency: 'daily',
			interval: 1,
			weekDays: [],
			monthlyType: tasks_v2_const.ReplicationMonthlyType.Absolute,
			monthDay: null,
			monthlyWeekDayNum: null,
			monthlyWeekDay: null,
			end: taskDeadlineTs > 0 ? {
				type: 'taskDeadline'
			} : {
				type: 'count',
				count: 1
			}
		};
	}

	const recurringRemindersAha = {
		shouldShow: key => tasks_v2_lib_ahaMoments.ahaMoments.shouldShow(key),
		isActive: key => tasks_v2_lib_ahaMoments.ahaMoments.isActive(key),
		setActive: key => tasks_v2_lib_ahaMoments.ahaMoments.setActive(key),
		setShown: key => tasks_v2_lib_ahaMoments.ahaMoments.setShown(key),
		setInactive: key => tasks_v2_lib_ahaMoments.ahaMoments.setInactive(key)
	};
	const remindByValues = [tasks_v2_const.RemindBy.Date, tasks_v2_const.RemindBy.Deadline];
	const remindViaValues = [tasks_v2_const.RemindVia.Notification, tasks_v2_const.RemindVia.Email];
	const focusableSelector = 'input, button, [tabindex]:not([tabindex="-1"])';
	const openKeys = new Set(['Enter', ' ', 'ArrowDown']);
	const visibleLabelSelector = '.ui-system-input-label:not(.--error)';
	const confirmClearExceptionsCode = 'TASK_REMINDER_CONFIRM_CLEAR_EXCEPTIONS';
	const occurrenceNotFoundCode = 'TASK_REMINDER_OCCURRENCE_NOT_FOUND';
	const recurrenceErrorFields = {
		start: 'recurrenceStart',
		period: 'recurrencePeriod',
		time: 'recurrenceTime',
		end: 'recurrenceEnd'
	};
	const ReminderSheetContent = ui_vue3.defineComponent({
		name: 'TasksReminderSheetContent',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			BInput: ui_system_input_vue.BInput,
			BMenu: ui_system_menu_vue.BMenu,
			DeadlineIntervals,
			HeadlineMd: ui_system_typography_vue.HeadlineMd,
			HeadlineSm: ui_system_typography_vue.HeadlineSm,
			Hint: tasks_v2_component_elements_hint.Hint,
			RecurrenceSettings,
			Switcher: ui_vue3_components_switcher.Switcher,
			TextMd: ui_system_typography_vue.TextMd,
			TextSm: ui_system_typography_vue.TextSm,
			UiButton: ui_vue3_components_button.Button
		},
		props: {
			reminderId: {
				type: [Number, String],
				required: true
			},
			close: {
				type: Function,
				required: true
			},
			isSheetOpened: {
				type: Boolean,
				default: false
			}
		},
		setup() {
			return {
				task: ui_vue3.inject('task'),
				taskId: ui_vue3.inject('taskId'),
				analytics: ui_vue3.inject('analytics'),
				cardType: ui_vue3.inject('cardType'),
				embedded: ui_vue3.inject('embedded', false),
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize,
				Outline: ui_iconSet_api_vue.Outline,
				ChipDesign: ui_system_chip_vue.ChipDesign,
				InputDesign: ui_system_input_vue.InputDesign,
				RemindBy: tasks_v2_const.RemindBy,
				remindersMeta: tasks_v2_component_fields_reminders.remindersMeta,
				typeMenuId: `tasks-reminder-type-menu-${main_core.Text.getRandom()}`,
				viaMenuId: `tasks-reminder-via-menu-${main_core.Text.getRandom()}`,
				pickerPopupId: `tasks-reminder-picker-${main_core.Text.getRandom()}`
			};
		},
		data() {
			return {
				recipients: [tasks_v2_const.RemindTo.Responsible],
				remindBy: tasks_v2_const.RemindBy.Date,
				dateTs: null,
				deadlineIntervals: [0],
				remindVia: tasks_v2_const.RemindVia.Notification,
				isRecurring: false,
				recurrence: createDefaultRecurrence(),
				isDialogShown: false,
				isPickerShown: false,
				isTypeMenuShown: false,
				isViaMenuShown: false,
				isSaving: false,
				isObsolete: false,
				errors: {},
				saveError: '',
				blockingFormError: null,
				rebaseNotice: '',
				userPatch: null,
				originalDraft: null,
				dialog: null,
				picker: null,
				dialogPopupId: null,
				mountedMenuIds: [],
				triggerAriaObservers: [],
				isRecurringAhaShown: false,
				recurringAhaOffsetLeft: 0,
				recurringAhaPulsar: null
			};
		},
		computed: {
			reminder() {
				return this.$store.getters[`${tasks_v2_const.Model.Reminders}/getById`](this.reminderId) ?? null;
			},
			isSeries() {
				return Boolean(this.reminder?.recurrence);
			},
			isLegacyReadOnly() {
				return this.reminder?.compatibilityMode === 'legacyReadOnly';
			},
			isLegacyReminder() {
				return this.isLegacyReadOnly || Boolean(this.reminder?.rrule);
			},
			isNewSeries() {
				return this.isRecurring && !this.reminder?.series && !this.isLegacyReadOnly;
			},
			showRepeatSwitcher() {
				return this.remindBy === tasks_v2_const.RemindBy.Date && (this.isSeries || !this.isLegacyReminder);
			},
			switcherOptions() {
				return {
					size: ui_switcher.SwitcherSize.medium,
					useAirDesign: true
				};
			},
			recurringAhaOptions() {
				return {
					closeIcon: true,
					autoHide: false,
					offsetLeft: this.recurringAhaOffsetLeft,
					role: 'status',
					ariaLabel: this.loc('TASKS_V2_REMINDERS_AHA_TITLE')
				};
			},
			before() {
				return this.remindBy === tasks_v2_const.RemindBy.Deadline ? this.deadlineIntervals[0] : null;
			},
			loadedReminderIds() {
				return this.$store.getters[`${tasks_v2_const.Model.Reminders}/getIds`](this.taskId, tasks_v2_core.Core.getParams().currentUser.id);
			},
			occupiedDeadlineIntervals() {
				return this.$store.getters[`${tasks_v2_const.Model.Reminders}/getByIds`](this.loadedReminderIds).filter(reminder => {
					return reminder.id !== this.reminderId && reminder.remindBy === tasks_v2_const.RemindBy.Deadline && isFiniteNumber(reminder.before);
				}).map(reminder => reminder.before);
			},
			typeMenuOptions() {
				return () => ({
					bindElement: this.$refs.type.$el,
					closeOnItemClick: false,
					items: remindByValues.map(remindBy => {
						const isDisabled = remindBy === tasks_v2_const.RemindBy.Deadline && this.task.deadlineTs <= 0;
						return {
							title: tasks_v2_component_fields_reminders.remindersMeta.by[remindBy],
							isSelected: remindBy === this.remindBy,
							design: isDisabled ? ui_system_menu_vue.MenuItemDesign.Disabled : ui_system_menu_vue.MenuItemDesign.Default,
							onClick: () => {
								if (!isDisabled) {
									this.remindBy = remindBy;
									this.isRecurring = false;
									this.isTypeMenuShown = false;
									this.clearErrors();
								}
							}
						};
					}),
					targetContainer: document.body
				});
			},
			viaMenuOptions() {
				return () => ({
					bindElement: this.$refs.via.$el,
					items: remindViaValues.map(remindVia => ({
						title: tasks_v2_component_fields_reminders.remindersMeta.via[remindVia].title,
						icon: tasks_v2_component_fields_reminders.remindersMeta.via[remindVia].icon,
						isSelected: remindVia === this.remindVia,
						onClick: () => {
							this.remindVia = remindVia;
						}
					})),
					targetContainer: document.body
				});
			},
			usersChips() {
				return this.recipients.map(id => ({
					id,
					design: ui_system_chip_vue.ChipDesign.Tinted,
					text: tasks_v2_component_fields_reminders.remindersMeta.to[id].title,
					withClear: !this.isLegacyReadOnly
				}));
			},
			title() {
				return this.reminderId ? this.loc('TASKS_V2_REMINDERS_UPDATE_SHEET') : this.loc('TASKS_V2_REMINDERS_ADD_SHEET');
			},
			draftRecurrence() {
				return this.isRecurring ? this.recurrence : null;
			},
			hasRuleChanges() {
				return !isEqual(this.draftRecurrence, this.originalDraft?.recurrence);
			},
			hasOccurrenceChanges() {
				return this.remindBy !== tasks_v2_const.RemindBy.Deadline && this.dateTs !== this.originalDraft?.dateTs;
			},
			hasSharedChanges() {
				return this.hasRecipientChanges || this.hasViaChanges;
			},
			hasRecipientChanges() {
				return !isEqual([...this.recipients].sort(), [...(this.originalDraft?.recipients ?? [])].sort());
			},
			hasViaChanges() {
				return this.remindVia !== this.originalDraft?.remindVia;
			},
			hasTypeChanges() {
				return this.remindBy !== this.originalDraft?.remindBy || !isEqual(this.deadlineIntervals, this.originalDraft?.deadlineIntervals);
			},
			clearsRecurrence() {
				return this.isSeries && !this.isRecurring;
			},
			hasScopeConflict() {
				return this.isSeries && !this.clearsRecurrence && this.hasRuleChanges && this.hasOccurrenceChanges;
			},
			hasSeriesChanges() {
				return this.hasRuleChanges || this.hasOccurrenceChanges || this.hasSharedChanges;
			},
			hasOccurrenceId() {
				return main_core.Type.isStringFilled(this.reminder?.series?.nextOccurrence?.occurrenceId);
			},
			canSubmit() {
				return !this.isSaving && !this.blockingFormError && !this.isLegacyReadOnly && this.task.rights.reminder;
			},
			canRecoverConflict() {
				return this.blockingFormError?.customData.recoveryAction === 'reloadAndReapply';
			},
			recurrenceErrors() {
				return {
					start: this.errors.recurrenceStart,
					period: this.errors.recurrencePeriod,
					time: this.errors.recurrenceTime,
					end: this.errors.recurrenceEnd
				};
			},
			dateFieldLabel() {
				if (!this.isRecurring) {
					return this.loc('TASKS_V2_REMINDERS_REMIND_BY_DATE_TITLE');
				}
				return this.isNewSeries ? this.loc('TASKS_V2_REMINDERS_RECURRENCE_FIRST_REMINDER') : this.loc('TASKS_V2_REMINDERS_RECURRENCE_NEXT_OCCURRENCE');
			},
			dateFieldError() {
				return this.isNewSeries ? this.firstReminderError : this.errors.date;
			},
			isDateFieldDisabled() {
				return this.isLegacyReadOnly || Boolean(this.reminder?.series) && !this.hasOccurrenceId;
			},
			isTypeFieldDisabled() {
				return this.isLegacyReadOnly || this.isSeries && !this.clearsRecurrence;
			},
			isRepeatSwitcherDisabled() {
				return this.isLegacyReadOnly || this.isSeries && !this.hasOccurrenceId;
			},
			canClearDateField() {
				return !this.isRecurring && (this.dateTs ?? 0) > 0;
			},
			firstReminderError() {
				return this.errors.recurrenceStart ?? this.errors.recurrenceTime ?? this.errors.date;
			},
			triggers() {
				return [{
					ref: 'recipient',
					label: this.loc('TASKS_V2_REMINDERS_RECIPIENT'),
					inputValue: '',
					haspopup: 'dialog',
					controls: this.dialogPopupId,
					isOpen: this.isDialogShown,
					isExpanded: this.isDialogShown,
					isDisabled: this.isLegacyReadOnly,
					open: () => this.openFromTrigger('recipient', this.showDialog),
					close: () => this.dialog?.hide()
				}, {
					ref: 'type',
					label: this.loc('TASKS_V2_REMINDERS_TYPE'),
					inputValue: tasks_v2_component_fields_reminders.remindersMeta.by[this.remindBy],
					haspopup: 'menu',
					controls: this.typeMenuId,
					isOpen: this.isTypeMenuShown,
					isExpanded: this.isMenuMounted(this.typeMenuId),
					isDisabled: this.isTypeFieldDisabled,
					open: () => this.showTypeMenu(),
					close: () => {
						this.isTypeMenuShown = false;
					}
				}, {
					ref: 'date',
					label: this.dateFieldLabel,
					inputValue: this.formatDate(this.dateTs),
					haspopup: 'dialog',
					controls: this.pickerPopupId,
					isOpen: this.isPickerShown,
					isExpanded: this.isPickerShown,
					isDisabled: this.isDateFieldDisabled,
					open: () => this.openFromTrigger('date', this.showPicker),
					close: () => this.picker?.hide()
				}, {
					ref: 'via',
					label: this.loc('TASKS_V2_REMINDERS_SEND_VIA'),
					inputValue: tasks_v2_component_fields_reminders.remindersMeta.via[this.remindVia].title,
					haspopup: 'menu',
					controls: this.viaMenuId,
					isOpen: this.isViaMenuShown,
					isExpanded: this.isMenuMounted(this.viaMenuId),
					isDisabled: this.isLegacyReadOnly,
					open: () => this.showViaMenu(),
					close: () => {
						this.isViaMenuShown = false;
					}
				}];
			}
		},
		watch: {
			triggers: {
				handler() {
					this.syncAria();
				},
				flush: 'post'
			},
			isRecurring(isRecurring) {
				this.updateSheetAppearance(isRecurring);
			},
			showRepeatSwitcher(showRepeatSwitcher) {
				if (showRepeatSwitcher) {
					this.tryShowRecurringAha();
					return;
				}
				this.closeRecurringAha();
			},
			isSheetOpened() {
				this.tryShowRecurringAha();
			}
		},
		created() {
			this.recurrence = createDefaultRecurrence(this.task.deadlineTs);
			this.applyReminder(this.reminder);
			this.originalDraft = this.createDraftSnapshot();
			void this.loadTaskReminders();
		},
		mounted() {
			this.updateSheetAppearance(this.isRecurring);
			this.tryShowRecurringAha();
			this.syncAria();
			this.observeTriggerAria();
			main_core.Event.bind(window, 'keyup', this.handleWindowKeyUp, true);
		},
		beforeUnmount() {
			this.updateSheetAppearance(false);
			this.destroyRecurringAhaPulsar();
			this.picker?.destroy();
			this.dialog?.destroy();
			this.triggerAriaObservers.forEach(observer => observer.disconnect());
			main_core.Event.unbind(window, 'keyup', this.handleWindowKeyUp, true);
		},
		methods: {
			getRecurrenceTimeZone() {
				const recurrenceTimeZone = this.isRecurring ? this.recurrence.timeZoneId : null;
				return main_core.Type.isStringFilled(recurrenceTimeZone) ? tasks_v2_component_fields_reminders.normalizeProfileTimeZone(recurrenceTimeZone) : tasks_v2_component_fields_reminders.getProfileTimeZone();
			},
			updateSheetAppearance(isRecurring) {
				const sheet = this.$refs.sheet?.closest('.tasks-bottom-sheet-reminder-content');
				if (sheet instanceof HTMLElement) {
					main_core.Dom.toggleClass(sheet, '--recurring', isRecurring);
				}
			},
			applyReminder(reminder) {
				if (!reminder) {
					return;
				}
				this.recipients = reminder.recipients?.length ? [...reminder.recipients] : [reminder.recipient ?? tasks_v2_const.RemindTo.Responsible];
				this.remindBy = reminder.remindBy ?? tasks_v2_const.RemindBy.Date;
				this.remindVia = reminder.remindVia ?? tasks_v2_const.RemindVia.Notification;
				this.isRecurring = Boolean(reminder.recurrence);
				this.recurrence = reminder.recurrence ? clone(reminder.recurrence) : this.recurrence;
				this.dateTs = reminder.series?.nextOccurrence?.effectiveTs ?? reminder.nextRemindTs;
				if (this.isNewSeries && !isFiniteNumber(this.dateTs)) {
					this.dateTs = this.recurrenceStartTs();
				}
				if (reminder.remindBy === tasks_v2_const.RemindBy.Deadline) {
					this.deadlineIntervals = [reminder.before ?? this.task.deadlineTs - (reminder.nextRemindTs ?? 0)];
				}
			},
			async loadTaskReminders() {
				if (this.loadedReminderIds.length > 0) {
					return;
				}
				await tasks_v2_provider_service_remindersService.remindersService.list(this.taskId).catch(() => null);
			},
			createDraftSnapshot() {
				return {
					recipients: [...this.recipients],
					remindBy: this.remindBy,
					remindVia: this.remindVia,
					dateTs: this.dateTs,
					deadlineIntervals: [...this.deadlineIntervals],
					recurrence: clone(this.draftRecurrence)
				};
			},
			async save() {
				if (!this.canSubmit) {
					return;
				}
				this.clearErrors();
				if (!this.validateDraft()) {
					await this.$nextTick();
					this.focusFirstError();
					return;
				}
				this.isSaving = true;
				try {
					let isSaved = true;
					if (this.reminderId) {
						isSaved = await this.updateReminder();
					} else {
						await this.addReminders();
					}
					if (isSaved) {
						this.close();
					}
				} catch (error) {
					await this.applyError(error);
				} finally {
					this.isSaving = false;
				}
			},
			async addReminders() {
				const reminders = this.remindBy === tasks_v2_const.RemindBy.Deadline ? this.deadlineIntervals.map((before, index) => this.createReminder(before, `tmp${Date.now()}-${index}`)) : [this.createReminder(null, `tmp${Date.now()}`)];
				try {
					await (reminders.length === 1 ? tasks_v2_provider_service_remindersService.remindersService.add(reminders[0]) : tasks_v2_provider_service_remindersService.remindersService.addMany(this.taskId, reminders));
				} catch (error) {
					this.sendAnalytics(false);
					throw error;
				}
				this.sendAnalytics(true);
			},
			sendAnalytics(isSuccess) {
				const group = this.$store.getters[`${tasks_v2_const.Model.Groups}/getById`](this.task.groupId);
				tasks_v2_lib_analytics.analytics.sendReminderAdd(this.analytics, {
					cardType: this.cardType,
					embedded: this.embedded,
					isSuccess,
					taskId: this.taskId,
					viewersCount: this.task.auditorsIds?.length ?? 0,
					coexecutorsCount: this.task.accomplicesIds?.length ?? 0,
					collabId: group?.type === tasks_v2_const.GroupType.Collab ? group.id : null
				});
			},
			async updateReminder() {
				const reminder = this.createReminder(this.before, this.reminderId);
				if (!this.isSeries) {
					await tasks_v2_provider_service_remindersService.remindersService.update(reminder);
					return true;
				}
				if (!this.hasSeriesChanges) {
					return true;
				}
				const options = await this.createRecurringMutationOptions();
				if (!options) {
					return false;
				}
				this.userPatch = this.createUserPatch();
				return this.updateSeries(reminder, options);
			},
			async updateSeries(reminder, options) {
				try {
					await tasks_v2_provider_service_remindersService.remindersService.update(reminder, options);
					return true;
				} catch (error) {
					if (!hasErrorCode(error, confirmClearExceptionsCode)) {
						throw error;
					}
				}
				const isConfirmed = await showClearFutureExceptionsDialog();
				if (!isConfirmed) {
					return false;
				}
				await tasks_v2_provider_service_remindersService.remindersService.update(reminder, {
					...options,
					confirmClearFutureExceptions: true
				});
				return true;
			},
			async createRecurringMutationOptions() {
				let seriesPatch = this.createSeriesPatch();
				let occurrencePatch = null;
				const occurrenceId = this.reminder?.series?.nextOccurrence?.occurrenceId;
				const nextRemindTs = this.dateTs;
				if (this.hasOccurrenceChanges) {
					if (nextRemindTs === null) {
						return null;
					}
					if (!main_core.Type.isStringFilled(occurrenceId)) {
						return this.recoverGoneOccurrence();
					}
					occurrencePatch = {
						occurrenceId,
						nextRemindTs
					};
				}
				const recipientScope = await this.selectChangedFieldScope('recipients');
				if (recipientScope === null) {
					return null;
				}
				const withRecipients = this.routePatchField(seriesPatch, occurrencePatch, recipientScope, 'recipients', [...this.recipients]);
				if (!withRecipients) {
					return this.recoverGoneOccurrence();
				}
				({
					seriesPatch,
					occurrencePatch
				} = withRecipients);
				const viaScope = await this.selectChangedFieldScope('remindVia');
				if (viaScope === null) {
					return null;
				}
				const withVia = this.routePatchField(seriesPatch, occurrencePatch, viaScope, 'remindVia', this.remindVia);
				if (!withVia) {
					return this.recoverGoneOccurrence();
				}
				({
					seriesPatch,
					occurrencePatch
				} = withVia);
				const confirmation = await this.confirmRecurringMutation(seriesPatch);
				if (!confirmation.confirmed) {
					return null;
				}
				return {
					...(Object.keys(seriesPatch).length > 0 ? {
						seriesPatch
					} : {}),
					...(occurrencePatch ? {
						occurrencePatch
					} : {}),
					expectedSeriesVersion: this.reminder?.series?.version,
					confirmClearFutureExceptions: confirmation.clearFutureExceptions
				};
			},
			async recoverGoneOccurrence() {
				this.userPatch = this.createUserPatch();
				await this.rebaseOnCanonicalSeries();
				return null;
			},
			createSeriesPatch() {
				if (!this.hasRuleChanges) {
					return {};
				}
				return {
					remindBy: this.remindBy,
					before: this.before,
					recurrence: clone(this.draftRecurrence)
				};
			},
			async selectChangedFieldScope(field) {
				const isChanged = field === 'recipients' ? this.hasRecipientChanges : this.hasViaChanges;
				if (!isChanged) {
					return false;
				}
				if (this.clearsRecurrence) {
					return 'series';
				}
				return showScopeDialog({
					action: 'update',
					...getSharedFieldScopeAvailability({
						hasOccurrenceId: this.hasOccurrenceId
					})
				});
			},
			routePatchField(seriesPatch, occurrencePatch, scope, field, value) {
				if (scope === 'series') {
					return {
						seriesPatch: {
							...seriesPatch,
							[field]: value
						},
						occurrencePatch
					};
				}
				if (scope === 'occurrence') {
					const occurrenceId = occurrencePatch?.occurrenceId ?? this.reminder?.series?.nextOccurrence?.occurrenceId;
					if (!main_core.Type.isStringFilled(occurrenceId)) {
						return null;
					}
					return {
						seriesPatch,
						occurrencePatch: {
							...occurrencePatch,
							occurrenceId,
							[field]: value
						}
					};
				}
				return {
					seriesPatch,
					occurrencePatch
				};
			},
			async confirmRecurringMutation(seriesPatch) {
				if (!this.clearsRecurrence && !this.hasSharedChanges && this.hasRuleChanges !== this.hasOccurrenceChanges) {
					const scope = await showScopeDialog({
						action: 'update',
						...getScopeAvailability({
							hasRuleChanges: this.hasRuleChanges,
							hasOccurrenceChanges: this.hasOccurrenceChanges,
							hasOccurrenceId: this.hasOccurrenceId
						})
					});
					if (!scope) {
						return {
							confirmed: false,
							clearFutureExceptions: false
						};
					}
				}
				if (Object.keys(seriesPatch).length === 0 || !this.reminder?.series?.hasPendingExceptions) {
					return {
						confirmed: true,
						clearFutureExceptions: false
					};
				}
				const clearFutureExceptions = await showClearFutureExceptionsDialog();
				return {
					confirmed: clearFutureExceptions,
					clearFutureExceptions
				};
			},
			createReminder(before, id) {
				return {
					...this.reminder,
					id,
					taskId: this.taskId,
					userId: tasks_v2_core.Core.getParams().currentUser.id,
					nextRemindTs: this.getNextRemindTs(before),
					remindBy: this.remindBy,
					remindVia: this.remindVia,
					recipient: this.recipients[0],
					recipients: [...this.recipients],
					before,
					recurrence: clone(this.draftRecurrence),
					...(this.reminder?.series ? {
						series: clone(this.reminder.series)
					} : {})
				};
			},
			getNextRemindTs(before) {
				if (this.isRecurring) {
					return this.isSeries ? this.dateTs : null;
				}
				return this.remindBy === tasks_v2_const.RemindBy.Date ? this.dateTs : this.task.deadlineTs - (before ?? 0);
			},
			triggerEl(ref) {
				return this.$refs[ref]?.$el ?? null;
			},
			openFromTrigger(ref, show) {
				const node = this.triggerEl(ref);
				if (node) {
					show({
						currentTarget: node
					});
				}
			},
			isMenuMounted(menuId) {
				return this.mountedMenuIds.includes(menuId);
			},
			handleMenuMounted(menuId) {
				this.mountedMenuIds = [...this.mountedMenuIds, menuId];
			},
			handleMenuUnmounted(menuId) {
				this.mountedMenuIds = this.mountedMenuIds.filter(id => id !== menuId);
			},
			observeTriggerAria() {
				const menuRefs = this.triggers.filter(trigger => trigger.haspopup === 'menu').map(trigger => trigger.ref);
				this.triggerAriaObservers = menuRefs.reduce((observers, ref) => {
					const node = this.triggerEl(ref);
					if (!node) {
						return observers;
					}
					const observer = ui_vue3.markRaw(new MutationObserver(() => {
						const trigger = this.triggers.find(item => item.ref === ref);
						if (trigger && node.getAttribute('aria-expanded') !== String(trigger.isExpanded)) {
							this.syncAria();
						}
					}));
					observer.observe(node, {
						attributeFilter: ['aria-expanded']
					});
					return [...observers, observer];
				}, []);
			},
			syncAria() {
				for (const trigger of this.triggers) {
					const node = this.triggerEl(trigger.ref);
					const input = node?.querySelector('input');
					if (!node || !input) {
						continue;
					}
					const isInteractive = !trigger.isDisabled;
					main_core.Dom.attr(node, 'role', 'combobox');
					main_core.Dom.attr(node, 'aria-label', trigger.label);
					main_core.Dom.attr(node, 'aria-haspopup', trigger.haspopup);
					main_core.Dom.attr(node, 'aria-expanded', String(trigger.isExpanded));
					main_core.Dom.attr(node, 'aria-controls', trigger.isExpanded ? trigger.controls : null);
					main_core.Dom.attr(node, 'aria-disabled', trigger.isDisabled ? 'true' : null);
					main_core.Dom.attr(node, 'tabindex', isInteractive ? '0' : null);
					main_core.Dom.attr(node.querySelector(visibleLabelSelector), 'aria-hidden', 'true');
					main_core.Dom.attr(input, 'tabindex', isInteractive ? '-1' : null);
					main_core.Dom.attr(input, 'aria-hidden', trigger.inputValue ? null : 'true');
				}
			},
			handleTriggerKeydown(event, ref) {
				if (!openKeys.has(event.key)) {
					return;
				}
				const trigger = this.triggers.find(item => item.ref === ref);
				if (!trigger || trigger.isDisabled) {
					return;
				}
				if (trigger.isOpen && event.key === 'ArrowDown') {
					return;
				}
				event.preventDefault();
				if (trigger.isOpen) {
					trigger.close();
					return;
				}
				trigger.open();
			},
			handleWindowKeyUp(event) {
				if (event.key !== 'Escape') {
					return;
				}
				const trigger = this.triggers.find(item => item.isOpen);
				if (!trigger) {
					return;
				}
				event.stopImmediatePropagation();
				trigger.close();
			},
			showDialog({
				currentTarget
			}) {
				if (this.isLegacyReadOnly) {
					return;
				}
				this.isDialogShown = true;
				this.dialog ??= ui_vue3.markRaw(this.createDialog());
				const ids = this.recipients.map(id => [tasks_v2_const.EntitySelectorEntity.ReminderRecipient, id]);
				this.dialog.selectItemsByIds(ids);
				this.dialog.showTo(currentTarget);
			},
			createDialog() {
				const entityId = tasks_v2_const.EntitySelectorEntity.ReminderRecipient;
				const dialog = new tasks_v2_lib_entitySelectorDialog.EntitySelectorDialog({
					targetNode: document.body,
					width: 400,
					height: 240,
					dropdownMode: true,
					multiple: true,
					entities: [{
						id: entityId
					}],
					items: tasks_v2_component_fields_reminders.remindersMeta.recipientOrder.map(id => ({
						id,
						entityId,
						title: tasks_v2_component_fields_reminders.remindersMeta.to[id].title,
						avatarOptions: {
							icon: tasks_v2_component_fields_reminders.remindersMeta.to[id].icon,
							iconColor: 'var(--ui-color-accent-main-primary)',
							bgColor: 'var(--ui-color-accent-soft-blue-2)'
						},
						tabs: ['recents']
					})),
					events: {
						'Item:onSelect': this.syncRecipients,
						'Item:onDeselect': this.syncRecipients
					}
				});
				const popup = dialog.getPopup();
				this.dialogPopupId = popup.getId();
				popup.subscribe('onClose', () => {
					this.isDialogShown = false;
				});
				return dialog;
			},
			syncRecipients() {
				this.recipients = (this.dialog?.getSelectedItems() ?? []).map(item => item.getId()).filter(id => isReminderRecipient(id));
			},
			handleUserClear(chip) {
				this.recipients = this.recipients.filter(id => id !== chip.id);
			},
			showTypeMenu() {
				if (!this.isTypeFieldDisabled) {
					this.isTypeMenuShown = true;
				}
			},
			showViaMenu() {
				if (!this.isLegacyReadOnly) {
					this.isViaMenuShown = true;
				}
			},
			showPicker({
				currentTarget
			}) {
				if (this.isDateFieldDisabled) {
					return;
				}
				this.picker ??= ui_vue3.markRaw(this.createPicker());
				this.picker.setTargetNode(currentTarget);
				this.picker.show();
			},
			createPicker() {
				const picker = new ui_datePicker.DatePicker({
					targetNode: document.body,
					selectionMode: 'single',
					...(this.dateTs ? {
						selectedDates: [getShownDate(this.dateTs)]
					} : {}),
					enableTime: true,
					defaultTime: tasks_v2_lib_calendar.calendar.dayStartTime,
					events: {
						[ui_datePicker.DatePickerEvent.SELECT]: event => {
							const {
								date
							} = event.getData();
							if (this.dateTs && isSameShownWallTime(date, this.dateTs)) {
								return;
							}
							const wallTs = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), date.getUTCHours(), date.getUTCMinutes());
							this.dateTs = tasks_v2_lib_timezone.timezone.getTimestampFromLocalTime(wallTs);
							if (this.isNewSeries) {
								this.applyDateToRecurrence(this.dateTs);
							}
						},
						onShow: () => {
							this.isPickerShown = true;
						},
						onHide: () => {
							this.isPickerShown = false;
						}
					},
					popupOptions: {
						id: this.pickerPopupId,
						animation: 'fading',
						targetContainer: document.body
					}
				});
				picker.getPicker('day')?.subscribe('onSelect', () => picker.hide());
				let selectedHour = null;
				picker.getPicker('time')?.subscribe('onSelect', event => {
					const {
						hour,
						minute
					} = event.getData();
					if (Number.isInteger(minute) || hour === selectedHour) {
						picker.hide();
					}
					selectedHour = hour;
				});
				return picker;
			},
			handleDateClear() {
				if (this.dateTs) {
					this.picker?.deselectDate(getShownDate(this.dateTs));
				}
				this.dateTs = null;
			},
			formatDate(timestamp) {
				return timestamp ? tasks_v2_lib_calendar.calendar.formatDateTime(timestamp) : '';
			},
			toggleRecurring() {
				if (this.isRepeatSwitcherDisabled) {
					return;
				}
				this.isRecurring = !this.isRecurring;
				this.clearErrors();
				if (!this.isRecurring || this.isSeries) {
					return;
				}
				this.syncNewSeriesStart();
			},
			syncNewSeriesStart() {
				if (isFiniteNumber(this.dateTs)) {
					this.applyDateToRecurrence(this.dateTs);
				} else {
					this.dateTs = this.recurrenceStartTs();
				}
			},
			applyDateToRecurrence(dateTs) {
				const date = tasks_v2_component_fields_reminders.getProfileDate(dateTs, this.getRecurrenceTimeZone());
				this.recurrence = {
					...this.recurrence,
					startDate: tasks_v2_component_fields_reminders.formatProfileDate(date),
					time: tasks_v2_component_fields_reminders.formatProfileTime(date)
				};
			},
			recurrenceStartTs() {
				if (!this.recurrence.startDate) {
					return 0;
				}
				const [year, month, day] = this.recurrence.startDate.split('-').map(Number);
				const [hour, minute] = this.recurrence.time.split(':').map(Number);
				const wallTs = Date.UTC(year, month - 1, day, hour, minute);
				return tasks_v2_lib_timezone.timezone.getTimestampFromLocalTime(wallTs, this.getRecurrenceTimeZone());
			},
			tryShowRecurringAha() {
				if (this.isSheetOpened && this.showRepeatSwitcher) {
					void this.$nextTick(this.showRecurringAha);
				}
			},
			showRecurringAha() {
				const target = this.$refs.repeatSwitcher?.$el;
				if (this.reminderId || !target || recurringRemindersAha.isActive(tasks_v2_const.Option.AhaRecurringRemindersWeb) || !recurringRemindersAha.shouldShow(tasks_v2_const.Option.AhaRecurringRemindersWeb)) {
					return;
				}
				recurringRemindersAha.setActive(tasks_v2_const.Option.AhaRecurringRemindersWeb);
				this.recurringAhaOffsetLeft = getCenterOffsetLeft(this.$refs.repeat, target);
				this.isRecurringAhaShown = true;
				const SpotLight = main_core.Reflection.getClass('BX.SpotLight');
				const pulsar = ui_vue3.markRaw(new SpotLight({
					targetElement: target,
					targetVertex: 'middle-center',
					color: 'var(--ui-color-primary)'
				}));
				pulsar.show();
				this.recurringAhaPulsar = pulsar;
			},
			closeRecurringAha() {
				if (!this.isRecurringAhaShown) {
					return;
				}
				this.isRecurringAhaShown = false;
				this.destroyRecurringAhaPulsar();
				recurringRemindersAha.setShown(tasks_v2_const.Option.AhaRecurringRemindersWeb);
				recurringRemindersAha.setInactive(tasks_v2_const.Option.AhaRecurringRemindersWeb);
			},
			destroyRecurringAhaPulsar() {
				this.recurringAhaPulsar?.close();
				this.recurringAhaPulsar = null;
			},
			clearErrors() {
				this.errors = {};
				this.saveError = '';
				this.rebaseNotice = '';
			},
			validateDraft() {
				const errors = {};
				if (this.recipients.length === 0) {
					errors.recipients = this.loc('TASKS_V2_REMINDERS_RECIPIENT_REQUIRED_ERROR');
				}
				if (this.remindBy === tasks_v2_const.RemindBy.Deadline) {
					const invalid = this.getInvalidDeadlineIntervals();
					if (this.deadlineIntervals.length === 0 || Object.keys(invalid).length > 0) {
						errors.deadlineIntervals = invalid;
					}
				} else if (!this.isRecurring && (!isFiniteNumber(this.dateTs) || this.dateTs <= Date.now())) {
					errors.date = this.loc('TASKS_V2_REMINDERS_DATE_REQUIRED_ERROR');
				} else if (this.isSeries && this.hasOccurrenceChanges && (!isFiniteNumber(this.dateTs) || this.dateTs <= Date.now())) {
					errors.date = this.loc('TASKS_V2_REMINDERS_DATE_REQUIRED_ERROR');
				} else if (this.isRecurring) {
					Object.assign(errors, this.getRecurrenceValidationErrors());
				}
				this.errors = errors;
				return Object.keys(errors).length === 0;
			},
			getRecurrenceValidationErrors() {
				const errors = {};
				if (!isValidRecurrenceRule(this.recurrence)) {
					errors.recurrencePeriod = this.getRecurrencePeriodError();
				}
				if (!isValidRecurrenceEnd(this.recurrence)) {
					errors.recurrenceEnd = this.getRecurrenceEndError();
				} else if (this.recurrence.end.type === 'taskDeadline' && (this.task.deadlineTs <= Date.now() || this.recurrenceStartTs() > this.task.deadlineTs)) {
					errors.recurrenceEnd = this.loc('TASKS_V2_REMINDERS_RECURRENCE_END_DEADLINE_ERROR');
				}
				return errors;
			},
			getRecurrencePeriodError() {
				return isValidInterval(this.recurrence.interval) ? this.loc('TASKS_V2_REMINDERS_RECURRENCE_INVALID_ERROR') : this.loc('TASKS_V2_REMINDERS_INTERVAL_REQUIRED_ERROR');
			},
			getRecurrenceEndError() {
				const endType = this.recurrence.end?.type;
				if (endType === 'count') {
					return this.loc('TASKS_V2_REMINDERS_RECURRENCE_END_COUNT_ERROR');
				}
				return endType === 'date' ? this.loc('TASKS_V2_REMINDERS_RECURRENCE_END_DATE_ERROR') : this.loc('TASKS_V2_REMINDERS_RECURRENCE_INVALID_ERROR');
			},
			getInvalidDeadlineIntervals() {
				const invalid = {};
				const hasValidDeadline = isFiniteNumber(this.task.deadlineTs) && this.task.deadlineTs > Date.now();
				const valueCounts = this.deadlineIntervals.reduce((counts, value) => {
					counts.set(value, (counts.get(value) ?? 0) + 1);
					return counts;
				}, new Map());
				const occupied = this.occupiedDeadlineIntervals;
				this.deadlineIntervals.forEach((value, index) => {
					const message = this.getDeadlineIntervalError(value, hasValidDeadline, (valueCounts.get(value) ?? 0) > 1, occupied.includes(value));
					if (message) {
						invalid[index] = message;
					}
				});
				return invalid;
			},
			getDeadlineIntervalError(value, hasValidDeadline, isDuplicate, isOccupied = false) {
				if (!hasValidDeadline) {
					return this.loc('TASKS_V2_REMINDERS_DEADLINE_REQUIRED_ERROR');
				}
				if (!Number.isSafeInteger(value) || value <= 0) {
					return this.loc('TASKS_V2_REMINDERS_INTERVAL_REQUIRED_ERROR');
				}
				if (this.task.deadlineTs - value <= Date.now()) {
					return this.loc('TASKS_V2_REMINDERS_INTERVAL_IN_PAST_ERROR');
				}
				if (isDuplicate) {
					return this.loc('TASKS_V2_REMINDERS_DEADLINE_INTERVAL_DUPLICATE');
				}
				return isOccupied ? this.loc('TASKS_V2_REMINDERS_DEADLINE_INTERVAL_EXISTS') : '';
			},
			focusFirstError() {
				const sheet = this.$refs.sheet;
				if (!sheet) {
					return;
				}
				const target = getErrorTargets(this.errors).map(testId => sheet.querySelector(`[data-testid="${testId}"]`)).find(node => node instanceof HTMLElement && getFocusableNode(node));
				if (target instanceof HTMLElement) {
					target.scrollIntoView({
						block: 'nearest'
					});
					getFocusableNode(target)?.focus();
					return;
				}
				const errorNode = sheet.querySelector('[data-testid="tasks-reminders-save-error"]');
				if (errorNode instanceof HTMLElement) {
					errorNode.scrollIntoView({
						block: 'nearest'
					});
					errorNode.focus();
				}
			},
			clearRecurrenceError(section) {
				const errorField = recurrenceErrorFields[section];
				if (!errorField || !this.errors[errorField]) {
					return;
				}
				const errors = {
					...this.errors
				};
				delete errors[errorField];
				this.errors = errors;
			},
			async applyError(error) {
				const errors = getErrors(error).map(item => tasks_v2_provider_service_remindersService.RemindersMappers.mapReminderError(item));
				const blockingError = errors.find(({
					category
				}) => category === 'form');
				if (blockingError) {
					this.blockingFormError = blockingError;
					this.isObsolete = blockingError.customData.recoveryAction === 'close';
					this.saveError = blockingError.code === 'REMINDER_EDIT_CONFLICT' && this.canRecoverConflict ? this.loc('TASKS_V2_REMINDERS_SERIES_CHANGED') : blockingError.message || this.loc('TASKS_V2_REMINDERS_SAVE_ERROR');
					return;
				}
				if (errors.some(({
					code
				}) => code === occurrenceNotFoundCode)) {
					await this.rebaseOnCanonicalSeries();
					return;
				}
				const fieldErrors = errors.filter(({
					category
				}) => category === 'field');
				fieldErrors.forEach(item => this.applySingleError(item));
				if (fieldErrors.length > 0) {
					this.hoistUnrenderedError();
					void this.$nextTick(this.focusFirstError);
					return;
				}
				this.saveError = errors[0]?.message || this.loc('TASKS_V2_REMINDERS_SAVE_ERROR');
			},
			createUserPatch() {
				const patch = {};
				if (this.hasRecipientChanges) {
					patch.recipients = [...this.recipients];
				}
				if (this.hasViaChanges) {
					patch.remindVia = this.remindVia;
				}
				if (this.hasOccurrenceChanges) {
					patch.dateTs = this.dateTs;
				}
				if (this.hasTypeChanges) {
					patch.remindBy = this.remindBy;
					patch.deadlineIntervals = [...this.deadlineIntervals];
				}
				if (this.hasRuleChanges) {
					patch.recurrence = clone(this.draftRecurrence);
				}
				return patch;
			},
			applyDraftPatch(patch) {
				const {
					recurrence,
					...rest
				} = patch;
				Object.assign(this, rest);
				if (!Object.hasOwn(patch, 'recurrence')) {
					return;
				}
				this.isRecurring = recurrence !== null;
				if (!recurrence) {
					return;
				}
				this.recurrence = recurrence;
				if (this.isNewSeries && !Object.hasOwn(patch, 'dateTs')) {
					this.syncNewSeriesStart();
				}
			},
			async recoverChangedConflict() {
				if (!this.canRecoverConflict || this.isSaving) {
					return;
				}
				this.isSaving = true;
				try {
					await this.rebaseOnCanonicalSeries();
				} finally {
					this.isSaving = false;
				}
			},
			async rebaseOnCanonicalSeries() {
				const draft = this.createDraftSnapshot();
				const userPatch = this.userPatch ?? this.createUserPatch();
				try {
					const reminders = await tasks_v2_provider_service_remindersService.remindersService.list(this.taskId, {
						force: true
					});
					const reminder = reminders.find(({
						id
					}) => id === this.reminderId) ?? null;
					if (!reminder) {
						this.blockingFormError = {
							category: 'form',
							code: 'REMINDER_EDIT_CONFLICT',
							message: this.loc('TASKS_V2_REMINDERS_SERIES_CHANGED'),
							customData: {
								scope: 'form',
								blocking: true,
								reason: 'deleted',
								recoveryAction: 'close'
							}
						};
						this.isObsolete = true;
						return;
					}
					this.applyReminder(reminder);
					this.originalDraft = this.createDraftSnapshot();
					this.applyDraftPatch(clone(userPatch));
					this.blockingFormError = null;
					this.isObsolete = false;
					this.errors = {};
					this.saveError = '';
					this.rebaseNotice = this.loc('TASKS_V2_REMINDERS_CHANGES_PRESERVED');
				} catch {
					this.applyDraftPatch(draft);
					this.saveError = this.loc('TASKS_V2_REMINDERS_SAVE_ERROR');
				}
			},
			applySingleError(error) {
				const {
					customData,
					field,
					message
				} = parseReminderError(error, this.loc('TASKS_V2_REMINDERS_SAVE_ERROR'));
				const recurrenceField = getRecurrenceField(field);
				const recurrenceErrorField = getRecurrenceErrorField(recurrenceField);
				const indexes = Array.isArray(customData.indexes) ? customData.indexes.filter(index => main_core.Type.isNumber(index) && Number.isSafeInteger(index)) : [];
				if (indexes.length > 0) {
					const deadlineIntervals = {
						...this.errors.deadlineIntervals
					};
					indexes.forEach(index => {
						deadlineIntervals[index] ??= message;
					});
					this.errors = {
						...this.errors,
						deadlineIntervals
					};
					return;
				}
				if (field.includes('recipient')) {
					this.errors = {
						...this.errors,
						recipients: this.errors.recipients ?? message
					};
					return;
				}
				if (field.includes('before')) {
					const [index = 0] = Array.isArray(customData.indexes) ? customData.indexes : [];
					this.errors = {
						...this.errors,
						deadlineIntervals: {
							...this.errors.deadlineIntervals,
							[index]: this.errors.deadlineIntervals?.[index] ?? message
						}
					};
					return;
				}
				if (recurrenceErrorField) {
					this.errors = {
						...this.errors,
						[recurrenceErrorField]: this.errors[recurrenceErrorField] ?? message
					};
					return;
				}
				if (recurrenceField === 'recurrence') {
					this.saveError ||= message;
					return;
				}
				if (field.includes('nextRemindTs')) {
					this.errors = {
						...this.errors,
						date: this.errors.date ?? message
					};
					return;
				}
				this.saveError ||= message;
			},
			hoistUnrenderedError() {
				const sheet = this.$refs.sheet;
				if (sheet) {
					this.saveError ||= getUnrenderedErrorMessage(this.errors, sheet);
				}
			}
		},
		template: `
		<div
			ref="sheet"
			class="tasks-field-reminder-sheet"
			:class="{ '--recurring': isRecurring }"
			data-testid="tasks-reminders-editor"
		>
			<div class="tasks-field-reminder-sheet-header">
				<HeadlineMd>{{ title }}</HeadlineMd>
				<button
					type="button"
					class="tasks-field-reminder-sheet-close"
					data-testid="tasks-reminders-close-btn"
					:aria-label="loc('TASKS_V2_REMINDERS_CLOSE_ARIA_LABEL')"
					@click="close"
				>
					<BIcon :name="Outline.CROSS_L" hoverable aria-hidden="true"/>
				</button>
			</div>
			<div class="tasks-field-reminder-sheet-body">
				<div
					v-if="isLegacyReadOnly"
					class="tasks-field-reminder-notice"
					data-testid="tasks-reminders-legacy-notice"
				>
					{{ loc('TASKS_V2_REMINDERS_LEGACY_READ_ONLY') }}
				</div>
				<BInput
					:label="loc('TASKS_V2_REMINDERS_RECIPIENT')"
					:ariaLabel="loc('TASKS_V2_REMINDERS_RECIPIENT')"
					:placeholder="loc('TASKS_V2_REMINDERS_RECIPIENT_PLACEHOLDER')"
					:chips="usersChips"
					:error="errors.recipients"
					:design="isLegacyReadOnly ? InputDesign.Disabled : InputDesign.Grey"
					data-testid="tasks-reminders-field-recipients"
					clickable
					:active="isDialogShown"
					ref="recipient"
					@click="showDialog"
					@chipClear="handleUserClear"
					@keydown="handleTriggerKeydown($event, 'recipient')"
				/>
				<BInput
					:modelValue="remindersMeta.by[remindBy]"
					:label="loc('TASKS_V2_REMINDERS_TYPE')"
					:ariaLabel="loc('TASKS_V2_REMINDERS_TYPE')"
					:design="isTypeFieldDisabled ? InputDesign.Disabled : InputDesign.Grey"
					data-testid="tasks-reminders-field-type"
					dropdown
					clickable
					:active="isTypeMenuShown"
					ref="type"
					@click="showTypeMenu"
					@keydown="handleTriggerKeydown($event, 'type')"
				/>
				<button
					v-if="showRepeatSwitcher"
					type="button"
					class="tasks-field-reminder-repeat-switcher"
					:class="{ '--disabled': isRepeatSwitcherDisabled }"
					:disabled="isRepeatSwitcherDisabled"
					:aria-pressed="String(isRecurring)"
					ref="repeat"
					data-testid="tasks-reminders-field-repeat"
					@click="toggleRecurring"
				>
					<Switcher
						:isChecked="isRecurring"
						:isDisabled="isRepeatSwitcherDisabled"
						:options="switcherOptions"
						ref="repeatSwitcher"
					/>
					<TextSm>{{ loc('TASKS_V2_REMINDERS_RECURRENCE_REPEAT') }}</TextSm>
				</button>
				<Hint
					v-if="isRecurringAhaShown"
					:bindElement="$refs.repeat"
					:options="recurringAhaOptions"
					@close="closeRecurringAha"
				>
					<div class="tasks-field-reminder-aha" data-testid="tasks-reminders-recurring-aha">
						<HeadlineSm className="tasks-field-reminder-aha-text">
							{{ loc('TASKS_V2_REMINDERS_AHA_TITLE') }}
						</HeadlineSm>
						<TextMd className="tasks-field-reminder-aha-text">
							{{ loc('TASKS_V2_REMINDERS_AHA_TEXT') }}
						</TextMd>
					</div>
				</Hint>
				<DeadlineIntervals
					v-if="remindBy === RemindBy.Deadline"
					v-model="deadlineIntervals"
					:error="errors.deadlineIntervals"
					:canManageIntervals="!reminderId"
					:occupiedIntervals="occupiedDeadlineIntervals"
				/>
				<div
					v-else
					class="tasks-field-reminder-repeat-content"
					:class="{ '--recurring': isRecurring }"
				>
					<BInput
						:modelValue="formatDate(dateTs)"
						:label="dateFieldLabel"
						:ariaLabel="dateFieldLabel"
						:icon="Outline.CALENDAR_WITH_SLOTS"
						:error="dateFieldError"
						:design="isDateFieldDisabled ? InputDesign.Disabled : InputDesign.Grey"
						data-testid="tasks-reminders-field-date"
						:withClear="canClearDateField"
						clickable
						:active="isPickerShown"
						ref="date"
						@clear="handleDateClear"
						@click="showPicker"
						@keydown="handleTriggerKeydown($event, 'date')"
					/>
					<Transition name="tasks-field-reminder-recurrence">
						<div
							v-if="isRecurring && !isLegacyReadOnly"
							class="tasks-field-reminder-recurrence-transition"
							:inert="!isRecurring ? '' : null"
							:aria-hidden="!isRecurring ? 'true' : null"
						>
							<div class="tasks-field-reminder-recurrence-transition-content">
								<RecurrenceSettings
									v-model="recurrence"
									:taskDeadlineTs="task.deadlineTs"
									:errors="recurrenceErrors"
									@clearError="clearRecurrenceError"
								/>
							</div>
						</div>
					</Transition>
				</div>
				<BInput
					:modelValue="remindersMeta.via[remindVia].title"
					:label="loc('TASKS_V2_REMINDERS_SEND_VIA')"
					:ariaLabel="loc('TASKS_V2_REMINDERS_SEND_VIA')"
					:design="isLegacyReadOnly ? InputDesign.Disabled : InputDesign.Grey"
					data-testid="tasks-reminders-field-remind-via"
					dropdown
					clickable
					:active="isViaMenuShown"
					ref="via"
					@click="showViaMenu"
					@keydown="handleTriggerKeydown($event, 'via')"
				/>
				<div
					v-if="saveError"
					class="tasks-field-reminder-error"
					role="alert"
					tabindex="-1"
					data-testid="tasks-reminders-save-error"
				>
					{{ saveError }}
					<UiButton
						v-if="canRecoverConflict"
						:text="loc('TASKS_V2_REMINDERS_UPDATE_DATA')"
						:style="AirButtonStyle.OUTLINE"
						:size="ButtonSize.MEDIUM"
						:dataset="{ testid: 'tasks-reminders-recover-btn' }"
						@click="recoverChangedConflict"
					/>
				</div>
				<div
					v-if="rebaseNotice"
					class="tasks-field-reminder-notice"
					role="status"
					data-testid="tasks-reminders-rebase-notice"
				>
					{{ rebaseNotice }}
				</div>
			</div>
			<div class="tasks-field-reminders-sheet-footer tasks-field-reminder-sheet-footer">
				<UiButton
					:text="loc('TASKS_V2_REMINDERS_SAVE')"
					:style="AirButtonStyle.PRIMARY"
					:size="ButtonSize.LARGE"
					:disabled="!canSubmit"
					:loading="isSaving"
					:dataset="{ testid: 'tasks-reminders-save-btn' }"
					@click="save"
				/>
				<UiButton
					:text="loc('TASKS_V2_REMINDERS_CANCEL')"
					:style="AirButtonStyle.OUTLINE"
					:size="ButtonSize.LARGE"
					:disabled="isSaving"
					:dataset="{ testid: 'tasks-reminders-cancel-btn' }"
					@click="close"
				/>
			</div>
		</div>
		<BMenu
			v-if="isTypeMenuShown"
			:id="typeMenuId"
			:options="typeMenuOptions()"
			@vue:mounted="handleMenuMounted(typeMenuId)"
			@vue:unmounted="handleMenuUnmounted(typeMenuId)"
			@close="isTypeMenuShown = false"
		/>
		<BMenu
			v-if="isViaMenuShown"
			:id="viaMenuId"
			:options="viaMenuOptions()"
			@vue:mounted="handleMenuMounted(viaMenuId)"
			@vue:unmounted="handleMenuUnmounted(viaMenuId)"
			@close="isViaMenuShown = false"
		/>
	`
	});
	function isValidRecurrenceRule(recurrence) {
		if (!recurrence || !isValidDate(recurrence.startDate) || !isValidInterval(recurrence.interval) || !main_core.Type.isString(recurrence.time) || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(recurrence.time) || !['daily', 'weekly', 'monthly'].includes(recurrence.frequency)) {
			return false;
		}
		if (recurrence.frequency === 'weekly' && (!main_core.Type.isArray(recurrence.weekDays) || recurrence.weekDays.length === 0 || new Set(recurrence.weekDays).size !== recurrence.weekDays.length || recurrence.weekDays.some(day => !['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].includes(day)))) {
			return false;
		}
		return recurrence.frequency !== 'monthly' || isValidMonthlyRecurrence(recurrence);
	}
	function isValidRecurrenceEnd(recurrence) {
		if (!recurrence || !main_core.Type.isObject(recurrence.end)) {
			return false;
		}
		if (recurrence.end.type === 'taskDeadline') {
			return true;
		}
		if (recurrence.end.type === 'date') {
			return isValidDate(recurrence.end.date) && (!isValidDate(recurrence.startDate) || recurrence.end.date >= recurrence.startDate);
		}
		return recurrence.end.type === 'count' && isInteger(recurrence.end.count) && recurrence.end.count >= 1;
	}
	function isValidInterval(interval) {
		return Number.isSafeInteger(interval) && interval >= 1;
	}
	function isValidMonthlyRecurrence(recurrence) {
		const monthlyType = recurrence.monthlyType ?? tasks_v2_const.ReplicationMonthlyType.Absolute;
		if (monthlyType === tasks_v2_const.ReplicationMonthlyType.Absolute) {
			return isInteger(recurrence.monthDay) && recurrence.monthDay >= 1 && recurrence.monthDay <= 31;
		}
		if (monthlyType !== tasks_v2_const.ReplicationMonthlyType.Relative) {
			return false;
		}
		return isInteger(recurrence.monthlyWeekDayNum) && recurrence.monthlyWeekDayNum >= tasks_v2_const.ReplicationWeekDayNum.First && recurrence.monthlyWeekDayNum <= tasks_v2_const.ReplicationWeekDayNum.Last && isInteger(recurrence.monthlyWeekDay) && recurrence.monthlyWeekDay >= tasks_v2_const.ReplicationWeekDayIndex.Monday && recurrence.monthlyWeekDay <= tasks_v2_const.ReplicationWeekDayIndex.Sunday;
	}
	function isValidDate(date) {
		if (!main_core.Type.isString(date) || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date < '1000-01-01' || date > '9999-12-31') {
			return false;
		}
		const dateTs = Date.parse(`${date}T00:00:00Z`);
		return Number.isFinite(dateTs) && new Date(dateTs).toISOString().slice(0, 10) === date;
	}
	function getShownDate(dateTs) {
		return new Date(dateTs + tasks_v2_lib_timezone.timezone.getOffset(dateTs));
	}
	function isSameShownWallTime(date, dateTs) {
		const shownDate = getShownDate(dateTs);
		return date.getUTCFullYear() === shownDate.getFullYear() && date.getUTCMonth() === shownDate.getMonth() && date.getUTCDate() === shownDate.getDate() && date.getUTCHours() === shownDate.getHours() && date.getUTCMinutes() === shownDate.getMinutes();
	}
	function getScopeAvailability({
		hasRuleChanges,
		hasOccurrenceChanges,
		hasOccurrenceId
	}) {
		return {
			allowOccurrence: !hasRuleChanges && hasOccurrenceId,
			allowSeries: !hasOccurrenceChanges
		};
	}
	function getSharedFieldScopeAvailability({
		hasOccurrenceId
	}) {
		return {
			allowOccurrence: hasOccurrenceId,
			allowSeries: true
		};
	}
	function isEqual(left, right) {
		return JSON.stringify(left) === JSON.stringify(right);
	}
	function getRecurrenceField(field) {
		const index = field.indexOf('recurrence');
		return index < 0 ? '' : field.slice(index);
	}
	function getRecurrenceErrorField(field) {
		if (field === 'recurrence.startDate') {
			return 'recurrenceStart';
		}
		if (field === 'recurrence.time') {
			return 'recurrenceTime';
		}
		if (field.startsWith('recurrence.end')) {
			return 'recurrenceEnd';
		}
		return field && field !== 'recurrence' ? 'recurrencePeriod' : '';
	}
	function getErrorTargets(errors) {
		if (Object.keys(errors).length === 0) {
			return [];
		}
		if (errors.recipients) {
			return [getFieldTestId('recipients')];
		}
		if (errors.deadlineIntervals) {
			return getDeadlineIntervalTargets(errors.deadlineIntervals);
		}
		if (errors.date || errors.recurrenceStart || errors.recurrenceTime) {
			return [getFieldTestId('date')];
		}
		if (errors.recurrencePeriod) {
			return [getFieldTestId('period')];
		}
		if (errors.recurrenceEnd) {
			return [getFieldTestId('end')];
		}
		return [getFieldTestId('repeat'), getFieldTestId('recurrence')];
	}
	function getUnrenderedErrorMessage(errors, sheet) {
		const entries = Object.entries(errors);
		const unrendered = entries.find(([field, error]) => {
			return !getErrorTargets({
				[field]: error
			}).some(testId => sheet.querySelector(`[data-testid="${testId}"]`) !== null);
		});
		return unrendered ? getErrorMessage(unrendered[1]) : '';
	}
	function getErrorMessage(error) {
		return main_core.Type.isString(error) ? error : Object.values(error)[0] ?? '';
	}
	function getDeadlineIntervalTargets(intervals) {
		const [index] = Object.keys(intervals);
		return [...(main_core.Type.isString(index) ? [`tasks-reminders-interval-${index}`] : []), getFieldTestId('deadline-intervals')];
	}
	function getFieldTestId(field) {
		return `tasks-reminders-field-${field}`;
	}
	function getFocusableNode(target) {
		const candidates = target.matches(focusableSelector) ? [target, ...target.querySelectorAll(focusableSelector)] : [...target.querySelectorAll(focusableSelector)];
		return candidates.find(node => !node.disabled && node.offsetParent !== null) ?? null;
	}
	function getCenterOffsetLeft(from, target) {
		const targetRect = target.getBoundingClientRect();
		return targetRect.left + targetRect.width / 2 - from.getBoundingClientRect().left;
	}
	function clone(value) {
		return JSON.parse(JSON.stringify(value));
	}
	function hasErrorCode(error, code) {
		return getErrors(error).some(item => asRecord(item)?.code === code);
	}
	function getErrors(error) {
		if (Array.isArray(error)) {
			return error;
		}
		const nestedErrors = asRecord(error)?.errors;
		return Array.isArray(nestedErrors) ? nestedErrors : [error];
	}
	function parseReminderError(error, fallbackMessage) {
		const errorRecord = asRecord(error);
		const getCustomData = errorRecord?.getCustomData;
		const methodCustomData = main_core.Type.isFunction(getCustomData) ? getCustomData.call(error) : null;
		const customData = asRecord(errorRecord?.customData) ?? asRecord(methodCustomData) ?? {};
		return {
			customData,
			field: main_core.Type.isString(customData.field) ? customData.field : '',
			message: main_core.Type.isString(errorRecord?.message) ? errorRecord.message : fallbackMessage
		};
	}
	function asRecord(value) {
		return main_core.Type.isObject(value) ? value : null;
	}
	function isFiniteNumber(value) {
		return main_core.Type.isNumber(value) && Number.isFinite(value);
	}
	function isInteger(value) {
		return main_core.Type.isNumber(value) && Number.isSafeInteger(value);
	}
	function isReminderRecipient(value) {
		return main_core.Type.isString(value) && tasks_v2_component_fields_reminders.remindersMeta.recipientOrder.includes(value);
	}

	const ReminderSheet$1 = ui_vue3.defineComponent({
		name: 'TaskReminderSheet',
		components: {
			BottomSheet: tasks_v2_component_elements_bottomSheet.BottomSheet,
			ReminderSheetContent
		},
		props: {
			reminderId: {
				type: [Number, String],
				default: 0
			},
			sheetBindProps: {
				type: Object,
				required: true
			}
		},
		emits: ['close'],
		data() {
			return {
				isSheetOpened: false
			};
		},
		template: `
		<BottomSheet
			:sheetBindProps
			customClass="tasks-bottom-sheet-reminder-content"
			:ariaLabel="loc(reminderId ? 'TASKS_V2_REMINDERS_UPDATE_SHEET' : 'TASKS_V2_REMINDERS_ADD_SHEET')"
			@close="$emit('close')"
			@opened="isSheetOpened = true"
		>
			<ReminderSheetContent
				:reminderId
				:isSheetOpened
				:close="() => $emit('close')"
			/>
		</BottomSheet>
	`
	});

	const ReminderSheet = ReminderSheet$1;

	exports.ReminderSheet = ReminderSheet;
	exports.showClearFutureExceptionsDialog = showClearFutureExceptionsDialog;
	exports.showScopeDialog = showScopeDialog;

})(this.BX.Tasks.V2.Component.Fields.Reminders = this.BX.Tasks.V2.Component.Fields.Reminders || {}, BX.Vue3, BX.Tasks.V2.Component.Elements, BX, BX, BX.UI.DatePicker, BX.UI, BX.Vue3.Components, BX.UI.Vue3.Components, BX.UI.System.Chip.Vue, BX.UI.System.Input.Vue, BX.UI.System.Menu, BX.UI.System.Typography.Vue, BX.UI.IconSet, window, BX.Tasks.V2, BX.Tasks.V2.Const, BX.Tasks.V2.Lib, BX.Tasks.V2.Lib, BX.Tasks.V2.Lib, BX.Tasks.V2.Lib, BX.Tasks.V2.Lib, BX.Tasks.V2.Provider.Service, BX.Tasks.V2.Component.Elements, BX.Tasks.V2.Component.Fields, BX.UI, BX.UI.Dialogs, BX.Tasks.V2.Component.Elements, BX.Main, BX.UI.Vue3.Components, BX.Tasks.V2.Component.Elements, BX.Tasks.V2.Component.Elements, BX.Tasks.V2.Component.Elements);
//# sourceMappingURL=editor.bundle.js.map
