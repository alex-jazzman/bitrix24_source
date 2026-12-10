/* eslint-disable */
this.BX = this.BX || {};
this.BX.Tasks = this.BX.Tasks || {};
this.BX.Tasks.V2 = this.BX.Tasks.V2 || {};
this.BX.Tasks.V2.Component = this.BX.Tasks.V2.Component || {};
this.BX.Tasks.V2.Component.Fields = this.BX.Tasks.V2.Component.Fields || {};
(function (exports, ui_vue3_components_button, ui_system_typography_vue, ui_iconSet_api_vue, ui_a11y, ui_vue3, ui_iconSet_outline, tasks_v2_component_elements_bottomSheet, tasks_v2_component_fields_reminders, tasks_v2_provider_service_remindersService, tasks_v2_core, tasks_v2_const, main_core, ui_vue3_directives_hint, ui_system_chip_vue, ui_dialogs_messagebox, tasks_v2_component_elements_hint, main_date, tasks_v2_lib_timezone, ui_system_skeleton_vue) {
	'use strict';

	const ListHeader = ui_vue3.defineComponent({
		name: 'TasksRemindersListHeader',
		components: {
			Text2Xs: ui_system_typography_vue.Text2Xs
		},
		setup() {
			return {
				task: ui_vue3.inject('task')
			};
		},
		computed: {
			hasActions() {
				return this.task.rights.reminder;
			}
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
	`
	});

	const minuteDuration = 60 * 1000;
	function getSeriesTimeZone(recurrence) {
		return tasks_v2_component_fields_reminders.normalizeProfileTimeZone(recurrence.timeZoneId ?? tasks_v2_component_fields_reminders.getProfileTimeZone());
	}
	function formatSeriesTimeZoneLabel(seriesTimeZone, momentTs, shownTimeZone = tasks_v2_lib_timezone.timezone.getTimezone()) {
		const offset = tasks_v2_lib_timezone.timezone.getTimezoneOffset(momentTs, seriesTimeZone);
		if (offset === tasks_v2_lib_timezone.timezone.getTimezoneOffset(momentTs, shownTimeZone)) {
			return '';
		}
		const minutes = Math.round(Math.abs(offset) / minuteDuration);
		const hours = String(Math.floor(minutes / 60)).padStart(2, '0');
		return `(UTC${offset < 0 ? '-' : '+'}${hours}:${String(minutes % 60).padStart(2, '0')})`;
	}

	let reminderDateFormat = null;
	function getReminderDateFormat() {
		reminderDateFormat ??= main_core.Loc.getMessage('TASKS_V2_DATE_TIME_FORMAT', {
			'#DATE#': main_date.DateTimeFormat.getFormat('FORMAT_DATE') ?? '',
			'#TIME#': main_date.DateTimeFormat.getFormat('SHORT_TIME_FORMAT') ?? ''
		}) ?? '';
		return reminderDateFormat;
	}
	function formatReminderDate(dateTs, timeZone = tasks_v2_lib_timezone.timezone.getTimezone()) {
		return main_date.DateTimeFormat.format(getReminderDateFormat(), (dateTs + tasks_v2_lib_timezone.timezone.getTimezoneOffset(dateTs, timeZone)) / 1000, null, true);
	}
	function getRecurringDraftStartTs(recurrence) {
		if (!recurrence) {
			return null;
		}
		const dateParts = recurrence.startDate?.match(/^(\d{4})-(\d{2})-(\d{2})$/);
		const timeParts = recurrence.time?.match(/^(\d{2}):(\d{2})$/);
		if (!dateParts || !timeParts) {
			return null;
		}
		const [, year, month, day] = dateParts.map(Number);
		const [, hour, minute] = timeParts.map(Number);
		const wallTs = Date.UTC(year, month - 1, day, hour, minute);
		const wallDate = new Date(wallTs);
		if (wallDate.getUTCFullYear() !== year || wallDate.getUTCMonth() !== month - 1 || wallDate.getUTCDate() !== day || wallDate.getUTCHours() !== hour || wallDate.getUTCMinutes() !== minute) {
			return null;
		}
		return tasks_v2_lib_timezone.timezone.getTimestampFromLocalTime(wallTs, getSeriesTimeZone(recurrence));
	}

	const unitDurations = main_date.DurationFormat.getUnitDurations();
	const dayUnit = {
		duration: unitDurations.d,
		message: 'TASKS_V2_REMINDERS_DEADLINE_INTERVAL_SUMMARY_DAY'
	};
	const hourUnit = {
		duration: unitDurations.H,
		message: 'TASKS_V2_REMINDERS_DEADLINE_INTERVAL_SUMMARY_HOUR'
	};
	const minuteUnit = {
		duration: unitDurations.i,
		message: 'TASKS_V2_REMINDERS_DEADLINE_INTERVAL_SUMMARY_MINUTE'
	};
	const deadlineIntervalUnits = [dayUnit, hourUnit, minuteUnit];
	const weekDayMessages = {
		mon: 'TASKS_V2_REMINDERS_RECURRENCE_SUMMARY_WEEK_DAY_MON',
		tue: 'TASKS_V2_REMINDERS_RECURRENCE_SUMMARY_WEEK_DAY_TUE',
		wed: 'TASKS_V2_REMINDERS_RECURRENCE_SUMMARY_WEEK_DAY_WED',
		thu: 'TASKS_V2_REMINDERS_RECURRENCE_SUMMARY_WEEK_DAY_THU',
		fri: 'TASKS_V2_REMINDERS_RECURRENCE_SUMMARY_WEEK_DAY_FRI',
		sat: 'TASKS_V2_REMINDERS_RECURRENCE_SUMMARY_WEEK_DAY_SAT',
		sun: 'TASKS_V2_REMINDERS_RECURRENCE_SUMMARY_WEEK_DAY_SUN'
	};
	const monthlyWeekDayMessages = ['TASKS_V2_REMINDERS_RECURRENCE_SUMMARY_MONTHLY_WEEK_DAY_MON', 'TASKS_V2_REMINDERS_RECURRENCE_SUMMARY_MONTHLY_WEEK_DAY_TUE', 'TASKS_V2_REMINDERS_RECURRENCE_SUMMARY_MONTHLY_WEEK_DAY_WED', 'TASKS_V2_REMINDERS_RECURRENCE_SUMMARY_MONTHLY_WEEK_DAY_THU', 'TASKS_V2_REMINDERS_RECURRENCE_SUMMARY_MONTHLY_WEEK_DAY_FRI', 'TASKS_V2_REMINDERS_RECURRENCE_SUMMARY_MONTHLY_WEEK_DAY_SAT', 'TASKS_V2_REMINDERS_RECURRENCE_SUMMARY_MONTHLY_WEEK_DAY_SUN'];
	const monthlyWeekNumberMessages = ['FIRST', 'SECOND', 'THIRD', 'FOURTH', 'LAST'];
	function formatDeadlineIntervalSummary(before) {
		const unit = deadlineIntervalUnits.find(({
			duration
		}) => before % duration === 0) ?? minuteUnit;
		const interval = Math.floor(before / unit.duration);
		if (interval <= 0) {
			return '';
		}
		return getSummaryMessage('TASKS_V2_REMINDERS_DEADLINE_INTERVAL_SUMMARY', {
			'#INTERVAL#': interval,
			'#UNIT#': getSummaryPlural(unit.message, interval)
		});
	}
	function formatSeriesEndSummary(recurrence, series) {
		const end = recurrence.end;
		if (end?.type === 'count' && end.count) {
			const total = end.count;
			const remaining = series?.remainingCount;
			const left = Number.isFinite(remaining) ? Math.max(0, remaining) : Math.max(0, total - (series?.consumedCount ?? 0));
			return getSummaryMessage('TASKS_V2_REMINDERS_LIST_END_COUNT_LEFT', {
				'#LEFT#': left,
				'#TOTAL#': total
			});
		}
		return series ? series.summaryParts?.end ?? '' : formatRecurringDraftEnd(recurrence);
	}
	function formatRelativeSummary(remindTs, nowTs, timeZone = tasks_v2_lib_timezone.timezone.getTimezone()) {
		const left = remindTs - nowTs;
		if (left <= 0) {
			return '';
		}
		const unit = left >= dayUnit.duration ? dayUnit : left >= hourUnit.duration ? hourUnit : minuteUnit;
		const interval = unit === dayUnit ? countLocalDaysBetween(nowTs, remindTs, timeZone) || Math.floor(left / dayUnit.duration) : Math.floor(left / unit.duration);
		if (interval <= 0) {
			return '';
		}
		return getSummaryMessage('TASKS_V2_REMINDERS_LIST_IN', {
			'#INTERVAL#': interval,
			'#UNIT#': getSummaryPlural(unit.message, interval)
		});
	}
	function formatNextOccurrenceSummary(date) {
		return getSummaryMessage('TASKS_V2_REMINDERS_LIST_NEXT_AT', {
			'#DATE#': date
		});
	}
	function formatRecurringDraftSummary(recurrence) {
		const schedule = formatRecurringDraftSchedule(recurrence);
		const end = formatRecurringDraftEnd(recurrence);
		return [schedule, end].filter(part => main_core.Type.isStringFilled(part)).join('; ');
	}
	function formatRecurringDraftSchedule(recurrence) {
		if (recurrence.frequency === 'weekly') {
			return formatRecurringDraftWeekly(recurrence);
		}
		if (recurrence.frequency === 'monthly') {
			return formatRecurringDraftMonthly(recurrence);
		}
		const interval = getRecurringDraftInterval(recurrence);
		if (interval === 1) {
			return getSummaryMessage('TASKS_V2_REMINDERS_RECURRENCE_SUMMARY_DAILY', {
				'#TIME#': recurrence.time
			});
		}
		return getSummaryMessage('TASKS_V2_REMINDERS_RECURRENCE_SUMMARY_EVERY', {
			'#INTERVAL#': interval,
			'#UNIT#': getSummaryPlural('TASKS_V2_REMINDERS_RECURRENCE_SUMMARY_DAY', interval),
			'#TIME#': recurrence.time
		});
	}
	function countLocalDaysBetween(fromTs, toTs, timeZone) {
		const day = unitDurations.d;
		const zoneDay = ts => Math.floor((ts + tasks_v2_lib_timezone.timezone.getTimezoneOffset(ts, timeZone)) / day);
		return zoneDay(toTs) - zoneDay(fromTs);
	}
	function formatRecurringDraftWeekly(recurrence) {
		const interval = getRecurringDraftInterval(recurrence);
		const days = (recurrence.weekDays ?? []).map(day => getSummaryMessage(weekDayMessages[day])).join(', ');
		const replace = {
			'#DAYS#': days,
			'#TIME#': recurrence.time
		};
		if (interval === 1) {
			return getSummaryMessage('TASKS_V2_REMINDERS_RECURRENCE_SUMMARY_WEEKLY', replace);
		}
		return getSummaryMessage('TASKS_V2_REMINDERS_RECURRENCE_SUMMARY_EVERY_WEEK', {
			...replace,
			'#INTERVAL#': interval,
			'#UNIT#': getSummaryPlural('TASKS_V2_REMINDERS_RECURRENCE_SUMMARY_WEEK', interval)
		});
	}
	function formatRecurringDraftMonthly(recurrence) {
		const interval = getRecurringDraftInterval(recurrence);
		if ((recurrence.monthlyType ?? tasks_v2_const.ReplicationMonthlyType.Absolute) === tasks_v2_const.ReplicationMonthlyType.Relative) {
			return formatRecurringDraftMonthlyRelative(recurrence, interval);
		}
		const replace = {
			'#DAY#': recurrence.monthDay ?? 1,
			'#TIME#': recurrence.time
		};
		if (interval === 1) {
			return getSummaryMessage('TASKS_V2_REMINDERS_RECURRENCE_SUMMARY_MONTHLY', replace);
		}
		return getSummaryMessage('TASKS_V2_REMINDERS_RECURRENCE_SUMMARY_EVERY_MONTH', {
			...replace,
			'#INTERVAL#': interval,
			'#UNIT#': getSummaryPlural('TASKS_V2_REMINDERS_RECURRENCE_SUMMARY_MONTH', interval)
		});
	}
	function formatRecurringDraftMonthlyRelative(recurrence, interval) {
		const weekDay = recurrence.monthlyWeekDay ?? 0;
		const gender = [2, 4, 5].includes(weekDay) ? 'F' : weekDay === 6 ? 'N' : 'M';
		const ordinal = monthlyWeekNumberMessages[recurrence.monthlyWeekDayNum ?? 0] ?? monthlyWeekNumberMessages[0];
		const replace = {
			'#ORDINAL#': getSummaryMessage(`TASKS_V2_REMINDERS_RECURRENCE_SUMMARY_MONTHLY_WEEK_${ordinal}_${gender}`),
			'#WEEK_DAY#': getSummaryMessage(monthlyWeekDayMessages[weekDay] ?? monthlyWeekDayMessages[0]),
			'#TIME#': recurrence.time
		};
		if (interval === 1) {
			return getSummaryMessage(`TASKS_V2_REMINDERS_RECURRENCE_SUMMARY_MONTHLY_RELATIVE_${gender}`, replace);
		}
		return getSummaryMessage(`TASKS_V2_REMINDERS_RECURRENCE_SUMMARY_EVERY_MONTH_RELATIVE_${gender}`, {
			...replace,
			'#INTERVAL#': interval,
			'#UNIT#': getSummaryPlural('TASKS_V2_REMINDERS_RECURRENCE_SUMMARY_MONTH', interval)
		});
	}
	function formatRecurringDraftEnd(recurrence) {
		const end = recurrence.end;
		if (!end || end.type === 'none') {
			return '';
		}
		if (end.type === 'date' && end.date) {
			const dateTs = Date.parse(`${end.date}T00:00:00Z`);
			if (!main_core.Type.isNumber(dateTs)) {
				return '';
			}
			const date = main_date.DateTimeFormat.format(main_date.DateTimeFormat.getFormat('FORMAT_DATE') ?? '', dateTs / 1000, null, true);
			return getSummaryMessage('TASKS_V2_REMINDERS_RECURRENCE_SUMMARY_END_DATE', {
				'#DATE#': date
			});
		}
		if (end.type === 'count' && end.count) {
			return getSummaryMessage('TASKS_V2_REMINDERS_RECURRENCE_SUMMARY_END_COUNT', {
				'#COUNT#': end.count,
				'#UNIT#': getSummaryPlural('TASKS_V2_REMINDERS_RECURRENCE_SUMMARY_TIME', end.count)
			});
		}
		return getSummaryMessage('TASKS_V2_REMINDERS_RECURRENCE_SUMMARY_END_DEADLINE');
	}
	function getRecurringDraftInterval(recurrence) {
		return Number.isSafeInteger(recurrence.interval) && recurrence.interval > 0 ? recurrence.interval : 1;
	}
	function getSummaryMessage(code, replace = {}) {
		const stringReplace = Object.fromEntries(Object.entries(replace).map(([key, value]) => [key, String(value)]));
		return main_core.Loc.getMessage(code, stringReplace) ?? '';
	}
	function getSummaryPlural(code, count) {
		return main_core.Loc.getMessagePlural(code, count) ?? '';
	}

	function getErrorCode(error) {
		return getServerError(error)?.code ?? '';
	}
	function getErrorMessage(error) {
		const message = getServerError(error)?.message;
		return main_core.Type.isString(message) ? message : '';
	}
	function getServerError(error) {
		const nestedErrors = asRecord(error)?.errors;
		const errors = Array.isArray(error) ? error : Array.isArray(nestedErrors) ? nestedErrors : [error];
		const firstError = asRecord(errors[0]);
		return main_core.Type.isString(firstError?.code) ? firstError : null;
	}
	function asRecord(value) {
		return main_core.Type.isObject(value) ? value : null;
	}

	const RecipientsHint = ui_vue3.defineComponent({
		name: 'TasksRemindersRecipientsHint',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon
		},
		props: {
			recipients: {
				type: Array,
				required: true
			}
		},
		template: `
		<div class="tasks-field-reminders-recipients-hint" data-testid="tasks-reminders-recipients-hint">
			<span
				v-for="recipient in recipients"
				:key="recipient.id"
				class="tasks-field-reminders-recipients-hint-row"
				:data-testid="'tasks-reminders-recipients-hint-row-' + recipient.id"
			>
				<BIcon :name="recipient.icon" aria-hidden="true"/>
				{{ recipient.listTitle }}
			</span>
		</div>
	`
	});

	const CAPTION_SEPARATOR = ' \u00B7 ';
	const HINT_DELAY = 150;
	const HINT_PADDING = 6;
	const HINT_OFFSET_TOP = 2;
	const ListItem = ui_vue3.defineComponent({
		name: 'TasksRemindersListItem',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			Chip: ui_system_chip_vue.Chip,
			Hint: tasks_v2_component_elements_hint.Hint,
			RecipientsHint,
			TextXs: ui_system_typography_vue.TextXs,
			TextMd: ui_system_typography_vue.TextMd,
			ReminderSheet: tasks_v2_component_fields_reminders.AsyncReminderSheet
		},
		directives: {
			hint: ui_vue3_directives_hint.hint
		},
		props: {
			reminderId: {
				type: [Number, String],
				required: true
			},
			sheetBindProps: {
				type: Object,
				required: true
			},
			onRemoved: {
				type: Function,
				required: true
			}
		},
		setup() {
			return {
				task: ui_vue3.inject('task'),
				taskId: ui_vue3.inject('taskId'),
				Outline: ui_iconSet_api_vue.Outline,
				ChipSize: ui_system_chip_vue.ChipSize,
				remindersMeta: tasks_v2_component_fields_reminders.remindersMeta,
				recipientsHintTimeout: null
			};
		},
		data() {
			return {
				isSheetShown: false,
				isRecipientsHovered: false,
				isRecipientsFocused: false,
				isDeleting: false,
				isRemovalPending: false
			};
		},
		computed: {
			reminder() {
				return this.$store.getters[`${tasks_v2_const.Model.Reminders}/getById`](this.reminderId);
			},
			nextRemindTs() {
				const dateTs = this.isRecurringDraft ? getRecurringDraftStartTs(this.reminder.recurrence) : this.reminder.nextRemindTs;
				return Number.isFinite(dateTs) ? Number(dateTs) : null;
			},
			formattedNextDate() {
				return this.nextRemindTs === null ? null : formatReminderDate(this.nextRemindTs);
			},
			reminderDate() {
				return this.formattedNextDate ?? this.loc('TASKS_V2_REMINDERS_LIST_NO_NEXT_OCCURRENCE');
			},
			isRecurringDraft() {
				return this.isSeries && !this.reminder.series && !this.isLegacy;
			},
			isLegacy() {
				return this.reminder.compatibilityMode === 'legacyReadOnly';
			},
			recipients() {
				const recipientIds = this.reminder.recipients?.length ? this.reminder.recipients : [this.reminder.recipient];
				const selectedRecipients = new Set(recipientIds);
				return tasks_v2_component_fields_reminders.remindersMeta.recipientOrder.filter(recipient => selectedRecipients.has(recipient)).map(recipient => ({
					id: recipient,
					...tasks_v2_component_fields_reminders.remindersMeta.to[recipient]
				}));
			},
			recipientsTitle() {
				return this.recipients.map(({
					listTitle
				}) => listTitle).join(', ');
			},
			recipientsLabel() {
				return this.loc('TASKS_V2_REMINDERS_LIST_RECIPIENTS_LABEL', {
					'#RECIPIENTS#': this.recipientsTitle
				}) ?? this.recipientsTitle;
			},
			isRecipientsHintShown() {
				return this.isRecipientsHovered || this.isRecipientsFocused;
			},
			scheduleSummary() {
				if (this.isLegacy || !this.reminder.recurrence) {
					return '';
				}
				const {
					recurrence,
					series
				} = this.reminder;
				const period = series ? series.summaryParts?.period || series.summary : formatRecurringDraftSchedule(recurrence);
				return main_core.Type.isStringFilled(period) && main_core.Type.isStringFilled(this.seriesTimeZoneLabel) ? `${period} ${this.seriesTimeZoneLabel}` : period;
			},
			seriesTimeZoneLabel() {
				const {
					recurrence
				} = this.reminder;
				if (this.isLegacy || !recurrence) {
					return '';
				}
				const momentTs = this.nextRemindTs ?? getRecurringDraftStartTs(recurrence) ?? Date.now();
				return formatSeriesTimeZoneLabel(getSeriesTimeZone(recurrence), momentTs);
			},
			endSummary() {
				if (this.isLegacy || !this.reminder.recurrence) {
					return '';
				}
				return formatSeriesEndSummary(this.reminder.recurrence, this.reminder.series);
			},
			deadlineSummary() {
				const {
					before,
					remindBy
				} = this.reminder;
				return remindBy === tasks_v2_const.RemindBy.Deadline && main_core.Type.isNumber(before) && before > 0 ? formatDeadlineIntervalSummary(before) : '';
			},
			relativeSummary() {
				return this.nextRemindTs === null ? '' : formatRelativeSummary(this.nextRemindTs, Date.now());
			},
			rowTitle() {
				return main_core.Type.isStringFilled(this.scheduleSummary) ? this.scheduleSummary : this.reminderDate;
			},
			rowSummary() {
				if (this.isLegacy) {
					return {
						text: this.loc('TASKS_V2_REMINDERS_LEGACY_SUMMARY'),
						testId: 'tasks-reminders-legacy-summary'
					};
				}
				if (main_core.Type.isStringFilled(this.scheduleSummary)) {
					const next = this.formattedNextDate === null ? this.reminderDate : formatNextOccurrenceSummary(this.formattedNextDate);
					return {
						text: [next, this.endSummary].filter(part => main_core.Type.isStringFilled(part)).join(CAPTION_SEPARATOR),
						testId: 'tasks-reminders-series-caption'
					};
				}
				if (main_core.Type.isStringFilled(this.deadlineSummary)) {
					return {
						text: this.deadlineSummary,
						testId: 'tasks-reminders-deadline-summary'
					};
				}
				return main_core.Type.isStringFilled(this.relativeSummary) ? {
					text: this.relativeSummary,
					testId: 'tasks-reminders-relative-caption'
				} : null;
			},
			rowSummaryTooltip() {
				return () => tasks_v2_component_fields_reminders.createReminderTooltip({
					text: this.ruleSummary ?? this.rowSummary?.text ?? '',
					timeout: HINT_DELAY
				});
			},
			ruleSummary() {
				const {
					recurrence,
					series
				} = this.reminder;
				if (!recurrence || this.isLegacy || !main_core.Type.isStringFilled(this.seriesTimeZoneLabel)) {
					return series?.summary ?? (recurrence && !this.isLegacy ? formatRecurringDraftSummary(recurrence) : null);
				}
				const end = (series ? series.summaryParts?.end : formatRecurringDraftEnd(recurrence)) ?? '';
				return [this.scheduleSummary, end].filter(part => main_core.Type.isStringFilled(part)).join('; ');
			},
			isSeries() {
				return Boolean(this.reminder.recurrence);
			},
			canEdit() {
				return this.task.rights.reminder && !this.isLegacy;
			},
			canDelete() {
				return this.task.rights.reminder;
			},
			remindVia() {
				return this.reminder.remindVia ?? tasks_v2_const.RemindVia.Notification;
			},
			viaTooltip() {
				return () => tasks_v2_component_fields_reminders.createReminderTooltip({
					text: tasks_v2_component_fields_reminders.remindersMeta.via[this.remindVia].title,
					timeout: HINT_DELAY,
					popupOptions: {
						offsetLeft: this.$refs.via.offsetWidth / 2
					}
				});
			},
			editTooltip() {
				return () => tasks_v2_component_fields_reminders.createReminderTooltip({
					text: this.loc('TASKS_V2_REMINDERS_LIST_ACTION_EDIT'),
					timeout: HINT_DELAY,
					popupOptions: {
						offsetLeft: this.$refs.edit.offsetWidth / 2
					}
				});
			},
			removeTooltip() {
				return () => tasks_v2_component_fields_reminders.createReminderTooltip({
					text: this.loc('TASKS_V2_REMINDERS_LIST_ACTION_REMOVE'),
					timeout: HINT_DELAY,
					popupOptions: {
						offsetLeft: this.$refs.remove.offsetWidth / 2
					}
				});
			}
		},
		beforeUnmount() {
			this.clearRecipientsHintTimeout();
		},
		methods: {
			getRecipientsHintOptions() {
				return {
					role: 'tooltip',
					ariaLabel: this.recipientsTitle,
					padding: HINT_PADDING,
					offsetTop: HINT_OFFSET_TOP,
					offsetLeft: this.$refs.recipients.offsetWidth / 2
				};
			},
			delayRecipientsHint() {
				this.clearRecipientsHintTimeout();
				this.recipientsHintTimeout = setTimeout(() => {
					this.isRecipientsHovered = true;
				}, HINT_DELAY);
			},
			hideRecipientsHint() {
				this.clearRecipientsHintTimeout();
				this.isRecipientsHovered = false;
			},
			closeRecipientsHint() {
				this.clearRecipientsHintTimeout();
				this.isRecipientsHovered = false;
				this.isRecipientsFocused = false;
			},
			clearRecipientsHintTimeout() {
				if (this.recipientsHintTimeout !== null) {
					clearTimeout(this.recipientsHintTimeout);
					this.recipientsHintTimeout = null;
				}
			},
			async removeItem() {
				if (this.isRemovalPending) {
					return;
				}
				const hadFocus = document.activeElement === this.$refs.remove;
				this.isRemovalPending = true;
				try {
					if (!this.isSeries) {
						this.isDeleting = true;
						await tasks_v2_provider_service_remindersService.remindersService.delete(this.reminderId);
						this.notifyRemoved(hadFocus);
						return;
					}
					const occurrenceId = this.reminder.series?.nextOccurrence?.occurrenceId;
					const scope = await tasks_v2_component_fields_reminders.showLazyScopeDialog({
						action: 'delete',
						allowOccurrence: main_core.Type.isStringFilled(occurrenceId),
						allowSeries: true
					});
					if (!scope) {
						return;
					}
					this.isDeleting = true;
					await tasks_v2_provider_service_remindersService.remindersService.delete(this.reminderId, {
						scope,
						occurrenceId: scope === 'occurrence' ? occurrenceId : null,
						expectedSeriesVersion: this.reminder.series?.version
					});
					this.notifyRemoved(hadFocus);
				} catch (error) {
					if (['TASK_REMINDER_SERIES_CHANGED', 'TASK_REMINDER_OCCURRENCE_NOT_FOUND'].includes(getErrorCode(error))) {
						await tasks_v2_provider_service_remindersService.remindersService.list(this.taskId, {
							force: true
						}).catch(() => null);
					}
					ui_dialogs_messagebox.MessageBox.alert(getErrorMessage(error) || this.loc('TASKS_V2_REMINDERS_DELETE_ERROR'));
				} finally {
					this.isDeleting = false;
					this.isRemovalPending = false;
				}
			},
			notifyRemoved(hadFocus) {
				Promise.resolve(this.onRemoved(hadFocus)).catch(() => null);
			}
		},
		template: `
		<div
			class="tasks-field-reminders-row"
			role="row"
			data-testid="tasks-reminders-list-item"
		>
			<div
				class="tasks-field-reminders-column --via"
				role="cell"
				data-testid="tasks-reminders-via-cell"
			>
				<span
					v-hint="viaTooltip"
					class="tasks-field-reminders-via"
					role="img"
					:aria-label="remindersMeta.via[remindVia].title"
					ref="via"
				>
					<Chip
						:design="remindersMeta.via[remindVia].design"
						:size="ChipSize.Sm"
						:icon="remindersMeta.via[remindVia].icon"
						:text="remindersMeta.via[remindVia].shortTitle"
						rounded
						trimmable
						tabindex="-1"
						aria-hidden="true"
						data-testid="tasks-reminders-via-chip"
					/>
				</span>
			</div>
			<div
				class="tasks-field-reminders-column --date"
				role="cell"
				data-testid="tasks-reminders-date-cell"
			>
				<div class="tasks-field-reminders-date-content">
					<TextMd accent data-testid="tasks-reminders-row-title">{{ rowTitle }}</TextMd>
					<TextXs
						v-if="rowSummary"
						v-hint="rowSummaryTooltip"
						class="tasks-field-reminders-row-summary"
						:data-testid="rowSummary.testId"
					>
						{{ rowSummary.text }}
					</TextXs>
				</div>
			</div>
			<div
				class="tasks-field-reminders-column --recipients"
				role="cell"
				data-testid="tasks-reminders-recipients-cell"
				@mouseenter="delayRecipientsHint"
				@mouseleave="hideRecipientsHint"
			>
				<span
					class="tasks-field-reminders-recipient-icons"
					role="img"
					tabindex="0"
					:aria-label="recipientsLabel"
					ref="recipients"
					@focus="isRecipientsFocused = true"
					@blur="isRecipientsFocused = false"
				>
					<span
						v-for="recipient in recipients"
						:key="recipient.id"
						class="tasks-field-reminders-recipient-icon"
						:data-testid="'tasks-reminders-recipient-icon-' + recipient.id"
					>
						<BIcon :name="recipient.icon" aria-hidden="true"/>
					</span>
				</span>
			</div>
			<div
				v-if="canEdit || canDelete"
				class="tasks-field-reminders-column --action"
				role="cell"
			>
				<button
					v-if="canEdit"
					type="button"
					class="tasks-field-reminders-action-button"
					ref="edit"
					data-testid="tasks-reminders-edit-btn"
					:aria-label="loc('TASKS_V2_REMINDERS_LIST_ACTION_EDIT')"
					@click="isSheetShown = true"
				>
					<BIcon v-hint="editTooltip" :name="Outline.EDIT_L" hoverable aria-hidden="true"/>
				</button>
				<button
					v-if="canDelete"
					type="button"
					class="tasks-field-reminders-action-button"
					ref="remove"
					data-testid="tasks-reminders-delete-btn"
					:aria-label="loc('TASKS_V2_REMINDERS_LIST_ACTION_REMOVE')"
					:disabled="isDeleting"
					@click="removeItem"
				>
					<BIcon v-hint="removeTooltip" :name="Outline.TRASHCAN" hoverable aria-hidden="true"/>
				</button>
			</div>
		</div>
		<Hint
			v-if="isRecipientsHintShown"
			:bindElement="$refs.recipients"
			:options="getRecipientsHintOptions()"
			@close="closeRecipientsHint"
		>
			<RecipientsHint :recipients/>
		</Hint>
		<ReminderSheet
			v-if="isSheetShown"
			:reminderId
			:sheetBindProps
			@close="isSheetShown = false"
		/>
	`
	});

	const ListItemSkeleton = ui_vue3.defineComponent({
		name: 'TasksRemindersListItemSkeleton',
		components: {
			BLine: ui_system_skeleton_vue.BLine
		},
		template: `
		<div
			class="tasks-field-reminders-row"
			role="row"
			aria-hidden="true"
			data-testid="tasks-reminders-list-item-skeleton"
		>
			<div class="tasks-field-reminders-column --via">
				<BLine :width="96" :height="20"/>
			</div>
			<div class="tasks-field-reminders-column --date">
				<BLine :width="200" :height="20"/>
			</div>
			<div class="tasks-field-reminders-column --recipients">
				<BLine :width="72" :height="20"/>
			</div>
		</div>
	`
	});

	const deleteButtonSelector = '[data-testid="tasks-reminders-delete-btn"]';
	const List = ui_vue3.defineComponent({
		name: 'TasksRemindersList',
		components: {
			ListHeader,
			ListItem,
			ListItemSkeleton
		},
		props: {
			numbers: {
				type: Number,
				required: true
			},
			loading: {
				type: Boolean,
				required: true
			},
			sheetBindProps: {
				type: Object,
				required: true
			}
		},
		setup() {
			return {
				taskId: ui_vue3.inject('taskId')
			};
		},
		computed: {
			remindersIds() {
				return this.$store.getters[`${tasks_v2_const.Model.Reminders}/getIds`](this.taskId, tasks_v2_core.Core.getParams().currentUser.id);
			},
			skeletonNumbers() {
				return Math.min(this.numbers, 10);
			}
		},
		watch: {
			loading(isLoading) {
				if (!isLoading) {
					ui_a11y.LiveAnnouncer.announce(this.loc('TASKS_V2_REMINDERS_LOADED_NOTICE'), 'polite');
				}
			}
		},
		methods: {
			async handleItemRemoved(removedIndex, reminderId, hadFocus) {
				const keptIndex = this.remindersIds.indexOf(reminderId);
				const isRowKept = keptIndex !== -1;
				ui_a11y.LiveAnnouncer.announce(this.loc(isRowKept ? 'TASKS_V2_REMINDERS_OCCURRENCE_REMOVED_NOTICE' : 'TASKS_V2_REMINDERS_REMOVED_NOTICE'), 'polite');
				if (!hadFocus) {
					return;
				}
				await this.$nextTick();
				const buttons = this.getDeleteButtons();
				const targetIndex = isRowKept ? keptIndex : removedIndex;
				const nextButton = buttons[Math.min(targetIndex, buttons.length - 1)];
				(nextButton ?? this.$refs.table).focus();
			},
			getDeleteButtons() {
				const table = this.$refs.table;
				return [...(table?.querySelectorAll(deleteButtonSelector) ?? [])];
			}
		},
		template: `
		<div
			class="tasks-field-reminders-list"
			role="table"
			ref="table"
			tabindex="-1"
			:aria-label="loc('TASKS_V2_REMINDERS_TITLE_SHEET')"
			:aria-busy="String(loading)"
			data-testid="tasks-reminders-list"
		>
			<div class="tasks-field-reminders-list-header" role="rowgroup">
				<ListHeader/>
			</div>
			<div class="tasks-field-reminders-list-content" role="rowgroup">
				<template v-if="loading">
					<ListItemSkeleton v-for="key in skeletonNumbers" :key/>
				</template>
				<template v-else v-for="(reminderId, index) in remindersIds" :key="reminderId">
					<ListItem
						:reminderId
						:sheetBindProps
						:onRemoved="(hadFocus) => handleItemRemoved(index, reminderId, hadFocus)"
					/>
				</template>
			</div>
		</div>
	`
	});

	const RemindersSheet$1 = ui_vue3.defineComponent({
		name: 'TasksRemindersSheet',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			BottomSheet: tasks_v2_component_elements_bottomSheet.BottomSheet,
			HeadlineMd: ui_system_typography_vue.HeadlineMd,
			List,
			UiButton: ui_vue3_components_button.Button,
			ReminderSheet: tasks_v2_component_fields_reminders.AsyncReminderSheet
		},
		props: {
			sheetBindProps: {
				type: Object,
				required: true
			}
		},
		emits: ['close'],
		setup() {
			return {
				task: ui_vue3.inject('task'),
				taskId: ui_vue3.inject('taskId'),
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize,
				ButtonIcon: ui_vue3_components_button.ButtonIcon,
				ButtonColor: ui_vue3_components_button.ButtonColor,
				Outline: ui_iconSet_api_vue.Outline
			};
		},
		data() {
			return {
				isLoading: true,
				isLoadError: false,
				isSheetShown: false,
				remindersNumberBeforeAdd: 0
			};
		},
		async mounted() {
			await this.load();
		},
		methods: {
			async load(force = false) {
				this.isLoading = true;
				this.isLoadError = false;
				try {
					await tasks_v2_provider_service_remindersService.remindersService.list(this.taskId, {
						force
					});
				} catch {
					this.isLoadError = true;
				} finally {
					this.isLoading = false;
				}
			},
			showAddSheet() {
				this.remindersNumberBeforeAdd = this.task.numberOfReminders;
				this.isSheetShown = true;
			},
			closeAddSheet() {
				this.isSheetShown = false;
				if (this.task.numberOfReminders > this.remindersNumberBeforeAdd) {
					ui_a11y.LiveAnnouncer.announce(this.loc('TASKS_V2_REMINDERS_ADDED_NOTICE'), 'polite');
				}
			}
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
	`
	});

	const RemindersSheet = RemindersSheet$1;

	exports.RemindersSheet = RemindersSheet;

})(this.BX.Tasks.V2.Component.Fields.Reminders = this.BX.Tasks.V2.Component.Fields.Reminders || {}, BX.Vue3.Components, BX.UI.System.Typography.Vue, BX.UI.IconSet, BX.UI.Accessibility, BX.Vue3, window, BX.Tasks.V2.Component.Elements, BX.Tasks.V2.Component.Fields, BX.Tasks.V2.Provider.Service, BX.Tasks.V2, BX.Tasks.V2.Const, BX, BX.Vue3.Directives, BX.UI.System.Chip.Vue, BX.UI.Dialogs, BX.Tasks.V2.Component.Elements, BX.Main, BX.Tasks.V2.Lib, BX.UI.System.Skeleton.Vue);
//# sourceMappingURL=list.bundle.js.map
