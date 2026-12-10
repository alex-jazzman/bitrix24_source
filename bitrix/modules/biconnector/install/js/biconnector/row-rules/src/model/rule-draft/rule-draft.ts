import { defineStore } from 'ui.vue3.pinia';

import type { DraftErrors, Rule, RuleOperator, RuleValue } from '../rule/types';

export type RuleDraftState = {
	id: number | null,
	tableCode: string,
	fieldCode: string,
	operator: RuleOperator | '',
	values: RuleValue[],
	description: string,
	errors: DraftErrors,
	// The rule is referred to by cells of roles: its table, field and operator do not change.
	isUsed: boolean,
	usageCount: number,
	// The rule is used and the user may not edit table rights: it is only shown.
	isReadOnly: boolean,
};

function createEmptyDraft(): RuleDraftState
{
	return {
		id: null,
		tableCode: '',
		fieldCode: '',
		operator: '',
		values: [],
		description: '',
		errors: {},
		isUsed: false,
		usageCount: 0,
		isReadOnly: false,
	};
}

export const useRuleDraftStore = defineStore('biconnector-row-rules-draft', {
	state: (): RuleDraftState => createEmptyDraft(),
	actions: {
		setTable(code: string): void
		{
			this.tableCode = code;
			this.fieldCode = '';
			this.values = [];
			this.errors = {};
		},
		setField(code: string): void
		{
			this.fieldCode = code;
			this.values = [];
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
			this.operator = rule.operator;
			this.values = rule.values.map((value) => ({ ...value }));
			this.description = rule.description;
			this.errors = {};
			this.isUsed = rule.isUsed;
			this.usageCount = rule.usageCount;
			this.isReadOnly = rule.isReadOnly;
		},
		// A new rule with the definition of the loaded one: no id and no usage.
		detach(): void
		{
			this.id = null;
			this.isUsed = false;
			this.usageCount = 0;
			this.isReadOnly = false;
		},
		// The rule became used while it was edited: its table, field and operator are locked from now on.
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
		},
	},
});
