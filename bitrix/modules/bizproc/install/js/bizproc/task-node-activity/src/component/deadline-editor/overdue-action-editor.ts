// namespace provider for ui.system.checkbox.vue
import 'ui.system.checkbox';
import { Checkbox, CheckboxSize } from 'ui.system.checkbox.vue';
import { Text3Xs } from 'ui.system.typography.vue';
import { locMixin } from 'ui.vue3.mixins.loc-mixin';

import { OVERDUE_ACTION_PHRASES } from '../../constants';
import { orderButtons } from '../../lib/buttons';
import {
	areOverdueRecipientsMissing,
	isOverdueExitMissing,
	isReassignAction,
	setOverdueActionType,
	setOverdueButton,
	setOverdueNewDeadline,
	setOverdueNewDeadlineEnabled,
} from '../../lib/overdue-action';
import {
	type TaskNodeButton,
	type TaskNodeDeadline,
	type TaskNodeOverdueAction,
} from '../../types';
import { DeadlineField } from './deadline-field';
import { RecipientsField } from './recipients-field';

import './deadline-editor.css';

const NEW_DEADLINE_ID = 'bizproc-task-node-overdue-new-deadline-checkbox';

type ComponentThis = {
	action: TaskNodeOverdueAction,
	buttons: TaskNodeButton[],
	recipients: string,
	actionTypes: string[],
	orderedButtons: TaskNodeButton[],
	isReassign: boolean,
	hasNewDeadline: boolean,
	isTypeMissing: boolean,
	isExitMissing: boolean,
	areRecipientsMissing: boolean,
	loc: (code: string, replacements?: Record<string, string>) => string,
	$emit: (event: string, action: TaskNodeOverdueAction) => void,
};

/**
 * What happens once the deadline of the task has passed. The action is mandatory and there is no "keep
 * waiting" among the two (AC-033/AC-034): either the task is finished by an exit of its own (AC-035) or
 * it is handed over to other employees (AC-036), optionally with a new deadline (AC-037). The refusal
 * itself belongs to the save - here an unfilled part is only shown as such.
 */
// @vue/component
export const OverdueActionEditor = {
	name: 'BizprocTaskNodeOverdueActionEditor',
	components: {
		Checkbox,
		DeadlineField,
		RecipientsField,
		BxText3Xs: Text3Xs,
	},
	mixins: [locMixin],
	props: {
		action: {
			/** @type TaskNodeOverdueAction */
			type: Object,
			required: true,
		},
		buttons: {
			/** @type TaskNodeButton[] */
			type: Array,
			required: true,
		},
	},
	emits: ['update:action'],
	setup(): Record<string, unknown>
	{
		return { CheckboxSize, NEW_DEADLINE_ID };
	},
	/** The recipients are not part of the value: their control answers for them, and it is asked here. */
	data(): { recipients: string }
	{
		return { recipients: '' };
	},
	computed:
	{
		actionTypes(): string[]
		{
			return Object.keys(OVERDUE_ACTION_PHRASES);
		},
		/** The exit is chosen among the buttons in the order they are shown in the task, not created in. */
		orderedButtons(this: ComponentThis): TaskNodeButton[]
		{
			return orderButtons(this.buttons);
		},
		isReassign(this: ComponentThis): boolean
		{
			return isReassignAction(this.action);
		},
		hasNewDeadline(this: ComponentThis): boolean
		{
			return this.action.newDeadline !== null;
		},
		isTypeMissing(this: ComponentThis): boolean
		{
			return this.action.type === '';
		},
		isExitMissing(this: ComponentThis): boolean
		{
			return isOverdueExitMissing(this.action, this.buttons);
		},
		areRecipientsMissing(this: ComponentThis): boolean
		{
			return areOverdueRecipientsMissing(this.action, this.recipients.trim() !== '');
		},
	},
	methods:
	{
		actionTitle(this: ComponentThis, type: string): string
		{
			return this.loc(OVERDUE_ACTION_PHRASES[type]);
		},
		/** A button the author has not named yet is still an exit: it says so instead of showing nothing. */
		buttonTitle(this: ComponentThis, button: TaskNodeButton): string
		{
			return button.title.trim() === ''
				? this.loc('BIZPROC_TASK_NODE_ACTIVITY_OVERDUE_EXIT_UNNAMED')
				: button.title
			;
		},
		onTypeChange(this: ComponentThis, type: string): void
		{
			this.$emit('update:action', setOverdueActionType(this.action, type));
		},
		onExitChange(this: ComponentThis, buttonId: string): void
		{
			this.$emit('update:action', setOverdueButton(this.action, buttonId));
		},
		onRecipientsUpdate(this: ComponentThis, recipients: string): void
		{
			this.recipients = recipients;
		},
		onNewDeadlineToggle(this: ComponentThis, enabled: boolean): void
		{
			this.$emit('update:action', setOverdueNewDeadlineEnabled(this.action, enabled));
		},
		onNewDeadlineUpdate(this: ComponentThis, newDeadline: TaskNodeDeadline): void
		{
			this.$emit('update:action', setOverdueNewDeadline(this.action, newDeadline));
		},
	},
	template: `
		<div class="bizproc-task-node-deadline" data-testid="bizproc-task-node-overdue">
			<div class="bizproc-task-node-deadline__field">
				<select
					class="bizproc-task-node-control"
					:value="action.type"
					:aria-label="loc('BIZPROC_TASK_NODE_ACTIVITY_OVERDUE_LABEL')"
					data-testid="bizproc-task-node-overdue-type"
					@change="onTypeChange($event.target.value)"
				>
					<option value="" disabled>
						{{ loc('BIZPROC_TASK_NODE_ACTIVITY_OVERDUE_PLACEHOLDER') }}
					</option>
					<option v-for="type in actionTypes" :key="type" :value="type">
						{{ actionTitle(type) }}
					</option>
				</select>
				<BxText3Xs
					v-if="isTypeMissing"
					class="bizproc-task-node-deadline__hint --required"
					data-testid="bizproc-task-node-overdue-type-missing"
				>
					{{ loc('BIZPROC_TASK_NODE_ACTIVITY_OVERDUE_REQUIRED') }}
				</BxText3Xs>
			</div>

			<div v-if="isReassign" class="bizproc-task-node-deadline__field">
				<BxText3Xs class="bizproc-task-node-deadline__label">
					{{ loc('BIZPROC_TASK_NODE_ACTIVITY_OVERDUE_RECIPIENTS') }}
				</BxText3Xs>
				<RecipientsField @update:recipients="onRecipientsUpdate"/>
				<BxText3Xs
					v-if="areRecipientsMissing"
					class="bizproc-task-node-deadline__hint --required"
					data-testid="bizproc-task-node-overdue-recipients-missing"
				>
					{{ loc('BIZPROC_TASK_NODE_ACTIVITY_OVERDUE_RECIPIENTS_REQUIRED') }}
				</BxText3Xs>

				<div
					class="bizproc-task-node-deadline__checkbox"
					data-testid="bizproc-task-node-overdue-new-deadline-toggle"
				>
					<Checkbox
						:id="NEW_DEADLINE_ID"
						:size="CheckboxSize.Sm"
						:modelValue="hasNewDeadline"
						@update:modelValue="onNewDeadlineToggle"
					/>
					<BxText3Xs
						tag="label"
						class="bizproc-task-node-deadline__checkbox-label"
						:for="NEW_DEADLINE_ID"
					>
						{{ loc('BIZPROC_TASK_NODE_ACTIVITY_OVERDUE_NEW_DEADLINE') }}
					</BxText3Xs>
				</div>
				<DeadlineField
					v-if="hasNewDeadline"
					:deadline="action.newDeadline"
					testId="bizproc-task-node-overdue-new-deadline"
					@update:deadline="onNewDeadlineUpdate"
				/>
			</div>

			<div v-else-if="!isTypeMissing" class="bizproc-task-node-deadline__field">
				<BxText3Xs class="bizproc-task-node-deadline__label">
					{{ loc('BIZPROC_TASK_NODE_ACTIVITY_OVERDUE_EXIT') }}
				</BxText3Xs>
				<select
					class="bizproc-task-node-control"
					:value="action.buttonId"
					:aria-label="loc('BIZPROC_TASK_NODE_ACTIVITY_OVERDUE_EXIT')"
					data-testid="bizproc-task-node-overdue-exit"
					@change="onExitChange($event.target.value)"
				>
					<option value="" disabled>
						{{ loc('BIZPROC_TASK_NODE_ACTIVITY_OVERDUE_EXIT_PLACEHOLDER') }}
					</option>
					<option v-for="button in orderedButtons" :key="button.id" :value="button.id">
						{{ buttonTitle(button) }}
					</option>
				</select>
				<BxText3Xs
					v-if="isExitMissing"
					class="bizproc-task-node-deadline__hint --required"
					data-testid="bizproc-task-node-overdue-exit-missing"
				>
					{{ loc('BIZPROC_TASK_NODE_ACTIVITY_OVERDUE_EXIT_REQUIRED') }}
				</BxText3Xs>
			</div>
		</div>
	`,
};
