/* eslint-disable */
this.BX = this.BX || {};
this.BX.Tasks = this.BX.Tasks || {};
this.BX.Tasks.V2 = this.BX.Tasks.V2 || {};
this.BX.Tasks.V2.Component = this.BX.Tasks.V2.Component || {};
(function (exports, main_core, main_core_events, ui_system_typography_vue, ui_system_skeleton_vue, ui_iconSet_api_vue, ui_iconSet_outline, tasks_v2_core, tasks_v2_const, tasks_v2_lib_apiClient, tasks_v2_lib_idUtils, tasks_v2_lib_timezone, tasks_v2_provider_service_taskService, tasks_v2_component_elements_fieldList, tasks_v2_component_elements_fieldHoverButton, tasks_v2_component_replicationAgenda, main_popup, ui_hint, tasks_v2_component_elements_fieldAdd, tasks_v2_component_elements_hint, tasks_v2_component_elements_hoverPill, tasks_v2_provider_service_replicationService, tasks_v2_application_taskCard, main_date, tasks_v2_lib_calendar, tasks_v2_lib_deadlineOffset, tasks_v2_component_elements_bottomSheet, ui_vue3, ui_dialogs_messagebox, tasks_v2_lib_analytics, tasks_v2_lib_reactiveUtils, tasks_v2_lib_highlighter, ui_system_input_vue, ui_vue3_components_popup, ui_system_chip_vue, ui_vue3_components_richLoc, tasks_v2_component_elements_select, tasks_v2_component_elements_questionMark, tasks_v2_component_elements_radio, tasks_v2_component_elements_checkbox, ui_datePicker, ui_system_menu_vue, tasks_v2_component_fields_deadline, ui_switcher, ui_vue3_components_switcher, ui_vue3_components_button, tasks_v2_lib_fieldHighlighter, ui_vue3_directives_hint, tasks_v2_lib_ahaMoments, tasks_v2_lib_showLimit) {
	'use strict';

	const replicationMeta = Object.freeze({
		id: tasks_v2_const.TaskField.Replication,
		title: main_core.Loc.getMessage('TASKS_V2_REPLICATION_TITLE')
	});

	class PeriodRuleDailyGenerator {
		#replicateParams;
		constructor(replicateParams) {
			this.#replicateParams = replicateParams;
		}
		generateSchedule(time) {
			return main_core.Loc.getMessagePlural('TASKS_V2_REPLICATION_RULE3_SCH_DAILY', this.#everyDay, {
				'#NUMBER#': this.#everyDay,
				'#TIME#': time
			});
		}
		generateDeadlineRhythm() {
			return main_core.Loc.getMessagePlural('TASKS_V2_REPLICATION_RULE3_DL_DAILY', this.#everyDay, {
				'#NUMBER#': this.#everyDay
			});
		}

		// Legacy template-only month-interval rule (MONTHLY_2 phrase). The phrase
		// redesign does not cover it; preserved pending product cleanup.
		generateLegacyMonthInterval() {
			return main_core.Loc.getMessage('TASKS_V2_REPLICATION_MONTHLY_2', {
				'#DAY_NUMBER#': main_date.DateTimeFormat.format('ddiff', 0, this.#everyDay * 60 * 60 * 24, true),
				'#WEEKDAY_NAME#': '',
				'#NUMBER#': ` ${this.#replicateParams.dailyMonthInterval + 1}`
			});
		}
		get #everyDay() {
			return this.#replicateParams.everyDay || 1;
		}
	}

	class PeriodRuleWeeklyGenerator {
		#replicateParams;
		constructor(replicateParams) {
			this.#replicateParams = replicateParams;
		}
		generateSchedule(time) {
			return main_core.Loc.getMessagePlural('TASKS_V2_REPLICATION_RULE3_SCH_WEEKLY', this.#everyWeek, {
				'#NUMBER#': this.#everyWeek,
				'#WEEKDAYS#': this.#weekDaysLabel,
				'#TIME#': time
			});
		}
		generateDeadlineRhythm() {
			return main_core.Loc.getMessagePlural('TASKS_V2_REPLICATION_RULE3_DL_WEEKLY', this.#everyWeek, {
				'#NUMBER#': this.#everyWeek,
				'#WEEKDAYS#': this.#weekDaysLabel
			});
		}
		get #everyWeek() {
			return this.#replicateParams.everyWeek || 1;
		}
		get #weekDaysLabel() {
			return this.#weekDays.length === 7 ? main_core.Loc.getMessage('TASKS_V2_REPLICATION_WEEKLY_EVERYDAY') : this.#weekDays.map(wd => main_core.Loc.getMessage(`TASKS_V2_REPLICATION_WD_${wd}`)).join(', ');
		}
		get #weekDays() {
			const weekDays = this.#replicateParams.weekDays;
			return [...(weekDays?.length > 0 ? weekDays : [1])].sort();
		}
	}

	const OrdinalKey = ['FIRST', 'SECOND', 'THIRD', 'FOURTH', 'LAST'];

	// Whole nominative "ordinal + weekday" phrase (e.g. "third Wednesday"): gender is
	// baked into the phrase, so the caller neither concatenates nor agrees case.
	// weekDayNum: 0..4 -> FIRST..LAST, weekDay: 1 (Mon) .. 7 (Sun).
	function getOrdinalWeekDay(weekDayNum, weekDay) {
		return main_core.Loc.getMessage(`TASKS_V2_REPLICATION_RULE3_ORD_WD_${OrdinalKey[weekDayNum]}_${weekDay}`);
	}

	class PeriodRuleMonthlyGenerator {
		#replicateParams;
		constructor(replicateParams) {
			this.#replicateParams = replicateParams;
		}
		generateSchedule(time) {
			return this.#isAbsolute ? main_core.Loc.getMessagePlural('TASKS_V2_REPLICATION_RULE3_SCH_MONTHLY_ABS', this.#monthNum1, {
				'#NUMBER#': this.#monthNum1,
				'#DAY#': this.#replicateParams.monthlyDayNum,
				'#TIME#': time
			}) : main_core.Loc.getMessagePlural('TASKS_V2_REPLICATION_RULE3_SCH_MONTHLY_REL', this.#monthNum2, {
				'#NUMBER#': this.#monthNum2,
				'#WEEKDAY_ORDINAL#': this.#weekDayOrdinal,
				'#TIME#': time
			});
		}
		generateDeadlineRhythm() {
			return this.#isAbsolute ? main_core.Loc.getMessagePlural('TASKS_V2_REPLICATION_RULE3_DL_MONTHLY_ABS', this.#monthNum1, {
				'#NUMBER#': this.#monthNum1,
				'#DAY#': this.#replicateParams.monthlyDayNum
			}) : main_core.Loc.getMessagePlural('TASKS_V2_REPLICATION_RULE3_DL_MONTHLY_REL', this.#monthNum2, {
				'#NUMBER#': this.#monthNum2,
				'#WEEKDAY_ORDINAL#': this.#weekDayOrdinal
			});
		}
		get #isAbsolute() {
			return this.#replicateParams.monthlyType === tasks_v2_const.ReplicationMonthlyType.Absolute;
		}
		get #monthNum1() {
			return this.#replicateParams.monthlyMonthNum1 || 1;
		}
		get #monthNum2() {
			return this.#replicateParams.monthlyMonthNum2 || 1;
		}
		get #weekDayOrdinal() {
			return getOrdinalWeekDay(this.#replicateParams.monthlyWeekDayNum, this.#replicateParams.monthlyWeekDay + 1);
		}
	}

	class PeriodRuleYearlyGenerator {
		#replicateParams;
		constructor(replicateParams) {
			this.#replicateParams = replicateParams;
		}
		generateSchedule(time) {
			return this.#isAbsolute ? main_core.Loc.getMessage('TASKS_V2_REPLICATION_RULE3_SCH_YEARLY_ABS', {
				'#DATE#': this.#dayMonthLabel,
				'#TIME#': time
			}) : main_core.Loc.getMessage('TASKS_V2_REPLICATION_RULE3_SCH_YEARLY_REL', {
				'#WEEKDAY_ORDINAL#': this.#weekDayOrdinal,
				'#MONTH#': this.#monthNominativeLabel,
				'#TIME#': time
			});
		}
		generateDeadlineRhythm() {
			return this.#isAbsolute ? main_core.Loc.getMessage('TASKS_V2_REPLICATION_RULE3_DL_YEARLY_ABS', {
				'#DATE#': this.#dayMonthLabel
			}) : main_core.Loc.getMessage('TASKS_V2_REPLICATION_RULE3_DL_YEARLY_REL', {
				'#WEEKDAY_ORDINAL#': this.#weekDayOrdinal,
				'#MONTH#': this.#monthNominativeLabel
			});
		}
		get #isAbsolute() {
			return this.#replicateParams.yearlyType === tasks_v2_const.ReplicationYearlyType.Absolute;
		}
		get #dayMonthLabel() {
			const day = this.#replicateParams.yearlyDayNum || 1;
			const month = this.#replicateParams.yearlyMonth1 || 1;
			const date = new Date(2000, month - 1, day);
			return main_date.DateTimeFormat.format(main_date.DateTimeFormat.getFormat('DAY_MONTH_FORMAT'), date.getTime() / 1000);
		}
		get #monthNominativeLabel() {
			const month = this.#replicateParams.yearlyMonth2 || 1;
			const date = new Date(2000, month - 1, 1);
			return main_date.DateTimeFormat.format('f', date.getTime() / 1000);
		}
		get #weekDayOrdinal() {
			return getOrdinalWeekDay(this.#replicateParams.yearlyWeekDayNum || 0, this.#replicateParams.yearlyWeekDay || 1);
		}
	}

	const MINUTE_MS = 60 * 1000;
	const HOUR_MS = 60 * MINUTE_MS;
	const DAY_MS = 24 * HOUR_MS;
	const WEEK_MS = 7 * DAY_MS;

	/**
	 * Deadline offset label. Same algorithm as ReplicationDeadline.deadlineLabel in the replication sheet,
	 * but pure: the length of a day comes in as an argument instead of being read from task/DOM.
	 *
	 * @param {?number} offsetSec deadline offset in seconds; not a number means no deadline
	 * @param {number} [dayMs] length of a day in ms (working day in the sheet, calendar day in the column)
	 * @returns {string}
	 */
	function formatDeadlineOffset(offsetSec, dayMs = DAY_MS) {
		if (!main_core.Type.isNumber(offsetSec)) {
			return main_core.Loc.getMessage('TASKS_V2_REPLICATION_DEADLINE_NONE');
		}
		if (offsetSec === 0) {
			return main_core.Loc.getMessage('TASKS_V2_REPLICATION_DEADLINE_CREATION_DAY');
		}
		const ms = offsetSec * 1000;
		if (ms < HOUR_MS || ms % HOUR_MS !== 0) {
			const minutes = ms / MINUTE_MS;
			return main_core.Loc.getMessagePlural('TASKS_V2_REPLICATION_DEADLINE_IN_MINUTES', minutes, {
				'#TASK_DEADLINE#': minutes
			});
		}
		if (ms < dayMs || ms % dayMs !== 0) {
			const hours = ms / HOUR_MS;
			return main_core.Loc.getMessagePlural('TASKS_V2_REPLICATION_DEADLINE_IN_HOURS', hours, {
				'#TASK_DEADLINE#': hours
			});
		}
		if (ms % WEEK_MS === 0) {
			const weeks = ms / WEEK_MS;
			return main_core.Loc.getMessagePlural('TASKS_V2_REPLICATION_DEADLINE_IN_WEEKS', weeks, {
				'#TASK_DEADLINE#': weeks
			});
		}
		const days = ms / dayMs;
		return main_core.Loc.getMessagePlural('TASKS_V2_REPLICATION_DEADLINE_IN_DAYS', days, {
			'#TASK_DEADLINE#': days
		});
	}

	const SECONDS_IN_DAY = 24 * 60 * 60;
	class ReplicateRuleGenerator {
		#replicateParams;
		#regularityType;
		#periodRuleGenerator;
		constructor(replicateParams, regularityType = tasks_v2_const.RegularityType.Schedule) {
			this.#replicateParams = replicateParams;
			this.#regularityType = regularityType ?? tasks_v2_const.RegularityType.Schedule;
			this.#setPeriodRuleGenerator(replicateParams.period);
		}
		#setPeriodRuleGenerator(period) {
			switch (period) {
				case tasks_v2_const.ReplicationPeriod.Weekly:
					{
						this.#periodRuleGenerator = new PeriodRuleWeeklyGenerator(this.#replicateParams);
						break;
					}
				case tasks_v2_const.ReplicationPeriod.Monthly:
					{
						this.#periodRuleGenerator = new PeriodRuleMonthlyGenerator(this.#replicateParams);
						break;
					}
				case tasks_v2_const.ReplicationPeriod.Yearly:
					{
						this.#periodRuleGenerator = new PeriodRuleYearlyGenerator(this.#replicateParams);
						break;
					}
				default:
					{
						this.#periodRuleGenerator = new PeriodRuleDailyGenerator(this.#replicateParams);
					}
			}
		}
		generate() {
			if (this.#isLegacyMonthInterval) {
				return this.#generateLegacyMonthInterval();
			}
			switch (this.#regularityType) {
				case tasks_v2_const.RegularityType.Deadline:
					return this.#joinStatements([this.#periodRuleGenerator.generateDeadlineRhythm(), this.#getCreateDeadlineRule(), this.#getEndRule()]);
				case tasks_v2_const.RegularityType.AfterCompletion:
					return this.#joinStatements([this.#getCreateAfterRule(), this.#getEndRule()]);
				default:
					return this.#joinStatements([this.#periodRuleGenerator.generateSchedule(this.#time), this.#getEndRule()]);
			}
		}

		/**
		 * Label of the section grid deadline column - the deadline of the task itself, not the rhythm
		 * of the period: for `Schedule`/`AfterCompletion` it is the offset from the creation
		 * (`deadlineOffset`), for `Deadline` the `createOffset` one, because there the deadline falls
		 * on the rhythm date and the task is created exactly that many days earlier. The rhythm stays
		 * in the repeat condition column.
		 * Does not throw on incomplete `cadenceParams` - same as `generate()`.
		 *
		 * @param {boolean} matchesWorkTime "skip weekends": the deadline is stored in work time, so
		 *   N days/hours are counted by the working day - as in the repeat sheet.
		 */
		generateDeadlineColumn(matchesWorkTime = false) {
			switch (this.#regularityType) {
				case tasks_v2_const.RegularityType.Deadline:
					return formatDeadlineOffset(this.#deadlineCreateOffset);
				case tasks_v2_const.RegularityType.AfterCompletion:
				case tasks_v2_const.RegularityType.Schedule:
					{
						const dayMs = matchesWorkTime ? tasks_v2_lib_calendar.calendar.workdayDuration : undefined;
						return formatDeadlineOffset(tasks_v2_lib_deadlineOffset.getEffectiveDeadlineOffset(this.#replicateParams), dayMs);
					}
				default:
					return '';
			}
		}

		// A task with the deadline regularity is created `createOffset` days before its deadline
		// ({@see \Bitrix\Tasks\Replication\Template\Time\Service\DeadlineCreationTimeService}), so the
		// deadline comes that same offset after the creation. An empty offset is read by the server as
		// zero - "create on the deadline day", which means the deadline on the creation day.
		get #deadlineCreateOffset() {
			return (this.#replicateParams.createOffset ?? 0) * SECONDS_IN_DAY;
		}
		#joinStatements(statements) {
			return statements.filter(Boolean).join('. ');
		}
		#getCreateDeadlineRule() {
			const offset = this.#replicateParams.createOffset;
			if (!offset || offset <= 0) {
				return main_core.Loc.getMessage('TASKS_V2_REPLICATION_RULE3_DL_CREATE_SAME', {
					'#TIME#': this.#time
				});
			}
			return main_core.Loc.getMessage('TASKS_V2_REPLICATION_RULE3_DL_CREATE', {
				'#DURATION#': this.#formatDurationDays(offset),
				'#TIME#': this.#time
			});
		}
		#getCreateAfterRule() {
			const delay = this.#replicateParams.completionDelay;
			if (!delay || delay <= 0) {
				return main_core.Loc.getMessage('TASKS_V2_REPLICATION_RULE3_AF_IMMEDIATE', {
					'#TIME#': this.#time
				});
			}
			return main_core.Loc.getMessage('TASKS_V2_REPLICATION_RULE3_AF', {
				'#DURATION#': this.#formatDurationDays(delay),
				'#TIME#': this.#time
			});
		}
		#getEndRule() {
			const repeatTill = this.#replicateParams.repeatTill;
			if (repeatTill === tasks_v2_const.ReplicationRepeatTill.Times) {
				const times = this.#replicateParams.times;
				return main_core.Loc.getMessagePlural('TASKS_V2_REPLICATION_RULE3_END_TIMES', times, {
					'#COUNT#': times
				});
			}
			if (repeatTill === tasks_v2_const.ReplicationRepeatTill.Date && this.#replicateParams.endTs) {
				return main_core.Loc.getMessage('TASKS_V2_REPLICATION_RULE3_END_DATE', {
					'#DATE#': main_date.DateTimeFormat.format(main_date.DateTimeFormat.getFormat('SHORT_DATE_FORMAT'), new Date(this.#replicateParams.endTs))
				});
			}
			return '';
		}
		#formatDurationDays(days) {
			return new main_date.DurationFormat(days * main_date.DurationFormat.getUnitDurations().d).format({
				format: 'd',
				style: 'long'
			});
		}
		get #time() {
			return tasks_v2_lib_calendar.TimeStringConverter.format(this.#startTs);
		}

		// The card supplies a ready browser TS (mapReplicateParamsToModel), while section grid rows carry
		// only the server startDate + time: without the same conversion format(undefined) gives NaN.
		get #startTs() {
			const {
				startTs,
				startDate,
				time
			} = this.#replicateParams;
			return startTs ?? tasks_v2_lib_calendar.DateStringConverter.convertServerDateToTs(tasks_v2_lib_calendar.DateStringConverter.parseServerDate(startDate), tasks_v2_lib_calendar.TimeStringConverter.parseServerTime(time));
		}

		// --- Legacy template-only daily month-interval path -----------------------
		// This regularity is set only for templates (replication-settings-day.js) and
		// is not part of the phrase redesign. Reproduce today's join-based output so
		// the behaviour does not regress pending product cleanup. It only affects the
		// schedule/deadline rhythm; after-completion never uses the period rhythm.
		get #isLegacyMonthInterval() {
			return this.#replicateParams.period === tasks_v2_const.ReplicationPeriod.Daily && this.#regularityType !== tasks_v2_const.RegularityType.AfterCompletion && this.#replicateParams.dailyMonthInterval > 0;
		}
		#generateLegacyMonthInterval() {
			const rhythm = this.#periodRuleGenerator.generateLegacyMonthInterval?.() ?? '';
			if (this.#regularityType === tasks_v2_const.RegularityType.Deadline) {
				const head = [main_core.Loc.getMessage('TASKS_V2_REPLICATION_RULE_DEADLINE', {
					'#RHYTHM#': this.#lowerFirst(rhythm)
				}), this.#getLegacyCreateOffsetRule()].filter(Boolean).join(', ');
				return [head, this.#getLegacyStartTimeRule(), this.#getLegacyEndRule()].filter(Boolean).join(' ');
			}
			return [rhythm, this.#getLegacyStartTimeRule(), this.#getLegacyEndRule()].filter(Boolean).join(' ');
		}
		#getLegacyCreateOffsetRule() {
			const offset = this.#replicateParams.createOffset;
			if (!offset || offset <= 0) {
				return main_core.Loc.getMessage('TASKS_V2_REPLICATION_RULE_CREATE_SAME_DAY');
			}
			const phraseCode = this.#replicateParams.offsetDayType === tasks_v2_const.OffsetDayType.Workday ? 'TASKS_V2_REPLICATION_RULE_CREATE_BEFORE_WORKDAY' : 'TASKS_V2_REPLICATION_RULE_CREATE_BEFORE_CALENDAR';
			return main_core.Loc.getMessagePlural(phraseCode, offset, {
				'#COUNT#': offset
			});
		}
		#getLegacyStartTimeRule() {
			return main_core.Loc.getMessage('TASKS_V2_REPLICATION_START_TIME', {
				'#TIME#': this.#time
			});
		}
		#getLegacyEndRule() {
			const repeatTill = this.#replicateParams.repeatTill;
			if (repeatTill === tasks_v2_const.ReplicationRepeatTill.Times) {
				const times = this.#replicateParams.times;
				return main_core.Loc.getMessagePlural('TASKS_V2_REPLICATION_END_AFTER_REPETITIONS', times, {
					'#COUNT#': times
				});
			}
			if (repeatTill === tasks_v2_const.ReplicationRepeatTill.Date && this.#replicateParams.endTs) {
				return main_core.Loc.getMessage('TASKS_V2_REPLICATION_END_DATE', {
					'#DATE#': main_date.DateTimeFormat.format(main_date.DateTimeFormat.getFormat('SHORT_DATE_FORMAT'), new Date(this.#replicateParams.endTs))
				});
			}
			return '';
		}
		#lowerFirst(value) {
			return value ? value.charAt(0).toLowerCase() + value.slice(1) : value;
		}
	}

	// @vue/component
	const ReplicationContentState = {
		name: 'ReplicationContentState',
		components: {
			HoverPill: tasks_v2_component_elements_hoverPill.HoverPill,
			FieldHoverButton: tasks_v2_component_elements_fieldHoverButton.FieldHoverButton,
			TextMd: ui_system_typography_vue.TextMd,
			TextSm: ui_system_typography_vue.TextSm,
			BIcon: ui_iconSet_api_vue.BIcon
		},
		inject: {
			task: {},
			taskId: {},
			isTemplate: {},
			isEdit: {}
		},
		props: {
			disabled: {
				type: Boolean,
				default: false
			}
		},
		setup() {
			return {
				Outline: ui_iconSet_api_vue.Outline
			};
		},
		computed: {
			readonly() {
				return !this.task?.rights?.edit;
			},
			ruleFormatted() {
				return new ReplicateRuleGenerator(this.task.replicateParams, this.task.regularityType).generate();
			},
			isReplicate() {
				return this.task.replicate;
			},
			isTemplateDeleted() {
				return this.task.replicateTemplateDeleted === true;
			},
			isCreator() {
				const creatorId = this.task?.creator?.id;
				return creatorId !== null && creatorId !== undefined && tasks_v2_core.Core.getParams().currentUser.id === creatorId;
			},
			templateId() {
				return this.task.forkedByTemplate?.id ?? this.task.replicateTemplate?.id;
			},
			hasLinkedTemplate() {
				return !this.isTemplateDeleted && !this.isTemplate && this.templateId;
			},
			linkedTemplate() {
				return this.task.forkedByTemplate ?? this.task.replicateTemplate;
			},
			canEditLinkedTemplate() {
				return this.linkedTemplate && this.linkedTemplate?.rights?.edit;
			},
			canToggle() {
				return !this.isTemplateDeleted && (!this.disabled || this.isReplicate) && !this.readonly && (this.templateId && this.canEditLinkedTemplate || this.isTemplate);
			},
			toggleText() {
				return this.isReplicate ? this.loc('TASKS_V2_REPLICATION_PAUSE_REPLICATE') : this.loc('TASKS_V2_REPLICATION_RESUME_REPLICATE');
			}
		},
		methods: {
			clearReplication() {
				void tasks_v2_provider_service_taskService.taskService.update(this.taskId, {
					replicate: false,
					replicateParams: null
				});
				void this.$store.dispatch(`${tasks_v2_const.Model.Tasks}/setFieldFilled`, {
					id: this.taskId,
					fieldName: tasks_v2_const.TaskField.Replication,
					isFilled: false
				});
			},
			toggleReplication() {
				void tasks_v2_provider_service_replicationService.replicationService.setReplicationState(this.taskId, {
					...this.task,
					replicate: !this.isReplicate
				});
			},
			openTemplate() {
				tasks_v2_application_taskCard.TaskCard.showFullCard({
					taskId: tasks_v2_lib_idUtils.idUtils.boxTemplate(this.templateId)
				});
			}
		},
		template: `
		<HoverPill
			class="tasks-replication-content-text-wrapper"
			:readonly="disabled || isTemplateDeleted || readonly || (isEdit && !canEditLinkedTemplate)"
			:withClear="!disabled && !isEdit"
			:withTabStop="!disabled && !isTemplateDeleted"
			:clearAriaLabel="loc('TASKS_V2_REPLICATION_CLEAR_ARIA_LABEL')"
			:style="{ background: isEdit ? 'none' : '' }"
			noOffset
			data-testid="tasks-replication-state"
			@clear="clearReplication"
		>
			<TextMd
				className="tasks-replication-content-text"
				:class="{'task-replication-content-text-pause': task.replicateParams && !isReplicate}"
			>
				{{ ruleFormatted }}
			</TextMd>
		</HoverPill>
		<div v-if="isEdit && task.replicateParams" class="task-replication-content-control">
			<div
				v-if="isTemplateDeleted"
				class="tasks-replication-content-element --static"
				data-testid="tasks-replication-template-deleted-hint"
			>
				<TextSm className="tasks-replication-content-element-text">
					{{ loc('TASKS_V2_REPLICATION_TEMPLATE_DELETED_HINT') }}
				</TextSm>
			</div>
			<button
				v-else-if="canToggle"
				type="button"
				class="tasks-replication-content-element"
				data-testid="tasks-replication-toggle-btn"
				@click.stop="toggleReplication"
			>
				<BIcon
					:name="isReplicate ? Outline.PAUSE_L : Outline.PLAY_L"
					:size="20"
					color="var(--ui-color-base-4)"
					hoverable
					aria-hidden="true"
				/>
				<TextSm className="tasks-replication-content-element-text">
					{{ toggleText }}
				</TextSm>
			</button>
			<div
				v-else-if="!isReplicate && !isTemplateDeleted"
				class="tasks-replication-content-element"
				style="pointer-events: none"
			>
				<BIcon
					:name="Outline.PAUSE_L"
					:size="20"
					color="var(--ui-color-base-4)"
					aria-hidden="true"
				/>
				<TextSm className="tasks-replication-content-element-text">
					{{ loc('TASKS_V2_REPLICATION_ON_PAUSE') }}
				</TextSm>
			</div>
			<button
				v-if="!isTemplateDeleted && hasLinkedTemplate"
				type="button"
				class="tasks-replication-content-element"
				data-testid="tasks-replication-open-template-btn"
				@click.stop="openTemplate"
			>
				<BIcon
					:name="Outline.GO_TO_L"
					:size="20"
					color="var(--ui-color-base-4)"
					hoverable
					aria-hidden="true"
				/>
				<TextSm className="tasks-replication-content-element-text">
					{{ loc('TASKS_V2_REPLICATION_OPEN_TEMPLATE') }}
				</TextSm>
			</button>
		</div>
	`
	};

	// @vue/component
	const ReplicationContent = {
		name: 'ReplicationContent',
		components: {
			ReplicationContentState,
			TextSm: ui_system_typography_vue.TextSm,
			FieldAdd: tasks_v2_component_elements_fieldAdd.FieldAdd
		},
		inject: {
			task: {},
			isTemplate: {}
		},
		props: {
			isSheetShown: {
				type: Boolean,
				default: false
			}
		},
		setup() {
			return {
				Outline: ui_iconSet_api_vue.Outline
			};
		},
		data() {
			return {
				descriptionId: `tasks-replication-disabled-${main_core.Text.getRandom(10)}`
			};
		},
		computed: {
			disabled() {
				return this.isTemplate && (this.task.isForNewUser || tasks_v2_lib_idUtils.idUtils.isTemplate(this.task.parentId));
			},
			disabledReason() {
				return this.loc('TASKS_TASK_TEMPLATE_COMPONENT_TEMPLATE_NO_REPLICATION_TEMPLATE_NOTICE', {
					'#TPARAM_FOR_NEW_USER#': this.loc('TASKS_V2_RESPONSIBLE_FOR_NEW_USER')
				});
			}
		},
		watch: {
			disabled(disabled) {
				if (!disabled) {
					this.destroyHint();
				}
			}
		},
		created() {
			this.hintPopup = null;
			this.hintTimeout = null;
		},
		beforeUnmount() {
			this.destroyHint();
		},
		methods: {
			scheduleHintShow() {
				clearTimeout(this.hintTimeout);
				if (!this.hintPopup) {
					this.hintTimeout = setTimeout(this.showHint, 200);
				}
			},
			showHint() {
				const trigger = this.$refs.disabledAdd;
				if (!this.disabled || !trigger) {
					return;
				}
				const {
					popupOptions
				} = tasks_v2_component_elements_hint.tooltip({});
				const popup = new main_popup.Popup({
					...popupOptions,
					role: 'tooltip',
					bindElement: trigger,
					offsetLeft: trigger.offsetWidth / 2,
					className: `ui-hint-popup ui-hint-popup-interactivity ${popupOptions.className}`,
					content: main_core.Tag.render`<span class="ui-hint-content">${main_core.Text.encode(this.disabledReason)}</span>`,
					autoHide: false,
					closeByEsc: true,
					focusTrap: false,
					cacheable: false,
					animation: 'fading',
					events: {
						onPopupClose: () => {
							if (this.hintPopup === popup) {
								clearTimeout(this.hintTimeout);
								this.hintPopup = null;
							}
						}
					}
				});
				this.hintPopup = popup;
				main_core.Event.bind(popup.getPopupContainer(), 'mouseenter', () => clearTimeout(this.hintTimeout));
				main_core.Event.bind(popup.getPopupContainer(), 'mouseleave', this.scheduleHintHide);
				popup.show();
			},
			scheduleHintHide() {
				const trigger = this.$refs.disabledAdd;
				if (!trigger || trigger.matches(':hover') || trigger.contains(document.activeElement)) {
					return;
				}
				clearTimeout(this.hintTimeout);
				const popup = this.hintPopup;
				this.hintTimeout = setTimeout(() => {
					if (this.hintPopup === popup && !trigger.matches(':hover') && !trigger.contains(document.activeElement) && !popup?.getPopupContainer()?.matches(':hover')) {
						popup?.close();
					}
				}, 100);
			},
			destroyHint() {
				clearTimeout(this.hintTimeout);
				this.hintPopup?.destroy();
				this.hintPopup = null;
			}
		},
		template: `
		<div class="tasks-field-replication-content">
			<ReplicationContentState
				v-if="task.replicateParams && (!disabled || task.replicate === true)"
				:disabled
			/>
			<div
				v-else-if="disabled"
				class="tasks-field-replication-disabled-add"
				role="button"
				tabindex="0"
				aria-disabled="true"
				:aria-label="loc('TASKS_V2_REPLICATION_ADD_ARIA_LABEL')"
				:aria-describedby="descriptionId"
				data-testid="tasks-replication-add-btn"
				ref="disabledAdd"
				@mouseenter="scheduleHintShow"
				@mouseleave="scheduleHintHide"
				@focus="scheduleHintShow"
				@blur="scheduleHintHide"
				@click.stop
				@keydown.enter.stop.prevent
				@keydown.space.stop.prevent
			>
				<FieldAdd :icon="Outline.REPEAT" disabled :withTabStop="false"/>
				<span :id="descriptionId" hidden>{{ disabledReason }}</span>
			</div>
			<FieldAdd
				v-else
				:icon="Outline.REPEAT"
				:ariaLabel="loc('TASKS_V2_REPLICATION_ADD_ARIA_LABEL')"
				:ariaHaspopup="'dialog'"
				:ariaExpanded="isSheetShown"
				data-testid="tasks-replication-add-btn"
			/>
		</div>
	`
	};

	// @vue/component
	const ReplicationType = {
		name: 'ReplicationType',
		components: {
			TextMd: ui_system_typography_vue.TextMd,
			TextXs: ui_system_typography_vue.TextXs,
			BIcon: ui_iconSet_api_vue.BIcon
		},
		props: {
			modelValue: {
				type: Number,
				default: tasks_v2_const.RegularityType.Schedule
			},
			disabled: {
				type: Boolean,
				default: false
			}
		},
		emits: ['update:modelValue'],
		setup() {
			return {
				Outline: ui_iconSet_api_vue.Outline
			};
		},
		computed: {
			cards() {
				return [{
					type: tasks_v2_const.RegularityType.Schedule,
					modifier: 'schedule',
					titleKey: 'TASKS_V2_REPLICATION_TYPE_SCHEDULE',
					descriptionKey: 'TASKS_V2_REPLICATION_TYPE_SCHEDULE_DESC'
				}, {
					type: tasks_v2_const.RegularityType.Deadline,
					modifier: 'deadline',
					titleKey: 'TASKS_V2_REPLICATION_TYPE_DEADLINE',
					descriptionKey: 'TASKS_V2_REPLICATION_TYPE_DEADLINE_DESC'
				}, {
					type: tasks_v2_const.RegularityType.AfterCompletion,
					modifier: 'after',
					titleKey: 'TASKS_V2_REPLICATION_TYPE_AFTER_COMPLETION',
					descriptionKey: 'TASKS_V2_REPLICATION_TYPE_AFTER_COMPLETION_DESC'
				}];
			}
		},
		methods: {
			isActive(type) {
				return this.modelValue === type;
			},
			select(type) {
				if (this.disabled || this.isActive(type)) {
					return;
				}
				this.$emit('update:modelValue', type);
			},
			onKeydown(event, index) {
				if (this.disabled) {
					return;
				}
				const {
					key
				} = event;
				if (key === 'Enter' || key === ' ' || key === 'Spacebar') {
					event.preventDefault();
					this.select(this.cards[index].type);
					return;
				}
				const lastIndex = this.cards.length - 1;
				let nextIndex = null;
				if (key === 'ArrowRight' || key === 'ArrowDown') {
					nextIndex = index === lastIndex ? 0 : index + 1;
				} else if (key === 'ArrowLeft' || key === 'ArrowUp') {
					nextIndex = index === 0 ? lastIndex : index - 1;
				}
				if (nextIndex === null) {
					return;
				}
				event.preventDefault();
				this.select(this.cards[nextIndex].type);
				// navigate by DOM order (guaranteed), not by $refs array order
				event.currentTarget.parentElement?.children[nextIndex]?.focus?.();
			}
		},
		template: `
		<div
			class="tasks-field-replication-type"
			role="radiogroup"
			:aria-label="loc('TASKS_V2_REPLICATION_SECTION_HOW')"
		>
			<div
				v-for="(card, index) in cards"
				:key="card.type"
				class="tasks-field-replication-type-card"
				:class="[
					'--' + card.modifier,
					{
						'--active': isActive(card.type),
						'--disabled': disabled,
					},
				]"
				role="radio"
				:aria-checked="isActive(card.type) ? 'true' : 'false'"
				:aria-disabled="disabled ? 'true' : 'false'"
				:tabindex="isActive(card.type) ? 0 : -1"
				@click="select(card.type)"
				@keydown="onKeydown($event, index)"
			>
				<span class="tasks-field-replication-type-card-media" aria-hidden="true">
					<span
						v-if="card.modifier === 'schedule'"
						class="tasks-field-replication-type-viz --schedule"
					>
						<span class="tasks-field-replication-type-viz-dot"></span>
						<span class="tasks-field-replication-type-viz-dot"></span>
						<span class="tasks-field-replication-type-viz-dot"></span>
						<span class="tasks-field-replication-type-viz-dot"></span>
					</span>
					<span
						v-else-if="card.modifier === 'deadline'"
						class="tasks-field-replication-type-viz --deadline"
					>
						<span class="tasks-field-replication-type-viz-dot"></span>
						<span class="tasks-field-replication-type-viz-dash"></span>
						<BIcon
							class="tasks-field-replication-type-viz-icon"
							:name="Outline.FLAG"
							:size="20"
						/>
					</span>
					<span
						v-else
						class="tasks-field-replication-type-viz --after"
					>
						<span class="tasks-field-replication-type-viz-box --filled">
							<BIcon :name="Outline.CHECK_S" :size="16"/>
						</span>
						<BIcon
							class="tasks-field-replication-type-viz-arrow"
							:name="Outline.ARROW_RIGHT_S"
							:size="18"
						/>
						<span class="tasks-field-replication-type-viz-box --dashed"></span>
					</span>
				</span>
				<span class="tasks-field-replication-type-card-text">
					<TextMd tag="div" className="tasks-field-replication-type-card-title">
						{{ loc(card.titleKey) }}
					</TextMd>
					<TextXs tag="div" className="tasks-field-replication-type-card-description">
						{{ loc(card.descriptionKey) }}
					</TextXs>
				</span>
			</div>
		</div>
	`
	};

	/**
	 * Label for the creation offset of a deadline-based regular task. The offset is stored in whole days
	 * (`CREATE_OFFSET`, {@see \Bitrix\Tasks\Replication\Template\Time\Service\DeadlineCreationTimeService}).
	 *
	 * @param {?number} createOffset creation offset in days; not a number or 0 means the deadline day
	 * @returns {string}
	 */
	function formatCreateOffset(createOffset) {
		if (!main_core.Type.isNumber(createOffset) || createOffset <= 0) {
			return main_core.Loc.getMessage('TASKS_V2_REPLICATION_CREATE_OFFSET_DEADLINE_DAY');
		}
		return main_core.Loc.getMessagePlural('TASKS_V2_REPLICATION_CREATE_OFFSET_BEFORE', createOffset, {
			'#COUNT#': createOffset
		});
	}

	const MaxOffsetDays = 999;

	// @vue/component
	const ReplicationCreateOffsetPopup = {
		name: 'ReplicationCreateOffsetPopup',
		components: {
			Popup: ui_vue3_components_popup.Popup,
			BInput: ui_system_input_vue.BInput,
			Chip: ui_system_chip_vue.Chip,
			RichLoc: ui_vue3_components_richLoc.RichLoc,
			TextMd: ui_system_typography_vue.TextMd,
			TextSm: ui_system_typography_vue.TextSm
		},
		props: {
			createOffset: {
				type: Number,
				default: 0
			},
			bindElement: {
				type: HTMLElement,
				required: true
			}
		},
		emits: ['update:createOffset', 'close'],
		setup() {
			return {
				ChipDesign: ui_system_chip_vue.ChipDesign
			};
		},
		data() {
			return {
				offsetValue: ''
			};
		},
		computed: {
			options() {
				return {
					id: 'tasks-field-replication-create-offset-popup',
					bindElement: this.bindElement,
					width: 300,
					padding: 24,
					offsetTop: 5,
					targetContainer: document.body,
					focusTrap: true,
					closeByEsc: true,
					ariaLabel: this.loc('TASKS_V2_REPLICATION_CREATE_OFFSET_LABEL')
				};
			},
			offsetLabel() {
				return main_core.Loc.getMessagePlural('TASKS_V2_REPLICATION_CREATE_OFFSET_UNIT', Number(this.offsetValue) || 0);
			}
		},
		created() {
			this.offsetValue = this.createOffset > 0 ? String(this.createOffset) : '';
		},
		methods: {
			applyDeadlineDay() {
				this.$emit('update:createOffset', 0);
				this.$emit('close');
			},
			handleInput() {
				const digits = this.offsetValue.replaceAll(/\D/g, '');
				const offset = Number.parseInt(digits, 10);
				if (main_core.Type.isInteger(offset) && offset > MaxOffsetDays) {
					this.offsetValue = String(MaxOffsetDays);
				} else {
					this.offsetValue = digits;
				}
				this.$emit('update:createOffset', Number(this.offsetValue) || 0);
			}
		},
		template: `
		<Popup :options @close="$emit('close')">
			<TextSm tag="div" className="tasks-field-replication-create-offset-text">
				{{ loc('TASKS_V2_REPLICATION_CREATE_OFFSET_POPUP_TEXT') }}
			</TextSm>
			<div class="tasks-field-replication-create-offset-chips">
				<Chip
					:text="loc('TASKS_V2_REPLICATION_CREATE_OFFSET_DEADLINE_DAY')"
					:design="ChipDesign.Outline"
					:compact="false"
					@click="applyDeadlineDay"
				/>
			</div>
			<TextMd tag="div" className="tasks-field-replication-create-offset-phrase">
				<RichLoc
					class="tasks-field-replication-create-offset-custom"
					:text="offsetLabel"
					placeholder="[offset/]"
				>
					<template #offset>
						<BInput
							v-model="offsetValue"
							:label="loc('TASKS_V2_REPLICATION_CREATE_OFFSET_CUSTOM')"
							:ariaLabel="loc('TASKS_V2_REPLICATION_CREATE_OFFSET_ARIA')"
							placeholder="0"
							stretched
							@input="handleInput"
						/>
					</template>
				</RichLoc>
			</TextMd>
		</Popup>
	`
	};

	// @vue/component
	const ReplicationCreateOffset = {
		name: 'ReplicationCreateOffset',
		components: {
			BInput: ui_system_input_vue.BInput,
			TextMd: ui_system_typography_vue.TextMd,
			ReplicationCreateOffsetPopup
		},
		inject: {
			replicateParams: {}
		},
		emits: ['update'],
		setup() {
			return {
				InputDesign: ui_system_input_vue.InputDesign,
				InputSize: ui_system_input_vue.InputSize
			};
		},
		data() {
			return {
				isPopupShown: false
			};
		},
		computed: {
			createOffset() {
				return main_core.Type.isNumber(this.replicateParams.createOffset) ? this.replicateParams.createOffset : 0;
			},
			offsetLabel() {
				return formatCreateOffset(this.createOffset);
			}
		},
		watch: {
			isPopupShown() {
				void this.$nextTick(this.syncAria);
			}
		},
		mounted() {
			this.syncAria();
		},
		methods: {
			syncAria() {
				const trigger = this.$refs.offset?.$el;
				const input = trigger?.querySelector('input');
				if (!trigger || !input) {
					return;
				}
				main_core.Dom.attr(trigger, 'role', 'button');
				main_core.Dom.attr(trigger, 'aria-label', this.loc('TASKS_V2_REPLICATION_CREATE_OFFSET_LABEL'));
				main_core.Dom.attr(trigger, 'aria-haspopup', 'dialog');
				main_core.Dom.attr(trigger, 'aria-expanded', String(this.isPopupShown));
				main_core.Dom.attr(trigger, 'tabindex', '0');
				main_core.Dom.attr(input, 'tabindex', '-1');
			},
			handleKeydown(event) {
				if (!['Enter', ' '].includes(event.key)) {
					return;
				}
				event.preventDefault();
				this.isPopupShown = true;
			},
			updateOffset(createOffset) {
				this.$emit('update', {
					createOffset
				});
			}
		},
		template: `
		<div class="tasks-field-replication-row tasks-field-replication-create-offset">
			<TextMd tag="span" className="tasks-field-replication-secondary">
				{{ loc('TASKS_V2_REPLICATION_CREATE_OFFSET_LABEL') }}
			</TextMd>
			<BInput
				ref="offset"
				class="tasks-field-replication-value-select"
				:modelValue="offsetLabel"
				:design="InputDesign.Naked"
				:size="InputSize.Md"
				readonly
				clickable
				dropdown
				:active="isPopupShown"
				:ariaLabel="loc('TASKS_V2_REPLICATION_CREATE_OFFSET_LABEL')"
				data-testid="tasks-replication-create-offset-btn"
				@click="isPopupShown = true"
				@keydown="handleKeydown"
			/>
			<ReplicationCreateOffsetPopup
				v-if="isPopupShown"
				:createOffset
				:bindElement="$refs.offset.$el"
				@update:createOffset="updateOffset"
				@close="isPopupShown = false"
			/>
		</div>
	`
	};

	// @vue/component
	const ReplicationInterval = {
		name: 'ReplicationInterval',
		components: {
			BInput: ui_system_input_vue.BInput
		},
		props: {
			interval: {
				type: Number,
				required: true
			},
			period: {
				type: String,
				default: tasks_v2_const.ReplicationPeriod.Daily,
				validator: value => {
					return [tasks_v2_const.ReplicationPeriod.Daily, tasks_v2_const.ReplicationPeriod.Weekly, tasks_v2_const.ReplicationPeriod.Monthly].includes(value);
				}
			}
		},
		emits: ['update:interval'],
		setup() {
			return {
				InputDesign: ui_system_input_vue.InputDesign,
				InputSize: ui_system_input_vue.InputSize
			};
		},
		data() {
			return {
				inputValue: this.interval.toString()
			};
		},
		watch: {
			interval(interval) {
				this.inputValue = interval.toString();
			},
			period() {
				this.restoreInputValue();
			}
		},
		computed: {
			intervalValue: {
				get() {
					return this.inputValue;
				},
				set(value = '') {
					this.inputValue = value.replaceAll(/\D/g, '');
					const interval = parseInt(this.inputValue, 10);
					if (!main_core.Type.isInteger(interval) || interval < 1) {
						return;
					}
					this.$emit('update:interval', interval);
				}
			}
		},
		methods: {
			restoreInputValue() {
				this.inputValue = this.interval.toString();
			}
		},
		template: `
		<div class="task-field-replication-interval">
			<BInput
				v-model="intervalValue"
				:size="InputSize.Md"
				:design="InputDesign.Grey"
				:ariaLabel="loc('TASKS_V2_REPLICATION_INTERVAL_ARIA_LABEL')"
				data-testid="tasks-replication-interval-input"
				style="padding-bottom: 0;"
				@blur="restoreInputValue"
			/>
		</div>
	`
	};

	// @vue/component
	const ReplicationSettingsMonthlyByDayOfMonth = {
		name: 'ReplicationSettingsMonthlyByDayOfMonth',
		components: {
			RichLoc: ui_vue3_components_richLoc.RichLoc,
			BInput: ui_system_input_vue.BInput,
			TextXs: ui_system_typography_vue.TextXs,
			UiRadio: tasks_v2_component_elements_radio.UiRadio
		},
		props: {
			monthlyType: {
				type: Number,
				required: true
			},
			dayNumber: {
				type: Number,
				required: true
			}
		},
		emits: ['update:monthlyType', 'update:dayNumber'],
		setup() {
			return {
				InputDesign: ui_system_input_vue.InputDesign,
				InputSize: ui_system_input_vue.InputSize,
				ReplicationMonthlyType: tasks_v2_const.ReplicationMonthlyType
			};
		},
		data() {
			return {
				prevDayNumber: 0
			};
		},
		computed: {
			disabled() {
				return this.monthlyType !== tasks_v2_const.ReplicationMonthlyType.Absolute;
			}
		},
		mounted() {
			this.prevDayNumber = this.dayNumber;
		},
		methods: {
			updateDayNumber(dayNumber = '') {
				let days = parseInt(dayNumber.replaceAll(/\D/g, ''), 10) ?? 0;
				if (!Number.isInteger(days) || days < 1 || days > 31) {
					days = this.prevDayNumber;
				}
				this.prevDayNumber = days;
				this.$emit('update:dayNumber', days);
			}
		},
		template: `
		<div
			class="tasks-replication-sheet-action-row --selectable"
			@click.self="$emit('update:monthlyType', ReplicationMonthlyType.Absolute)"
		>
			<UiRadio
				tag="label"
				class="tasks-replication-sheet-action-row__option"
				:modelValue="monthlyType"
				:value="ReplicationMonthlyType.Absolute"
				inputName="tasks-replication-sheet-monthly-type"
				data-testid="tasks-replication-monthly-absolute-radio"
				@update:modelValue="$emit('update:monthlyType', $event)"
			>
				<RichLoc class="tasks-field-replication-row" :text="loc('TASKS_V2_REPLICATION_NTH_DAY')" placeholder="[day/]">
					<template #day>
						<BInput
							:modelValue="String(dayNumber)"
							:size="InputSize.Md"
							:design="!disabled ? InputDesign.Grey : InputDesign.Disabled"
							:disabled
							stretched
							:ariaLabel="loc('TASKS_V2_REPLICATION_DAY_OF_MONTH_ARIA_LABEL')"
							data-testid="tasks-replication-day-of-month-input"
							style="max-width: 4em; padding-bottom: 0;"
							@update:modelValue="updateDayNumber"
						/>
					</template>
				</RichLoc>
			</UiRadio>
		</div>
	`
	};

	// @vue/component
	const SerialNumberSelect = {
		name: 'SerialNumberSelect',
		components: {
			UiSelect: tasks_v2_component_elements_select.UiSelect
		},
		props: {
			modelValue: {
				type: Number,
				default: 0
			},
			disabled: {
				type: Boolean,
				default: false
			},
			weekDay: {
				type: Number,
				default: null
			},
			ariaLabel: {
				type: String,
				default: ''
			}
		},
		emits: ['update:modelValue'],
		computed: {
			itemLocaleAlt() {
				if (this.weekDay === tasks_v2_const.ReplicationWeekDayIndex.Sunday) {
					return '_ALT_1';
				}
				if (this.weekDay === tasks_v2_const.ReplicationWeekDayIndex.Wednesday || this.weekDay === tasks_v2_const.ReplicationWeekDayIndex.Friday || this.weekDay === tasks_v2_const.ReplicationWeekDayIndex.Saturday) {
					return '_ALT_0';
				}
				return '';
			},
			items() {
				return [{
					id: 0,
					title: this.loc(`TASKS_V2_REPLICATION_SETTINGS_WEEK_DAY_NUMBER_FIRST${this.itemLocaleAlt}`)
				}, {
					id: 1,
					title: this.loc(`TASKS_V2_REPLICATION_SETTINGS_WEEK_DAY_NUMBER_SECOND${this.itemLocaleAlt}`)
				}, {
					id: 2,
					title: this.loc(`TASKS_V2_REPLICATION_SETTINGS_WEEK_DAY_NUMBER_THIRD${this.itemLocaleAlt}`)
				}, {
					id: 3,
					title: this.loc(`TASKS_V2_REPLICATION_SETTINGS_WEEK_DAY_NUMBER_FOURTH${this.itemLocaleAlt}`)
				}, {
					id: 4,
					title: this.loc(`TASKS_V2_REPLICATION_SETTINGS_WEEK_DAY_NUMBER_LAST${this.itemLocaleAlt}`)
				}];
			},
			item() {
				return this.items.find(({
					id
				}) => id === this.modelValue);
			},
			selectAriaLabel() {
				return this.ariaLabel || this.loc('TASKS_V2_REPLICATION_SERIAL_NUMBER_SELECT_ARIA_LABEL');
			}
		},
		template: `
		<UiSelect
			:item
			:items
			:disabled
			:ariaLabel="selectAriaLabel"
			@update:item="$emit('update:modelValue', $event.id)"
		/>
	`
	};

	const week$1 = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
	const weekValues$1 = {
		Mon: 0,
		Tue: 1,
		Wed: 2,
		Thu: 3,
		Fri: 4,
		Sat: 5,
		Sun: 6
	};

	// @vue/component
	const WeekDaySelect = {
		name: 'WeekDaySelect',
		components: {
			UiSelect: tasks_v2_component_elements_select.UiSelect
		},
		props: {
			/** @description day of the week number */
			modelValue: {
				type: Number,
				default: tasks_v2_const.ReplicationWeekDayIndex.Monday
			},
			disabled: {
				type: Boolean,
				default: false
			},
			ariaLabel: {
				type: String,
				default: ''
			}
		},
		emits: ['update:modelValue'],
		computed: {
			items() {
				const weekIndices = {
					SU: 0,
					MO: 1,
					TU: 2,
					WE: 3,
					TH: 4,
					FR: 5,
					SA: 6
				};
				const weekStartIndex = weekIndices[tasks_v2_lib_calendar.calendar.weekStart];
				const format = 'l';
				const todayDayIndex = new Date().getDay();
				return [week$1.slice(weekStartIndex), week$1.slice(0, weekStartIndex)].flat(1).map(day => {
					const dayDate = new Date();
					const dayDifference = (week$1.indexOf(day) - todayDayIndex) % 7;
					dayDate.setDate(dayDate.getDate() + dayDifference);
					return {
						id: weekValues$1[day],
						title: main_date.DateTimeFormat.format(format, dayDate)
					};
				});
			},
			item() {
				return this.items.find(({
					id
				}) => id === this.modelValue);
			},
			selectAriaLabel() {
				return this.ariaLabel || this.loc('TASKS_V2_REPLICATION_WEEK_DAY_SELECT_ARIA_LABEL');
			}
		},
		template: `
		<UiSelect
			:item
			:items
			:disabled
			:ariaLabel="selectAriaLabel"
			@update:item="$emit('update:modelValue', $event.id)"
		/>
	`
	};

	// @vue/component
	const ReplicationSettingsMonthlyByDayOfWeek = {
		name: 'ReplicationSettingsMonthlyByDayOfWeek',
		components: {
			SerialNumberSelect,
			UiRadio: tasks_v2_component_elements_radio.UiRadio,
			UiSelect: tasks_v2_component_elements_select.UiSelect,
			WeekDaySelect
		},
		props: {
			monthlyType: {
				type: Number,
				required: true
			},
			weekDay: {
				type: Number,
				required: true
			},
			weekDayNumber: {
				type: Number,
				required: true
			}
		},
		emits: ['update:monthlyType', 'update:weekDayNumber', 'update:weekDay'],
		setup() {
			return {
				ReplicationMonthlyType: tasks_v2_const.ReplicationMonthlyType
			};
		},
		computed: {
			disabled() {
				return this.monthlyType !== tasks_v2_const.ReplicationMonthlyType.Relative;
			}
		},
		template: `
		<div
			class="tasks-replication-sheet-action-row --selectable"
			@click.self="$emit('update:monthlyType', ReplicationMonthlyType.Relative)"
		>
			<UiRadio
				tag="label"
				class="tasks-replication-sheet-action-row__option"
				:modelValue="monthlyType"
				:value="ReplicationMonthlyType.Relative"
				inputName="tasks-replication-sheet-monthly-type"
				data-testid="tasks-replication-monthly-relative-radio"
				@update:modelValue="$emit('update:monthlyType', $event)"
			>
				<span class="tasks-field-replication-vh">
					{{ loc('TASKS_V2_REPLICATION_BY_WEEK_DAY_ARIA_LABEL') }}
				</span>
			</UiRadio>
			<SerialNumberSelect
				:modelValue="weekDayNumber"
				:weekDay
				:disabled
				:ariaLabel="loc('TASKS_V2_REPLICATION_WEEK_NUMBER_ARIA')"
				data-testid="tasks-replication-monthly-week-day-number-select"
				@update:modelValue="$emit('update:weekDayNumber', $event)"
			/>
			<WeekDaySelect
				:modelValue="weekDay"
				:disabled
				:ariaLabel="loc('TASKS_V2_REPLICATION_WEEK_DAY_ARIA')"
				data-testid="tasks-replication-monthly-week-day-select"
				@update:modelValue="$emit('update:weekDay', $event)"
			/>
		</div>
	`
	};

	// @vue/component
	const ReplicationSettingsMonth = {
		name: 'ReplicationSettingsMonth',
		components: {
			BInput: ui_system_input_vue.BInput,
			ReplicationSettingsMonthlyByDayOfMonth,
			ReplicationSettingsMonthlyByDayOfWeek,
			QuestionMark: tasks_v2_component_elements_questionMark.QuestionMark,
			UiRadio: tasks_v2_component_elements_radio.UiRadio
		},
		inject: {
			replicateParams: {}
		},
		emits: ['update'],
		setup() {
			return {
				InputDesign: ui_system_input_vue.InputDesign,
				InputSize: ui_system_input_vue.InputSize
			};
		},
		data() {
			return {
				dayNumber: 1,
				day: 'mon'
			};
		},
		computed: {
			monthlyType: {
				get() {
					return this.replicateParams.monthlyType;
				},
				set(type) {
					const prevValue = this.monthlyType;
					this.update({
						monthlyType: type
					});
					if (prevValue !== type) {
						this.updateFieldsByMonthlyType(type);
					}
				}
			},
			monthlyDayNum: {
				get() {
					return this.replicateParams.monthlyDayNum || 1;
				},
				set(value) {
					this.update({
						monthlyDayNum: value
					});
				}
			},
			monthlyWeekDay: {
				get() {
					return this.replicateParams.monthlyWeekDay ?? tasks_v2_const.ReplicationWeekDayIndex.Monday;
				},
				set(value) {
					this.update({
						monthlyWeekDay: value
					});
				}
			},
			monthlyWeekDayNum: {
				get() {
					return this.replicateParams.monthlyWeekDayNum ?? 0;
				},
				set(value) {
					this.update({
						monthlyWeekDayNum: value
					});
				}
			}
		},
		methods: {
			update(params) {
				this.$emit('update', params);
			},
			updateFieldsByMonthlyType(monthlyType) {
				const patch = {};
				if (monthlyType === tasks_v2_const.ReplicationMonthlyType.Absolute) {
					patch.monthlyWeekDay = null;
					patch.monthlyWeekDayNum = null;
					patch.monthlyMonthNum1 = this.replicateParams.monthlyMonthNum2;
					patch.monthlyMonthNum2 = null;
				} else {
					patch.monthlyDayNum = null;
					patch.monthlyMonthNum2 = this.replicateParams.monthlyMonthNum1;
					patch.monthlyMonthNum1 = null;
					patch.monthlyWeekDay = tasks_v2_const.ReplicationWeekDayIndex.Monday;
					patch.monthlyWeekDayNum = tasks_v2_const.ReplicationWeekDayNum.First;
				}
				this.update(patch);
			}
		},
		template: `
		<div
			class="tasks-field-replication-sheet__stack"
			role="radiogroup"
			:aria-label="loc('TASKS_V2_REPLICATION_MONTHLY_RADIOGROUP_ARIA_LABEL')"
		>
			<ReplicationSettingsMonthlyByDayOfMonth
				v-model:monthlyType="monthlyType"
				v-model:dayNumber="monthlyDayNum"
			/>
			<ReplicationSettingsMonthlyByDayOfWeek
				v-model:monthlyType="monthlyType"
				v-model:weekDay="monthlyWeekDay"
				v-model:weekDayNumber="monthlyWeekDayNum"
			/>
		</div>
	`
	};

	const week = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
	const weekValues = {
		Mon: 1,
		Tue: 2,
		Wed: 3,
		Thu: 4,
		Fri: 5,
		Sat: 6,
		Sun: 7
	};

	// @vue/component
	const ReplicationSettingsWeekDaysList = {
		name: 'ReplicationSettingsWeekDaysList',
		components: {
			UiCheckbox: tasks_v2_component_elements_checkbox.Checkbox,
			TextXs: ui_system_typography_vue.TextXs
		},
		props: {
			selectedDays: {
				/** @type{number[]} */
				type: Array,
				required: true
			}
		},
		emits: ['update:selectedDays'],
		computed: {
			weekDays() {
				const weekIndices = {
					SU: 0,
					MO: 1,
					TU: 2,
					WE: 3,
					TH: 4,
					FR: 5,
					SA: 6
				};
				const weekStartIndex = weekIndices[tasks_v2_lib_calendar.calendar.weekStart];
				return [week.slice(weekStartIndex), week.slice(0, weekStartIndex)].flat(1);
			},
			dayLabelMap() {
				const shortDayFormat = 'D';
				const fullDayFormat = 'l';
				const todayDayIndex = new Date().getDay();
				return this.weekDays.map(day => {
					const dayDate = new Date();
					const dayDifference = (week.indexOf(day) - todayDayIndex) % 7;
					dayDate.setDate(dayDate.getDate() + dayDifference);
					const label = main_date.DateTimeFormat.format(shortDayFormat, dayDate);
					const fullName = main_date.DateTimeFormat.format(fullDayFormat, dayDate).toLowerCase();
					return {
						label,
						ariaLabel: `${label}, ${fullName}`,
						value: weekValues[day]
					};
				});
			}
		},
		methods: {
			changeDay(day) {
				if (this.selectedDays.includes(day)) {
					this.$emit('update:selectedDays', this.selectedDays.filter(d => d !== day));
				} else {
					this.$emit('update:selectedDays', [...this.selectedDays, day]);
				}
			}
		},
		template: `
		<div
			class="tasks-replication-sheet-action-row --weekdays"
			role="group"
			:aria-label="loc('TASKS_V2_REPLICATION_WEEKDAYS_GROUP_ARIA_LABEL')"
		>
			<label
				v-for="day in dayLabelMap"
				:key="day.value"
				class="tasks-field-replication-weekday"
				:data-id="'tasks-replication-week-day-' + day.value"
				:data-testid="'tasks-replication-week-day-' + day.value"
			>
				<UiCheckbox
					tag="span"
					:ariaLabel="day.ariaLabel"
					:checked="selectedDays.includes(day.value)"
					@click="changeDay(day.value)"
				/>
				<TextXs :className="['tasks-field-replication-weekday-text', {
					'--checked': selectedDays.includes(day.value),
				}]">
					{{ day.label }}
				</TextXs>
			</label>
		</div>
	`
	};

	// @vue/component
	const ReplicationSettingsWeek = {
		name: 'ReplicationSettingsWeek',
		components: {
			QuestionMark: tasks_v2_component_elements_questionMark.QuestionMark,
			ReplicationSettingsWeekDaysList
		},
		inject: {
			replicateParams: {}
		},
		emits: ['update'],
		computed: {
			weekDays: {
				get() {
					return this.replicateParams.weekDays;
				},
				set(weekDays) {
					this.$emit('update', {
						weekDays
					});
				}
			}
		},
		template: `
		<div class="tasks-replication-sheet-replication-settings-week tasks-field-replication-sheet__stack">
			<ReplicationSettingsWeekDaysList v-model:selectedDays="weekDays"/>
		</div>
	`
	};

	// @vue/component
	const MonthSelect = {
		name: 'MonthSelect',
		components: {
			UiSelect: tasks_v2_component_elements_select.UiSelect
		},
		props: {
			/** @description Month index */
			modelValue: {
				type: Number,
				default: 1
			},
			disabled: {
				type: Boolean,
				default: false
			},
			ariaLabel: {
				type: String,
				default: ''
			}
		},
		emits: ['update:modelValue'],
		computed: {
			items() {
				const firstDay = new Date().setDate(1);
				return Array.from({
					length: 12
				}, (_, i) => ({
					id: i + 1,
					title: main_core.Text.capitalize(main_date.DateTimeFormat.format('F', new Date(firstDay).setMonth(i) / 1000))
				}));
			},
			item() {
				return this.items.find(({
					id
				}) => id === this.modelValue);
			},
			menuOptions() {
				return {
					height: 254
				};
			}
		},
		template: `
		<UiSelect
			:item
			:items
			:disabled
			:ariaLabel
			:menuOptions
			:ariaLabel="loc('TASKS_V2_REPLICATION_MONTH_SELECT_ARIA_LABEL')"
			@update:item="$emit('update:modelValue', $event.id)"
		/>
	`
	};

	// @vue/component
	const ReplicationSettingsYearAbsoluteDate = {
		name: 'ReplicationSettingsYearAbsoluteDate',
		components: {
			BInput: ui_system_input_vue.BInput,
			UiRadio: tasks_v2_component_elements_radio.UiRadio,
			MonthSelect
		},
		props: {
			yearlyType: {
				type: Number,
				required: true
			},
			yearlyDayNumber: {
				type: Number,
				required: true
			},
			yearlyMonth: {
				type: Number,
				required: true
			}
		},
		emits: ['update:yearlyType', 'update:yearlyDayNumber', 'update:yearlyMonth'],
		setup() {
			return {
				InputDesign: ui_system_input_vue.InputDesign,
				InputSize: ui_system_input_vue.InputSize,
				ReplicationYearlyType: tasks_v2_const.ReplicationYearlyType
			};
		},
		data() {
			return {
				localDayNumber: '',
				lastValidDayNumber: 1
			};
		},
		watch: {
			yearlyDayNumber: {
				immediate: true,
				handler(value) {
					this.lastValidDayNumber = value;
					this.localDayNumber = String(value);
				}
			}
		},
		computed: {
			disabled() {
				return this.yearlyType !== tasks_v2_const.ReplicationYearlyType.Absolute;
			},
			dayNumber: {
				get() {
					return this.yearlyDayNumber;
				},
				set(value) {
					this.$emit('update:yearlyDayNumber', value);
				}
			},
			month: {
				get() {
					return this.yearlyMonth;
				},
				set(value) {
					this.$emit('update:yearlyMonth', value);
				}
			}
		},
		methods: {
			updateDayNumber(value = '') {
				this.localDayNumber = value.replaceAll(/\D/g, '').slice(0, 2);
			},
			handleDayNumberBlur() {
				const day = parseInt(this.localDayNumber, 10);
				if (!main_core.Type.isInteger(day) || day < 1 || day > 31) {
					this.localDayNumber = String(this.lastValidDayNumber);
					return;
				}
				this.lastValidDayNumber = day;
				this.localDayNumber = String(day);
				this.$emit('update:yearlyDayNumber', day);
			}
		},
		template: `
		<div
			class="tasks-replication-sheet-action-row --selectable"
			@click.self="$emit('update:yearlyType', ReplicationYearlyType.Absolute)"
		>
			<UiRadio
				tag="label"
				class="tasks-replication-sheet-action-row__option"
				:modelValue="yearlyType"
				:value="ReplicationYearlyType.Absolute"
				inputName="tasks-replication-sheet-yearly-type"
				data-testid="tasks-replication-yearly-absolute-radio"
				@update:modelValue="$emit('update:yearlyType', $event)"
			>
				<span class="tasks-field-replication-vh">
					{{ loc('TASKS_V2_REPLICATION_BY_DATE_ARIA_LABEL') }}
				</span>
			</UiRadio>
			<BInput
				:modelValue="localDayNumber"
				:size="InputSize.Md"
				:design="disabled ? InputDesign.Disabled : InputDesign.Grey"
				:disabled
				stretched
				:ariaLabel="loc('TASKS_V2_REPLICATION_DAY_OF_MONTH_ARIA_LABEL')"
				data-testid="tasks-replication-yearly-day-input"
				style="max-width: 4em;"
				@update:modelValue="updateDayNumber"
				@blur="handleDayNumberBlur"
			/>
			<MonthSelect
				v-model="month"
				:disabled
				:ariaLabel="loc('TASKS_V2_REPLICATION_MONTH_ARIA')"
				data-testid="tasks-replication-yearly-month-select"
			/>
		</div>
	`
	};

	// @vue/component
	const ReplicationSettingsYearRelativeDate = {
		name: 'ReplicationSettingsYearRelativeDate',
		components: {
			MonthSelect,
			SerialNumberSelect,
			UiRadio: tasks_v2_component_elements_radio.UiRadio,
			WeekDaySelect
		},
		props: {
			yearlyType: {
				type: Number,
				required: true
			},
			yearlyWeekDay: {
				type: Number,
				required: true
			},
			yearlyWeekDayNum: {
				type: Number,
				required: true
			},
			yearlyMonth: {
				type: Number,
				required: true
			}
		},
		emits: ['update:yearlyType', 'update:yearlyWeekDay', 'update:yearlyWeekDayNum', 'update:yearlyMonth'],
		setup() {
			return {
				ReplicationYearlyType: tasks_v2_const.ReplicationYearlyType
			};
		},
		computed: {
			disabled() {
				return this.yearlyType !== tasks_v2_const.ReplicationYearlyType.Relative;
			},
			weekDay: {
				get() {
					return this.yearlyWeekDay;
				},
				set(weekDay) {
					this.$emit('update:yearlyWeekDay', weekDay);
				}
			},
			weekDayNum: {
				get() {
					return this.yearlyWeekDayNum;
				},
				set(weekDayNum) {
					this.$emit('update:yearlyWeekDayNum', weekDayNum);
				}
			},
			month: {
				get() {
					return this.yearlyMonth;
				},
				set(yearlyMonth) {
					this.$emit('update:yearlyMonth', yearlyMonth);
				}
			}
		},
		template: `
		<div
			class="tasks-replication-sheet-action-row --selectable"
			@click.self="$emit('update:yearlyType', ReplicationYearlyType.Relative)"
		>
			<UiRadio
				tag="label"
				class="tasks-replication-sheet-action-row__option"
				:modelValue="yearlyType"
				:value="ReplicationYearlyType.Relative"
				inputName="tasks-replication-sheet-yearly-type"
				data-testid="tasks-replication-yearly-relative-radio"
				@update:modelValue="$emit('update:yearlyType', $event)"
			>
				<span class="tasks-field-replication-vh">
					{{ loc('TASKS_V2_REPLICATION_BY_WEEK_DAY_ARIA_LABEL') }}
				</span>
			</UiRadio>
			<SerialNumberSelect
				v-model="weekDayNum"
				:weekDay
				:disabled
				:ariaLabel="loc('TASKS_V2_REPLICATION_WEEK_NUMBER_ARIA')"
				data-testid="tasks-replication-yearly-week-day-number-select"
				style="max-width: 9em"
			/>
			<WeekDaySelect
				v-model="weekDay"
				:disabled
				:ariaLabel="loc('TASKS_V2_REPLICATION_WEEK_DAY_ARIA')"
				data-testid="tasks-replication-yearly-week-day-select"
				style="max-width: 11em"
			/>
			<MonthSelect
				v-model="month"
				:disabled
				:ariaLabel="loc('TASKS_V2_REPLICATION_MONTH_ARIA')"
				data-testid="tasks-replication-yearly-relative-month-select"
				style="max-width: 11em"
			/>
		</div>
	`
	};

	// @vue/component
	const ReplicationSettingsYear = {
		name: 'ReplicationSettingsYear',
		components: {
			ReplicationSettingsYearAbsoluteDate,
			ReplicationSettingsYearRelativeDate
		},
		inject: {
			replicateParams: {}
		},
		emits: ['update'],
		computed: {
			yearlyType: {
				get() {
					return this.replicateParams.yearlyType;
				},
				set(yearlyType) {
					const prevValue = this.yearlyType;
					this.update({
						yearlyType
					});
					if (prevValue !== yearlyType) {
						this.updateByYearlyType(yearlyType);
					}
				}
			},
			yearlyWeekDay: {
				get() {
					return (this.replicateParams.yearlyWeekDay || tasks_v2_const.ReplicationYearlyWeekDayIndex.Monday) - 1;
				},
				set(value) {
					this.update({
						yearlyWeekDay: main_core.Type.isInteger(value) ? value + 1 : value
					});
				}
			}
		},
		methods: {
			update(params) {
				this.$emit('update', params);
			},
			updateByYearlyType(yearlyType) {
				if (yearlyType === tasks_v2_const.ReplicationYearlyType.Absolute) {
					this.update({
						yearlyWeekDay: null,
						yearlyWeekDayNum: null,
						yearlyMonth2: null,
						yearlyDayNum: 1,
						yearlyMonth1: 1
					});
				} else {
					this.update({
						yearlyWeekDay: tasks_v2_const.ReplicationYearlyWeekDayIndex.Monday,
						yearlyWeekDayNum: tasks_v2_const.ReplicationWeekDayNum.First,
						yearlyMonth2: 1,
						yearlyDayNum: null,
						yearlyMonth1: null
					});
				}
			}
		},
		template: `
		<div
			class="tasks-field-replication-sheet__stack"
			role="radiogroup"
			:aria-label="loc('TASKS_V2_REPLICATION_YEARLY_RADIOGROUP_ARIA_LABEL')"
		>
			<ReplicationSettingsYearAbsoluteDate
				v-model:yearlyType="yearlyType"
				:yearlyDayNumber="replicateParams.yearlyDayNum || 1"
				:yearlyMonth="replicateParams.yearlyMonth1 || 1"
				@update:yearlyDayNumber="update({ yearlyDayNum: $event })"
				@update:yearlyMonth="update({ yearlyMonth1: $event })"
			/>
			<ReplicationSettingsYearRelativeDate
				v-model:yearlyType="yearlyType"
				v-model:yearlyWeekDay="yearlyWeekDay"
				:yearlyWeekDayNum="replicateParams.yearlyWeekDayNum || 0"
				:yearlyMonth="replicateParams.yearlyMonth2 || 1"
				@update:yearlyWeekDayNum="update({ yearlyWeekDayNum: $event })"
				@update:yearlyMonth="update({ yearlyMonth2: $event })"
			/>
		</div>
	`
	};

	// @vue/component
	const ReplicationSettings = {
		name: 'ReplicationSettings',
		components: {
			TextMd: ui_system_typography_vue.TextMd,
			UiSelect: tasks_v2_component_elements_select.UiSelect,
			ReplicationInterval,
			ReplicationSettingsMonth,
			ReplicationSettingsWeek,
			ReplicationSettingsYear,
			RichLoc: ui_vue3_components_richLoc.RichLoc
		},
		inject: {
			replicateParams: {}
		},
		props: {
			titleBaseKey: {
				type: String,
				default: 'TASKS_V2_REPLICATION_SETTINGS_EVERY'
			}
		},
		emits: ['update'],
		setup() {
			return {
				InputSize: ui_system_input_vue.InputSize
			};
		},
		computed: {
			period: {
				get() {
					return this.replicateParams.period;
				},
				set(period) {
					const prevPeriod = this.replicateParams.period;
					const defaultTabData = this.getDefaultTabData(period);
					this.update({
						period,
						...this.getEmptyPrevTabData(prevPeriod),
						...defaultTabData,
						...(prevPeriod === tasks_v2_const.ReplicationPeriod.Yearly ? {} : this.getIntervalData(period, this.interval, defaultTabData.monthlyType))
					});
				}
			},
			interval: {
				get() {
					switch (this.period) {
						case tasks_v2_const.ReplicationPeriod.Daily:
							return this.replicateParams.everyDay || 1;
						case tasks_v2_const.ReplicationPeriod.Weekly:
							return this.replicateParams.everyWeek || 1;
						case tasks_v2_const.ReplicationPeriod.Monthly:
							return (this.replicateParams.monthlyType === tasks_v2_const.ReplicationMonthlyType.Absolute ? this.replicateParams.monthlyMonthNum1 : this.replicateParams.monthlyMonthNum2) || 1;
						default:
							return 1;
					}
				},
				set(value) {
					switch (this.period) {
						case tasks_v2_const.ReplicationPeriod.Daily:
							this.update({
								everyDay: value
							});
							break;
						case tasks_v2_const.ReplicationPeriod.Weekly:
							this.update({
								everyWeek: value
							});
							break;
						case tasks_v2_const.ReplicationPeriod.Monthly:
							if (this.replicateParams.monthlyType === tasks_v2_const.ReplicationMonthlyType.Absolute) {
								this.update({
									monthlyMonthNum1: value
								});
							} else {
								this.update({
									monthlyMonthNum2: value
								});
							}
							break;
					}
				}
			},
			selectWidth() {
				return 160;
			},
			showInterval() {
				return this.period !== tasks_v2_const.ReplicationPeriod.Yearly;
			},
			title() {
				return this.loc(this.titleMessageKey);
			},
			titleMessageKey() {
				if (this.period === tasks_v2_const.ReplicationPeriod.Yearly) {
					return `${this.titleBaseKey}_YEAR`;
				}
				const pluralForm = main_core.Loc.getPluralForm(this.interval);
				if (pluralForm === 0) {
					const gender = this.period === tasks_v2_const.ReplicationPeriod.Weekly ? 'FEM' : 'MASC';
					return `${this.titleBaseKey}_${gender}_PLURAL_0`;
				}
				return `${this.titleBaseKey}_PLURAL_${pluralForm}`;
			},
			items() {
				return [{
					id: tasks_v2_const.ReplicationPeriod.Daily,
					title: this.unitTitle(tasks_v2_const.ReplicationPeriod.Daily),
					component: null
				}, {
					id: tasks_v2_const.ReplicationPeriod.Weekly,
					title: this.unitTitle(tasks_v2_const.ReplicationPeriod.Weekly),
					component: ReplicationSettingsWeek
				}, {
					id: tasks_v2_const.ReplicationPeriod.Monthly,
					title: this.unitTitle(tasks_v2_const.ReplicationPeriod.Monthly),
					component: ReplicationSettingsMonth
				}, {
					id: tasks_v2_const.ReplicationPeriod.Yearly,
					title: this.unitTitle(tasks_v2_const.ReplicationPeriod.Yearly),
					component: ReplicationSettingsYear
				}];
			},
			item() {
				return this.items.find(({
					id
				}) => id === this.replicateParams.period) ?? this.items[0];
			},
			menuOptions() {
				return {
					width: this.selectWidth
				};
			}
		},
		methods: {
			update(params) {
				this.$emit('update', params);
			},
			unitTitle(period) {
				const unit = {
					[tasks_v2_const.ReplicationPeriod.Daily]: 'DAY',
					[tasks_v2_const.ReplicationPeriod.Weekly]: 'WEEK',
					[tasks_v2_const.ReplicationPeriod.Monthly]: 'MONTH',
					[tasks_v2_const.ReplicationPeriod.Yearly]: 'YEAR'
				}[period];
				return main_core.Loc.getMessagePlural(`TASKS_V2_REPLICATION_SETTINGS_UNIT_${unit}`, this.interval);
			},
			onSelectItem(selectedItem) {
				const prevPeriod = this.replicateParams.period;
				const newPeriod = selectedItem.id;
				if (prevPeriod === newPeriod) {
					return;
				}
				const defaultTabData = this.getDefaultTabData(newPeriod);
				this.update({
					period: newPeriod,
					...this.getEmptyPrevTabData(prevPeriod),
					...defaultTabData,
					...(prevPeriod === tasks_v2_const.ReplicationPeriod.Yearly ? {} : this.getIntervalData(newPeriod, this.interval, defaultTabData.monthlyType))
				});
			},
			getIntervalData(period, interval, monthlyType) {
				switch (period) {
					case tasks_v2_const.ReplicationPeriod.Daily:
						return {
							everyDay: interval
						};
					case tasks_v2_const.ReplicationPeriod.Weekly:
						return {
							everyWeek: interval
						};
					case tasks_v2_const.ReplicationPeriod.Monthly:
						return monthlyType === tasks_v2_const.ReplicationMonthlyType.Relative ? {
							monthlyMonthNum2: interval
						} : {
							monthlyMonthNum1: interval
						};
					default:
						return {};
				}
			},
			getEmptyPrevTabData(prevPeriod) {
				switch (prevPeriod) {
					case tasks_v2_const.ReplicationPeriod.Daily:
						return tasks_v2_provider_service_taskService.ReplicateCreator.createReplicateParamsDaily();
					case tasks_v2_const.ReplicationPeriod.Weekly:
						return tasks_v2_provider_service_taskService.ReplicateCreator.createReplicateParamsWeekly();
					case tasks_v2_const.ReplicationPeriod.Monthly:
						return tasks_v2_provider_service_taskService.ReplicateCreator.createReplicateParamsMonthly();
					case tasks_v2_const.ReplicationPeriod.Yearly:
						return tasks_v2_provider_service_taskService.ReplicateCreator.createReplicateParamsYearly();
					default:
						return {};
				}
			},
			getDefaultTabData(period) {
				switch (period) {
					case tasks_v2_const.ReplicationPeriod.Daily:
						return tasks_v2_provider_service_taskService.ReplicateCreator.createDefaultReplicationParamsDaily();
					case tasks_v2_const.ReplicationPeriod.Weekly:
						return tasks_v2_provider_service_taskService.ReplicateCreator.createDefaultReplicationParamsWeekly();
					case tasks_v2_const.ReplicationPeriod.Monthly:
						return tasks_v2_provider_service_taskService.ReplicateCreator.createDefaultReplicationParamsMonthly();
					case tasks_v2_const.ReplicationPeriod.Yearly:
						return tasks_v2_provider_service_taskService.ReplicateCreator.createDefaultReplicationParamsYearly();
					default:
						return {};
				}
			}
		},
		template: `
		<div class="tasks-field-replication-settings">
			<div class="tasks-field-replication-repeat-select">
				<TextMd tag="div">
					<RichLoc
						class="tasks-field-replication-repeat-phrase"
						:text="title"
						:placeholder="['[interval/]', '[unit/]']"
					>
						<template #interval>
							<ReplicationInterval
								v-if="showInterval"
								v-model:interval="interval"
								:period="period"
							/>
						</template>
						<template #unit>
							<div class="tasks-field-replication-period-select">
								<UiSelect
									:item="item"
									:items="items"
									:ariaLabel="loc('TASKS_V2_REPLICATION_PERIOD_ARIA')"
									:size="InputSize.Md"
									:style="{ width: selectWidth }"
									:menuOptions="menuOptions"
									data-testid="tasks-replication-period-select"
									@update:item="onSelectItem"
								/>
							</div>
						</template>
					</RichLoc>
				</TextMd>
			</div>
			<component
				:is="item.component"
				@update="$emit('update', $event)"
			/>
		</div>
	`
	};

	// @vue/component
	const ReplicationDeadlineType = {
		name: 'ReplicationDeadlineType',
		components: {
			HeadlineXs: ui_system_typography_vue.HeadlineXs,
			TextXs: ui_system_typography_vue.TextXs,
			ReplicationCreateOffset,
			ReplicationSettings
		},
		inject: {
			replicateParams: {}
		},
		props: {
			error: {
				type: String,
				default: ''
			}
		},
		emits: ['update'],
		computed: {
			createOffset() {
				return main_core.Type.isNumber(this.replicateParams.createOffset) ? this.replicateParams.createOffset : 0;
			},
			periodIntervalDays() {
				const params = this.replicateParams;
				switch (params.period) {
					case tasks_v2_const.ReplicationPeriod.Weekly:
						return (params.everyWeek || 1) * 7;
					case tasks_v2_const.ReplicationPeriod.Monthly:
						return (params.monthlyMonthNum1 || params.monthlyMonthNum2 || 1) * 30;
					case tasks_v2_const.ReplicationPeriod.Yearly:
						return 365;
					default:
						return params.everyDay || 1;
				}
			},
			showOverlapWarning() {
				return this.createOffset > 0 && this.createOffset >= this.periodIntervalDays;
			}
		},
		methods: {
			update(params) {
				this.$emit('update', params);
			}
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
	`
	};

	// @vue/component
	const ReplicationAfterCompletion = {
		name: 'ReplicationAfterCompletion',
		components: {
			BInput: ui_system_input_vue.BInput,
			TextMd: ui_system_typography_vue.TextMd,
			TextXs: ui_system_typography_vue.TextXs,
			RichLoc: ui_vue3_components_richLoc.RichLoc
		},
		inject: {
			replicateParams: {}
		},
		emits: ['update'],
		setup() {
			return {
				InputDesign: ui_system_input_vue.InputDesign,
				InputSize: ui_system_input_vue.InputSize
			};
		},
		computed: {
			completionDelay() {
				return main_core.Type.isNumber(this.replicateParams.completionDelay) ? this.replicateParams.completionDelay : 0;
			},
			delayLabel() {
				return main_core.Loc.getMessagePlural('TASKS_V2_REPLICATION_COMPLETION_DELAY', this.completionDelay);
			},
			// zero is the default, so the field shows it as a placeholder instead of a typed value
			delayValue() {
				return this.isImmediately ? '' : String(this.completionDelay);
			},
			isImmediately() {
				return this.completionDelay === 0;
			}
		},
		methods: {
			update(params) {
				this.$emit('update', params);
			},
			updateDelay(value) {
				const digits = String(value).replaceAll(/\D/g, '');
				let delay = parseInt(digits, 10);
				if (!main_core.Type.isInteger(delay) || delay < 0) {
					delay = 0;
				}
				this.update({
					completionDelay: delay
				});
			}
		},
		template: `
		<div class="tasks-field-replication-settings">
			<div class="tasks-field-replication-section">
				<TextMd tag="div" className="tasks-field-replication-row tasks-field-replication-secondary">
					<RichLoc
						class="tasks-field-replication-row"
						:text="delayLabel"
						:placeholder="['[count/]']"
					>
						<template #count>
							<BInput
								:modelValue="delayValue"
								placeholder="0"
								:ariaLabel="loc('TASKS_V2_REPLICATION_COMPLETION_DELAY_ARIA')"
								:size="InputSize.Md"
								:design="InputDesign.Grey"
								style="max-width: 4em; padding-bottom: 0;"
								@blur="updateDelay($event.target.value)"
							/>
						</template>
					</RichLoc>
				</TextMd>
				<TextXs v-if="isImmediately" tag="div" className="tasks-field-replication-secondary">
					{{ loc('TASKS_V2_REPLICATION_COMPLETION_DELAY_IMMEDIATELY') }}
				</TextXs>
			</div>
		</div>
	`
	};

	// @vue/component
	const ReplicationDatepicker = {
		name: 'ReplicationDatepicker',
		components: {
			Popup: ui_vue3_components_popup.Popup
		},
		inject: {
			/** @type{number|string} */
			taskId: {}
		},
		props: {
			dateTs: {
				type: Number,
				required: true
			},
			bindElement: {
				type: HTMLElement,
				required: true
			}
		},
		emits: ['update:dateTs', 'close'],
		data() {
			return {
				dateTsModel: null
			};
		},
		created() {
			this.datePicker = this.createDatePicker();
			const date = new Date(this.dateTs + tasks_v2_lib_timezone.timezone.getOffset(this.dateTs));
			this.dateTsModel = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
		},
		mounted() {
			this.datePicker.show();
		},
		unmounted() {
			this.datePicker?.destroy();
		},
		methods: {
			createDatePicker() {
				const offset = tasks_v2_lib_timezone.timezone.getOffset(this.dateTs);
				const picker = new ui_datePicker.DatePicker({
					popupOptions: {
						id: `tasks-replication-date-picker-${this.taskId}-${main_core.Text.getRandom()}`,
						bindElement: this.bindElement,
						offsetTop: 5,
						offsetLeft: -40,
						targetContainer: document.body,
						events: {
							onClose: () => this.$emit('close')
						}
					},
					selectedDates: [this.dateTs + offset],
					events: {
						[ui_datePicker.DatePickerEvent.SELECT]: event => {
							const {
								date
							} = event.getData();
							const dateTsModel = tasks_v2_lib_calendar.calendar.createDateFromUtc(date).getTime();
							this.$emit('update:dateTs', dateTsModel - tasks_v2_lib_timezone.timezone.getOffset(dateTsModel));
						}
					}
				});
				picker.getPicker('day').subscribe('onSelect', event => {
					const {
						year,
						month,
						day
					} = event.getData();
					const dateTsModel = new Date(year, month, day).getTime();
					this.$emit('close');
					this.dateTsModel = dateTsModel;
				});
				return picker;
			}
		},
		template: '<div ref="picker"/>'
	};

	// @vue/component
	const ReplicationStart = {
		name: 'ReplicationStart',
		components: {
			TextMd: ui_system_typography_vue.TextMd,
			BIcon: ui_iconSet_api_vue.BIcon,
			BInput: ui_system_input_vue.BInput,
			ReplicationDatepicker
		},
		inject: {
			replicateParams: {}
		},
		emits: ['update'],
		setup() {
			return {
				Outline: ui_iconSet_api_vue.Outline,
				InputDesign: ui_system_input_vue.InputDesign,
				InputSize: ui_system_input_vue.InputSize
			};
		},
		data() {
			return {
				isDatepickerOpened: false
			};
		},
		computed: {
			startTs: {
				get() {
					return this.replicateParams.startTs;
				},
				set(startTs) {
					this.$emit('update', {
						startTs
					});
				}
			},
			startLabel() {
				return tasks_v2_lib_calendar.DateStringConverter.format(this.startTs);
			}
		},
		watch: {
			isDatepickerOpened() {
				void this.$nextTick(this.syncAria);
			}
		},
		beforeMount() {
			if (!this.replicateParams.startTs) {
				const workdayStart = tasks_v2_lib_calendar.calendar.workdayStart;
				const serverTs = new Date().setHours(workdayStart.H, workdayStart.M, 0, 0);
				this.startTs = serverTs - tasks_v2_lib_timezone.timezone.getOffset(serverTs);
			}
		},
		mounted() {
			this.syncAria();
		},
		methods: {
			syncAria() {
				const trigger = this.$refs.startOpener?.$el;
				const input = trigger?.querySelector('input');
				if (!trigger || !input) {
					return;
				}
				main_core.Dom.attr(trigger, 'role', 'button');
				main_core.Dom.attr(trigger, 'aria-label', this.loc('TASKS_V2_REPLICATION_ROW_START'));
				main_core.Dom.attr(trigger, 'aria-haspopup', 'dialog');
				main_core.Dom.attr(trigger, 'aria-expanded', String(this.isDatepickerOpened));
				main_core.Dom.attr(trigger, 'tabindex', '0');
				main_core.Dom.attr(input, 'tabindex', '-1');
			},
			handleKeydown(event) {
				if (!['Enter', ' '].includes(event.key)) {
					return;
				}
				event.preventDefault();
				this.isDatepickerOpened = true;
			}
		},
		template: `
		<div class="tasks-field-replication-setting-row">
			<div class="tasks-field-replication-setting-row-label">
				<BIcon
					class="tasks-field-replication-setting-row-icon"
					:name="Outline.CALENDAR"
					:size="20"
					aria-hidden="true"
				/>
				<TextMd tag="span" className="tasks-field-replication-setting-row-label-text">
					{{ loc('TASKS_V2_REPLICATION_ROW_START') }}
				</TextMd>
			</div>
			<div class="tasks-field-replication-setting-row-value">
				<BInput
					ref="startOpener"
					class="tasks-field-replication-value-select"
					:modelValue="startLabel"
					:design="InputDesign.Naked"
					:size="InputSize.Md"
					readonly
					clickable
					dropdown
					:active="isDatepickerOpened"
					:ariaLabel="loc('TASKS_V2_REPLICATION_ROW_START')"
					data-testid="tasks-replication-start-date-btn"
					@click="isDatepickerOpened = true"
					@keydown="handleKeydown"
				/>
				<ReplicationDatepicker
					v-if="isDatepickerOpened"
					class="tasks-field-replication-value-picker"
					v-model:dateTs="startTs"
					:bindElement="$refs.startOpener.$el"
					@close="isDatepickerOpened = false"
				/>
			</div>
		</div>
	`
	};

	// @vue/component
	const ReplicationFinish = {
		name: 'ReplicationFinish',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			BInput: ui_system_input_vue.BInput,
			BMenu: ui_system_menu_vue.BMenu,
			ReplicationDatepicker,
			RichLoc: ui_vue3_components_richLoc.RichLoc,
			TextMd: ui_system_typography_vue.TextMd
		},
		inject: {
			replicateParams: {}
		},
		emits: ['update'],
		setup() {
			return {
				Outline: ui_iconSet_api_vue.Outline,
				InputDesign: ui_system_input_vue.InputDesign,
				InputSize: ui_system_input_vue.InputSize,
				ReplicationRepeatTill: tasks_v2_const.ReplicationRepeatTill
			};
		},
		data() {
			return {
				isDatepickerOpened: false,
				isMenuShown: false,
				prevTimes: this.replicateParams.times || 1
			};
		},
		computed: {
			repeatTill: {
				get() {
					return this.replicateParams.repeatTill;
				},
				set(value) {
					const prevValue = this.repeatTill;
					this.update({
						repeatTill: value
					});
					if (prevValue !== value) {
						this.updateFieldsByRepeatTill(value);
					}
				}
			},
			finishItems() {
				const items = [{
					id: tasks_v2_const.ReplicationRepeatTill.Endless,
					value: this.loc('TASKS_V2_REPLICATION_FINISH_HAND')
				}, {
					id: tasks_v2_const.ReplicationRepeatTill.Times,
					value: this.loc('TASKS_V2_REPLICATION_FINISH_TIMES')
				}, {
					id: tasks_v2_const.ReplicationRepeatTill.Date,
					value: this.loc('TASKS_V2_REPLICATION_FINISH_DATE')
				}];
				return items.map(option => ({
					id: option.id,
					title: option.value,
					isSelected: option.id === this.repeatTill,
					onClick: () => {
						this.repeatTill = option.id;
						this.isMenuShown = false;
					}
				}));
			},
			currentFinishItem() {
				return this.finishItems.find(item => item.id === this.repeatTill);
			},
			options() {
				return {
					id: 'replication-finish-type-popup',
					bindElement: this.$refs.finishType.$el,
					items: this.finishItems,
					offsetTop: 5,
					targetContainer: document.body
				};
			},
			endDateTs() {
				return main_core.Type.isNil(this.replicateParams.endTs) ? Date.now() + 5 * 24 * 60 * 60 * 1000 : this.replicateParams.endTs;
			},
			endDateLabel() {
				return this.endDateTs ? tasks_v2_lib_calendar.calendar.formatDate(this.endDateTs) : this.loc('TASKS_V2_REPLICATION_FINISH_DATE_UNSET');
			}
		},
		watch: {
			isMenuShown() {
				void this.$nextTick(this.syncFinishTypeAria);
			},
			isDatepickerOpened() {
				void this.$nextTick(this.syncEndDateAria);
			}
		},
		mounted() {
			this.syncFinishTypeAria();
			this.syncEndDateAria();
		},
		methods: {
			syncTriggerAria(refName, role, hasPopup, expanded) {
				const trigger = this.$refs[refName]?.$el;
				const input = trigger?.querySelector('input');
				if (!trigger || !input) {
					return;
				}
				main_core.Dom.attr(trigger, 'role', role);
				main_core.Dom.attr(trigger, 'aria-label', this.loc('TASKS_V2_REPLICATION_ROW_FINISH'));
				main_core.Dom.attr(trigger, 'aria-haspopup', hasPopup);
				main_core.Dom.attr(trigger, 'aria-expanded', String(expanded));
				main_core.Dom.attr(trigger, 'tabindex', '0');
				main_core.Dom.attr(input, 'tabindex', '-1');
			},
			syncFinishTypeAria() {
				this.syncTriggerAria('finishType', 'combobox', 'menu', this.isMenuShown);
			},
			syncEndDateAria() {
				this.syncTriggerAria('datepickerFinishOpener', 'button', 'dialog', this.isDatepickerOpened);
			},
			handleFinishTypeKeydown(event) {
				if (!['Enter', ' ', 'ArrowDown'].includes(event.key)) {
					return;
				}
				event.preventDefault();
				this.isMenuShown = !this.isMenuShown;
			},
			handleEndDateKeydown(event) {
				if (!['Enter', ' '].includes(event.key)) {
					return;
				}
				event.preventDefault();
				this.togglePopup();
			},
			update(params) {
				this.$emit('update', params);
			},
			updateTimes(value) {
				let times = parseInt(value.replaceAll(/\D/g, ''), 10) ?? 0;
				if (!main_core.Type.isInteger(times) || times < 1) {
					times = this.prevTimes;
				}
				this.prevTimes = times;
				this.update({
					times
				});
			},
			updateEndDate(endTs) {
				this.update({
					endTs
				});
			},
			updateFieldsByRepeatTill(repeatTill) {
				if (repeatTill === tasks_v2_const.ReplicationRepeatTill.Endless) {
					this.update({
						times: null,
						endless: null
					});
				}
				if (repeatTill === tasks_v2_const.ReplicationRepeatTill.Times) {
					this.prevTimes = 1;
					this.update({
						times: 1,
						endDate: null
					});
				}
				if (repeatTill === tasks_v2_const.ReplicationRepeatTill.Date) {
					this.update({
						times: null,
						endDate: main_date.DateTimeFormat.format('m-d-Y', (Date.now() + 5 * 24 * 60 * 60 * 1000) / 1000)
					});
				}
			},
			togglePopup() {
				this.isDatepickerOpened = !this.isDatepickerOpened;
			},
			isRowActive(repeatTill) {
				return repeatTill === this.repeatTill;
			}
		},
		template: `
		<div class="tasks-field-replication-setting-row">
			<div class="tasks-field-replication-setting-row-label">
				<BIcon
					class="tasks-field-replication-setting-row-icon"
					:name="Outline.HOURGLASS"
					:size="20"
					aria-hidden="true"
				/>
				<TextMd tag="span" className="tasks-field-replication-setting-row-label-text">
					{{ loc('TASKS_V2_REPLICATION_ROW_FINISH') }}
				</TextMd>
			</div>
			<div class="tasks-field-replication-setting-row-value">
				<BInput
					ref="finishType"
					class="tasks-field-replication-value-select"
					:modelValue="currentFinishItem?.title || ''"
					:design="InputDesign.Naked"
					:size="InputSize.Md"
					readonly
					clickable
					dropdown
					:active="isMenuShown"
					:ariaLabel="loc('TASKS_V2_REPLICATION_ROW_FINISH')"
					data-testid="tasks-replication-finish-type-select"
					@click="isMenuShown = true"
					@keydown="handleFinishTypeKeydown"
				/>
				<BMenu v-if="isMenuShown" :options @vue:mounted="syncFinishTypeAria" @close="isMenuShown = false"/>
				<RichLoc
					v-if="isRowActive(ReplicationRepeatTill.Times)"
					class="tasks-field-replication-rich-value"
					:text="loc('TASKS_V2_REPLICATION_FINISH_TIMES_UNIT')"
					placeholder="[count/]"
				>
					<template #count>
						<BInput
							:modelValue="String(replicateParams.times ?? '')"
							:ariaLabel="loc('TASKS_V2_REPLICATION_FINISH_TIMES_ARIA')"
							:size="InputSize.Md"
							:design="InputDesign.Grey"
							data-testid="tasks-replication-times-input"
							style="max-width: 4em; padding-bottom: 0;"
							@blur="updateTimes($event.target.value)"
						/>
					</template>
				</RichLoc>
				<template v-if="isRowActive(ReplicationRepeatTill.Date)">
					<BInput
						ref="datepickerFinishOpener"
						class="tasks-field-replication-value-select"
						:modelValue="endDateLabel"
						:design="InputDesign.Naked"
						:size="InputSize.Md"
						readonly
						clickable
						dropdown
						:active="isDatepickerOpened"
						:ariaLabel="loc('TASKS_V2_REPLICATION_ROW_FINISH')"
						data-testid="tasks-replication-finish-date-btn"
						@click="togglePopup"
						@keydown="handleEndDateKeydown"
					/>
					<ReplicationDatepicker
						v-if="isDatepickerOpened"
						class="tasks-field-replication-value-picker"
						:dateTs="endDateTs"
						:bindElement="$refs.datepickerFinishOpener.$el"
						@update:dateTs="updateEndDate"
						@close="isDatepickerOpened = false"
					/>
				</template>
			</div>
		</div>
	`
	};

	// @vue/component
	const ReplicationStartTime = {
		name: 'ReplicationStartTime',
		components: {
			TextMd: ui_system_typography_vue.TextMd,
			BIcon: ui_iconSet_api_vue.BIcon,
			BInput: ui_system_input_vue.BInput,
			RichLoc: ui_vue3_components_richLoc.RichLoc
		},
		inject: {
			replicateParams: {}
		},
		emits: ['update'],
		setup() {
			return {
				Outline: ui_iconSet_api_vue.Outline,
				InputDesign: ui_system_input_vue.InputDesign,
				InputSize: ui_system_input_vue.InputSize
			};
		},
		data() {
			return {
				isPickerShown: false
			};
		},
		computed: {
			startTs: {
				get() {
					return this.replicateParams.startTs;
				},
				set(startTs) {
					this.$emit('update', {
						startTs
					});
				}
			},
			startTimeFormatted() {
				return tasks_v2_lib_calendar.TimeStringConverter.format(this.startTs);
			}
		},
		watch: {
			isPickerShown() {
				void this.$nextTick(this.syncAria);
			}
		},
		mounted() {
			this.syncAria();
		},
		methods: {
			syncAria() {
				const trigger = this.$refs.time?.$el;
				const input = trigger?.querySelector('input');
				if (!trigger || !input) {
					return;
				}
				main_core.Dom.attr(trigger, 'role', 'button');
				main_core.Dom.attr(trigger, 'aria-label', this.loc('TASKS_V2_REPLICATION_ROW_CREATE_TIME'));
				main_core.Dom.attr(trigger, 'aria-haspopup', 'dialog');
				main_core.Dom.attr(trigger, 'aria-expanded', String(this.isPickerShown));
				main_core.Dom.attr(trigger, 'tabindex', '0');
				main_core.Dom.attr(input, 'tabindex', '-1');
			},
			handleKeydown(event) {
				if (!['Enter', ' '].includes(event.key)) {
					return;
				}
				event.preventDefault();
				this.showPicker();
			},
			showPicker() {
				this.datePicker ??= new ui_datePicker.DatePicker({
					selectedDates: [this.startTs + tasks_v2_lib_timezone.timezone.getOffset(this.startTs)],
					type: 'time',
					events: {
						[ui_datePicker.DatePickerEvent.SELECT]: event => {
							const {
								date
							} = event.getData();
							const dateTs = tasks_v2_lib_calendar.calendar.createDateFromUtc(date).getTime();
							this.startTs = dateTs - tasks_v2_lib_timezone.timezone.getOffset(dateTs);
						}
					},
					popupOptions: {
						targetContainer: document.body,
						events: {
							onClose: () => {
								this.isPickerShown = false;
							}
						}
					}
				});
				this.datePicker.setTargetNode(this.$refs.time.$el);
				this.datePicker.show();
				this.isPickerShown = true;
			}
		},
		template: `
		<div class="tasks-field-replication-setting-row">
			<div class="tasks-field-replication-setting-row-label">
				<BIcon
					class="tasks-field-replication-setting-row-icon"
					:name="Outline.CLOCK"
					:size="20"
					aria-hidden="true"
				/>
				<TextMd tag="span" className="tasks-field-replication-setting-row-label-text">
					{{ loc('TASKS_V2_REPLICATION_ROW_CREATE_TIME') }}
				</TextMd>
			</div>
			<div class="tasks-field-replication-setting-row-value">
				<RichLoc
					class="tasks-field-replication-rich-value"
					:text="loc('TASKS_V2_REPLICATION_TIME_AT')"
					placeholder="[time/]"
				>
					<template #time>
						<BInput
							ref="time"
							class="tasks-field-replication-value-select"
							:modelValue="startTimeFormatted"
							:design="InputDesign.Naked"
							:size="InputSize.Md"
							readonly
							clickable
							dropdown
							:active="isPickerShown"
							:ariaLabel="loc('TASKS_V2_REPLICATION_ROW_CREATE_TIME')"
							data-testid="tasks-replication-start-time-btn"
							@click="showPicker"
							@keydown="handleKeydown"
						/>
					</template>
				</RichLoc>
			</div>
		</div>
	`
	};

	// @vue/component
	const ReplicationDeadline = {
		name: 'ReplicationDeadline',
		components: {
			TextMd: ui_system_typography_vue.TextMd,
			BIcon: ui_iconSet_api_vue.BIcon,
			BInput: ui_system_input_vue.BInput,
			DeadlineAfterPopup: tasks_v2_component_fields_deadline.DeadlineAfterPopup
		},
		inject: {
			replicateParams: {},
			taskId: {},
			task: {}
		},
		emits: ['update'],
		setup() {
			return {
				Outline: ui_iconSet_api_vue.Outline,
				InputDesign: ui_system_input_vue.InputDesign,
				InputSize: ui_system_input_vue.InputSize
			};
		},
		data() {
			return {
				isDeadlinePopupShown: false
			};
		},
		computed: {
			deadlineLabel() {
				return formatDeadlineOffset(tasks_v2_lib_deadlineOffset.getEffectiveDeadlineOffset(this.replicateParams), this.dayDuration);
			},
			// The stored value is deadlineOffset (seconds); the popup works in milliseconds, so seed it from
			// the effective offset to prefill it on reopen (a legacy zero without the type stays null → "no deadline").
			deadlineOffsetMs() {
				const deadlineOffset = tasks_v2_lib_deadlineOffset.getEffectiveDeadlineOffset(this.replicateParams);
				return main_core.Type.isNumber(deadlineOffset) ? deadlineOffset * 1000 : null;
			},
			dayDuration() {
				return this.task?.matchesWorkTime ? tasks_v2_lib_calendar.calendar.workdayDuration : 24 * 60 * 60 * 1000;
			},
			today() {
				const today = new Date();
				return new Date(today.getFullYear(), today.getMonth(), today.getDate());
			}
		},
		watch: {
			isDeadlinePopupShown() {
				void this.$nextTick(this.syncAria);
			}
		},
		mounted() {
			this.syncAria();
		},
		methods: {
			syncAria() {
				const trigger = this.$refs.deadline?.$el;
				const input = trigger?.querySelector('input');
				if (!trigger || !input) {
					return;
				}
				main_core.Dom.attr(trigger, 'role', 'button');
				main_core.Dom.attr(trigger, 'aria-label', this.loc('TASKS_V2_REPLICATION_ROW_TASK_DEADLINE'));
				main_core.Dom.attr(trigger, 'aria-haspopup', 'dialog');
				main_core.Dom.attr(trigger, 'aria-expanded', String(this.isDeadlinePopupShown));
				main_core.Dom.attr(trigger, 'tabindex', '0');
				main_core.Dom.attr(input, 'tabindex', '-1');
			},
			handleKeydown(event) {
				if (!['Enter', ' '].includes(event.key)) {
					return;
				}
				event.preventDefault();
				this.isDeadlinePopupShown = true;
			},
			update(deadlineOffset) {
				this.$emit('update', tasks_v2_lib_deadlineOffset.withDeadlineOffset({}, deadlineOffset));
			},
			updateDeadlineAfter(deadlineTs) {
				this.update(main_core.Type.isNumber(deadlineTs) ? deadlineTs / 1000 : deadlineTs);
			}
		},
		template: `
		<div class="tasks-field-replication-setting-row">
			<div class="tasks-field-replication-setting-row-label">
				<BIcon
					class="tasks-field-replication-setting-row-icon"
					:name="Outline.FLAG"
					:size="20"
					aria-hidden="true"
				/>
				<TextMd tag="span" className="tasks-field-replication-setting-row-label-text">
					{{ loc('TASKS_V2_REPLICATION_ROW_TASK_DEADLINE') }}
				</TextMd>
			</div>
			<div class="tasks-field-replication-setting-row-value">
				<BInput
					ref="deadline"
					class="tasks-field-replication-value-select"
					:modelValue="deadlineLabel"
					:design="InputDesign.Naked"
					:size="InputSize.Md"
					readonly
					clickable
					dropdown
					:active="isDeadlinePopupShown"
					:ariaLabel="loc('TASKS_V2_REPLICATION_ROW_TASK_DEADLINE')"
					data-testid="tasks-replication-deadline-btn"
					@click="isDeadlinePopupShown = true"
					@keydown="handleKeydown"
				/>
				<DeadlineAfterPopup
					v-if="isDeadlinePopupShown"
					:initialDuration="deadlineOffsetMs"
					hasRepeatRule
					:taskId
					:bindElement="$refs.deadline.$el"
					@update:deadlineAfter="updateDeadlineAfter"
					@close="isDeadlinePopupShown = false"
				/>
			</div>
		</div>
	`
	};

	// @vue/component
	const ReplicationWeekend = {
		name: 'ReplicationWeekend',
		components: {
			TextMd: ui_system_typography_vue.TextMd,
			BIcon: ui_iconSet_api_vue.BIcon,
			Switcher: ui_vue3_components_switcher.Switcher,
			QuestionMark: tasks_v2_component_elements_questionMark.QuestionMark
		},
		inject: {
			replicateParams: {}
		},
		emits: ['update'],
		setup() {
			return {
				Outline: ui_iconSet_api_vue.Outline
			};
		},
		computed: {
			isChecked() {
				return this.replicateParams.workdayOnly === 'Y';
			},
			switcherOptions() {
				return {
					size: ui_switcher.SwitcherSize.extraSmall,
					useAirDesign: true
				};
			}
		},
		methods: {
			update(checked) {
				this.$emit('update', {
					workdayOnly: checked ? 'Y' : 'N',
					matchesWorkTime: checked
				});
			},
			handleKeydown(event) {
				if (event.key !== 'Enter' && event.key !== ' ' && event.key !== 'Spacebar') {
					return;
				}
				event.preventDefault();
				this.update(!this.isChecked);
			}
		},
		template: `
		<div class="tasks-field-replication-setting-row">
			<div class="tasks-field-replication-setting-row-label">
				<BIcon
					class="tasks-field-replication-setting-row-icon"
					:name="Outline.CALENDAR"
					:size="20"
					aria-hidden="true"
				/>
				<TextMd tag="span" className="tasks-field-replication-setting-row-label-text">
					{{ loc('TASKS_V2_REPLICATION_ROW_WORK_TIME') }}
				</TextMd>
				<QuestionMark :hintText="loc('TASKS_V2_REPLICATION_ROW_WORK_TIME_HINT')"/>
			</div>
			<div class="tasks-field-replication-setting-row-value">
				<div
					class="tasks-field-replication-work-time-control"
					role="switch"
					tabindex="0"
					:aria-label="loc('TASKS_V2_REPLICATION_ROW_WORK_TIME')"
					:aria-checked="String(isChecked)"
					data-testid="tasks-replication-weekend-btn"
					@click="update(!isChecked)"
					@keydown="handleKeydown"
				>
					<Switcher
						:isChecked="isChecked"
						:options="switcherOptions"
						aria-hidden="true"
					/>
				</div>
			</div>
		</div>
	`
	};

	// @vue/component
	const ReplicationSheetFooter = {
		name: 'ReplicationSheetFooter',
		components: {
			UiButton: ui_vue3_components_button.Button
		},
		inject: {
			task: {},
			taskId: {},
			isTemplate: {}
		},
		props: {
			replicateParams: {
				type: Object,
				required: true
			},
			isSaving: {
				type: Boolean,
				default: false
			}
		},
		emits: ['close', 'save'],
		setup() {
			return {
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonColor: ui_vue3_components_button.ButtonColor,
				ButtonSize: ui_vue3_components_button.ButtonSize
			};
		},
		computed: {
			wasFilled() {
				return this.task.filledFields[replicationMeta.id];
			}
		},
		created() {
			this.wasEmpty = !this.wasFilled || !this.task.replicateParams;
		},
		methods: {
			async save() {
				if (this.isSaving) {
					return;
				}
				if (this.wasEmpty) {
					void tasks_v2_lib_fieldHighlighter.fieldHighlighter.setContainer(this.$root.$el).highlight(replicationMeta.id);
				}
				this.$emit('save');
			}
		},
		template: `
		<div class="tasks-field-replication-sheet-footer" data-testid="tasks-replication-sheet-footer">
			<UiButton
				:text="loc('TASKS_V2_REPLICATION_SAVE')"
				:dataset="{ testid: 'tasks-replication-save-btn' }"
				:size="ButtonSize.MEDIUM"
				:color="ButtonColor.PRIMARY"
				:loading="isSaving"
				:disabled="isSaving"
				@click="save"
			/>
			<UiButton
				:text="loc('TASKS_V2_REPLICATION_CANCEL')"
				:dataset="{ testid: 'tasks-replication-cancel-btn' }"
				:size="ButtonSize.MEDIUM"
				:color="ButtonColor.LIGHT"
				:style="AirButtonStyle.PLAIN"
				:disabled="isSaving"
				@click="$emit('close')"
			/>
		</div>
	`
	};

	// @vue/component
	const ReplicationSheetContent = {
		name: 'ReplicationSheetContent',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			HeadlineMd: ui_system_typography_vue.HeadlineMd,
			HeadlineXs: ui_system_typography_vue.HeadlineXs,
			TextSm: ui_system_typography_vue.TextSm,
			HoverPill: tasks_v2_component_elements_hoverPill.HoverPill,
			ReplicationType,
			ReplicationDeadlineType,
			ReplicationAfterCompletion,
			ReplicationSettings,
			ReplicationStart,
			ReplicationStartTime,
			ReplicationDatepicker,
			ReplicationFinish,
			ReplicationDeadline,
			ReplicationWeekend,
			ReplicationSheetFooter
		},
		inject: {
			analytics: {},
			cardType: {},
			embedded: {
				default: false
			},
			task: {},
			taskId: {},
			isTemplate: {},
			isEdit: {}
		},
		props: {
			// ReplicationSheetSection.* the opener pointed at; empty means "no particular section"
			highlightSection: {
				type: String,
				default: ''
			}
		},
		provide() {
			return {
				replicateParams: ui_vue3.computed(() => this.replicateParams)
			};
		},
		emits: ['close'],
		setup() {
			return {
				Outline: ui_iconSet_api_vue.Outline
			};
		},
		data() {
			return {
				replicateParams: tasks_v2_provider_service_taskService.ReplicateCreator.createEmptyReplicateParams(),
				initialReplicateParams: {},
				regularityType: this.task?.regularityType ?? tasks_v2_provider_service_taskService.ReplicateCreator.createDefaultRegularityType(),
				initialRegularityType: tasks_v2_provider_service_taskService.ReplicateCreator.createDefaultRegularityType(),
				matchesWorkTime: Boolean(this.task?.matchesWorkTime),
				initialMatchesWorkTime: Boolean(this.task?.matchesWorkTime),
				sessionParamsByType: {},
				deadlineError: '',
				isDeadlineTouched: false,
				isSaving: false
			};
		},
		computed: {
			isTypeSelectorEnabled() {
				return Boolean(tasks_v2_core.Core.getParams().features?.isRegularTaskTypesEnabled);
			},
			linkedTemplate() {
				return this.task?.forkedByTemplate ?? this.task?.replicateTemplate;
			},
			canEditType() {
				if (!this.isEdit) {
					return true;
				}
				if (this.isTemplate) {
					return true;
				}

				// Adding regularity to a task with no linked template yet means defining a brand-new
				// rule (save() -> replicationService.add), so the type is free to choose — consistent
				// with the rest of the sheet, whose fields are editable in this state. Once a linked
				// template exists, editability follows the template rights (AC-T-00D); the server
				// enforces Task.Replication.add access either way.
				if (!this.linkedTemplate) {
					return true;
				}
				return Boolean(this.linkedTemplate?.rights?.edit);
			},
			type: {
				get() {
					return this.isTypeSelectorEnabled ? this.regularityType : tasks_v2_const.RegularityType.Schedule;
				},
				set(type) {
					this.changeRegularityType(type);
				}
			},
			isSchedule() {
				return this.type === tasks_v2_const.RegularityType.Schedule;
			},
			isDeadline() {
				return this.type === tasks_v2_const.RegularityType.Deadline;
			},
			isAfterCompletion() {
				return this.type === tasks_v2_const.RegularityType.AfterCompletion;
			},
			// ERR-T-001 (AC-T-004): a deadline rhythm must be configured; the only
			// reachable "unset" state is a weekly rhythm with no weekdays selected.
			isDeadlineRitmValid() {
				if (this.replicateParams.period === tasks_v2_const.ReplicationPeriod.Weekly) {
					const weekDays = this.replicateParams.weekDays;
					return Array.isArray(weekDays) && weekDays.length > 0;
				}
				return true;
			},
			hasChanges() {
				return JSON.stringify(this.replicateParams) !== JSON.stringify(this.initialReplicateParams) || this.regularityType !== this.initialRegularityType || this.matchesWorkTime !== this.initialMatchesWorkTime;
			}
		},
		created() {
			this.initReplicateParams();

			// The single "working days" toggle reads its state from workdayOnly, so seed it
			// from the task's initial matchesWorkTime — otherwise unchecking wouldn't stick for
			// tasks/templates that already had matchesWorkTime on. mounted() captures the initial
			// snapshot after this, so the normalization doesn't create a false dirty state.
			const workdayOnly = this.matchesWorkTime || this.replicateParams.workdayOnly === 'Y' ? 'Y' : 'N';
			this.replicateParams = {
				...this.replicateParams,
				workdayOnly
			};
		},
		mounted() {
			this.initialReplicateParams = tasks_v2_lib_reactiveUtils.deepToRaw(this.replicateParams);
			this.initialRegularityType = this.regularityType;
			this.initialMatchesWorkTime = this.matchesWorkTime;
			void this.$nextTick(() => this.highlightRequestedSection());
		},
		methods: {
			// The opener (a grid column, a row action) names the setting it is about: bring that card
			// into view and highlight it, so the sheet does not drop the user at its top every time.
			highlightRequestedSection() {
				if (!this.highlightSection) {
					return;
				}
				const section = this.$el?.querySelector?.(`[data-replication-section="${CSS.escape(this.highlightSection)}"]`);
				if (!section) {
					return;
				}
				this.scrollSectionToTop(section);
				void tasks_v2_lib_highlighter.highlighter.highlight(section);
			},
			/**
			 * Brings the card to the top of the sheet's own scroll area.
			 *
			 * Not `scrollIntoView()`: it walks every scrollable ancestor, and the sheet is rendered
			 * inside the card's scroll container ({@see createSheetBindProps}) - so it scrolled the card
			 * under the sheet too, which reads as the whole card jumping. Offsetting the body's own
			 * `scrollTop` keeps the movement inside the sheet.
			 */
			scrollSectionToTop(section) {
				const body = this.$el?.querySelector?.('.tasks-field-replication-sheet-body');
				if (!body) {
					return;
				}
				body.scrollTo({
					top: body.scrollTop + section.getBoundingClientRect().top - body.getBoundingClientRect().top,
					behavior: 'smooth'
				});
			},
			initReplicateParams() {
				this.isDeadlineTouched = false;
				if (main_core.Type.isObject(this.task?.replicateParams || null)) {
					this.replicateParams = {
						...this.replicateParams,
						...this.task.replicateParams,
						weekDays: [...(this.task.replicateParams.weekDays || [])]
					};
				}
				this.seedTemplateDeadlineOffset();
			},
			// For a template the sheet's per-task deadline offset (seconds) and the template's
			// own deadlineAfter (ms) are the same value — the backend keeps DEADLINE_OFFSET and
			// DEADLINE_AFTER in sync. Seed the offset from the freshest deadlineAfter so the sheet
			// never shows a stale value and never overwrites the field on save. The deadline rhythm
			// type keeps its own null offset (the deadline comes from the schedule).
			//
			// Only a positive deadlineAfter is worth seeding: an empty DEADLINE_AFTER column reads
			// back as zero, so seeding it would turn "no deadline" into "on the creation day". The
			// repeat rule keeps those two apart, and the deadline field writes both values at once,
			// so its own offset is already the freshest value in that case.
			seedTemplateDeadlineOffset() {
				if (!this.isTemplate || this.isDeadline) {
					return;
				}
				const deadlineAfter = this.task?.deadlineAfter;
				if (!main_core.Type.isNumber(deadlineAfter) || deadlineAfter <= 0) {
					return;
				}
				this.replicateParams = {
					...this.replicateParams,
					deadlineOffset: deadlineAfter / 1000
				};
			},
			updateReplicateParams(params = {}) {
				this.deadlineError = '';
				this.replicateParams = {
					...this.replicateParams,
					...params
				};
			},
			// Only an explicit choice in the deadline control may clear the linked template's deadline:
			// the task loads the rule params alone, so a legacy template keeps its deadline in
			// DEADLINE_AFTER only, and the sheet cannot tell that state from "no deadline".
			updateDeadline(params = {}) {
				this.isDeadlineTouched = true;
				this.updateReplicateParams(params);
			},
			// The single "working days" toggle keeps the replication workdayOnly and the
			// template-wide matchesWorkTime in sync — both are persisted on save.
			updateWorkTime({
				workdayOnly,
				matchesWorkTime
			}) {
				this.matchesWorkTime = matchesWorkTime;
				this.updateReplicateParams({
					workdayOnly
				});
			},
			typeSpecificKeys(type) {
				switch (type) {
					case tasks_v2_const.RegularityType.Deadline:
						return ['createOffset'];
					case tasks_v2_const.RegularityType.AfterCompletion:
						return ['completionDelay'];
					default:
						return [];
				}
			},
			pickTypeParams(type) {
				const params = {};
				this.typeSpecificKeys(type).forEach(key => {
					params[key] = this.replicateParams[key];
				});
				return params;
			},
			clearTypeParams(type) {
				const params = {};
				this.typeSpecificKeys(type).forEach(key => {
					params[key] = null;
				});
				return params;
			},
			getDefaultTypeParams(type) {
				switch (type) {
					case tasks_v2_const.RegularityType.Deadline:
						return tasks_v2_provider_service_taskService.ReplicateCreator.createDefaultReplicationParamsDeadline();
					case tasks_v2_const.RegularityType.AfterCompletion:
						return tasks_v2_provider_service_taskService.ReplicateCreator.createDefaultReplicationParamsAfterCompletion();
					default:
						return {};
				}
			},
			changeRegularityType(type) {
				const prevType = this.regularityType;
				if (prevType === type) {
					return;
				}

				// keep this session's edits for the type we are leaving (AC-T-00B)
				this.sessionParamsByType[prevType] = this.pickTypeParams(prevType);

				// common params (start date, finish condition, creation time, weekends)
				// are intentionally preserved across type switches (AC-T-015)
				const restored = this.sessionParamsByType[type];
				this.regularityType = type;
				this.deadlineError = '';
				this.updateReplicateParams({
					...this.clearTypeParams(prevType),
					...(restored ?? this.getDefaultTypeParams(type))
				});
			},
			getSaveState() {
				return {
					replicateParams: tasks_v2_lib_reactiveUtils.deepToRaw(this.replicateParams),
					regularityType: this.regularityType,
					type: this.type,
					matchesWorkTime: this.matchesWorkTime
				};
			},
			getSaveStateSignature(state) {
				return JSON.stringify(state);
			},
			applySavedState(state) {
				this.initialReplicateParams = tasks_v2_lib_reactiveUtils.deepToRaw(state.replicateParams);
				this.initialRegularityType = state.regularityType;
				this.initialMatchesWorkTime = state.matchesWorkTime;
			},
			async updateReplication(state = this.getSaveState()) {
				const payload = {
					replicate: true,
					replicateParams: state.replicateParams,
					regularityType: state.type,
					matchesWorkTime: state.matchesWorkTime
				};
				if ((this.isTemplate || this.isEdit && this.linkedTemplate && this.isDeadlineTouched) && state.type !== tasks_v2_const.RegularityType.Deadline) {
					const deadlineOffset = tasks_v2_lib_deadlineOffset.getEffectiveDeadlineOffset(state.replicateParams);
					payload.deadlineAfter = main_core.Type.isNumber(deadlineOffset) ? deadlineOffset * 1000 : null;
				}
				if (!this.isEdit) {
					const deadlineOffset = state.replicateParams.deadlineOffset;
					if (deadlineOffset) {
						const deadlineOffsetTs = deadlineOffset * 1000;
						const now = Date.now();
						payload.deadlineTs = state.matchesWorkTime ? tasks_v2_lib_calendar.calendar.calculateEndTs(now, now, deadlineOffsetTs) : now + deadlineOffsetTs;
					}
					tasks_v2_provider_service_taskService.taskService.updateStoreTask(this.taskId, payload);
					return true;
				}
				return tasks_v2_provider_service_replicationService.replicationService.update(this.task, payload);
			},
			// The dialog is shown only when leaving via the close icon, so its Cancel closes the sheet:
			// the user is leaving anyway, the changes are simply dropped.
			showConfirmDialog(message, onConfirm) {
				ui_dialogs_messagebox.MessageBox.show({
					title: this.loc('TASKS_V2_REPLICATION_SAVE_CHANGES_TITLE'),
					message,
					useAirDesign: true,
					popupOptions: {
						closeByEsc: true
					},
					buttons: ui_dialogs_messagebox.MessageBoxButtons.YES_NO,
					yesCaption: this.loc('TASKS_V2_REPLICATION_SAVE_CHANGES_SAVE'),
					noCaption: this.loc('TASKS_V2_REPLICATION_SAVE_CHANGES_CANCEL'),
					onYes: box => {
						box.close();
						onConfirm();
					},
					onNo: box => {
						box.close();
						this.$emit('close');
					}
				});
			},
			async addReplication(state = this.getSaveState()) {
				if (!this.isEdit || this.isTemplate) {
					return this.updateReplication(state);
				}
				return tasks_v2_provider_service_replicationService.replicationService.add(this.taskId, {
					...this.task,
					replicate: true,
					replicateParams: state.replicateParams,
					regularityType: state.type,
					matchesWorkTime: state.matchesWorkTime
				});
			},
			validateBeforeSave() {
				if (this.isDeadline && !this.isDeadlineRitmValid) {
					this.deadlineError = this.loc('TASKS_V2_REPLICATION_ERROR_SCHEDULE_REQUIRED');
					return false;
				}
				this.deadlineError = '';
				return true;
			},
			async performSave() {
				if (this.isSaving) {
					return false;
				}
				this.isSaving = true;
				const state = this.getSaveState();
				const stateSignature = this.getSaveStateSignature(state);
				try {
					const hasExistingReplication = this.isEdit && Boolean(this.task?.replicateParams);
					const saved = hasExistingReplication ? await this.updateReplication(state) : await this.addReplication(state);

					// Editing an existing schedule is not the act of making the task recurring.
					if (!hasExistingReplication) {
						this.sendAnalytics(saved);
					}
					if (!saved) {
						return false;
					}
					const hasNewChanges = stateSignature !== this.getSaveStateSignature(this.getSaveState());
					this.applySavedState(state);
					if (!hasNewChanges) {
						this.$emit('close');
					}
					return true;
				} finally {
					this.isSaving = false;
				}
			},
			sendAnalytics(isSuccess) {
				const group = this.$store.getters[`${tasks_v2_const.Model.Groups}/getById`](this.task?.groupId);
				tasks_v2_lib_analytics.analytics.sendRecurringSet(this.analytics, {
					cardType: this.cardType,
					embedded: this.embedded,
					isSuccess,
					taskId: this.taskId,
					viewersCount: this.task?.auditorsIds?.length ?? 0,
					coexecutorsCount: this.task?.accomplicesIds?.length ?? 0,
					collabId: group?.type === tasks_v2_const.GroupType.Collab ? group.id : null
				});
			},
			// Explicit footer Save is a direct action: no confirmation dialog. The "save changes?" question
			// stays only on leaving via the close icon ({@see saveWithConfirm}).
			save() {
				if (this.isSaving) {
					return;
				}
				if (!this.validateBeforeSave()) {
					return;
				}
				if (this.isEdit && Boolean(this.task?.replicateParams) && !this.hasChanges) {
					this.$emit('close');
					return;
				}
				void this.performSave();
			},
			saveWithConfirm() {
				if (this.isSaving) {
					return;
				}
				if (!this.hasChanges) {
					this.$emit('close');
					return;
				}
				if (!this.validateBeforeSave()) {
					return;
				}
				const hasExistingReplication = this.isEdit && Boolean(this.task?.replicateParams);
				const message = hasExistingReplication ? this.loc('TASKS_V2_REPLICATION_SAVE_CHANGES_MESSAGE') : this.loc('TASKS_V2_REPLICATION_ADD_CHANGES_MESSAGE');
				this.showConfirmDialog(message, () => this.performSave());
			}
		},
		template: `
		<div
			class="tasks-field-replication-sheet"
			:aria-busy="isSaving"
			data-testid="tasks-replication-sheet"
		>
			<div class="tasks-field-replication-sheet-header">
				<div class="tasks-field-replication-sheet-header-text">
					<HeadlineMd tag="h2">{{ loc('TASKS_V2_REPLICATION_TITLE_SHEET') }}</HeadlineMd>
					<TextSm tag="div" className="tasks-field-replication-sheet-subtitle">
						{{ loc('TASKS_V2_REPLICATION_SHEET_SUBTITLE') }}
					</TextSm>
				</div>
				<button
					type="button"
					class="tasks-field-replication-sheet-close"
					:aria-label="loc('TASKS_V2_REPLICATION_CLOSE')"
					:disabled="isSaving"
					data-testid="tasks-replication-sheet-close-btn"
					@click="saveWithConfirm"
				>
					<BIcon :name="Outline.CROSS_L" hoverable aria-hidden="true"/>
				</button>
			</div>
			<div class="tasks-field-replication-sheet-body">
				<section v-if="isTypeSelectorEnabled" class="tasks-field-replication-card">
					<HeadlineXs tag="h3" className="tasks-field-replication-card-title">
						{{ loc('TASKS_V2_REPLICATION_SECTION_HOW') }}
					</HeadlineXs>
					<ReplicationType v-model="type" :disabled="!canEditType"/>
				</section>

				<section v-if="isSchedule" class="tasks-field-replication-card" data-replication-section="cadence">
					<HeadlineXs tag="h3" className="tasks-field-replication-card-title">
						{{ loc('TASKS_V2_REPLICATION_SECTION_REPEAT') }}
					</HeadlineXs>
					<ReplicationSettings @update="updateReplicateParams"/>
				</section>
				<section v-else-if="isDeadline" class="tasks-field-replication-card" data-replication-section="cadence">
					<HeadlineXs tag="h3" className="tasks-field-replication-card-title">
						{{ loc('TASKS_V2_REPLICATION_SECTION_DEADLINE') }}
					</HeadlineXs>
					<ReplicationDeadlineType :error="deadlineError" @update="updateReplicateParams"/>
				</section>
				<section v-else-if="isAfterCompletion" class="tasks-field-replication-card" data-replication-section="cadence">
					<HeadlineXs tag="h3" className="tasks-field-replication-card-title">
						{{ loc('TASKS_V2_REPLICATION_SECTION_CREATE') }}
					</HeadlineXs>
					<ReplicationAfterCompletion @update="updateReplicateParams"/>
				</section>

				<section class="tasks-field-replication-card" data-replication-section="common">
					<HeadlineXs tag="h3" className="tasks-field-replication-card-title">
						{{ loc('TASKS_V2_REPLICATION_SECTION_COMMON') }}
					</HeadlineXs>
					<div class="tasks-field-replication-rows">
						<ReplicationStart @update="updateReplicateParams"/>
						<ReplicationStartTime @update="updateReplicateParams"/>
						<ReplicationDeadline v-if="!isDeadline" @update="updateDeadline"/>
						<ReplicationFinish @update="updateReplicateParams"/>
						<ReplicationWeekend @update="updateWorkTime"/>
					</div>
				</section>
			</div>
			<ReplicationSheetFooter
				:replicateParams
				:isSaving
				@close="$emit('close')"
				@save="save"
			/>
		</div>
	`
	};

	// @vue/component
	const ReplicationSheet = {
		name: 'ReplicationSheet',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			BottomSheet: tasks_v2_component_elements_bottomSheet.BottomSheet,
			ReplicationSheetContent
		},
		inject: {
			task: {}
		},
		props: {
			sheetBindProps: {
				type: Object,
				required: true
			},
			highlightSection: {
				type: String,
				default: ''
			}
		},
		emits: ['close'],
		setup() {
			return {
				Outline: ui_iconSet_api_vue.Outline
			};
		},
		template: `
		<BottomSheet
			:sheetBindProps
			:ariaLabel="loc('TASKS_V2_REPLICATION_TITLE_SHEET')"
			customClass="tasks-bottom-sheet-replicate-content"
			@close="$emit('close')"
		>
			<ReplicationSheetContent :highlightSection @close="$emit('close')"/>
		</BottomSheet>
	`
	};

	// @vue/component
	const ReplicationSheetHeader = {
		name: 'ReplicationSheetHeader',
		components: {
			HeadlineMd: ui_system_typography_vue.HeadlineMd,
			BIcon: ui_iconSet_api_vue.BIcon
		},
		emits: ['close'],
		setup() {
			return {
				Outline: ui_iconSet_api_vue.Outline
			};
		},
		template: `
		<div class="tasks-field-replication-sheet-header">
			<HeadlineMd>{{ loc('TASKS_V2_REPLICATION_HISTORY_SHEET') }}</HeadlineMd>
			<button
				type="button"
				class="tasks-field-replication-sheet-close"
				:aria-label="loc('TASKS_V2_REPLICATION_HISTORY_CLOSE_ARIA_LABEL')"
				data-testid="tasks-replication-history-close-btn"
				@click="$emit('close')"
			>
				<BIcon :name="Outline.CROSS_L" hoverable aria-hidden="true"/>
			</button>
		</div>
	`
	};

	/**
	 * History bottom-sheet content of the replication field: mounts the agenda in drawer variant
	 * instead of the server-side history grid.
	 */
	// @vue/component
	const ReplicationHistorySheetContent = {
		name: 'ReplicationHistorySheetContent',
		components: {
			ReplicationAgenda: tasks_v2_component_replicationAgenda.ReplicationAgenda
		},
		inject: {
			task: {
				default: null
			},
			taskId: {}
		},
		props: {
			// The period the sheet was opened with (a click on a period cell in the section).
			// From then on the range belongs to the sheet - the user drives it with the agenda controls.
			initialRange: {
				/** @type {{ from: ?number, to: ?number }} */
				type: Object,
				default: null
			}
		},
		emits: ['close'],
		setup() {
			return {
				AgendaScope: tasks_v2_component_replicationAgenda.AgendaScope,
				AgendaVariant: tasks_v2_component_replicationAgenda.AgendaVariant,
				AgendaGrouping: tasks_v2_component_replicationAgenda.AgendaGrouping
			};
		},
		data() {
			return {
				range: {
					from: this.initialRange?.from ?? null,
					to: this.initialRange?.to ?? null
				},
				statusFilter: 'all'
			};
		},
		computed: {
			templateId() {
				return tasks_v2_lib_idUtils.idUtils.unbox(this.taskId) ?? this.task?.replicateTemplate?.id ?? this.task?.forkedByTemplate?.id;
			},
			// viewer timezone offset: unix + tzOffset = local time (sec).
			// Profile timezone, not the browser one: the agenda applies tzOffset to server timestamps, and a
			// browser in another timezone would show times that disagree with the card.
			tzOffset() {
				return Math.round(tasks_v2_lib_timezone.timezone.getTimezoneOffset(Date.now()) / 1000);
			}
		},
		methods: {
			handleOpenTask(taskId) {
				BX.Tasks?.V2?.Application?.TaskCard?.showFullCard({
					taskId
				});
			}
		},
		template: `
		<div class="tasks-field-replication-sheet__history-agenda-container">
			<ReplicationAgenda
				v-model:range="range"
				v-model:statusFilter="statusFilter"
				:scope="AgendaScope.Template"
				:templateId="templateId"
				:variant="AgendaVariant.Drawer"
				:grouping="AgendaGrouping.Week"
				:tzOffset="tzOffset"
				showClose
				@open-task="handleOpenTask"
				@close="$emit('close')"
			/>
		</div>
	`
	};

	// @vue/component
	const TimeFields = {
		props: {
			getGrid: {
				type: Function,
				required: true
			}
		},
		data() {
			return {
				systemLogTimeRef: [],
				systemLogTime: []
			};
		},
		methods: {
			async update() {
				const time = this.getGrid().querySelectorAll('[data-system-log-time]');
				this.systemLogTime = [...time].map(systemLogTimeNode => this.getSystemLogTime(systemLogTimeNode));
				await this.$nextTick();
				time.forEach(systemLogTimeNode => {
					const systemLogTime = this.getSystemLogTime(systemLogTimeNode);
					systemLogTimeNode.append(this.systemLogTimeRef[systemLogTime.rowId]);
				});
			},
			getSystemLogTime(systemLogTimeNode) {
				const rowId = Number(systemLogTimeNode.closest('[data-id]').dataset.id);
				const offsetTimestamp = this.getOffsetTimestamp(systemLogTimeNode.dataset.systemLogTime);
				return {
					rowId,
					offsetTimestamp
				};
			},
			getOffsetTimestamp(timestampString) {
				const timestamp = Number(timestampString) * 1000;
				const offset = tasks_v2_lib_timezone.timezone.getOffset(timestamp);
				const offsetTimestamp = (timestamp + offset) / 1000;
				return main_date.DateTimeFormat.format(main_date.DateTimeFormat.getFormat('FORMAT_DATETIME'), offsetTimestamp);
			},
			setRef(element, rowId) {
				this.systemLogTimeRef ??= {};
				this.systemLogTimeRef[rowId] = element;
			}
		},
		template: `
		<template v-for="(time, id) in systemLogTime" :key="id">
			<div :ref="(el) => setRef(el, time.rowId)">{{ time.offsetTimestamp }}</div>
		</template>
	`
	};

	// @vue/component
	const ErrorHint = {
		props: {
			errorMessage: {
				type: String,
				default: ''
			},
			errorLink: {
				type: String,
				default: null
			}
		},
		template: `
		<div class="tasks-field-replication-hint">
			<div>{{ errorMessage.replace('#LINK#', '') }}</div>
			<a v-if="errorLink" :href="errorLink">
				{{ loc('TASKS_V2_REPLICATION_NO_ACCESS_MORE') }}
			</a>
		</div>
	`
	};

	const pattern = /\(#(\d+)\)(?![\S\s]*\(#\d+\))/;

	// @vue/component
	const MessageField = {
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			Hint: tasks_v2_component_elements_hint.Hint,
			ErrorHint
		},
		props: {
			/** @type Message */
			message: {
				type: Object,
				required: true
			},
			activeHintRowId: {
				type: Number,
				default: null
			}
		},
		emits: ['hintOpen', 'hintClose'],
		setup() {
			return {
				Outline: ui_iconSet_api_vue.Outline
			};
		},
		data() {
			return {
				showHint: false
			};
		},
		computed: {
			formattedMessage() {
				return this.message.message?.replace(pattern, '').trim();
			},
			linkText() {
				return this.message.message?.match(pattern)[0] ?? null;
			},
			errorMessage() {
				return this.message.errors[0].MESSAGE;
			},
			errorLink() {
				return this.message.errors[0].LINK;
			},
			popupOptions() {
				return {
					offsetLeft: this.$refs.error.$el.offsetWidth / 2,
					maxWidth: 494,
					width: 494
				};
			}
		},
		methods: {
			openHint() {
				if (this.activeHintRowId !== null && this.activeHintRowId !== this.message.rowId) {
					return;
				}
				if (!this.showHint) {
					this.showHint = true;
					this.$emit('hintOpen', this.message.rowId);
				}
			},
			closeHint() {
				if (this.showHint) {
					this.showHint = false;
					this.$emit('hintClose', this.message.rowId);
				}
			}
		},
		template: `
		<div class="tasks-field-replication-message">
			<div v-if="message.link">{{ formattedMessage }} <a :href="message.link">{{ linkText }}</a></div>
			<span v-else>{{ message.message }}</span>
			<BIcon
				v-if="message.errors?.length > 0"
				class="tasks-field-replication-error-icon"
				:name="Outline.ALERT"
				ref="error"
				@mouseenter="openHint"
			/>
			<Hint v-if="showHint" :bindElement="$refs.error.$el" :options="popupOptions" @close="closeHint">
				<ErrorHint :errorMessage :errorLink/>
			</Hint>
		</div>
	`
	};

	// @vue/component
	const MessageFields = {
		components: {
			MessageField
		},
		props: {
			getGrid: {
				type: Function,
				required: true
			}
		},
		data() {
			return {
				systemLogMessageRef: [],
				systemLogMessage: [],
				activeHintRowId: null
			};
		},
		methods: {
			async update() {
				const message = this.getGrid().querySelectorAll('[data-system-log-message]');
				this.systemLogMessage = [...message].map(systemLogMessageNode => this.getSystemLogMessage(systemLogMessageNode));
				await this.$nextTick();
				message.forEach(systemLogMessageNode => {
					const systemLogMessage = this.getSystemLogMessage(systemLogMessageNode);
					systemLogMessageNode.append(this.systemLogMessageRef[systemLogMessage.rowId]);
				});
			},
			getSystemLogMessage(systemLogMessageNode) {
				const rowId = Number(systemLogMessageNode.closest('[data-id]').dataset.id);

				/** @type {{ message: ?string, link: ?string, errors: ?array }} */
				const message = JSON.parse(systemLogMessageNode.dataset.systemLogMessage);
				return {
					rowId,
					message: message.message,
					link: message.link,
					errors: message.errors
				};
			},
			setRef(element, rowId) {
				this.systemLogMessageRef ??= {};
				this.systemLogMessageRef[rowId] = element;
			},
			onHintOpen(rowId) {
				this.activeHintRowId = rowId;
			},
			onHintClose(rowId) {
				if (this.activeHintRowId === rowId) {
					this.activeHintRowId = null;
				}
			}
		},
		template: `
		<template v-for="(message, id) in systemLogMessage" :key="id">
			<MessageField
				:ref="(el) => setRef(el?.$el, message.rowId)"
				:message="message"
				:activeHintRowId
				@hintOpen="onHintOpen"
				@hintClose="onHintClose"
			/>
		</template>
	`
	};

	// @vue/component
	const GridLoader = {
		template: `
		<div class="tasks-template-history-grid-loader-spinner-container">
			<div class="tasks-template-history-grid-loader-spinner"/>
		</div>
	`
	};

	const gridId = 'tasks-template-history-grid';

	/**
	 * Server-side template history grid (Template.History.*), used as a fallback while the regular
	 * tasks section is off and its agenda controllers are unavailable.
	 */
	// @vue/component
	const ReplicationHistoryGridContent = {
		name: 'ReplicationHistoryGridContent',
		components: {
			TimeFields,
			MessageFields,
			GridLoader
		},
		inject: {
			taskId: {}
		},
		setup() {},
		computed: {
			templateId() {
				return tasks_v2_lib_idUtils.idUtils.unbox(this.taskId);
			}
		},
		mounted() {
			main_core_events.EventEmitter.subscribe('Grid::beforeRequest', this.handleBeforeGridRequest);
			main_core_events.EventEmitter.subscribe('Grid::updated', this.update);
			void this.getData();
		},
		beforeUnmount() {
			main_core_events.EventEmitter.unsubscribe('Grid::beforeRequest', this.handleBeforeGridRequest);
			main_core_events.EventEmitter.unsubscribe('Grid::updated', this.update);
			BX.Main?.gridManager?.destroy(gridId);
			main_popup.PopupManager.getPopupById(`${gridId}-grid-settings-window`)?.destroy();
		},
		methods: {
			async getData() {
				const {
					html
				} = await tasks_v2_lib_apiClient.apiClient.post(tasks_v2_const.Endpoint.TemplateHistoryGetGrid, {
					templateId: this.templateId
				});
				await main_core.Runtime.html(this.$refs.grid, html);
				this.update();
			},
			handleBeforeGridRequest(event) {
				const [, eventArgs] = event.getData();
				if (eventArgs.url) {
					this.nav = new main_core.Uri(eventArgs.url ?? '').getQueryParams().nav;
				}
				eventArgs.url = `/bitrix/services/main/ajax.php?action=tasks.V2.Template.History.getGridData&nav=${this.nav}`;
				eventArgs.method = 'POST';
				eventArgs.data = {
					templateId: this.templateId
				};
			},
			update() {
				void this.$refs.timeFields.update();
				void this.$refs.messageFields.update();
			}
		},
		template: `
		<div class="tasks-field-replication-sheet__history-grid-container">
			<div ref="grid" class="tasks-field-replication-sheet__history-grid-main-content"><GridLoader/></div>
			<TimeFields ref="timeFields" :getGrid="() => this.$refs.grid"/>
			<MessageFields ref="messageFields" :getGrid="() => this.$refs.grid"/>
		</div>
	`
	};

	// @vue/component
	const ReplicationHistorySheets = {
		name: 'ReplicationHistorySheets',
		components: {
			BottomSheet: tasks_v2_component_elements_bottomSheet.BottomSheet,
			ReplicationSheetHeader,
			ReplicationHistorySheetContent,
			ReplicationHistoryGridContent
		},
		props: {
			sheetBindProps: {
				type: Object,
				required: true
			},
			initialRange: {
				/** @type {{ from: ?number, to: ?number }} */
				type: Object,
				default: null
			}
		},
		emits: ['close', 'update'],
		computed: {
			// Agenda lives on the section controllers: with the section off they answer with an error,
			// so the sheet falls back to the server-side history grid it showed before the section.
			isAgendaAvailable() {
				return Boolean(tasks_v2_core.Core.getParams().features?.isRegularTasksSectionEnabled);
			}
		},
		methods: {
			update(params) {
				this.$emit('update', params);
			}
		},
		template: `
		<BottomSheet
			v-if="isAgendaAvailable"
			:sheetBindProps
			:ariaLabel="loc('TASKS_V2_REPLICATION_HISTORY_SHEET')"
			:padding="0"
			:popupPadding="0"
			@close="$emit('close')"
		>
			<div class="tasks-field-replication-sheet">
				<ReplicationHistorySheetContent :initialRange @close="$emit('close')"/>
			</div>
		</BottomSheet>
		<BottomSheet
			v-else
			:sheetBindProps
			:ariaLabel="loc('TASKS_V2_REPLICATION_HISTORY_SHEET')"
			@close="$emit('close')"
		>
			<div class="tasks-field-replication-sheet">
				<ReplicationSheetHeader @close="$emit('close')"/>
				<ReplicationHistoryGridContent/>
			</div>
		</BottomSheet>
	`
	};

	// @vue/component
	const Replication = {
		name: 'TaskReplication',
		components: {
			BLine: ui_system_skeleton_vue.BLine,
			BIcon: ui_iconSet_api_vue.BIcon,
			TextXs: ui_system_typography_vue.TextXs,
			FieldList: tasks_v2_component_elements_fieldList.FieldList,
			FieldHoverButton: tasks_v2_component_elements_fieldHoverButton.FieldHoverButton,
			ReplicationContent,
			ReplicationSheet,
			ReplicationHistorySheets
		},
		inject: {
			task: {},
			taskId: {},
			isEdit: {},
			isTemplate: {}
		},
		props: {
			isSheetShown: {
				type: Boolean,
				required: true
			},
			isHistorySheetShown: {
				type: Boolean,
				required: true
			},
			highlightSection: {
				type: String,
				default: ''
			},
			agendaRange: {
				/** @type {{ from: ?number, to: ?number }} */
				type: Object,
				default: null
			},
			sheetBindProps: {
				type: Object,
				required: true
			}
		},
		emits: ['update:isSheetShown', 'update:isHistorySheetShown'],
		setup() {
			return {
				Outline: ui_iconSet_api_vue.Outline,
				replicationMeta
			};
		},
		data() {
			return {
				historyCount: null,
				isLoading: true,
				isHovered: false
			};
		},
		computed: {
			// Agenda lives on the section controllers: with the section off they answer with an error,
			// so the counter falls back to the template history log it counted before the section.
			isAgendaAvailable() {
				return Boolean(tasks_v2_core.Core.getParams().features?.isRegularTasksSectionEnabled);
			},
			historyTitle() {
				return this.loc('TASKS_V2_REPLICATION_HISTORY', {
					'#COUNT#': this.historyCount
				});
			},
			readonly() {
				return !this.task.rights.edit;
			},
			replicateParams() {
				return this.task.replicateParams;
			},
			replicateTemplateId() {
				return this.task?.replicateTemplate?.id;
			},
			linkedTemplateId() {
				return this.task?.replicateTemplate?.id ?? this.task?.forkedByTemplate?.id;
			},
			linkedTemplate() {
				return this.task.forkedByTemplate ?? this.task.replicateTemplate;
			},
			disabled() {
				return this.isTemplate && (this.task.isForNewUser || tasks_v2_lib_idUtils.idUtils.isTemplate(this.task.parentId));
			},
			canOpenSheet() {
				return !this.task.replicateTemplateDeleted && (!this.isEdit || this.isTemplate || this.linkedTemplate?.rights?.edit);
			},
			fields() {
				return [{
					title: replicationMeta.title,
					component: ReplicationContent,
					props: {
						isSheetShown: this.isSheetShown
					}
				}];
			}
		},
		created() {
			void this.getHistoryCount();
			main_core_events.EventEmitter.subscribe(tasks_v2_const.EventName.UpdateReplicateParams, this.getHistoryCount);
			if (!this.isTemplate && this.linkedTemplateId) {
				main_core_events.EventEmitter.subscribe(tasks_v2_const.EventName.UpdateReplicateParams, this.handleUpdateReplicateParams);
			}
		},
		unmounted() {
			main_core_events.EventEmitter.unsubscribe(tasks_v2_const.EventName.UpdateReplicateParams, this.getHistoryCount);
			if (!this.isTemplate && this.linkedTemplateId) {
				main_core_events.EventEmitter.unsubscribe(tasks_v2_const.EventName.UpdateReplicateParams, this.handleUpdateReplicateParams);
			}
		},
		methods: {
			async getHistoryCount() {
				if (!this.isEdit || !this.isTemplate || this.disabled && this.task.replicate !== true) {
					this.historyCount = 0;
					this.isLoading = false;
					return;
				}
				this.isLoading = true;
				try {
					this.historyCount = await this.fetchHistoryCount();
				} catch (error) {
					// a rejected count must not leave the field stuck in its loading state
					console.error(error);
					this.historyCount = 0;
				} finally {
					this.isLoading = false;
				}
			},
			async fetchHistoryCount() {
				const templateId = tasks_v2_lib_idUtils.idUtils.unbox(this.taskId);
				if (!this.isAgendaAvailable) {
					const {
						count
					} = await tasks_v2_lib_apiClient.apiClient.post(tasks_v2_const.Endpoint.TemplateHistoryGetCount, {
						templateId
					});
					return count ?? 0;
				}
				const {
					counts
				} = await tasks_v2_lib_apiClient.apiClient.post(tasks_v2_const.Endpoint.ReplicationAgendaTail, {
					templateId,
					statusFilter: tasks_v2_component_replicationAgenda.AgendaEffStatus.All,
					from: null,
					to: null,
					limit: 1,
					tzOffset: Math.round(tasks_v2_lib_timezone.timezone.getTimezoneOffset(Date.now()) / 1000)
				});
				return counts?.total ?? 0;
			},
			handleUpdateReplicateParams(event) {
				const {
					templateId,
					replicate,
					replicateParams
				} = event.getData();
				if (templateId !== this.linkedTemplateId) {
					return;
				}
				void tasks_v2_provider_service_taskService.taskService.updateStoreTask(this.taskId, {
					...(!main_core.Type.isUndefined(replicate) && {
						replicate
					}),
					...(!main_core.Type.isUndefined(replicateParams) && {
						replicateParams
					})
				});
			},
			handleClick() {
				if (!this.readonly && !this.disabled && this.canOpenSheet) {
					this.setSheetShown(true);
				}
			},
			setSheetShown(isShown) {
				this.$emit('update:isSheetShown', isShown);
			},
			setHistorySheetShown(isShown) {
				this.$emit('update:isHistorySheetShown', isShown);
			}
		},
		template: `
		<div
			class="tasks-field-replication"
			data-testid="tasks-replication"
			@mouseenter="isHovered = true"
			@mouseleave="isHovered = false"
		>
			<div
				class="tasks-field-replication-content-wrapper"
				:class="{ '--readonly': readonly || disabled || !canOpenSheet }"
				:data-task-id="task.id"
				:data-task-field-id="replicationMeta.id"
				@click="handleClick"
			>
				<FieldHoverButton
					v-if="!readonly && !disabled && isEdit && replicateParams && canOpenSheet"
					:icon="Outline.EDIT_L"
					:isVisible="isHovered"
					:ariaLabel="loc('TASKS_V2_REPLICATION_ARIA_LABEL')"
					:ariaHaspopup="'dialog'"
					:ariaExpanded="isSheetShown"
					data-testid="tasks-replication-edit-btn"
					@click="handleClick"
				/>
				<FieldList :fields/>
			</div>
			<template v-if="isEdit && isTemplate && task.replicateParams">
				<div
					v-if="isLoading"
					class="tasks-field-replication-history"
					role="status"
					aria-live="polite"
					:aria-label="loc('TASKS_V2_REPLICATION_HISTORY_LOADING')"
				>
					<BLine :width="120"/>
				</div>
				<button
					v-else-if="historyCount > 0"
					type="button"
					class="tasks-field-replication-history"
					aria-haspopup="dialog"
					:aria-expanded="isHistorySheetShown"
					data-testid="tasks-replication-history-btn"
					@click="setHistorySheetShown(true)"
				>
					<TextXs className="tasks-field-replication-history-title">{{ historyTitle }}</TextXs>
					<BIcon :name="Outline.CHEVRON_RIGHT_M" color="var(--ui-color-base-4)" aria-hidden="true"/>
				</button>
			</template>
		</div>
		<ReplicationSheet
			v-if="isSheetShown"
			:sheetBindProps
			:highlightSection
			@close="setSheetShown(false)"
		/>
		<ReplicationHistorySheets
			v-if="isHistorySheetShown"
			:sheetBindProps
			:initialRange="agendaRange"
			@close="setHistorySheetShown(false)"
		/>
	`
	};

	// @vue/component
	const ReplicationChip = {
		name: 'ReplicationChip',
		components: {
			Chip: ui_system_chip_vue.Chip,
			ReplicationSheet
		},
		directives: {
			hint: ui_vue3_directives_hint.hint
		},
		inject: {
			task: {},
			taskId: {},
			isTemplate: {}
		},
		props: {
			isSheetShown: {
				type: Boolean,
				required: true
			},
			highlightSection: {
				type: String,
				default: ''
			},
			sheetBindProps: {
				type: Object,
				required: true
			}
		},
		emits: ['update:isSheetShown'],
		setup() {
			return {
				replicationMeta,
				Outline: ui_iconSet_api_vue.Outline
			};
		},
		computed: {
			design() {
				if (this.disabled) {
					return ui_system_chip_vue.ChipDesign.ShadowDisabled;
				}
				return this.isSelected ? ui_system_chip_vue.ChipDesign.ShadowAccent : ui_system_chip_vue.ChipDesign.ShadowNoAccent;
			},
			isSelected() {
				return this.task.filledFields[replicationMeta.id];
			},
			isLocked() {
				return !tasks_v2_core.Core.getParams().restrictions.recurrentTask.available;
			},
			disabled() {
				return this.isTemplate && (this.task.isForNewUser || tasks_v2_lib_idUtils.idUtils.isTemplate(this.task.parentId));
			},
			opensSheet() {
				return !this.isLocked && !this.disabled && !this.isSelected;
			},
			tooltip() {
				if (!this.disabled) {
					return null;
				}
				return () => tasks_v2_component_elements_hint.tooltip({
					text: this.loc('TASKS_TASK_TEMPLATE_COMPONENT_TEMPLATE_NO_REPLICATION_TEMPLATE_NOTICE', {
						'#TPARAM_FOR_NEW_USER#': this.loc('TASKS_V2_RESPONSIBLE_FOR_NEW_USER')
					}),
					popupOptions: {
						offsetLeft: this.$refs.chip.$el.offsetWidth / 2
					},
					timeout: 200
				});
			}
		},
		watch: {
			isSheetShown() {
				this.syncAria();
			},
			disabled() {
				this.syncAria();
			},
			opensSheet() {
				this.syncAria();
			}
		},
		mounted() {
			this.syncAria();
			this.showRegularTaskTypesAha();
		},
		methods: {
			syncAria() {
				const el = this.$refs.chip?.$el;
				if (!el) {
					return;
				}
				main_core.Dom.attr(el, 'role', 'button');
				main_core.Dom.attr(el, 'aria-haspopup', this.opensSheet ? 'dialog' : null);
				main_core.Dom.attr(el, 'aria-expanded', this.opensSheet ? String(this.isSheetShown) : null);
				main_core.Dom.attr(el, 'aria-disabled', this.disabled ? 'true' : null);
			},
			showRegularTaskTypesAha() {
				if (this.disabled || !tasks_v2_lib_ahaMoments.ahaMoments.shouldShow(tasks_v2_const.Option.AhaRegularTaskTypes)) {
					return;
				}
				const chipEl = this.$refs.chip?.$el;
				if (!main_core.Type.isDomNode(chipEl) || !document.body.contains(chipEl)) {
					return;
				}
				tasks_v2_lib_ahaMoments.ahaMoments.setActive(tasks_v2_const.Option.AhaRegularTaskTypes);
				void tasks_v2_lib_ahaMoments.ahaMoments.show({
					id: 'tasks_regular_task_types',
					ahaMoment: tasks_v2_const.Option.AhaRegularTaskTypes,
					title: this.loc('TASKS_V2_REPLICATION_CHIP_AHA_TITLE'),
					text: this.loc('TASKS_V2_REPLICATION_CHIP_AHA_TEXT'),
					target: chipEl,
					top: true
				}).then(() => {
					tasks_v2_lib_ahaMoments.ahaMoments.setShown(tasks_v2_const.Option.AhaRegularTaskTypes);
					tasks_v2_lib_ahaMoments.ahaMoments.setInactive(tasks_v2_const.Option.AhaRegularTaskTypes);
				});
			},
			handleClick() {
				if (this.isLocked) {
					void tasks_v2_lib_showLimit.showLimit({
						featureId: tasks_v2_core.Core.getParams().restrictions.recurrentTask.featureId,
						bindElement: this.$el
					});
					return;
				}
				if (this.disabled) {
					return;
				}
				if (this.isSelected) {
					this.highlightField();
					return;
				}
				this.setSheetShown(true);
			},
			handleKeydown(event) {
				if (event.key !== ' ') {
					return;
				}
				event.preventDefault();
				this.handleClick();
			},
			highlightField() {
				void tasks_v2_lib_fieldHighlighter.fieldHighlighter.setContainer(this.$root.$el).highlight(replicationMeta.id);
			},
			setSheetShown(isShown) {
				this.$emit('update:isSheetShown', isShown);
			}
		},
		template: `
		<Chip
			v-hint="tooltip"
			:design
			:icon="Outline.REPEAT"
			:text="loc('TASKS_V2_REPLICATION_TITLE_CHIP')"
			:lock="isLocked"
			:data-task-id="taskId"
			:data-task-chip-id="replicationMeta.id"
			data-testid="tasks-replication-chip"
			ref="chip"
			@click="handleClick"
			@keydown="handleKeydown"
		/>
		<ReplicationSheet
			v-if="isSheetShown && !isSelected"
			:sheetBindProps
			:highlightSection
			@close="setSheetShown(false)"
		/>
	`
	};

	exports.ReplicateRuleGenerator = ReplicateRuleGenerator;
	exports.Replication = Replication;
	exports.ReplicationChip = ReplicationChip;
	exports.ReplicationSheet = ReplicationSheet;
	exports.replicationMeta = replicationMeta;

})(this.BX.Tasks.V2.Component.Fields = this.BX.Tasks.V2.Component.Fields || {}, BX, BX.Event, BX.UI.System.Typography.Vue, BX.UI.System.Skeleton.Vue, BX.UI.IconSet, window, BX.Tasks.V2, BX.Tasks.V2.Const, BX.Tasks.V2.Lib, BX.Tasks.V2.Lib, BX.Tasks.V2.Lib, BX.Tasks.V2.Provider.Service, BX.Tasks.V2.Component.Elements, BX.Tasks.V2.Component.Elements, BX.Tasks.V2.Component, BX.Main, BX.UI, BX.Tasks.V2.Component.Elements, BX.Tasks.V2.Component.Elements, BX.Tasks.V2.Component.Elements, BX.Tasks.V2.Provider.Service, BX.Tasks.V2.Application, BX.Main, BX.Tasks.V2.Lib, BX.Tasks.V2.Lib, BX.Tasks.V2.Component.Elements, BX.Vue3, BX.UI.Dialogs, BX.Tasks.V2.Lib, BX.Tasks.V2.Lib, BX.Tasks.V2.Lib, BX.UI.System.Input.Vue, BX.UI.Vue3.Components, BX.UI.System.Chip.Vue, BX.UI.Vue3.Components, BX.Tasks.V2.Component.Elements, BX.Tasks.V2.Component.Elements, BX.Tasks.V2.Component.Elements, BX.Tasks.V2.Component.Elements, BX.UI.DatePicker, BX.UI.System.Menu, BX.Tasks.V2.Component.Fields, BX.UI, BX.UI.Vue3.Components, BX.Vue3.Components, BX.Tasks.V2.Lib, BX.Vue3.Directives, BX.Tasks.V2.Lib, BX.Tasks.V2.Lib);
//# sourceMappingURL=replication.bundle.js.map
