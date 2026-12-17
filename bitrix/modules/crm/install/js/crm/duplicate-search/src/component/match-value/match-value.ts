// One matched condition on one record. An array of these, one per condition of the group's matched
// "и" clause, is what a single matched field would have hidden: showing only one match for a
// multi-condition rule ("фамилия и телефон и почта") would have looked like the records were linked
// by that one field alone.
import { Text2Xs, TextSm } from 'ui.system.typography.vue';
import { defineComponent, type PropType } from 'vue';

import { Strictness } from '../../const/strictness';
import type { ResultMatch } from '../../types';
import './match-value.css';

export const MatchValue = defineComponent({
	name: 'CrmDuplicateSearchMatchValue',

	components: {
		Text2Xs,
		TextSm,
	},

	props: {
		match: {
			type: Object as PropType<ResultMatch>,
			required: true,
		},
	},

	computed: {
		showNormalizedValue(): boolean
		{
			const { value, normalizedValue, matchStrictness } = this.match;

			return matchStrictness === Strictness.Normalized
				&& normalizedValue !== '' && normalizedValue.toLowerCase() !== value.toLowerCase();
		},

		showPartialValue(): boolean
		{
			return this.match.matchStrictness === Strictness.Partial && (this.match.matchedValue ?? '') !== '';
		},
	},

	template: `
		<div class="crm-duplicate-search-match-value">
			<Text2Xs tag="span" class="crm-duplicate-search-match-value__title">{{ match.fieldTitle }}</Text2Xs>
			<template v-if="!match.isHidden">
				<TextSm tag="span" class="crm-duplicate-search-match-value__value">{{ match.value }}</TextSm>
				<Text2Xs
					v-if="showNormalizedValue"
					tag="span"
					class="crm-duplicate-search-match-value__normalized"
					data-testid="crm-duplicate-search-match-value-normalized"
				>{{ loc('CRM_DUPLICATE_SEARCH_RESULT_MATCH_NORMALIZED', { '#VALUE#': match.normalizedValue }) }}</Text2Xs>
				<Text2Xs
					v-if="showPartialValue"
					tag="span"
					class="crm-duplicate-search-match-value__normalized"
					data-testid="crm-duplicate-search-match-value-partial"
				>{{ loc('CRM_DUPLICATE_SEARCH_RESULT_MATCH_PARTIAL', { '#VALUE#': match.matchedValue }) }}</Text2Xs>
			</template>
			<TextSm v-else tag="span" class="crm-duplicate-search-match-value__hidden">
				{{ loc('CRM_DUPLICATE_SEARCH_RESULT_MATCH_HIDDEN') }}
			</TextSm>
		</div>
	`,
});
