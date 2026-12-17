// Strictness picker for one condition. Only the levels in `allowed` are ever rendered —
// a level absent from `allowedStrictness` cannot be reached through any prop combination. With one
// allowed level there is nothing to choose, so the switch itself disappears and only its name, its
// example and the reason the level is fixed remain, as plain text. That reason is the whole point of
// the branch: without it the missing switch reads as a choice taken away rather than one that never
// applied.
import { RadioButton } from 'ui.system.radiobutton.vue';
// Side-effect import: ui.system.radiobutton.vue's own config.php does not declare the vanilla
// ui.system.radiobutton as a dependency, so BX.UI.System.RadioButton (the parent namespace RadioButton.Vue
// attaches to) is not guaranteed to exist when this bundle runs. Importing it here makes chef record the
// dependency in this extension's config.php and closes that gap.
import 'ui.system.radiobutton';
import { Text2Xs, TextSm } from 'ui.system.typography.vue';
import { defineComponent, type PropType } from 'vue';

import { StrictnessExampleLangKey, StrictnessOrder, StrictnessTitleLangKey } from '../../const/strictness';
import type { StrictnessValue } from '../../const/strictness';
import './strictness-select.css';

export const StrictnessSelect = defineComponent({
	name: 'CrmDuplicateSearchStrictnessSelect',

	components: {
		RadioButton,
		TextSm,
		Text2Xs,
	},

	props: {
		fieldId: {
			type: String,
			required: true,
		},
		allowed: {
			type: Array as PropType<StrictnessValue[]>,
			required: true,
		},
		modelValue: {
			type: String as PropType<StrictnessValue>,
			required: true,
		},
		fixedReasonLangKey: {
			type: String,
			default: '',
		},
	},

	emits: ['update:modelValue'],

	computed: {
		orderedAllowed(): StrictnessValue[]
		{
			return orderAllowedStrictness(this.allowed);
		},

		group(): string
		{
			return `crm-duplicate-search-strictness-${this.fieldId}`;
		},
	},

	methods: {
		titleFor(level: StrictnessValue): string
		{
			return this.loc(StrictnessTitleLangKey[level]);
		},

		exampleFor(level: StrictnessValue): string
		{
			return this.loc(StrictnessExampleLangKey[level]);
		},

		handleSelect(level: StrictnessValue): void
		{
			if (level !== this.modelValue)
			{
				this.$emit('update:modelValue', level);
			}
		},
	},

	template: `
		<div
			class="crm-duplicate-search-strictness-select"
			:data-testid="'crm-duplicate-search-rule-strictness-' + fieldId"
		>
			<div v-if="orderedAllowed.length <= 1" class="crm-duplicate-search-strictness-select__single">
				<TextSm tag="span">{{ titleFor(modelValue) }}</TextSm>
				<Text2Xs tag="span" class="crm-duplicate-search-strictness-select__example">{{ exampleFor(modelValue) }}</Text2Xs>
				<Text2Xs
					v-if="fixedReasonLangKey !== ''"
					tag="span"
					data-testid="crm-duplicate-search-rule-strictness-fixed-reason"
					class="crm-duplicate-search-strictness-select__reason"
				>{{ loc(fixedReasonLangKey) }}</Text2Xs>
			</div>
			<template v-else>
				<label
					v-for="level in orderedAllowed"
					:key="level"
					class="crm-duplicate-search-strictness-select__option"
				>
					<RadioButton
						:group="group"
						:modelValue="modelValue === level"
						@update:modelValue="handleSelect(level)"
					/>
					<span class="crm-duplicate-search-strictness-select__option-text">
						<TextSm tag="span">{{ titleFor(level) }}</TextSm>
						<Text2Xs tag="span" class="crm-duplicate-search-strictness-select__example">{{ exampleFor(level) }}</Text2Xs>
					</span>
				</label>
			</template>
		</div>
	`,
});

/** Display order, filtered to what this field allows — a level absent from `allowed` never appears. */
export function orderAllowedStrictness(allowed: readonly StrictnessValue[]): StrictnessValue[]
{
	return StrictnessOrder.filter((level: StrictnessValue): boolean => allowed.includes(level));
}
