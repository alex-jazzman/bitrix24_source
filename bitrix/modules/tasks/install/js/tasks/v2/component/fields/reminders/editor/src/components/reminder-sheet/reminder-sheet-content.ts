import { Dom, Event, Reflection, Text, Type } from 'main.core';
import { type BaseEvent } from 'main.core.events';
import 'spotlight';

import { DatePicker, DatePickerEvent } from 'ui.date-picker';
import { SwitcherSize, type SwitcherOptions } from 'ui.switcher';
import { Button as UiButton, AirButtonStyle, ButtonSize } from 'ui.vue3.components.button';
import { defineComponent, inject, markRaw, type PropType } from 'ui.vue3';
import { Switcher } from 'ui.vue3.components.switcher';
import { ChipDesign } from 'ui.system.chip.vue';
import { BInput, InputDesign } from 'ui.system.input.vue';
import { BMenu, MenuItemDesign } from 'ui.system.menu.vue';
import { HeadlineMd, HeadlineSm, TextMd, TextSm } from 'ui.system.typography.vue';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';

import { Core } from 'tasks.v2.core';
import {
	EntitySelectorEntity,
	GroupType,
	Model,
	Option,
	RemindTo,
	RemindBy,
	RemindVia,
	ReplicationMonthlyType,
	ReplicationWeekDayIndex,
	ReplicationWeekDayNum,
} from 'tasks.v2.const';
import { EntitySelectorDialog, type Item } from 'tasks.v2.lib.entity-selector-dialog';
import { ahaMoments } from 'tasks.v2.lib.aha-moments';
import { analytics } from 'tasks.v2.lib.analytics';
import { calendar } from 'tasks.v2.lib.calendar';
import { timezone } from 'tasks.v2.lib.timezone';
import {
	RemindersMappers,
	remindersService,
	type ReminderClientError,
	type ReminderMutationOptions,
	type ReminderMutationScope,
	type ReminderOccurrencePatch,
	type ReminderSeriesPatch,
} from 'tasks.v2.provider.service.reminders-service';
import { type TaskModel } from 'tasks.v2.model.tasks';
import { type AnalyticsParams } from 'tasks.v2.application.task-card';
import {
	type ReminderModel,
	type ReminderRecipient,
	type ReminderRecurrence,
	type RemindBy as RemindByValue,
	type RemindVia as RemindViaValue,
} from 'tasks.v2.model.reminders';
import { Hint } from 'tasks.v2.component.elements.hint';
import {
	formatProfileDate,
	formatProfileTime,
	getProfileDate,
	getProfileTimeZone,
	normalizeProfileTimeZone,
	remindersMeta,
} from 'tasks.v2.component.fields.reminders';

import { showClearFutureExceptionsDialog, showScopeDialog } from '../scope-dialog/show-scope-dialog';
import { DeadlineIntervals } from './deadline-intervals/deadline-intervals';
import { RecurrenceSettings, createDefaultRecurrence } from './recurrence-settings/recurrence-settings';
import './reminder-sheet.css';

// The helper only keeps the shown/active state of the moment: the hint itself is drawn here.
export const recurringRemindersAha = {
	shouldShow: (key: string): boolean => ahaMoments.shouldShow(key),
	isActive: (key: string): boolean => ahaMoments.isActive(key),
	setActive: (key: string): void => ahaMoments.setActive(key),
	setShown: (key: string): void => ahaMoments.setShown(key),
	setInactive: (key: string): void => ahaMoments.setInactive(key),
};

type Pulsar = {
	show: () => void,
	close: () => void,
};

type PulsarOptions = {
	targetElement: HTMLElement,
	targetVertex: string,
	color: string,
};

type PulsarConstructor = new (options: PulsarOptions) => Pulsar;

type RecurringAhaOptions = {
	closeIcon: boolean,
	autoHide: boolean,
	offsetLeft: number,
	role: string,
	ariaLabel: string,
};

type DraftSnapshot = {
	recipients: ReminderRecipient[],
	remindBy: RemindByValue,
	remindVia: RemindViaValue,
	dateTs: number | null,
	deadlineIntervals: number[],
	recurrence: ReminderRecurrence | null,
};

type ReminderPatches = {
	seriesPatch: ReminderSeriesPatch,
	occurrencePatch: ReminderOccurrencePatch | null,
};

type ReminderSheetErrors = Partial<{
	recipients: string,
	deadlineIntervals: Record<number, string>,
	date: string,
	recurrenceStart: string,
	recurrencePeriod: string,
	recurrenceTime: string,
	recurrenceEnd: string,
}>;

type ErrorTarget = 'recipients' | 'deadline-intervals' | 'date' | 'period' | 'end' | 'repeat' | 'recurrence';

type FieldError = string | Record<number, string>;

type RecurrenceErrorSection = 'start' | 'period' | 'time' | 'end';
type RecurrenceErrorField = 'recurrenceStart' | 'recurrencePeriod' | 'recurrenceTime' | 'recurrenceEnd';

type RecurrenceErrors = Partial<Record<RecurrenceErrorSection, string>>;

type UserChip = {
	id: ReminderRecipient,
	design: string,
	text: string,
	withClear: boolean,
};

type ReminderMenuItem = {
	title: string,
	icon?: string,
	isSelected: boolean,
	design?: string,
	onClick: () => void,
};

type FieldTrigger = {
	ref: string,
	label: string,
	inputValue: string,
	haspopup: 'dialog' | 'menu',
	controls: string | null,
	isOpen: boolean,
	isExpanded: boolean,
	isDisabled: boolean,
	open: () => void,
	close: () => void,
};

type ReminderMenuOptions = {
	bindElement: HTMLElement,
	closeOnItemClick?: boolean,
	items: ReminderMenuItem[],
	targetContainer: HTMLElement,
};

type MenuFactory = () => ReminderMenuOptions;

type ReminderSheetContentSetup = {
	task: TaskModel,
	taskId: number,
	analytics: AnalyticsParams,
	cardType: string,
	embedded: boolean,
	AirButtonStyle: typeof AirButtonStyle,
	ButtonSize: typeof ButtonSize,
	Outline: typeof Outline,
	ChipDesign: typeof ChipDesign,
	InputDesign: typeof InputDesign,
	RemindBy: typeof RemindBy,
	remindersMeta: typeof remindersMeta,
	typeMenuId: string,
	viaMenuId: string,
	pickerPopupId: string,
};

type ReminderSheetContentData = {
	recipients: ReminderRecipient[],
	remindBy: RemindByValue,
	dateTs: number | null,
	deadlineIntervals: number[],
	remindVia: RemindViaValue,
	isRecurring: boolean,
	recurrence: ReminderRecurrence,
	isDialogShown: boolean,
	isPickerShown: boolean,
	isTypeMenuShown: boolean,
	isViaMenuShown: boolean,
	isSaving: boolean,
	isObsolete: boolean,
	errors: ReminderSheetErrors,
	saveError: string,
	blockingFormError: ReminderClientError | null,
	rebaseNotice: string,
	userPatch: DraftPatch | null,
	originalDraft: DraftSnapshot | null,
	dialog: EntitySelectorDialog | null,
	picker: DatePicker | null,
	dialogPopupId: string | null,
	mountedMenuIds: string[],
	triggerAriaObservers: MutationObserver[],
	isRecurringAhaShown: boolean,
	recurringAhaOffsetLeft: number,
	recurringAhaPulsar: Pulsar | null,
};

type DraftPatch = Partial<DraftSnapshot>;

type ReminderSwitcherOptions = Pick<SwitcherOptions, 'size' | 'useAirDesign'>;

type DatePickerSelectData = {
	date: Date,
};

type TimePickerSelectData = {
	hour: number,
	minute?: number,
};

type ErrorRecord = Record<string, unknown>;

type ParsedReminderError = {
	customData: ErrorRecord,
	field: string,
	message: string,
};

const remindByValues: RemindByValue[] = [RemindBy.Date, RemindBy.Deadline];
const remindViaValues: RemindViaValue[] = [RemindVia.Notification, RemindVia.Email];
const focusableSelector = 'input, button, [tabindex]:not([tabindex="-1"])';
const openKeys = new Set(['Enter', ' ', 'ArrowDown']);
const visibleLabelSelector = '.ui-system-input-label:not(.--error)';
const confirmClearExceptionsCode = 'TASK_REMINDER_CONFIRM_CLEAR_EXCEPTIONS';
const occurrenceNotFoundCode = 'TASK_REMINDER_OCCURRENCE_NOT_FOUND';

const recurrenceErrorFields: Record<RecurrenceErrorSection, RecurrenceErrorField> = {
	start: 'recurrenceStart',
	period: 'recurrencePeriod',
	time: 'recurrenceTime',
	end: 'recurrenceEnd',
};

// @vue/component
export const ReminderSheetContent = defineComponent({
	name: 'TasksReminderSheetContent',
	components: {
		BIcon,
		BInput,
		BMenu,
		DeadlineIntervals,
		HeadlineMd,
		HeadlineSm,
		Hint,
		RecurrenceSettings,
		Switcher,
		TextMd,
		TextSm,
		UiButton,
	},
	props: {
		reminderId: {
			type: [Number, String],
			required: true,
		},
		close: {
			type: Function as PropType<() => void>,
			required: true,
		},
		isSheetOpened: {
			type: Boolean,
			default: false,
		},
	},
	setup(): ReminderSheetContentSetup
	{
		return {
			task: inject<TaskModel>('task') as TaskModel,
			taskId: inject<number>('taskId') as number,
			analytics: inject<AnalyticsParams>('analytics') as AnalyticsParams,
			cardType: inject<string>('cardType') as string,
			embedded: inject<boolean>('embedded', false),
			AirButtonStyle,
			ButtonSize,
			Outline,
			ChipDesign,
			InputDesign,
			RemindBy,
			remindersMeta,
			typeMenuId: `tasks-reminder-type-menu-${Text.getRandom()}`,
			viaMenuId: `tasks-reminder-via-menu-${Text.getRandom()}`,
			pickerPopupId: `tasks-reminder-picker-${Text.getRandom()}`,
		};
	},
	data(): ReminderSheetContentData
	{
		return {
			recipients: [RemindTo.Responsible],
			remindBy: RemindBy.Date,
			dateTs: null,
			deadlineIntervals: [0],
			remindVia: RemindVia.Notification,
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
			recurringAhaPulsar: null,
		};
	},
	computed: {
		reminder(): ReminderModel | null
		{
			return this.$store.getters[`${Model.Reminders}/getById`](this.reminderId) ?? null;
		},
		isSeries(): boolean
		{
			return Boolean(this.reminder?.recurrence);
		},
		isLegacyReadOnly(): boolean
		{
			return this.reminder?.compatibilityMode === 'legacyReadOnly';
		},
		// A reminder of the old format is either read-only by its mode or still carries the raw rule the
		// new format cannot describe: the server hands a repetition rule to neither of them.
		isLegacyReminder(): boolean
		{
			return this.isLegacyReadOnly || Boolean(this.reminder?.rrule);
		},
		isNewSeries(): boolean
		{
			return this.isRecurring && !this.reminder?.series && !this.isLegacyReadOnly;
		},
		// Repetition belongs to a reminder by date and stays the editor's to decide wherever the new
		// format reaches: a draft, a live series, and a stored single reminder the server turns into one.
		showRepeatSwitcher(): boolean
		{
			return this.remindBy === RemindBy.Date && (this.isSeries || !this.isLegacyReminder);
		},
		switcherOptions(): ReminderSwitcherOptions
		{
			return {
				size: SwitcherSize.medium,
				useAirDesign: true,
			};
		},
		recurringAhaOptions(): RecurringAhaOptions
		{
			return {
				closeIcon: true,
				// The hint shows itself, so an autoHide one would be spent by any click in the sheet.
				autoHide: false,
				// The angle of a popup ends up at bindElement.left + offsetLeft, and the hint binds to
				// the whole button: only the measured offset walks the tip on to the switcher inside it.
				offsetLeft: this.recurringAhaOffsetLeft,
				// Announced as a live status region: it must not take focus away from the sheet.
				role: 'status',
				ariaLabel: this.loc('TASKS_V2_REMINDERS_AHA_TITLE'),
			};
		},
		before(): number | null
		{
			return this.remindBy === RemindBy.Deadline ? this.deadlineIntervals[0] : null;
		},
		loadedReminderIds(): Array<number | string>
		{
			return this.$store.getters[`${Model.Reminders}/getIds`](
				this.taskId,
				Core.getParams().currentUser.id,
			);
		},
		// the server keeps a deadline interval unique per task and owner, and the list of the task is
		// already in the store, so the conflict is nameable at the field instead of a doomed request
		occupiedDeadlineIntervals(): number[]
		{
			return this.$store.getters[`${Model.Reminders}/getByIds`](this.loadedReminderIds)
				.filter((reminder: ReminderModel) => {
					return reminder.id !== this.reminderId
						&& reminder.remindBy === RemindBy.Deadline
						&& isFiniteNumber(reminder.before);
				})
				.map((reminder: ReminderModel) => reminder.before);
		},
		typeMenuOptions(): MenuFactory
		{
			return (): ReminderMenuOptions => ({
				bindElement: (this.$refs.type as { $el: HTMLElement }).$el,
				closeOnItemClick: false,
				items: remindByValues.map((remindBy: RemindByValue) => {
					const isDisabled = remindBy === RemindBy.Deadline && this.task.deadlineTs <= 0;

					return {
						title: remindersMeta.by[remindBy],
						isSelected: remindBy === this.remindBy,
						design: isDisabled ? MenuItemDesign.Disabled : MenuItemDesign.Default,
						onClick: (): void => {
							if (!isDisabled)
							{
								this.remindBy = remindBy;
								this.isRecurring = false;
								this.isTypeMenuShown = false;
								this.clearErrors();
							}
						},
					};
				}),
				targetContainer: document.body,
			});
		},
		viaMenuOptions(): MenuFactory
		{
			return (): ReminderMenuOptions => ({
				bindElement: (this.$refs.via as { $el: HTMLElement }).$el,
				items: remindViaValues.map((remindVia: RemindViaValue) => ({
					title: remindersMeta.via[remindVia].title,
					icon: remindersMeta.via[remindVia].icon,
					isSelected: remindVia === this.remindVia,
					onClick: (): void => {
						this.remindVia = remindVia;
					},
				})),
				targetContainer: document.body,
			});
		},
		usersChips(): UserChip[]
		{
			return this.recipients.map((id: ReminderRecipient) => ({
				id,
				design: ChipDesign.Tinted,
				text: remindersMeta.to[id].title,
				withClear: !this.isLegacyReadOnly,
			}));
		},
		title(): string
		{
			return this.reminderId
				? this.loc('TASKS_V2_REMINDERS_UPDATE_SHEET')
				: this.loc('TASKS_V2_REMINDERS_ADD_SHEET');
		},
		// The rule the draft would be saved with: a switched off repetition keeps its last edited
		// shape in the form, but the reminder it describes no longer repeats.
		draftRecurrence(): ReminderRecurrence | null
		{
			return this.isRecurring ? this.recurrence : null;
		},
		// Every edit is measured against the reminder the editor opened on, whether that reminder
		// repeats already or not: a stored single reminder the user turns into a series owns no rule
		// yet, and switching the repetition on is its edit to carry.
		hasRuleChanges(): boolean
		{
			return !isEqual(this.draftRecurrence, this.originalDraft?.recurrence);
		},
		// A reminder counted from the deadline has no date field at all, so the date the draft still
		// carries is not an edit: the moment it fires at comes from the interval instead.
		hasOccurrenceChanges(): boolean
		{
			return this.remindBy !== RemindBy.Deadline && this.dateTs !== this.originalDraft?.dateTs;
		},
		hasSharedChanges(): boolean
		{
			return this.hasRecipientChanges || this.hasViaChanges;
		},
		hasRecipientChanges(): boolean
		{
			return !isEqual([...this.recipients].sort(), [...(this.originalDraft?.recipients ?? [])].sort());
		},
		hasViaChanges(): boolean
		{
			return this.remindVia !== this.originalDraft?.remindVia;
		},
		// The interval belongs to the deadline type the same way the rule belongs to the date one, so
		// both travel as one edit: an interval without its type would be reapplied against nothing.
		hasTypeChanges(): boolean
		{
			return this.remindBy !== this.originalDraft?.remindBy
				|| !isEqual(this.deadlineIntervals, this.originalDraft?.deadlineIntervals);
		},
		clearsRecurrence(): boolean
		{
			return this.isSeries && !this.isRecurring;
		},
		// A dropped repetition turns the series into the reminder its nearest repetition holds, so
		// moving that date belongs to the same edit instead of competing with it.
		hasScopeConflict(): boolean
		{
			return this.isSeries && !this.clearsRecurrence && this.hasRuleChanges && this.hasOccurrenceChanges;
		},
		hasSeriesChanges(): boolean
		{
			return this.hasRuleChanges || this.hasOccurrenceChanges || this.hasSharedChanges;
		},
		hasOccurrenceId(): boolean
		{
			return Type.isStringFilled(this.reminder?.series?.nextOccurrence?.occurrenceId);
		},
		canSubmit(): boolean
		{
			return !this.isSaving
				&& !this.blockingFormError
				&& !this.isLegacyReadOnly
				&& this.task.rights.reminder;
		},
		canRecoverConflict(): boolean
		{
			return this.blockingFormError?.customData.recoveryAction === 'reloadAndReapply';
		},
		recurrenceErrors(): RecurrenceErrors
		{
			return {
				start: this.errors.recurrenceStart,
				period: this.errors.recurrencePeriod,
				time: this.errors.recurrenceTime,
				end: this.errors.recurrenceEnd,
			};
		},
		dateFieldLabel(): string
		{
			if (!this.isRecurring)
			{
				return this.loc('TASKS_V2_REMINDERS_REMIND_BY_DATE_TITLE');
			}

			return this.isNewSeries
				? this.loc('TASKS_V2_REMINDERS_RECURRENCE_FIRST_REMINDER')
				: this.loc('TASKS_V2_REMINDERS_RECURRENCE_NEXT_OCCURRENCE');
		},
		dateFieldError(): string | undefined
		{
			return this.isNewSeries ? this.firstReminderError : this.errors.date;
		},
		isDateFieldDisabled(): boolean
		{
			return this.isLegacyReadOnly
				|| (Boolean(this.reminder?.series) && !this.hasOccurrenceId);
		},
		// Only a series that still repeats owes its type to the rule: once the repetition is dropped
		// the reminder is a single one again, and its type is as free as the one of a new reminder.
		isTypeFieldDisabled(): boolean
		{
			return this.isLegacyReadOnly || (this.isSeries && !this.clearsRecurrence);
		},
		// Dropping the repetition leaves the nearest one as the final reminder, so a series that has
		// no nearest repetition has nothing to leave behind and keeps the switcher locked.
		isRepeatSwitcherDisabled(): boolean
		{
			return this.isLegacyReadOnly || (this.isSeries && !this.hasOccurrenceId);
		},
		canClearDateField(): boolean
		{
			return !this.isRecurring && (this.dateTs ?? 0) > 0;
		},
		firstReminderError(): string | undefined
		{
			return this.errors.recurrenceStart ?? this.errors.recurrenceTime ?? this.errors.date;
		},
		triggers(): FieldTrigger[]
		{
			return [
				{
					ref: 'recipient',
					label: this.loc('TASKS_V2_REMINDERS_RECIPIENT'),
					inputValue: '',
					haspopup: 'dialog',
					controls: this.dialogPopupId,
					isOpen: this.isDialogShown,
					isExpanded: this.isDialogShown,
					isDisabled: this.isLegacyReadOnly,
					open: (): void => this.openFromTrigger('recipient', this.showDialog),
					close: (): void => this.dialog?.hide(),
				},
				{
					ref: 'type',
					label: this.loc('TASKS_V2_REMINDERS_TYPE'),
					inputValue: remindersMeta.by[this.remindBy],
					haspopup: 'menu',
					controls: this.typeMenuId,
					isOpen: this.isTypeMenuShown,
					isExpanded: this.isMenuMounted(this.typeMenuId),
					isDisabled: this.isTypeFieldDisabled,
					open: (): void => this.showTypeMenu(),
					close: (): void => {
						this.isTypeMenuShown = false;
					},
				},
				{
					ref: 'date',
					label: this.dateFieldLabel,
					inputValue: this.formatDate(this.dateTs),
					haspopup: 'dialog',
					controls: this.pickerPopupId,
					isOpen: this.isPickerShown,
					isExpanded: this.isPickerShown,
					isDisabled: this.isDateFieldDisabled,
					open: (): void => this.openFromTrigger('date', this.showPicker),
					close: (): void => this.picker?.hide(),
				},
				{
					ref: 'via',
					label: this.loc('TASKS_V2_REMINDERS_SEND_VIA'),
					inputValue: remindersMeta.via[this.remindVia].title,
					haspopup: 'menu',
					controls: this.viaMenuId,
					isOpen: this.isViaMenuShown,
					isExpanded: this.isMenuMounted(this.viaMenuId),
					isDisabled: this.isLegacyReadOnly,
					open: (): void => this.showViaMenu(),
					close: (): void => {
						this.isViaMenuShown = false;
					},
				},
			];
		},
	},
	watch: {
		// The sheet body renders through a slot, so the component's own updated() hook
		// is not guaranteed to run; post-flush watchers sync after the DOM settles.
		triggers: {
			handler(): void
			{
				this.syncAria();
			},
			flush: 'post',
		},
		isRecurring(isRecurring: boolean): void
		{
			this.updateSheetAppearance(isRecurring);
		},
		showRepeatSwitcher(showRepeatSwitcher: boolean): void
		{
			if (showRepeatSwitcher)
			{
				this.tryShowRecurringAha();

				return;
			}

			// The hint points at the switcher: once the target is gone, its moment is over.
			this.closeRecurringAha();
		},
		isSheetOpened(): void
		{
			this.tryShowRecurringAha();
		},
	},
	created(): void
	{
		this.recurrence = createDefaultRecurrence(this.task.deadlineTs);
		this.applyReminder(this.reminder);
		this.originalDraft = this.createDraftSnapshot();
		void this.loadTaskReminders();
	},
	mounted(): void
	{
		this.updateSheetAppearance(this.isRecurring);
		this.tryShowRecurringAha();

		this.syncAria();
		this.observeTriggerAria();

		// main.popup closes the sheet from a capture-phase keyup listener on the document,
		// so an Escape that only dismisses a dropdown has to be claimed earlier: capture at
		// the window always runs before capture at the document, whatever the bind order.
		Event.bind(window, 'keyup', this.handleWindowKeyUp, true);
	},
	beforeUnmount(): void
	{
		this.updateSheetAppearance(false);
		this.destroyRecurringAhaPulsar();
		this.picker?.destroy();
		this.dialog?.destroy();

		this.triggerAriaObservers.forEach((observer: MutationObserver) => observer.disconnect());
		Event.unbind(window, 'keyup', this.handleWindowKeyUp, true);
	},
	methods: {
		// The rule is a calendar one of the series zone; the moments the form shows follow the deadline.
		getRecurrenceTimeZone(): string
		{
			const recurrenceTimeZone = this.isRecurring ? this.recurrence.timeZoneId : null;

			return Type.isStringFilled(recurrenceTimeZone)
				? normalizeProfileTimeZone(recurrenceTimeZone)
				: getProfileTimeZone();
		},
		updateSheetAppearance(isRecurring: boolean): void
		{
			const sheet = (this.$refs.sheet as HTMLElement | undefined)
				?.closest('.tasks-bottom-sheet-reminder-content');
			if (sheet instanceof HTMLElement)
			{
				Dom.toggleClass(sheet, '--recurring', isRecurring);
			}
		},
		applyReminder(reminder: ReminderModel | null): void
		{
			if (!reminder)
			{
				return;
			}

			this.recipients = reminder.recipients?.length
				? [...reminder.recipients]
				: [reminder.recipient ?? RemindTo.Responsible];
			this.remindBy = reminder.remindBy ?? RemindBy.Date;
			this.remindVia = reminder.remindVia ?? RemindVia.Notification;
			this.isRecurring = Boolean(reminder.recurrence);
			this.recurrence = reminder.recurrence ? clone(reminder.recurrence) : this.recurrence;
			this.dateTs = reminder.series?.nextOccurrence?.effectiveTs ?? reminder.nextRemindTs;
			if (this.isNewSeries && !isFiniteNumber(this.dateTs))
			{
				this.dateTs = this.recurrenceStartTs();
			}

			if (reminder.remindBy === RemindBy.Deadline)
			{
				this.deadlineIntervals = [
					reminder.before ?? this.task.deadlineTs - (reminder.nextRemindTs ?? 0),
				];
			}
		},
		// Opened straight from the field, the editor is the first thing to need the reminders of the
		// task, so it reads them itself. A reload here must stay conditional: the read replaces the
		// whole collection, and the editor opened from a row of the list would unmount with its row.
		async loadTaskReminders(): Promise<void>
		{
			if (this.loadedReminderIds.length > 0)
			{
				return;
			}

			await remindersService.list(this.taskId).catch(() => null);
		},
		createDraftSnapshot(): DraftSnapshot
		{
			return {
				recipients: [...this.recipients],
				remindBy: this.remindBy,
				remindVia: this.remindVia,
				dateTs: this.dateTs,
				deadlineIntervals: [...this.deadlineIntervals],
				recurrence: clone(this.draftRecurrence),
			};
		},
		async save(): Promise<void>
		{
			if (!this.canSubmit)
			{
				return;
			}

			this.clearErrors();
			if (!this.validateDraft())
			{
				await this.$nextTick();
				this.focusFirstError();

				return;
			}

			this.isSaving = true;

			try
			{
				let isSaved = true;
				if (this.reminderId)
				{
					isSaved = await this.updateReminder();
				}
				else
				{
					await this.addReminders();
				}

				if (isSaved)
				{
					this.close();
				}
			}
			catch (error)
			{
				await this.applyError(error);
			}
			finally
			{
				this.isSaving = false;
			}
		},
		async addReminders(): Promise<void>
		{
			const reminders = this.remindBy === RemindBy.Deadline
				? this.deadlineIntervals.map((before: number, index: number) => this.createReminder(before, `tmp${Date.now()}-${index}`))
				: [this.createReminder(null, `tmp${Date.now()}`)];

			try
			{
				await (reminders.length === 1
					? remindersService.add(reminders[0])
					: remindersService.addMany(this.taskId, reminders));
			}
			catch (error)
			{
				this.sendAnalytics(false);

				throw error;
			}

			this.sendAnalytics(true);
		},
		sendAnalytics(isSuccess: boolean): void
		{
			const group = this.$store.getters[`${Model.Groups}/getById`](this.task.groupId);

			analytics.sendReminderAdd(this.analytics, {
				cardType: this.cardType,
				embedded: this.embedded,
				isSuccess,
				taskId: this.taskId,
				viewersCount: this.task.auditorsIds?.length ?? 0,
				coexecutorsCount: this.task.accomplicesIds?.length ?? 0,
				collabId: group?.type === GroupType.Collab ? group.id : null,
			});
		},
		async updateReminder(): Promise<boolean>
		{
			const reminder = this.createReminder(this.before, this.reminderId);

			if (!this.isSeries)
			{
				await remindersService.update(reminder);

				return true;
			}

			if (!this.hasSeriesChanges)
			{
				return true;
			}

			const options = await this.createRecurringMutationOptions();
			if (!options)
			{
				return false;
			}

			this.userPatch = this.createUserPatch();

			return this.updateSeries(reminder, options);
		},
		async updateSeries(reminder: ReminderModel, options: ReminderMutationOptions): Promise<boolean>
		{
			try
			{
				await remindersService.update(reminder, options);

				return true;
			}
			catch (error)
			{
				// hasPendingExceptions travels with the loaded series and goes stale once the series is
				// edited elsewhere, so the server still asks for a confirmation the editor never showed
				if (!hasErrorCode(error, confirmClearExceptionsCode))
				{
					throw error;
				}
			}

			const isConfirmed = await showClearFutureExceptionsDialog();
			if (!isConfirmed)
			{
				return false;
			}

			await remindersService.update(reminder, { ...options, confirmClearFutureExceptions: true });

			return true;
		},
		async createRecurringMutationOptions(): Promise<ReminderMutationOptions | null>
		{
			let seriesPatch: ReminderSeriesPatch = this.createSeriesPatch();
			let occurrencePatch: ReminderOccurrencePatch | null = null;
			const occurrenceId = this.reminder?.series?.nextOccurrence?.occurrenceId;
			const nextRemindTs = this.dateTs;

			if (this.hasOccurrenceChanges)
			{
				if (nextRemindTs === null)
				{
					return null;
				}

				if (!Type.isStringFilled(occurrenceId))
				{
					return this.recoverGoneOccurrence();
				}

				occurrencePatch = { occurrenceId, nextRemindTs };
			}

			const recipientScope = await this.selectChangedFieldScope('recipients');
			if (recipientScope === null)
			{
				return null;
			}

			const withRecipients = this.routePatchField(
				seriesPatch,
				occurrencePatch,
				recipientScope,
				'recipients',
				[...this.recipients],
			);
			if (!withRecipients)
			{
				return this.recoverGoneOccurrence();
			}

			({ seriesPatch, occurrencePatch } = withRecipients);

			const viaScope = await this.selectChangedFieldScope('remindVia');
			if (viaScope === null)
			{
				return null;
			}

			const withVia = this.routePatchField(
				seriesPatch,
				occurrencePatch,
				viaScope,
				'remindVia',
				this.remindVia,
			);
			if (!withVia)
			{
				return this.recoverGoneOccurrence();
			}

			({ seriesPatch, occurrencePatch } = withVia);

			const confirmation = await this.confirmRecurringMutation(seriesPatch);
			if (!confirmation.confirmed)
			{
				return null;
			}

			return {
				...(Object.keys(seriesPatch).length > 0 ? { seriesPatch } : {}),
				...(occurrencePatch ? { occurrencePatch } : {}),
				expectedSeriesVersion: this.reminder?.series?.version,
				confirmClearFutureExceptions: confirmation.clearFutureExceptions,
			};
		},
		// The occurrence the scope was chosen against is gone from the store, so nothing in the draft
		// can be addressed to it: the editor recovers the same way it does when the server reports it
		// gone, keeping the edit instead of dropping it or widening it to the whole series.
		async recoverGoneOccurrence(): Promise<null>
		{
			this.userPatch = this.createUserPatch();
			await this.rebaseOnCanonicalSeries();

			return null;
		},
		createSeriesPatch(): ReminderSeriesPatch
		{
			if (!this.hasRuleChanges)
			{
				return {};
			}

			return {
				remindBy: this.remindBy,
				before: this.before,
				recurrence: clone(this.draftRecurrence),
			};
		},
		async selectChangedFieldScope(
			field: 'recipients' | 'remindVia',
		): Promise<ReminderMutationScope | false | null>
		{
			const isChanged = field === 'recipients' ? this.hasRecipientChanges : this.hasViaChanges;
			if (!isChanged)
			{
				return false;
			}

			// once the rule is dropped, the nearest repetition and the series are the same reminder
			if (this.clearsRecurrence)
			{
				return 'series';
			}

			return showScopeDialog({
				action: 'update',
				...getSharedFieldScopeAvailability({ hasOccurrenceId: this.hasOccurrenceId }),
			});
		},
		routePatchField(
			seriesPatch: ReminderSeriesPatch,
			occurrencePatch: ReminderOccurrencePatch | null,
			scope: ReminderMutationScope | false,
			field: 'recipients' | 'remindVia',
			value: ReminderRecipient[] | RemindViaValue,
		): ReminderPatches | null
		{
			if (scope === 'series')
			{
				return {
					seriesPatch: { ...seriesPatch, [field]: value },
					occurrencePatch,
				};
			}

			if (scope === 'occurrence')
			{
				const occurrenceId = occurrencePatch?.occurrenceId
					?? this.reminder?.series?.nextOccurrence?.occurrenceId;
				if (!Type.isStringFilled(occurrenceId))
				{
					return null;
				}

				return {
					seriesPatch,
					occurrencePatch: {
						...occurrencePatch,
						occurrenceId,
						[field]: value,
					},
				};
			}

			return { seriesPatch, occurrencePatch };
		},
		async confirmRecurringMutation(
			seriesPatch: ReminderSeriesPatch,
		): Promise<{ confirmed: boolean, clearFutureExceptions: boolean }>
		{
			// a dropped rule dissolves the series, so there is no scope left to choose between
			if (
				!this.clearsRecurrence
				&& !this.hasSharedChanges
				&& this.hasRuleChanges !== this.hasOccurrenceChanges
			)
			{
				const scope = await showScopeDialog({
					action: 'update',
					...getScopeAvailability({
						hasRuleChanges: this.hasRuleChanges,
						hasOccurrenceChanges: this.hasOccurrenceChanges,
						hasOccurrenceId: this.hasOccurrenceId,
					}),
				});
				if (!scope)
				{
					return { confirmed: false, clearFutureExceptions: false };
				}
			}

			if (Object.keys(seriesPatch).length === 0 || !this.reminder?.series?.hasPendingExceptions)
			{
				return { confirmed: true, clearFutureExceptions: false };
			}

			const clearFutureExceptions = await showClearFutureExceptionsDialog();

			return { confirmed: clearFutureExceptions, clearFutureExceptions };
		},
		createReminder(before: number | null, id: number | string): ReminderModel
		{
			return {
				...this.reminder,
				id,
				taskId: this.taskId,
				userId: Core.getParams().currentUser.id,
				nextRemindTs: this.getNextRemindTs(before),
				remindBy: this.remindBy,
				remindVia: this.remindVia,
				recipient: this.recipients[0],
				recipients: [...this.recipients],
				before,
				recurrence: clone(this.draftRecurrence),
				...(this.reminder?.series ? { series: clone(this.reminder.series) } : {}),
			} as ReminderModel;
		},
		getNextRemindTs(before: number | null): number | null
		{
			if (this.isRecurring)
			{
				return this.isSeries ? this.dateTs : null;
			}

			return this.remindBy === RemindBy.Date ? this.dateTs : this.task.deadlineTs - (before ?? 0);
		},
		triggerEl(ref: string): HTMLElement | null
		{
			return (this.$refs[ref] as { $el?: HTMLElement } | undefined)?.$el ?? null;
		},
		openFromTrigger(ref: string, show: (event: { currentTarget: HTMLElement }) => void): void
		{
			const node = this.triggerEl(ref);
			if (node)
			{
				show({ currentTarget: node });
			}
		},
		/**
		 * BMenu snapshots aria-expanded of its bind element when it mounts and puts that
		 * snapshot back when it is destroyed, so a trigger that already reads "true" while
		 * the menu is mounting gets "true" handed back onto the closed combobox and keeps
		 * it. A menu trigger may therefore report itself expanded only from the moment its
		 * menu is really mounted, never from the flag that mounts it.
		 */
		isMenuMounted(menuId: string): boolean
		{
			return this.mountedMenuIds.includes(menuId);
		},
		handleMenuMounted(menuId: string): void
		{
			this.mountedMenuIds = [...this.mountedMenuIds, menuId];
		},
		handleMenuUnmounted(menuId: string): void
		{
			this.mountedMenuIds = this.mountedMenuIds.filter((id: string) => id !== menuId);
		},
		/**
		 * A closed menu hands the aria-expanded it snapshotted on open back to the trigger
		 * once its popup is destroyed, past the closing animation. By then the trigger may
		 * already own a newer menu, so what it reports is whatever the gone menu remembered:
		 * the state is written again here, whoever overwrote it and whenever. Only a menu
		 * keeps such a snapshot, so the dialog and the picker triggers need no watching.
		 */
		observeTriggerAria(): void
		{
			const menuRefs = this.triggers
				.filter((trigger: FieldTrigger) => trigger.haspopup === 'menu')
				.map((trigger: FieldTrigger) => trigger.ref);

			this.triggerAriaObservers = menuRefs.reduce((observers: MutationObserver[], ref: string) => {
				const node = this.triggerEl(ref);
				if (!node)
				{
					return observers;
				}

				const observer = markRaw(new MutationObserver(() => {
					const trigger = this.triggers.find((item: FieldTrigger) => item.ref === ref);
					if (trigger && node.getAttribute('aria-expanded') !== String(trigger.isExpanded))
					{
						this.syncAria();
					}
				}));

				observer.observe(node, { attributeFilter: ['aria-expanded'] });

				return [...observers, observer];
			}, []);
		},
		/**
		 * The trigger is the input wrapper, not the inner input: BInput blurs the input
		 * on focus in the clickable mode, so a tab stop on it swallows the focus.
		 *
		 * A combobox reads its value off the text of its own subtree, so whatever is not
		 * the value has to leave the accessibility tree: the visible label would repeat
		 * the name in place of the value, and an input showing nothing adds its name on
		 * top of that. The recipient input is always empty - its value is the chips.
		 */
		syncAria(): void
		{
			for (const trigger of this.triggers)
			{
				const node = this.triggerEl(trigger.ref);
				const input = node?.querySelector('input');
				if (!node || !input)
				{
					continue;
				}

				const isInteractive = !trigger.isDisabled;

				Dom.attr(node, 'role', 'combobox');
				Dom.attr(node, 'aria-label', trigger.label);
				Dom.attr(node, 'aria-haspopup', trigger.haspopup);
				Dom.attr(node, 'aria-expanded', String(trigger.isExpanded));
				Dom.attr(node, 'aria-controls', trigger.isExpanded ? trigger.controls : null);
				Dom.attr(node, 'aria-disabled', trigger.isDisabled ? 'true' : null);
				Dom.attr(node, 'tabindex', isInteractive ? '0' : null);
				Dom.attr(node.querySelector<HTMLElement>(visibleLabelSelector), 'aria-hidden', 'true');
				Dom.attr(input, 'tabindex', isInteractive ? '-1' : null);
				Dom.attr(input, 'aria-hidden', trigger.inputValue ? null : 'true');
			}
		},
		handleTriggerKeydown(event: KeyboardEvent, ref: string): void
		{
			if (!openKeys.has(event.key))
			{
				return;
			}

			const trigger = this.triggers.find((item: FieldTrigger) => item.ref === ref);
			if (!trigger || trigger.isDisabled)
			{
				return;
			}

			// Neither BMenu nor the open picker takes arrow navigation from here, so ArrowDown
			// has nothing to move: cancelling the page default would leave the key doing nothing.
			if (trigger.isOpen && event.key === 'ArrowDown')
			{
				return;
			}

			event.preventDefault();

			if (trigger.isOpen)
			{
				trigger.close();

				return;
			}

			trigger.open();
		},
		handleWindowKeyUp(event: KeyboardEvent): void
		{
			if (event.key !== 'Escape')
			{
				return;
			}

			const trigger = this.triggers.find((item: FieldTrigger) => item.isOpen);
			if (!trigger)
			{
				return;
			}

			event.stopImmediatePropagation();
			trigger.close();
		},
		showDialog({ currentTarget }: { currentTarget: HTMLElement }): void
		{
			if (this.isLegacyReadOnly)
			{
				return;
			}

			this.isDialogShown = true;
			this.dialog ??= markRaw(this.createDialog());
			const ids = this.recipients.map((id: ReminderRecipient) => [
				EntitySelectorEntity.ReminderRecipient,
				id,
			]);
			// @ts-expect-error ItemId excludes string IDs although the base selector supports them.
			this.dialog.selectItemsByIds(ids);
			this.dialog.showTo(currentTarget);
		},
		createDialog(): EntitySelectorDialog
		{
			const entityId = EntitySelectorEntity.ReminderRecipient;
			const dialog = new EntitySelectorDialog({
				targetNode: document.body,
				width: 400,
				height: 240,
				dropdownMode: true,
				multiple: true,
				entities: [{ id: entityId }],
				items: remindersMeta.recipientOrder.map((id: ReminderRecipient) => ({
					id,
					entityId,
					title: remindersMeta.to[id].title,
					avatarOptions: {
						icon: remindersMeta.to[id].icon,
						iconColor: 'var(--ui-color-accent-main-primary)',
						bgColor: 'var(--ui-color-accent-soft-blue-2)',
					},
					tabs: ['recents'],
				})),
				events: {
					'Item:onSelect': this.syncRecipients,
					'Item:onDeselect': this.syncRecipients,
				},
			});

			// The popupOptions whitelist of ui.entity-selector drops id, so the popup names
			// itself; getPopup() builds it here and its node carries that id from then on.
			const popup = dialog.getPopup();
			this.dialogPopupId = popup.getId();

			popup.subscribe('onClose', (): void => {
				this.isDialogShown = false;
			});

			return dialog;
		},
		syncRecipients(): void
		{
			this.recipients = (this.dialog?.getSelectedItems() ?? [])
				.map((item: Item) => item.getId())
				.filter((id: string | number) => isReminderRecipient(id));
		},
		handleUserClear(chip: UserChip): void
		{
			this.recipients = this.recipients.filter((id: ReminderRecipient) => id !== chip.id);
		},
		showTypeMenu(): void
		{
			if (!this.isTypeFieldDisabled)
			{
				this.isTypeMenuShown = true;
			}
		},
		showViaMenu(): void
		{
			if (!this.isLegacyReadOnly)
			{
				this.isViaMenuShown = true;
			}
		},
		showPicker({ currentTarget }: { currentTarget: HTMLElement }): void
		{
			if (this.isDateFieldDisabled)
			{
				return;
			}

			this.picker ??= markRaw(this.createPicker());
			this.picker.setTargetNode(currentTarget);
			this.picker.show();
		},
		createPicker(): DatePicker
		{
			const picker = new DatePicker({
				targetNode: document.body,
				selectionMode: 'single',
				...(this.dateTs ? { selectedDates: [getShownDate(this.dateTs)] } : {}),
				enableTime: true,
				defaultTime: calendar.dayStartTime,
				events: {
					[DatePickerEvent.SELECT]: (event: BaseEvent) => {
						const { date } = event.getData() as DatePickerSelectData;
						if (this.dateTs && isSameShownWallTime(date, this.dateTs))
						{
							return;
						}

						const wallTs = Date.UTC(
							date.getUTCFullYear(),
							date.getUTCMonth(),
							date.getUTCDate(),
							date.getUTCHours(),
							date.getUTCMinutes(),
						);
						this.dateTs = timezone.getTimestampFromLocalTime(wallTs);
						if (this.isNewSeries)
						{
							this.applyDateToRecurrence(this.dateTs);
						}
					},
					onShow: (): void => {
						this.isPickerShown = true;
					},
					onHide: (): void => {
						this.isPickerShown = false;
					},
				},
				popupOptions: {
					id: this.pickerPopupId,
					animation: 'fading',
					targetContainer: document.body,
				},
			});

			picker.getPicker('day')?.subscribe('onSelect', () => picker.hide());

			let selectedHour: number | null = null;
			picker.getPicker('time')?.subscribe('onSelect', (event: BaseEvent) => {
				const { hour, minute } = event.getData() as TimePickerSelectData;
				if (Number.isInteger(minute) || hour === selectedHour)
				{
					picker.hide();
				}

				selectedHour = hour;
			});

			return picker;
		},
		handleDateClear(): void
		{
			if (this.dateTs)
			{
				this.picker?.deselectDate(getShownDate(this.dateTs));
			}
			this.dateTs = null;
		},
		formatDate(timestamp: number | null): string
		{
			return timestamp ? calendar.formatDateTime(timestamp) : '';
		},
		toggleRecurring(): void
		{
			if (this.isRepeatSwitcherDisabled)
			{
				return;
			}

			this.isRecurring = !this.isRecurring;
			// the switcher rewrites the date field and the set of shown fields, so the complaints
			// collected for the previous shape no longer describe the form
			this.clearErrors();
			// A switched off repetition keeps its rule in the form, and the form opens with the default
			// one, so repeating again continues the schedule the form holds instead of dropping it. Only
			// the start of that schedule follows the date field, and a series has its nearest repetition
			// there rather than the start of its rule.
			if (!this.isRecurring || this.isSeries)
			{
				return;
			}

			this.syncNewSeriesStart();
		},
		// A promoted reminder keeps its start in the rule alone, and the date field is where the user
		// reads it: the field leads while it holds a date and follows the rule when it does not.
		syncNewSeriesStart(): void
		{
			if (isFiniteNumber(this.dateTs))
			{
				this.applyDateToRecurrence(this.dateTs);
			}
			else
			{
				this.dateTs = this.recurrenceStartTs();
			}
		},
		applyDateToRecurrence(dateTs: number): void
		{
			const date = getProfileDate(dateTs, this.getRecurrenceTimeZone());

			this.recurrence = {
				...this.recurrence,
				startDate: formatProfileDate(date),
				time: formatProfileTime(date),
			};
		},
		recurrenceStartTs(): number
		{
			if (!this.recurrence.startDate)
			{
				return 0;
			}

			const [year, month, day] = this.recurrence.startDate.split('-').map(Number);
			const [hour, minute] = this.recurrence.time.split(':').map(Number);
			const wallTs = Date.UTC(year, month - 1, day, hour, minute);

			return timezone.getTimestampFromLocalTime(wallTs, this.getRecurrenceTimeZone());
		},
		// The sheet slides in over its opening animation, and aha-moments position the hint once,
		// against the geometry the switcher has at launch: a hint launched mid-slide lands offscreen.
		tryShowRecurringAha(): void
		{
			if (this.isSheetOpened && this.showRepeatSwitcher)
			{
				void this.$nextTick(this.showRecurringAha);
			}
		},
		showRecurringAha(): void
		{
			const target = (this.$refs.repeatSwitcher as { $el?: HTMLElement } | undefined)?.$el;
			if (
				this.reminderId
				|| !target
				|| recurringRemindersAha.isActive(Option.AhaRecurringRemindersWeb)
				|| !recurringRemindersAha.shouldShow(Option.AhaRecurringRemindersWeb)
			)
			{
				return;
			}

			recurringRemindersAha.setActive(Option.AhaRecurringRemindersWeb);
			this.recurringAhaOffsetLeft = getCenterOffsetLeft(this.$refs.repeat as HTMLElement, target);
			this.isRecurringAhaShown = true;

			// spotlight is a global-only legacy extension, so its class comes through Reflection.
			const SpotLight = Reflection.getClass('BX.SpotLight') as PulsarConstructor;
			const pulsar = markRaw(new SpotLight({
				targetElement: target,
				targetVertex: 'middle-center',
				color: 'var(--ui-color-primary)',
			}));
			pulsar.show();
			this.recurringAhaPulsar = pulsar;
		},
		closeRecurringAha(): void
		{
			if (!this.isRecurringAhaShown)
			{
				return;
			}

			this.isRecurringAhaShown = false;
			this.destroyRecurringAhaPulsar();
			recurringRemindersAha.setShown(Option.AhaRecurringRemindersWeb);
			recurringRemindersAha.setInactive(Option.AhaRecurringRemindersWeb);
		},
		destroyRecurringAhaPulsar(): void
		{
			this.recurringAhaPulsar?.close();
			this.recurringAhaPulsar = null;
		},
		clearErrors(): void
		{
			this.errors = {};
			this.saveError = '';
			this.rebaseNotice = '';
		},
		validateDraft(): boolean
		{
			const errors: ReminderSheetErrors = {};
			if (this.recipients.length === 0)
			{
				errors.recipients = this.loc('TASKS_V2_REMINDERS_RECIPIENT_REQUIRED_ERROR');
			}

			if (this.remindBy === RemindBy.Deadline)
			{
				const invalid = this.getInvalidDeadlineIntervals();
				if (this.deadlineIntervals.length === 0 || Object.keys(invalid).length > 0)
				{
					errors.deadlineIntervals = invalid;
				}
			}
			else if (!this.isRecurring && (!isFiniteNumber(this.dateTs) || this.dateTs <= Date.now()))
			{
				errors.date = this.loc('TASKS_V2_REMINDERS_DATE_REQUIRED_ERROR');
			}
			else if (
				this.isSeries
				&& this.hasOccurrenceChanges
				&& (!isFiniteNumber(this.dateTs) || this.dateTs <= Date.now())
			)
			{
				errors.date = this.loc('TASKS_V2_REMINDERS_DATE_REQUIRED_ERROR');
			}
			else if (this.isRecurring)
			{
				Object.assign(errors, this.getRecurrenceValidationErrors());
			}

			this.errors = errors;

			return Object.keys(errors).length === 0;
		},
		// The rule and its finish are separate fields of the form, so a broken value names the field it
		// belongs to and leaves the other one alone.
		getRecurrenceValidationErrors(): ReminderSheetErrors
		{
			const errors: ReminderSheetErrors = {};
			if (!isValidRecurrenceRule(this.recurrence))
			{
				errors.recurrencePeriod = this.getRecurrencePeriodError();
			}

			if (!isValidRecurrenceEnd(this.recurrence))
			{
				errors.recurrenceEnd = this.getRecurrenceEndError();
			}
			else if (
				this.recurrence.end.type === 'taskDeadline'
				&& (
					this.task.deadlineTs <= Date.now()
					|| this.recurrenceStartTs() > this.task.deadlineTs
				)
			)
			{
				errors.recurrenceEnd = this.loc('TASKS_V2_REMINDERS_RECURRENCE_END_DEADLINE_ERROR');
			}

			return errors;
		},
		getRecurrencePeriodError(): string
		{
			return isValidInterval(this.recurrence.interval)
				? this.loc('TASKS_V2_REMINDERS_RECURRENCE_INVALID_ERROR')
				: this.loc('TASKS_V2_REMINDERS_INTERVAL_REQUIRED_ERROR');
		},
		getRecurrenceEndError(): string
		{
			const endType = this.recurrence.end?.type;
			if (endType === 'count')
			{
				return this.loc('TASKS_V2_REMINDERS_RECURRENCE_END_COUNT_ERROR');
			}

			return endType === 'date'
				? this.loc('TASKS_V2_REMINDERS_RECURRENCE_END_DATE_ERROR')
				: this.loc('TASKS_V2_REMINDERS_RECURRENCE_INVALID_ERROR');
		},
		getInvalidDeadlineIntervals(): Record<number, string>
		{
			const invalid: Record<number, string> = {};
			const hasValidDeadline = isFiniteNumber(this.task.deadlineTs)
				&& this.task.deadlineTs > Date.now();
			const valueCounts = this.deadlineIntervals.reduce((counts: Map<number, number>, value: number) => {
				counts.set(value, (counts.get(value) ?? 0) + 1);

				return counts;
			}, new Map());
			const occupied = this.occupiedDeadlineIntervals;
			this.deadlineIntervals.forEach((value: number, index: number) => {
				const message = this.getDeadlineIntervalError(
					value,
					hasValidDeadline,
					(valueCounts.get(value) ?? 0) > 1,
					occupied.includes(value),
				);
				if (message)
				{
					invalid[index] = message;
				}
			});

			return invalid;
		},
		getDeadlineIntervalError(
			value: number,
			hasValidDeadline: boolean,
			isDuplicate: boolean,
			isOccupied: boolean = false,
		): string
		{
			if (!hasValidDeadline)
			{
				return this.loc('TASKS_V2_REMINDERS_DEADLINE_REQUIRED_ERROR');
			}

			if (!Number.isSafeInteger(value) || value <= 0)
			{
				return this.loc('TASKS_V2_REMINDERS_INTERVAL_REQUIRED_ERROR');
			}

			if (this.task.deadlineTs - value <= Date.now())
			{
				return this.loc('TASKS_V2_REMINDERS_INTERVAL_IN_PAST_ERROR');
			}

			if (isDuplicate)
			{
				return this.loc('TASKS_V2_REMINDERS_DEADLINE_INTERVAL_DUPLICATE');
			}

			return isOccupied ? this.loc('TASKS_V2_REMINDERS_DEADLINE_INTERVAL_EXISTS') : '';
		},
		focusFirstError(): void
		{
			const sheet = this.$refs.sheet as HTMLElement | undefined;
			if (!sheet)
			{
				return;
			}

			// A rendered target does not have to be able to take the focus: a series left without a
			// nearest repetition keeps both its repeat switcher and its date field disabled.
			const target = getErrorTargets(this.errors)
				.map((testId: string) => sheet.querySelector(`[data-testid="${testId}"]`))
				.find((node: Element | null) => node instanceof HTMLElement && getFocusableNode(node));
			if (target instanceof HTMLElement)
			{
				target.scrollIntoView({ block: 'nearest' });
				getFocusableNode(target)?.focus();

				return;
			}

			// no field can take the message, so the alert that carries it is the last place left
			const errorNode = sheet.querySelector('[data-testid="tasks-reminders-save-error"]');
			if (errorNode instanceof HTMLElement)
			{
				errorNode.scrollIntoView({ block: 'nearest' });
				errorNode.focus();
			}
		},
		clearRecurrenceError(section: RecurrenceErrorSection): void
		{
			const errorField = recurrenceErrorFields[section];
			if (!errorField || !this.errors[errorField])
			{
				return;
			}

			const errors = { ...this.errors };
			delete errors[errorField];
			this.errors = errors;
		},
		async applyError(error: unknown): Promise<void>
		{
			const errors = getErrors(error).map((item) => RemindersMappers.mapReminderError(item));
			const blockingError = errors.find(({ category }) => category === 'form');
			if (blockingError)
			{
				this.blockingFormError = blockingError;
				this.isObsolete = blockingError.customData.recoveryAction === 'close';
				this.saveError = blockingError.code === 'REMINDER_EDIT_CONFLICT' && this.canRecoverConflict
					? this.loc('TASKS_V2_REMINDERS_SERIES_CHANGED')
					: blockingError.message || this.loc('TASKS_V2_REMINDERS_SAVE_ERROR');

				return;
			}

			// the stored occurrence id is gone, so nothing in the draft can be saved against it until
			// the editor stands on the canonical series again
			if (errors.some(({ code }) => code === occurrenceNotFoundCode))
			{
				await this.rebaseOnCanonicalSeries();

				return;
			}

			const fieldErrors = errors.filter(({ category }) => category === 'field');
			fieldErrors.forEach((item) => this.applySingleError(item));
			if (fieldErrors.length > 0)
			{
				this.hoistUnrenderedError();
				void this.$nextTick(this.focusFirstError);

				return;
			}

			this.saveError = errors[0]?.message || this.loc('TASKS_V2_REMINDERS_SAVE_ERROR');
		},
		createUserPatch(): DraftPatch
		{
			const patch: DraftPatch = {};
			if (this.hasRecipientChanges)
			{
				patch.recipients = [...this.recipients];
			}

			if (this.hasViaChanges)
			{
				patch.remindVia = this.remindVia;
			}

			if (this.hasOccurrenceChanges)
			{
				patch.dateTs = this.dateTs;
			}

			if (this.hasTypeChanges)
			{
				patch.remindBy = this.remindBy;
				patch.deadlineIntervals = [...this.deadlineIntervals];
			}

			if (this.hasRuleChanges)
			{
				patch.recurrence = clone(this.draftRecurrence);
			}

			return patch;
		},
		// The patch carries the rule the draft would be saved with, and a dropped repetition is a null
		// rule: reapplying it has to switch the form back off, not write null over a rule it still reads.
		applyDraftPatch(patch: DraftPatch): void
		{
			const { recurrence, ...rest } = patch;
			Object.assign(this, rest);
			if (!Object.hasOwn(patch, 'recurrence'))
			{
				return;
			}

			this.isRecurring = recurrence !== null;
			if (!recurrence)
			{
				return;
			}

			this.recurrence = recurrence;
			// The rule of a promoted reminder starts where its date field points, so a rule reapplied
			// over an untouched date starts from the date the reminder now holds, not from the one the
			// rule was built against.
			if (this.isNewSeries && !Object.hasOwn(patch, 'dateTs'))
			{
				this.syncNewSeriesStart();
			}
		},
		async recoverChangedConflict(): Promise<void>
		{
			if (!this.canRecoverConflict || this.isSaving)
			{
				return;
			}

			this.isSaving = true;
			try
			{
				await this.rebaseOnCanonicalSeries();
			}
			finally
			{
				this.isSaving = false;
			}
		},
		async rebaseOnCanonicalSeries(): Promise<void>
		{
			const draft = this.createDraftSnapshot();
			const userPatch = this.userPatch ?? this.createUserPatch();
			try
			{
				const reminders = await remindersService.list(this.taskId, { force: true });
				const reminder = reminders.find(({ id }) => id === this.reminderId) ?? null;
				if (!reminder)
				{
					this.blockingFormError = {
						category: 'form',
						code: 'REMINDER_EDIT_CONFLICT',
						message: this.loc('TASKS_V2_REMINDERS_SERIES_CHANGED'),
						customData: { scope: 'form', blocking: true, reason: 'deleted', recoveryAction: 'close' },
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
			}
			catch
			{
				this.applyDraftPatch(draft);
				this.saveError = this.loc('TASKS_V2_REMINDERS_SAVE_ERROR');
			}
		},
		applySingleError(error: unknown): void
		{
			const { customData, field, message } = parseReminderError(
				error,
				this.loc('TASKS_V2_REMINDERS_SAVE_ERROR'),
			);
			const recurrenceField = getRecurrenceField(field);
			const recurrenceErrorField = getRecurrenceErrorField(recurrenceField);
			const indexes = Array.isArray(customData.indexes)
				? customData.indexes.filter((index): index is number => (
					Type.isNumber(index) && Number.isSafeInteger(index)
				))
				: [];

			if (indexes.length > 0)
			{
				const deadlineIntervals = { ...this.errors.deadlineIntervals };
				indexes.forEach((index: number) => {
					deadlineIntervals[index] ??= message;
				});
				this.errors = {
					...this.errors,
					deadlineIntervals,
				};

				return;
			}

			if (field.includes('recipient'))
			{
				this.errors = { ...this.errors, recipients: this.errors.recipients ?? message };

				return;
			}

			if (field.includes('before'))
			{
				const [index = 0] = Array.isArray(customData.indexes) ? customData.indexes : [];
				this.errors = {
					...this.errors,
					deadlineIntervals: {
						...this.errors.deadlineIntervals,
						[index]: this.errors.deadlineIntervals?.[index] ?? message,
					},
				};

				return;
			}

			if (recurrenceErrorField)
			{
				this.errors = {
					...this.errors,
					[recurrenceErrorField]: this.errors[recurrenceErrorField] ?? message,
				};

				return;
			}

			if (recurrenceField === 'recurrence')
			{
				this.saveError ||= message;

				return;
			}

			if (field.includes('nextRemindTs'))
			{
				this.errors = { ...this.errors, date: this.errors.date ?? message };

				return;
			}

			this.saveError ||= message;
		},
		// A field the current shape of the form leaves out renders no node to show its error, so the
		// alert takes the message, the way the focus already falls back to it.
		hoistUnrenderedError(): void
		{
			const sheet = this.$refs.sheet as HTMLElement | undefined;
			if (sheet)
			{
				this.saveError ||= getUnrenderedErrorMessage(this.errors, sheet);
			}
		},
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
	`,
});

export function isValidRecurrenceRule(recurrence: ReminderRecurrence | null | undefined): boolean
{
	if (
		!recurrence
		|| !isValidDate(recurrence.startDate)
		|| !isValidInterval(recurrence.interval)
		|| !Type.isString(recurrence.time)
		|| !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(recurrence.time)
		|| !['daily', 'weekly', 'monthly'].includes(recurrence.frequency)
	)
	{
		return false;
	}

	if (
		recurrence.frequency === 'weekly'
		&& (
			!Type.isArray(recurrence.weekDays)
			|| recurrence.weekDays.length === 0
			|| new Set(recurrence.weekDays).size !== recurrence.weekDays.length
			|| recurrence.weekDays.some((day) => !['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].includes(day))
		)
	)
	{
		return false;
	}

	return recurrence.frequency !== 'monthly' || isValidMonthlyRecurrence(recurrence);
}

export function isValidRecurrenceEnd(recurrence: ReminderRecurrence | null | undefined): boolean
{
	if (!recurrence || !Type.isObject(recurrence.end))
	{
		return false;
	}

	if (recurrence.end.type === 'taskDeadline')
	{
		return true;
	}

	// A broken start date belongs to the rule, so the finish is only measured against a usable one.
	if (recurrence.end.type === 'date')
	{
		return isValidDate(recurrence.end.date)
			&& (!isValidDate(recurrence.startDate) || recurrence.end.date >= recurrence.startDate);
	}

	return recurrence.end.type === 'count'
		&& isInteger(recurrence.end.count)
		&& recurrence.end.count >= 1;
}

function isValidInterval(interval: unknown): boolean
{
	return Number.isSafeInteger(interval) && (interval as number) >= 1;
}

function isValidMonthlyRecurrence(recurrence: ReminderRecurrence): boolean
{
	const monthlyType = recurrence.monthlyType ?? ReplicationMonthlyType.Absolute;

	if (monthlyType === ReplicationMonthlyType.Absolute)
	{
		return isInteger(recurrence.monthDay)
			&& recurrence.monthDay >= 1
			&& recurrence.monthDay <= 31;
	}

	if (monthlyType !== ReplicationMonthlyType.Relative)
	{
		return false;
	}

	return isInteger(recurrence.monthlyWeekDayNum)
		&& recurrence.monthlyWeekDayNum >= ReplicationWeekDayNum.First
		&& recurrence.monthlyWeekDayNum <= ReplicationWeekDayNum.Last
		&& isInteger(recurrence.monthlyWeekDay)
		&& recurrence.monthlyWeekDay >= ReplicationWeekDayIndex.Monday
		&& recurrence.monthlyWeekDay <= ReplicationWeekDayIndex.Sunday;
}

function isValidDate(date: string | null | undefined): date is string
{
	if (
		!Type.isString(date)
		|| !/^\d{4}-\d{2}-\d{2}$/.test(date)
		|| date < '1000-01-01'
		|| date > '9999-12-31'
	)
	{
		return false;
	}

	const dateTs = Date.parse(`${date}T00:00:00Z`);

	return Number.isFinite(dateTs) && new Date(dateTs).toISOString().slice(0, 10) === date;
}

// The picker shows a moment the way the card shows the deadline: in the browser fields of a shifted date.
function getShownDate(dateTs: number): Date
{
	return new Date(dateTs + timezone.getOffset(dateTs));
}

function isSameShownWallTime(date: Date, dateTs: number): boolean
{
	const shownDate = getShownDate(dateTs);

	return date.getUTCFullYear() === shownDate.getFullYear()
		&& date.getUTCMonth() === shownDate.getMonth()
		&& date.getUTCDate() === shownDate.getDate()
		&& date.getUTCHours() === shownDate.getHours()
		&& date.getUTCMinutes() === shownDate.getMinutes();
}

// The schedule belongs to the whole series and a moved slot belongs to a single occurrence, so the
// dialog offers only the area the pending edit can be applied to.
export function getScopeAvailability({
	hasRuleChanges,
	hasOccurrenceChanges,
	hasOccurrenceId,
}: {
	hasRuleChanges: boolean,
	hasOccurrenceChanges: boolean,
	hasOccurrenceId: boolean,
}): { allowOccurrence: boolean, allowSeries: boolean }
{
	return {
		allowOccurrence: !hasRuleChanges && hasOccurrenceId,
		allowSeries: !hasOccurrenceChanges,
	};
}

// The recipients and the delivery channel are scoped on their own: both areas stay a free choice even
// when the same request carries a rule change or a moved slot.
function getSharedFieldScopeAvailability(
	{ hasOccurrenceId }: { hasOccurrenceId: boolean },
): { allowOccurrence: boolean, allowSeries: boolean }
{
	return {
		allowOccurrence: hasOccurrenceId,
		allowSeries: true,
	};
}

function isEqual<T>(left: T, right: T): boolean
{
	return JSON.stringify(left) === JSON.stringify(right);
}

function getRecurrenceField(field: string): string
{
	const index = field.indexOf('recurrence');

	return index < 0 ? '' : field.slice(index);
}

function getRecurrenceErrorField(field: string): RecurrenceErrorField | ''
{
	if (field === 'recurrence.startDate')
	{
		return 'recurrenceStart';
	}

	if (field === 'recurrence.time')
	{
		return 'recurrenceTime';
	}

	if (field.startsWith('recurrence.end'))
	{
		return 'recurrenceEnd';
	}

	return field && field !== 'recurrence' ? 'recurrencePeriod' : '';
}

// Every error is rendered by its own node, in the order of the markup: the start and time of a series
// belong to the date field, the rule and its finish to their cards. The switcher is the last resort,
// because it and the recurrence card live under different conditions.
function getErrorTargets(errors: ReminderSheetErrors): string[]
{
	if (Object.keys(errors).length === 0)
	{
		return [];
	}

	if (errors.recipients)
	{
		return [getFieldTestId('recipients')];
	}

	if (errors.deadlineIntervals)
	{
		return getDeadlineIntervalTargets(errors.deadlineIntervals);
	}

	if (errors.date || errors.recurrenceStart || errors.recurrenceTime)
	{
		return [getFieldTestId('date')];
	}

	if (errors.recurrencePeriod)
	{
		return [getFieldTestId('period')];
	}

	if (errors.recurrenceEnd)
	{
		return [getFieldTestId('end')];
	}

	return [getFieldTestId('repeat'), getFieldTestId('recurrence')];
}

// The nodes an error is shown by are the ones the focus is offered to, so an error whose own nodes
// are all missing from the sheet is addressed to a field the form does not render at all.
function getUnrenderedErrorMessage(errors: ReminderSheetErrors, sheet: HTMLElement): string
{
	const entries = Object.entries(errors) as Array<[keyof ReminderSheetErrors, FieldError]>;
	const unrendered = entries.find(([field, error]: [keyof ReminderSheetErrors, FieldError]) => {
		return !getErrorTargets({ [field]: error } as ReminderSheetErrors)
			.some((testId: string) => sheet.querySelector(`[data-testid="${testId}"]`) !== null);
	});

	return unrendered ? getErrorMessage(unrendered[1]) : '';
}

function getErrorMessage(error: FieldError): string
{
	return Type.isString(error) ? error : Object.values(error)[0] ?? '';
}

// The error keys are the numbers of the invalid intervals, so the lowest one names its own row.
function getDeadlineIntervalTargets(intervals: Record<number, string>): string[]
{
	const [index] = Object.keys(intervals);

	return [
		...(Type.isString(index) ? [`tasks-reminders-interval-${index}`] : []),
		getFieldTestId('deadline-intervals'),
	];
}

function getFieldTestId(field: ErrorTarget): string
{
	return `tasks-reminders-field-${field}`;
}

// A disabled or hidden control ignores focus, so the first match is not necessarily the one to take.
function getFocusableNode(target: HTMLElement): HTMLElement | null
{
	const candidates = target.matches(focusableSelector)
		? [target, ...target.querySelectorAll(focusableSelector)]
		: [...target.querySelectorAll(focusableSelector)];

	return (candidates as HTMLElement[]).find(
		(node: HTMLElement) => !(node as HTMLInputElement).disabled && node.offsetParent !== null,
	) ?? null;
}

// How far the center of an element stands from the left edge of the one it is measured against.
function getCenterOffsetLeft(from: HTMLElement, target: HTMLElement): number
{
	const targetRect = target.getBoundingClientRect();

	return targetRect.left + (targetRect.width / 2) - from.getBoundingClientRect().left;
}

function clone<T>(value: T): T
{
	return JSON.parse(JSON.stringify(value));
}

function hasErrorCode(error: unknown, code: string): boolean
{
	return getErrors(error).some((item: unknown) => asRecord(item)?.code === code);
}

function getErrors(error: unknown): unknown[]
{
	if (Array.isArray(error))
	{
		return error;
	}

	const nestedErrors = asRecord(error)?.errors;

	return Array.isArray(nestedErrors) ? nestedErrors : [error];
}

function parseReminderError(error: unknown, fallbackMessage: string): ParsedReminderError
{
	const errorRecord = asRecord(error);
	const getCustomData = errorRecord?.getCustomData;
	const methodCustomData = Type.isFunction(getCustomData)
		? getCustomData.call(error)
		: null;
	const customData = asRecord(errorRecord?.customData) ?? asRecord(methodCustomData) ?? {};

	return {
		customData,
		field: Type.isString(customData.field) ? customData.field : '',
		message: Type.isString(errorRecord?.message) ? errorRecord.message : fallbackMessage,
	};
}

function asRecord(value: unknown): ErrorRecord | null
{
	return Type.isObject(value) ? value as ErrorRecord : null;
}

function isFiniteNumber(value: unknown): value is number
{
	return Type.isNumber(value) && Number.isFinite(value);
}

function isInteger(value: unknown): value is number
{
	return Type.isNumber(value) && Number.isSafeInteger(value);
}

function isReminderRecipient(value: string | number): value is ReminderRecipient
{
	return Type.isString(value) && remindersMeta.recipientOrder.includes(value as ReminderRecipient);
}
