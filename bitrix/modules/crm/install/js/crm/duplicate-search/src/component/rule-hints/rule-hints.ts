// Renders whatever `feature/inspect-rule` decided applies, as `Alert`s. `rule-editor`
// hands this component the global slice (empty-field) once, and `condition-row` the per-field
// slice (low cardinality) for its own condition — this component itself does no
// filtering, only display.
import { Alert } from 'ui.system.alert.vue';
import { AlertDesign } from 'ui.system.alert';
import { TextSm } from 'ui.system.typography.vue';
import { defineComponent, type PropType } from 'vue';

import type { RuleHint } from '../../feature/inspect-rule/inspect-rule';
import './rule-hints.css';

const HintLangKey: Readonly<Record<RuleHint['type'], string>> = Object.freeze({
	emptyField: 'CRM_DUPLICATE_SEARCH_HINT_EMPTY_FIELD',
	lowCardinality: 'CRM_DUPLICATE_SEARCH_HINT_LOW_CARDINALITY',
});

function hintTestId(hint: RuleHint): string
{
	switch (hint.type)
	{
		case 'emptyField':
			return 'crm-duplicate-search-rule-empty-hint';

		case 'lowCardinality':
			return `crm-duplicate-search-rule-cardinality-hint-${hint.fieldId}`;

		default:
			return '';
	}
}

export const RuleHints = defineComponent({
	name: 'CrmDuplicateSearchRuleHints',

	components: {
		Alert,
		TextSm,
	},

	props: {
		hints: {
			type: Array as PropType<RuleHint[]>,
			default: (): RuleHint[] => [],
		},
	},

	setup()
	{
		return { design: AlertDesign.tintedWarning };
	},

	methods: {
		langKey(hint: RuleHint): string
		{
			return HintLangKey[hint.type];
		},

		testId: hintTestId,
	},

	template: `
		<Alert
			v-for="hint in hints"
			:key="hint.type + ('fieldId' in hint ? hint.fieldId : '')"
			:design="design"
			:data-testid="testId(hint)"
			class="crm-duplicate-search-rule-hints__alert"
		>
			<TextSm tag="span">{{ loc(langKey(hint)) }}</TextSm>
		</Alert>
	`,
});
