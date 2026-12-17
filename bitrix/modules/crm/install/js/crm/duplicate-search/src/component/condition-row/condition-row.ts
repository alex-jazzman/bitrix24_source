// One row of the rule being built: the field name, the level it is compared at, the move that takes
// it into a set of its own, and any hints that apply to it. Which set the row belongs to is drawn by
// `rule-editor` — that is a fact about the set, not about this condition.
import { Alert } from 'ui.system.alert.vue';
import { AlertDesign } from 'ui.system.alert';
import { Button as UiButton, AirButtonStyle, ButtonSize } from 'ui.vue3.components.button';
import { TextSm } from 'ui.system.typography.vue';
import { defineComponent, type PropType } from 'vue';

import { RuleHints } from '../rule-hints/rule-hints';
import { StrictnessPopover } from '../strictness-popover/strictness-popover';
import type { RuleHint } from '../../feature/inspect-rule/inspect-rule';
import type { RuleCondition, RuleField } from '../../types';
import type { StrictnessValue } from '../../const/strictness';
import './condition-row.css';

export const ConditionRow = defineComponent({
	name: 'CrmDuplicateSearchConditionRow',

	components: {
		Alert,
		TextSm,
		UiButton,
		StrictnessPopover,
		RuleHints,
	},

	props: {
		index: {
			type: Number,
			required: true,
		},
		condition: {
			type: Object as PropType<RuleCondition>,
			required: true,
		},
		field: {
			type: Object as PropType<RuleField | null>,
			default: null,
		},
		isMissing: {
			type: Boolean,
			default: false,
		},
		hints: {
			type: Array as PropType<RuleHint[]>,
			default: (): RuleHint[] => [],
		},
		canSplit: {
			type: Boolean,
			default: false,
		},
		canMerge: {
			type: Boolean,
			default: false,
		},
	},

	emits: ['setStrictness', 'splitToNewSet', 'mergeIntoPreviousSet', 'removeCondition'],

	setup()
	{
		return {
			missingAlertDesign: AlertDesign.tintedAlert,
			moveButtonStyle: AirButtonStyle.PLAIN_ACCENT,
			moveButtonSize: ButtonSize.EXTRA_SMALL,
		};
	},

	computed: {
		title(): string
		{
			return this.field?.title ?? this.condition.fieldId;
		},

		/**
		 * A condition offers exactly one move, and which one depends on where it sits: a row that
		 * heads a set can only rejoin the set before it, any other row can only leave into a set of
		 * its own. Offering both at once would name a state the row is not in.
		 */
		moveLangKey(): string
		{
			return this.canMerge
				? 'CRM_DUPLICATE_SEARCH_RULE_CONDITION_MERGE'
				: 'CRM_DUPLICATE_SEARCH_RULE_CONDITION_SPLIT'
			;
		},
	},

	methods: {
		handleSetStrictness(strictness: StrictnessValue): void
		{
			this.$emit('setStrictness', this.condition.fieldId, strictness);
		},

		handleMove(): void
		{
			this.$emit(
				this.canMerge ? 'mergeIntoPreviousSet' : 'splitToNewSet',
				this.condition.fieldId,
			);
		},

		handleRemove(): void
		{
			this.$emit('removeCondition', this.index);
		},
	},

	template: `
		<div
			class="crm-duplicate-search-condition-row"
			:data-testid="'crm-duplicate-search-rule-condition-' + condition.fieldId"
		>
			<div class="crm-duplicate-search-condition-row__line">
				<TextSm accent tag="span" class="crm-duplicate-search-condition-row__title">{{ title }}</TextSm>

				<StrictnessPopover
					v-if="!isMissing && field"
					:field="field"
					:model-value="condition.strictness"
					@update:model-value="handleSetStrictness"
				/>

				<UiButton
					v-if="canSplit || canMerge"
					class="crm-duplicate-search-condition-row__move"
					:dataset="{ testid: 'crm-duplicate-search-rule-move-' + condition.fieldId }"
					:text="loc(moveLangKey)"
					:style="moveButtonStyle"
					:size="moveButtonSize"
					@click="handleMove"
				/>

				<UiButton
					v-if="isMissing"
					class="crm-duplicate-search-condition-row__remove"
					:dataset="{ testid: 'crm-duplicate-search-rule-remove-' + condition.fieldId }"
					:text="loc('CRM_DUPLICATE_SEARCH_RULE_CONDITION_REMOVE')"
					:style="moveButtonStyle"
					:size="moveButtonSize"
					@click="handleRemove"
				/>
			</div>

			<Alert v-if="isMissing" :design="missingAlertDesign" class="crm-duplicate-search-condition-row__missing">
				<TextSm tag="span">{{ loc('CRM_DUPLICATE_SEARCH_RULE_FIELD_MISSING', { '#FIELD_ID#': condition.fieldId }) }}</TextSm>
			</Alert>

			<RuleHints :hints="hints" />
		</div>
	`,
});
