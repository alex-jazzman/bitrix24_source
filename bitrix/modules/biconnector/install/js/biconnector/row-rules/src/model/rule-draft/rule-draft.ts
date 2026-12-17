import { defineStore } from 'ui.vue3.pinia';

import type { DraftErrors, Rule, RuleValue } from '../rule/types';

export type RuleDraftState = {
	id: number | null,
	tableCode: string,
	fieldCode: string,
	values: RuleValue[],
	description: string,
	errors: DraftErrors,
	// The rule is referred to by cells of roles: its table and field do not change.
	isUsed: boolean,
	usageCount: number,
	// The rule is used and the user may not edit table rights: it is only shown.
	isReadOnly: boolean,
	// The definition as it was loaded or last saved: the draft is changed once it differs.
	baseline: string,
	// Text typed into the values and not added yet: the window keeps it as a change.
	typedValue: string,
};

type DraftDefinition = Pick<RuleDraftState, 'tableCode' | 'fieldCode' | 'values' | 'description'>;

// The titles of values come from their selectors and may be refined after loading: a value is told by its key.
function snapshot(draft: DraftDefinition): string
{
	return JSON.stringify({
		tableCode: draft.tableCode,
		fieldCode: draft.fieldCode,
		values: draft.values.map((value: RuleValue): string[] => {
			switch (value.type)
			{
				case 'token':
					return ['token', value.code];
				case 'department':
					return ['department', value.value, value.subtree ? 'subtree' : 'node'];
				default:
					return [value.type, value.value];
			}
		}),
		description: draft.description,
	});
}

function createEmptyDraft(): RuleDraftState
{
	return {
		id: null,
		tableCode: '',
		fieldCode: '',
		values: [],
		description: '',
		errors: {},
		isUsed: false,
		usageCount: 0,
		isReadOnly: false,
		baseline: '',
		typedValue: '',
	};
}

export const useRuleDraftStore = defineStore('biconnector-row-rules-draft', {
	state: (): RuleDraftState => {
		const draft = createEmptyDraft();
		draft.baseline = snapshot(draft);

		return draft;
	},
	getters: {
		isChanged: (state: RuleDraftState): boolean => {
			return snapshot(state) !== state.baseline || state.typedValue.trim() !== '';
		},
	},
	actions: {
		takeBaseline(): void
		{
			this.baseline = snapshot(this);
		},
		setTypedValue(text: string): void
		{
			this.typedValue = text;
		},
		setTable(code: string): void
		{
			this.tableCode = code;
			this.fieldCode = '';
			this.values = [];
			this.typedValue = '';
			this.errors = {};
		},
		setField(code: string): void
		{
			this.fieldCode = code;
			this.values = [];
			this.typedValue = '';
			const errors = { ...this.errors };
			delete errors.fieldCode;
			delete errors.values;
			this.errors = errors;
		},
		loadFrom(rule: Rule): void
		{
			this.id = rule.id;
			this.tableCode = rule.tableCode;
			// A column that is gone from the table description is not selectable: it has to be chosen again.
			this.fieldCode = rule.fieldType === null ? '' : rule.fieldCode;
			this.values = rule.values.map((value) => ({ ...value }));
			this.description = rule.description;
			this.errors = {};
			this.isUsed = rule.isUsed;
			this.usageCount = rule.usageCount;
			this.isReadOnly = rule.isReadOnly;
			this.typedValue = '';
			this.takeBaseline();
		},
		// A new rule with the definition of the loaded one: no id and no usage.
		detach(): void
		{
			this.id = null;
			this.isUsed = false;
			this.usageCount = 0;
			this.isReadOnly = false;
		},
		// The rule became used while it was edited: its table and field are locked from now on.
		markUsed(usageCount: number | null): void
		{
			this.isUsed = true;
			this.usageCount = usageCount ?? this.usageCount;
		},
		// The rule became used while it was edited, and the user may not edit table rights.
		markReadOnly(usageCount: number | null): void
		{
			this.isUsed = true;
			this.isReadOnly = true;
			this.usageCount = usageCount ?? this.usageCount;
		},
		reset(): void
		{
			Object.assign(this, createEmptyDraft());
			this.takeBaseline();
		},
	},
});
