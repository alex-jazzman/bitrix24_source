import { Text } from 'main.core';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';
import { Text3Xs } from 'ui.system.typography.vue';
import { hint } from 'ui.vue3.directives.hint';
import { locMixin } from 'ui.vue3.mixins.loc-mixin';

import { REMINDER_SEQUENCE_PHRASES } from '../../constants';
import {
	addReminder,
	canAddReminder,
	reminderSequence,
	removeReminder,
	updateReminder,
} from '../../lib/reminders';
import { type TaskNodeDuration, type TaskNodeSettings } from '../../types';
import { DurationField } from '../duration-field/duration-field';

import './reminders-editor.css';

const ROW_KEY_LENGTH = 9;
const HINT_MAX_WIDTH = 320;

/**
 * A reminder is an interval (DTO-01 `Duration`) and carries no id of its own, so the row of the list
 * holds a key of its own. Rows are removed by index, and an index as a key would hand the state living
 * in the DOM of a removed row over to its neighbour.
 */
function createRowKey(): string
{
	return `rmd${Text.getRandom(ROW_KEY_LENGTH)}`;
}

type ComponentThis = {
	reminders: TaskNodeDuration[],
	settings: TaskNodeSettings,
	deadlineEnabled: boolean,
	rowKeys: string[],
	sequence: TaskNodeDuration[],
	canAdd: boolean,
	loc: (code: string, replacements?: Record<string, string>) => string,
	$emit: (event: string, reminders: TaskNodeDuration[]) => void,
};

/**
 * Reminders of the task: intervals counted back from its deadline. The author sees the sequence they add
 * up to before the node is saved (AC-040), because the rule of the runtime does not follow from the list
 * itself - a longer interval is an earlier reminder, and an interval that says nothing sends nothing.
 */
// @vue/component
export const RemindersEditor = {
	name: 'BizprocTaskNodeRemindersEditor',
	components: {
		BIcon,
		DurationField,
		BxText3Xs: Text3Xs,
	},
	directives: { hint },
	mixins: [locMixin],
	props: {
		reminders: {
			/** @type TaskNodeDuration[] */
			type: Array,
			required: true,
		},
		settings: {
			/** @type TaskNodeSettings */
			type: Object,
			required: true,
		},
		/** Reminders are counted from the deadline, so without a deadline there is nothing to count from. */
		deadlineEnabled: {
			type: Boolean,
			required: true,
		},
	},
	emits: ['update:reminders'],
	setup(): Record<string, unknown>
	{
		return { Outline };
	},
	data(this: ComponentThis): { rowKeys: string[] }
	{
		return { rowKeys: this.reminders.map(() => createRowKey()) };
	},
	computed:
	{
		sequence(this: ComponentThis): TaskNodeDuration[]
		{
			return reminderSequence(this.reminders);
		},
		canAdd(this: ComponentThis): boolean
		{
			return canAddReminder(this.reminders, this.settings);
		},
		addHintOptions(this: ComponentThis): Record<string, unknown> | null
		{
			return this.canAdd
				? null
				: {
					text: this.loc('BIZPROC_TASK_NODE_ACTIVITY_REMINDER_ADD_LIMIT_HINT', {
						'#LIMIT#': String(this.settings.remindersLimit),
					}),
					popupOptions: { maxWidth: HINT_MAX_WIDTH, offsetTop: 4 },
				}
			;
		},
	},
	methods:
	{
		sequenceItem(this: ComponentThis, reminder: TaskNodeDuration): string
		{
			return this.loc(REMINDER_SEQUENCE_PHRASES[reminder.type], {
				'#VALUE#': String(reminder.value),
			});
		},
		onOffsetUpdate(this: ComponentThis, index: number, offset: TaskNodeDuration): void
		{
			this.$emit('update:reminders', updateReminder(this.reminders, index, offset));
		},
		onAdd(this: ComponentThis): void
		{
			if (!this.canAdd)
			{
				return;
			}

			this.rowKeys.push(createRowKey());
			this.$emit('update:reminders', addReminder(this.reminders, this.settings));
		},
		onRemove(this: ComponentThis, index: number): void
		{
			this.rowKeys.splice(index, 1);
			this.$emit('update:reminders', removeReminder(this.reminders, index));
		},
	},
	template: `
		<div class="bizproc-task-node-reminders" data-testid="bizproc-task-node-reminders">
			<BxText3Xs v-if="!deadlineEnabled" class="bizproc-task-node-reminders__hint">
				{{ loc('BIZPROC_TASK_NODE_ACTIVITY_REMINDERS_NEED_DEADLINE') }}
			</BxText3Xs>

			<div
				v-for="(reminder, index) in reminders"
				:key="rowKeys[index]"
				class="bizproc-task-node-reminders__row"
			>
				<DurationField
					class="bizproc-task-node-reminders__offset"
					:duration="reminder"
					:label="loc('BIZPROC_TASK_NODE_ACTIVITY_REMINDER_OFFSET')"
					:unitLabel="loc('BIZPROC_TASK_NODE_ACTIVITY_REMINDER_OFFSET_TYPE')"
					:testId="'bizproc-task-node-reminder-' + index"
					@update:duration="onOffsetUpdate(index, $event)"
				/>
				<button
					type="button"
					class="bizproc-task-node-reminders__action"
					:aria-label="loc('BIZPROC_TASK_NODE_ACTIVITY_REMINDER_DELETE')"
					:data-testid="'bizproc-task-node-reminder-delete-' + index"
					@click="onRemove(index)"
				>
					<BIcon :name="Outline.TRASHCAN" :size="18" aria-hidden="true"/>
				</button>
			</div>

			<button
				v-hint="addHintOptions"
				type="button"
				class="bizproc-task-node-reminders__add"
				:class="{ '--disabled': !canAdd }"
				:aria-disabled="!canAdd"
				data-testid="bizproc-task-node-reminder-add"
				@click="onAdd"
			>
				<BIcon :name="Outline.PLUS_M" :size="20" aria-hidden="true"/>
				<span>{{ loc('BIZPROC_TASK_NODE_ACTIVITY_REMINDER_ADD') }}</span>
			</button>

			<div
				v-if="sequence.length > 0"
				class="bizproc-task-node-reminders__sequence"
				data-testid="bizproc-task-node-reminder-sequence"
			>
				<BxText3Xs class="bizproc-task-node-reminders__label">
					{{ loc('BIZPROC_TASK_NODE_ACTIVITY_REMINDER_SEQUENCE_LABEL') }}
				</BxText3Xs>
				<BxText3Xs
					v-for="(reminder, index) in sequence"
					:key="index"
					class="bizproc-task-node-reminders__sequence-item"
				>
					{{ sequenceItem(reminder) }}
				</BxText3Xs>
			</div>
		</div>
	`,
};
