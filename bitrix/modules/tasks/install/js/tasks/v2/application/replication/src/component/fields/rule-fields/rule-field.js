import { Loc } from 'main.core';

import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';
import { TextSm } from 'ui.system.typography.vue';
import { UiLabel } from 'ui.system.label.vue';
import { LabelStyle, LabelSize, LabelIcon } from 'ui.system.label';

import { RegularityType } from 'tasks.v2.const';

import {
	RepeatStatus,
	RegularityTypeLocMessage,
} from '../../../lib/rule-dto';

/** Regularity type icon (per layout: repeat / flag / hourglass). */
const RegularityTypeIcon = Object.freeze({
	[RegularityType.Schedule]: Outline.REPEAT,
	[RegularityType.Deadline]: Outline.FLAG,
	[RegularityType.AfterCompletion]: Outline.HOURGLASS,
});

/** Type icon color: blue / orange / neutral. */
const RegularityTypeIconColor = Object.freeze({
	[RegularityType.Schedule]: 'var(--ui-color-accent-main-primary)',
	[RegularityType.Deadline]: 'var(--ui-color-accent-main-warning)',
	[RegularityType.AfterCompletion]: 'var(--ui-color-base-5)',
});

/**
 * NAME column ("Recurring task"): name + regularity type (icon + caption) + "Error" pill.
 * The primary section interaction: clicking the name opens the template card (AC-S-014).
 * Assignee/condition/deadline live in separate overlays (ASSIGNEE/CONDITION/DEADLINE).
 * Rendered as a native button for keyboard access, named after the rule, its importance,
 * its error state and its regularity type.
 */
// @vue/component
export const RuleField = {
	name: 'ReplicationRuleField',
	components: {
		BIcon,
		TextSm,
		UiLabel,
	},
	props: {
		rule: {
			/** @type RuleDto */
			type: Object,
			required: true,
		},
	},
	emits: ['open-template'],
	setup(): Object
	{
		return {
			LabelStyle,
			LabelSize,
			LabelIcon,
			RepeatStatus,
			Outline,
		};
	},
	computed: {
		typeText(): string
		{
			return Loc.getMessage(RegularityTypeLocMessage[this.rule.regularityType] ?? '');
		},
		typeIcon(): string
		{
			return RegularityTypeIcon[this.rule.regularityType] ?? Outline.REPEAT;
		},
		typeIconColor(): string
		{
			return RegularityTypeIconColor[this.rule.regularityType] ?? 'var(--ui-color-base-5)';
		},
		// A name taken from the content glues the title, the error pill and the type caption into
		// one run-on phrase (WCAG 1.3.1) - the same values are named as separate sentences here.
		// Importance is carried by an icon alone, so it is spelled out in its visual place.
		accessibleLabel(): string
		{
			const parts = [this.rule.name];

			if (this.rule.isImportant)
			{
				parts.push(this.loc('TASKS_V2_REPLICATION_IMPORTANT'));
			}

			if (this.rule.errorFlag)
			{
				parts.push(this.loc('TASKS_V2_REPLICATION_STATUS_ERROR'));
			}

			parts.push(this.typeText);

			return parts.filter(Boolean).join('. ');
		},
	},
	methods: {
		handleOpenTemplate(): void
		{
			this.$emit('open-template', this.rule.templateId);
		},
	},
	template: `
		<button
			type="button"
			class="tasks-replication-rule"
			:data-testid="'tasks-replication-name-' + rule.templateId"
			:aria-label="accessibleLabel"
			@click.stop="handleOpenTemplate"
		>
			<div class="tasks-replication-rule__name-line">
				<TextSm class="tasks-replication-rule__name" wrap="truncate">{{ rule.name }}</TextSm>
				<BIcon
					v-if="rule.isImportant"
					class="tasks-replication-rule__important"
					:name="Outline.FIRE_SOLID"
					:size="16"
					color="var(--ui-color-accent-main-warning)"
					aria-hidden="true"
				/>
				<UiLabel
					v-if="rule.errorFlag"
					class="tasks-replication-rule__error"
					:style="LabelStyle.TINTED_ALERT"
					:size="LabelSize.XS"
					:icon="LabelIcon.ATTENTION"
					:value="loc('TASKS_V2_REPLICATION_STATUS_ERROR')"
				/>
			</div>
			<div class="tasks-replication-rule__type">
				<BIcon
					class="tasks-replication-rule__type-icon"
					:name="typeIcon"
					:size="18"
					:color="typeIconColor"
					aria-hidden="true"
				/>
				<TextSm
					class="tasks-replication-rule__type-text"
					wrap="truncate"
					:style="{ color: 'var(--ui-color-text-secondary)' }"
				>{{ typeText }}</TextSm>
			</div>
		</button>
	`,
};
