import { TextXs } from 'ui.system.typography.vue';

import { RegularityType, ReplicationSheetSection } from 'tasks.v2.const';
import { ReplicateRuleGenerator } from 'tasks.v2.component.fields.replication';

/**
 * DEADLINE column ("Due date"): the template's due-date rule (AC-S-072), not an
 * instance date. The label is computed on the front from cadenceParams+regularityType
 * with the same generator as the "Repeat condition" column. Clicking opens the
 * template card with the repeat settings sheet expanded, like the "Repeat condition"
 * column (AC-S-036/072), and points it at the card the due-date rule actually lives in.
 * Rendered as a native button for keyboard access; when the due-date text is
 * empty, an aria-label names the action instead of the em-dash placeholder.
 */
// @vue/component
export const DeadlineField = {
	name: 'ReplicationDeadlineField',
	components: {
		TextXs,
	},
	props: {
		rule: {
			/** @type RuleDto */
			type: Object,
			required: true,
		},
	},
	emits: ['open-repeat'],
	computed: {
		deadlineText(): string
		{
			try
			{
				const generator = new ReplicateRuleGenerator(this.rule.cadenceParams ?? {}, this.rule.regularityType);

				return generator.generateDeadlineColumn(this.rule.matchesWorkTime === true);
			}
			catch
			{
				return '';
			}
		},
		// For a "by due date" rhythm the due date comes from the rhythm itself, and the common
		// settings card hides its due-date row - point the sheet at the rhythm card instead.
		sheetSection(): string
		{
			return this.rule.regularityType === RegularityType.Deadline
				? ReplicationSheetSection.Cadence
				: ReplicationSheetSection.Common;
		},
	},
	methods: {
		handleOpenRepeat(): void
		{
			this.$emit('open-repeat', this.rule.templateId, this.sheetSection);
		},
	},
	template: `
		<button
			type="button"
			class="tasks-replication-deadline"
			:data-testid="'tasks-replication-deadline-' + rule.templateId"
			:aria-label="deadlineText ? null : loc('TASKS_V2_REPLICATION_EDIT_REPEAT')"
			@click.stop="handleOpenRepeat"
		>
			<TextXs
				v-if="deadlineText"
				class="tasks-replication-deadline__text"
				wrap="truncate"
			>{{ deadlineText }}</TextXs>
			<TextXs v-else class="tasks-replication-deadline__empty">—</TextXs>
		</button>
	`,
};
