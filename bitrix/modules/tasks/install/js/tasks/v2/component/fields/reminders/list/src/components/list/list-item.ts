import { Type } from 'main.core';
import { type PopupOptions } from 'main.popup';

import { hint, type HintParams } from 'ui.vue3.directives.hint';
import { Chip, ChipSize } from 'ui.system.chip.vue';
import { TextXs, TextMd } from 'ui.system.typography.vue';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import { MessageBox } from 'ui.dialogs.messagebox';
import { defineComponent, inject, type PropType } from 'ui.vue3';
import 'ui.icon-set.outline';

import { type SheetBindProps } from 'tasks.v2.component.elements.bottom-sheet';
import { Hint } from 'tasks.v2.component.elements.hint';
import { Model, RemindBy, RemindVia } from 'tasks.v2.const';
import { remindersService } from 'tasks.v2.provider.service.reminders-service';
import {
	type ReminderModel,
	type ReminderRecipient,
	type RemindVia as RemindViaValue,
} from 'tasks.v2.model.reminders';
import { type TaskModel } from 'tasks.v2.model.tasks';
import {
	AsyncReminderSheet as ReminderSheet,
	createReminderTooltip,
	remindersMeta,
	showLazyScopeDialog,
} from 'tasks.v2.component.fields.reminders';

import { formatReminderDate, getRecurringDraftStartTs } from '../../lib/reminder-date';
import {
	formatDeadlineIntervalSummary,
	formatNextOccurrenceSummary,
	formatRecurringDraftEnd,
	formatRecurringDraftSchedule,
	formatRecurringDraftSummary,
	formatRelativeSummary,
	formatSeriesEndSummary,
} from '../../lib/reminder-summary';
import { formatSeriesTimeZoneLabel, getSeriesTimeZone } from '../../lib/series-time-zone';
import { getErrorCode, getErrorMessage } from '../../lib/server-error';
import { RecipientsHint, type RecipientView } from './recipients-hint';
import './list-item.css';

type ListItemSetup = {
	task: TaskModel,
	taskId: number,
	Outline: typeof Outline,
	ChipSize: typeof ChipSize,
	remindersMeta: typeof remindersMeta,
	recipientsHintTimeout: ReturnType<typeof setTimeout> | null,
};

type ListItemData = {
	isSheetShown: boolean,
	isRecipientsHovered: boolean,
	isRecipientsFocused: boolean,
	isDeleting: boolean,
	isRemovalPending: boolean,
};

type RowSummary = {
	text: string,
	testId: string,
};

type HintFactory = () => HintParams;

const CAPTION_SEPARATOR = ' \u00B7 ';
// The shared default of 500 is a long wait for a hint that carries the only copy of what it says.
const HINT_DELAY = 150;
// The geometry the shared tooltip() of elements/hint gives the other hints of the row.
const HINT_PADDING = 6;
const HINT_OFFSET_TOP = 2;

// @vue/component
export const ListItem = defineComponent({
	name: 'TasksRemindersListItem',
	components: {
		BIcon,
		Chip,
		Hint,
		RecipientsHint,
		TextXs,
		TextMd,
		ReminderSheet,
	},
	directives: { hint },
	props: {
		reminderId: {
			type: [Number, String],
			required: true,
		},
		sheetBindProps: {
			type: Object as PropType<SheetBindProps>,
			required: true,
		},
		// A callback and not an event: the store rewrite of a successful deletion unmounts the row
		// before the request resolves, and Vue drops events emitted by an unmounted component.
		onRemoved: {
			type: Function as PropType<(hadFocus: boolean) => void | Promise<void>>,
			required: true,
		},
	},
	setup(): ListItemSetup
	{
		return {
			task: inject<TaskModel>('task') as TaskModel,
			taskId: inject<number>('taskId') as number,
			Outline,
			ChipSize,
			remindersMeta,
			// Neither the template nor a computed reads the handle, so it stays out of data().
			recipientsHintTimeout: null,
		};
	},
	data(): ListItemData
	{
		return {
			isSheetShown: false,
			// The pointer and the focus open the same hint but own it separately: leaving the row
			// with the pointer must not close a hint the focused cell still asks for.
			isRecipientsHovered: false,
			isRecipientsFocused: false,
			// Drives the disabled state of the button and nothing else.
			isDeleting: false,
			// Re-entrancy guard only. It must stay out of the template: bound to the button it would
			// disable it while the scope dialog is open, which is exactly what isDeleting waits for.
			isRemovalPending: false,
		};
	},
	computed: {
		reminder(): ReminderModel
		{
			return this.$store.getters[`${Model.Reminders}/getById`](this.reminderId);
		},
		nextRemindTs(): number | null
		{
			const dateTs = this.isRecurringDraft
				? getRecurringDraftStartTs(this.reminder.recurrence)
				: this.reminder.nextRemindTs;

			return Number.isFinite(dateTs) ? Number(dateTs) : null;
		},
		formattedNextDate(): string | null
		{
			return this.nextRemindTs === null ? null : formatReminderDate(this.nextRemindTs);
		},
		reminderDate(): string
		{
			return this.formattedNextDate ?? this.loc('TASKS_V2_REMINDERS_LIST_NO_NEXT_OCCURRENCE');
		},
		isRecurringDraft(): boolean
		{
			return this.isSeries && !this.reminder.series && !this.isLegacy;
		},
		isLegacy(): boolean
		{
			return this.reminder.compatibilityMode === 'legacyReadOnly';
		},
		recipients(): RecipientView[]
		{
			const recipientIds = this.reminder.recipients?.length
				? this.reminder.recipients
				: [this.reminder.recipient];
			const selectedRecipients = new Set(recipientIds);

			return remindersMeta.recipientOrder
				.filter((recipient: ReminderRecipient) => selectedRecipients.has(recipient))
				.map((recipient: ReminderRecipient) => ({
					id: recipient,
					...remindersMeta.to[recipient],
				}));
		},
		recipientsTitle(): string
		{
			return this.recipients.map(({ listTitle }) => listTitle).join(', ');
		},
		recipientsLabel(): string
		{
			// An absent phrase would take the aria-label off the cell and leave the icons nameless.
			return this.loc('TASKS_V2_REMINDERS_LIST_RECIPIENTS_LABEL', {
				'#RECIPIENTS#': this.recipientsTitle,
			}) ?? this.recipientsTitle;
		},
		isRecipientsHintShown(): boolean
		{
			return this.isRecipientsHovered || this.isRecipientsFocused;
		},
		// A saved series is worded by the server; only a draft it has not seen yet is described here.
		scheduleSummary(): string
		{
			if (this.isLegacy || !this.reminder.recurrence)
			{
				return '';
			}

			const { recurrence, series } = this.reminder;
			const period = series
				? (series.summaryParts?.period || series.summary)
				: formatRecurringDraftSchedule(recurrence);

			return Type.isStringFilled(period) && Type.isStringFilled(this.seriesTimeZoneLabel)
				? `${period} ${this.seriesTimeZoneLabel}`
				: period;
		},
		// Taken at the nearest occurrence, then at the start of the series: the offsets of two zones
		// may part only for a season.
		seriesTimeZoneLabel(): string
		{
			const { recurrence } = this.reminder;
			if (this.isLegacy || !recurrence)
			{
				return '';
			}

			const momentTs = this.nextRemindTs ?? getRecurringDraftStartTs(recurrence) ?? Date.now();

			return formatSeriesTimeZoneLabel(getSeriesTimeZone(recurrence), momentTs);
		},
		endSummary(): string
		{
			if (this.isLegacy || !this.reminder.recurrence)
			{
				return '';
			}

			return formatSeriesEndSummary(this.reminder.recurrence, this.reminder.series);
		},
		deadlineSummary(): string
		{
			const { before, remindBy } = this.reminder;

			return remindBy === RemindBy.Deadline && Type.isNumber(before) && before > 0
				? formatDeadlineIntervalSummary(before)
				: '';
		},
		relativeSummary(): string
		{
			return this.nextRemindTs === null ? '' : formatRelativeSummary(this.nextRemindTs, Date.now());
		},
		rowTitle(): string
		{
			return Type.isStringFilled(this.scheduleSummary) ? this.scheduleSummary : this.reminderDate;
		},
		rowSummary(): RowSummary | null
		{
			if (this.isLegacy)
			{
				return {
					text: this.loc('TASKS_V2_REMINDERS_LEGACY_SUMMARY'),
					testId: 'tasks-reminders-legacy-summary',
				};
			}

			if (Type.isStringFilled(this.scheduleSummary))
			{
				const next = this.formattedNextDate === null
					? this.reminderDate
					: formatNextOccurrenceSummary(this.formattedNextDate);

				return {
					text: [next, this.endSummary].filter((part: string) => Type.isStringFilled(part)).join(CAPTION_SEPARATOR),
					testId: 'tasks-reminders-series-caption',
				};
			}

			if (Type.isStringFilled(this.deadlineSummary))
			{
				return { text: this.deadlineSummary, testId: 'tasks-reminders-deadline-summary' };
			}

			return Type.isStringFilled(this.relativeSummary)
				? { text: this.relativeSummary, testId: 'tasks-reminders-relative-caption' }
				: null;
		},
		rowSummaryTooltip(): HintFactory
		{
			return (): HintParams => createReminderTooltip({
				text: this.ruleSummary ?? this.rowSummary?.text ?? '',
				timeout: HINT_DELAY,
			});
		},
		ruleSummary(): string | null
		{
			const { recurrence, series } = this.reminder;
			if (!recurrence || this.isLegacy || !Type.isStringFilled(this.seriesTimeZoneLabel))
			{
				return series?.summary
					?? (recurrence && !this.isLegacy ? formatRecurringDraftSummary(recurrence) : null);
			}

			const end = (series ? series.summaryParts?.end : formatRecurringDraftEnd(recurrence)) ?? '';

			return [this.scheduleSummary, end].filter((part: string) => Type.isStringFilled(part)).join('; ');
		},
		isSeries(): boolean
		{
			return Boolean(this.reminder.recurrence);
		},
		canEdit(): boolean
		{
			return this.task.rights.reminder && !this.isLegacy;
		},
		canDelete(): boolean
		{
			return this.task.rights.reminder;
		},
		remindVia(): RemindViaValue
		{
			return this.reminder.remindVia ?? RemindVia.Notification;
		},
		viaTooltip(): HintFactory
		{
			return (): HintParams => createReminderTooltip({
				text: remindersMeta.via[this.remindVia].title,
				timeout: HINT_DELAY,
				popupOptions: {
					offsetLeft: (this.$refs.via as HTMLElement).offsetWidth / 2,
				},
			});
		},
		editTooltip(): HintFactory
		{
			return (): HintParams => createReminderTooltip({
				text: this.loc('TASKS_V2_REMINDERS_LIST_ACTION_EDIT'),
				timeout: HINT_DELAY,
				popupOptions: {
					offsetLeft: (this.$refs.edit as HTMLElement).offsetWidth / 2,
				},
			});
		},
		removeTooltip(): HintFactory
		{
			return (): HintParams => createReminderTooltip({
				text: this.loc('TASKS_V2_REMINDERS_LIST_ACTION_REMOVE'),
				timeout: HINT_DELAY,
				popupOptions: {
					offsetLeft: (this.$refs.remove as HTMLElement).offsetWidth / 2,
				},
			});
		},
	},
	beforeUnmount(): void
	{
		this.clearRecipientsHintTimeout();
	},
	methods: {
		// Read on every render of an open hint and not once in a computed: $refs is not reactive,
		// so a cached value would keep the angle of a row whose icons have since changed.
		getRecipientsHintOptions(): PopupOptions
		{
			return {
				// A hint, not a dialog: main.popup names dialogs and defaults to that role, while
				// the cell already reads the same list out through its own label.
				role: 'tooltip',
				ariaLabel: this.recipientsTitle,
				padding: HINT_PADDING,
				offsetTop: HINT_OFFSET_TOP,
				offsetLeft: (this.$refs.recipients as HTMLElement).offsetWidth / 2,
			};
		},
		delayRecipientsHint(): void
		{
			this.clearRecipientsHintTimeout();
			this.recipientsHintTimeout = setTimeout(() => {
				this.isRecipientsHovered = true;
			}, HINT_DELAY);
		},
		hideRecipientsHint(): void
		{
			this.clearRecipientsHintTimeout();
			this.isRecipientsHovered = false;
		},
		closeRecipientsHint(): void
		{
			this.clearRecipientsHintTimeout();
			this.isRecipientsHovered = false;
			this.isRecipientsFocused = false;
		},
		clearRecipientsHintTimeout(): void
		{
			if (this.recipientsHintTimeout !== null)
			{
				clearTimeout(this.recipientsHintTimeout);
				this.recipientsHintTimeout = null;
			}
		},
		async removeItem(): Promise<void>
		{
			if (this.isRemovalPending)
			{
				return;
			}

			// The browser drops the focus as soon as the button turns disabled, and the scope dialog
			// takes it away too, so the focus owner is read before either of them happens.
			const hadFocus = document.activeElement === this.$refs.remove;

			this.isRemovalPending = true;

			try
			{
				if (!this.isSeries)
				{
					this.isDeleting = true;
					await remindersService.delete(this.reminderId);
					this.notifyRemoved(hadFocus);

					return;
				}

				const occurrenceId = this.reminder.series?.nextOccurrence?.occurrenceId;
				const scope = await showLazyScopeDialog({
					action: 'delete',
					allowOccurrence: Type.isStringFilled(occurrenceId),
					allowSeries: true,
				});
				if (!scope)
				{
					return;
				}

				// A button disabled while the dialog is open leaves the focus history of the trap,
				// so a cancelled dialog would have nothing to return the focus to.
				this.isDeleting = true;

				await remindersService.delete(this.reminderId, {
					scope,
					occurrenceId: scope === 'occurrence' ? occurrenceId : null,
					expectedSeriesVersion: this.reminder.series?.version,
				});
				this.notifyRemoved(hadFocus);
			}
			catch (error)
			{
				if (['TASK_REMINDER_SERIES_CHANGED', 'TASK_REMINDER_OCCURRENCE_NOT_FOUND'].includes(getErrorCode(error)))
				{
					await remindersService.list(this.taskId, { force: true }).catch(() => null);
				}

				MessageBox.alert(getErrorMessage(error) || this.loc('TASKS_V2_REMINDERS_DELETE_ERROR'));
			}
			finally
			{
				this.isDeleting = false;
				this.isRemovalPending = false;
			}
		},
		notifyRemoved(hadFocus: boolean): void
		{
			// The row leaves the document together with its focused button, so the list is told
			// whether the focus has to be moved. Moving it is asynchronous, and a failure there must
			// not reject inside an already unmounted row, where nothing can catch it.
			Promise.resolve(this.onRemoved(hadFocus)).catch(() => null);
		},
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
	`,
});
