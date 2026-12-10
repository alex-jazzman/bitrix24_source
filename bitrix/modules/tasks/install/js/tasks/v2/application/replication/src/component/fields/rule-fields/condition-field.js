import { TextXs } from 'ui.system.typography.vue';
import { UiLabel } from 'ui.system.label.vue';
import { LabelStyle, LabelSize } from 'ui.system.label';

import { ReplicationSheetSection } from 'tasks.v2.const';
import { ReplicateRuleGenerator } from 'tasks.v2.component.fields.replication';

import { RepeatStatus } from '../../../lib/rule-dto';

/**
 * CONDITION column ("Repeat condition"): human-readable cadence phrase + status
 * ("paused" / "finished", AC-S-071). Clicking opens the template card with the
 * repeat settings sheet expanded (AC-S-036/072) and points it at the cadence card -
 * the setting this column shows. Rendered as a native button so the action is
 * keyboard-accessible; the accessible name comes from the cadence text.
 */
// @vue/component
export const ConditionField = {
	name: 'ReplicationConditionField',
	components: {
		TextXs,
		UiLabel,
	},
	props: {
		rule: {
			/** @type RuleDto */
			type: Object,
			required: true,
		},
	},
	emits: ['open-repeat'],
	setup(): Object
	{
		return {
			LabelStyle,
			LabelSize,
		};
	},
	computed: {
		cadenceText(): string
		{
			try
			{
				return new ReplicateRuleGenerator(this.rule.cadenceParams ?? {}, this.rule.regularityType).generate();
			}
			catch
			{
				return '';
			}
		},
		isPaused(): boolean
		{
			return this.rule.repeatStatus === RepeatStatus.Paused;
		},
		isFinished(): boolean
		{
			return this.rule.repeatStatus === RepeatStatus.Finished;
		},
	},
	methods: {
		handleOpenRepeat(): void
		{
			this.$emit('open-repeat', this.rule.templateId, ReplicationSheetSection.Cadence);
		},
	},
	template: `
		<button
			type="button"
			class="tasks-replication-condition"
			:data-testid="'tasks-replication-condition-' + rule.templateId"
			@click.stop="handleOpenRepeat"
		>
			<TextXs class="tasks-replication-condition__text" wrap="break-words">{{ cadenceText }}</TextXs>
			<UiLabel
				v-if="isPaused"
				:style="LabelStyle.TINTED_WARNING"
				:size="LabelSize.XS"
				:value="loc('TASKS_V2_REPLICATION_STATUS_PAUSED')"
			/>
			<UiLabel
				v-else-if="isFinished"
				:style="LabelStyle.TINTED_NO_ACCENT"
				:size="LabelSize.XS"
				:value="loc('TASKS_V2_REPLICATION_STATUS_FINISHED')"
			/>
		</button>
	`,
};
