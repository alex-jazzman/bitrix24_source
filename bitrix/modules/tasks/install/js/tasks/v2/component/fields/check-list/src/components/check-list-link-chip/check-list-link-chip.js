import { SidePanel } from 'main.sidepanel';
import { Chip, ChipDesign, ChipSize } from 'ui.system.chip.vue';
import { Actions } from 'ui.icon-set.api.vue';
import 'ui.icon-set.actions';

import { TaskStatus } from 'tasks.v2.const';
import { TaskCard } from 'tasks.v2.application.task-card';
import { analytics } from 'tasks.v2.lib.analytics';
import { calendar } from 'tasks.v2.lib.calendar';

import { LinkChipState, resolveLinkChipState, statusesExpectingWork } from '../../lib/link-chip-state';

// The deadline of a task is set to the minute, so a finer step would only redraw the chip for nothing.
const nowRefreshIntervalMs = 60 * 1000;

const currentTs = (): number => Math.floor(Date.now() / 1000);

// One status, one look across the product: the designs repeat the deadline chip of the task, state for state --
// a completed task is muted, a deferred one plain, an overdue one filled with the alert colour.
const designs = {
	[TaskStatus.Pending]: ChipDesign.Outline,
	[TaskStatus.InProgress]: ChipDesign.Outline,
	[TaskStatus.SupposedlyCompleted]: ChipDesign.OutlineWarning,
	[TaskStatus.Completed]: ChipDesign.OutlineNoAccent,
	[TaskStatus.Deferred]: ChipDesign.Outline,
	[TaskStatus.Declined]: ChipDesign.OutlineWarning,
	[LinkChipState.Overdue]: ChipDesign.TintedAlert,
	[LinkChipState.NoAccess]: ChipDesign.OutlineNoAccent,
};

// The chip carries one glyph for them all -- the connection of the related tasks: the state is told by the design
// and by the text, and the glyph says what the pill is about. A closed access adds the lock on top of it.

// A state the chip cannot name is left unlabelled on purpose: it must not be announced as a wrong one.
const labels = {
	[TaskStatus.Pending]: 'TASKS_V2_CHECK_LIST_LINK_STATUS_PENDING',
	[TaskStatus.InProgress]: 'TASKS_V2_CHECK_LIST_LINK_STATUS_IN_PROGRESS',
	[TaskStatus.SupposedlyCompleted]: 'TASKS_V2_CHECK_LIST_LINK_STATUS_SUPPOSEDLY_COMPLETED',
	[TaskStatus.Completed]: 'TASKS_V2_CHECK_LIST_LINK_STATUS_COMPLETED',
	[TaskStatus.Deferred]: 'TASKS_V2_CHECK_LIST_LINK_STATUS_DEFERRED',
	[TaskStatus.Declined]: 'TASKS_V2_CHECK_LIST_LINK_STATUS_DECLINED',
	[LinkChipState.Overdue]: 'TASKS_V2_CHECK_LIST_LINK_STATUS_OVERDUE',
	[LinkChipState.NoAccess]: 'TASKS_V2_CHECK_LIST_LINK_NO_ACCESS',
};

// @vue/component
export const CheckListLinkChip = {
	name: 'CheckListLinkChip',
	components: {
		Chip,
	},
	inject: {
		analytics: {
			default: () => ({}),
		},
	},
	props: {
		link: {
			/** @type CheckListItemLink */
			type: Object,
			required: true,
		},
		// The row turns interaction off where its own click owns the row: the group mode selects the item.
		interactive: {
			type: Boolean,
			default: true,
		},
	},
	setup(): Object
	{
		return {
			ChipSize,
		};
	},
	data(): Object
	{
		return {
			nowTs: currentTs(),
		};
	},
	computed: {
		state(): ?LinkChipState
		{
			return resolveLinkChipState(this.link, this.nowTs);
		},
		design(): string
		{
			// The deadline speaks by its words alone: the look of the chip stays the look of the state of the
			// task, so a green pill never says "all is well" about a task that is merely due tomorrow.
			return designs[this.state] ?? ChipDesign.OutlineNoAccent;
		},
		// The words of the date: today and tomorrow are named as the deadline of the card names them, everything
		// else is a plain date. A deadline already gone by is named by its date too -- that it is late is the
		// business of the status beside it.
		deadlineText(): string
		{
			// A deadline speaks only while the work is still expected: a completed, deferred, declined or
			// awaiting-control task is told by its status, and its own deadline says nothing any more.
			// The absence of a deadline is read the way the state reads it, so the two never disagree.
			const deadlineTs = this.link.deadlineTs ?? null;
			if (!statusesExpectingWork.has(this.link.status) || deadlineTs === null)
			{
				return '';
			}

			const deadlineMs = deadlineTs * 1000;

			if (deadlineTs >= this.nowTs)
			{
				if (calendar.isToday(deadlineMs))
				{
					return this.loc('TASKS_V2_CHECK_LIST_LINK_DEADLINE_TODAY', {
						'#TIME#': calendar.formatTime(deadlineMs),
					});
				}

				if (calendar.isTomorrow(deadlineMs))
				{
					return this.loc('TASKS_V2_CHECK_LIST_LINK_DEADLINE_TOMORROW', {
						'#TIME#': calendar.formatTime(deadlineMs),
					});
				}
			}

			return calendar.formatDateTime(deadlineMs);
		},
		icon(): string
		{
			// The same glyph the block of related tasks wears, so both places read as one kind of link.
			return Actions.CONNECTION;
		},
		locked(): boolean
		{
			return this.state === LinkChipState.NoAccess;
		},
		statusText(): string
		{
			const label = labels[this.state];

			return label ? this.loc(label) : '';
		},
		text(): string
		{
			// The chip names the derived task itself: a bare status reads as a status of the item, not of a task.
			if (this.statusText === '')
			{
				return this.loc('TASKS_V2_CHECK_LIST_LINK_CHIP');
			}

			if (this.deadlineText === '')
			{
				return this.loc('TASKS_V2_CHECK_LIST_LINK_CHIP_STATUS', { '#STATUS#': this.statusText });
			}

			return this.loc('TASKS_V2_CHECK_LIST_LINK_CHIP_STATUS_DEADLINE', {
				'#STATUS#': this.statusText,
				'#DEADLINE#': this.deadlineText,
			});
		},
		ariaLabel(): string
		{
			// A closed access is not a status of the task, so it never goes into the template of the status.
			if (this.state === LinkChipState.NoAccess)
			{
				return this.loc('TASKS_V2_CHECK_LIST_LINK_ARIA_LABEL_NO_ACCESS');
			}

			if (this.statusText === '')
			{
				return this.loc('TASKS_V2_CHECK_LIST_LINK_ARIA_LABEL');
			}

			if (this.deadlineText === '')
			{
				return this.loc('TASKS_V2_CHECK_LIST_LINK_ARIA_LABEL_STATUS', { '#STATUS#': this.statusText });
			}

			return this.loc('TASKS_V2_CHECK_LIST_LINK_ARIA_LABEL_STATUS_DEADLINE', {
				'#STATUS#': this.statusText,
				'#DEADLINE#': this.deadlineText,
			});
		},
		role(): string
		{
			return this.interactive ? 'button' : 'img';
		},
		// The base chip always keeps tabindex="0" and a click handler of its own, so the chip of the group mode is
		// taken out of the tab order by attributes falling through to its root and by carrying no click listener.
		tabIndex(): string
		{
			return this.interactive ? '0' : '-1';
		},
		events(): { [event: string]: () => void }
		{
			return this.interactive ? { click: this.openTask } : {};
		},
	},
	mounted(): void
	{
		// A deadline passes with no event from the server, so the chip follows the clock on its own.
		this.nowTsInterval = setInterval(() => {
			this.nowTs = currentTs();
		}, nowRefreshIntervalMs);
	},
	beforeUnmount(): void
	{
		clearInterval(this.nowTsInterval);
	},
	methods: {
		openTask(): void
		{
			// The event tells what the user did, not how it ended: one click of the chip, one event, either way of
			// opening the task.
			analytics.sendLinkTaskClick(this.analytics, { taskId: this.link.taskId });

			if (this.state === LinkChipState.NoAccess)
			{
				// The full card of V2 has no screen of a refused access: a failed load tears the slider down. The
				// plain page of the task gives the standard one, as the link from the message in the chat does.
				SidePanel.Instance.open(TaskCard.getUrl(this.link.taskId));

				return;
			}

			TaskCard.showFullCard({ taskId: this.link.taskId });
		},
	},
	template: `
		<Chip
			class="print-ignore"
			:class="{ '--non-interactive': !interactive }"
			data-testid="tasks-check-list-link-chip"
			:size="ChipSize.Sm"
			:icon
			:text
			:design
			:lock="locked"
			:role
			:tabindex="tabIndex"
			:aria-label="ariaLabel"
			rounded
			v-on="events"
		/>
	`,
};
