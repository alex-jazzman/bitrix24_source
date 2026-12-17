export type LabelDto = {
	id: number,
	name: string,
	mailboxId: number,
	sort: number,
	unread: number,
	// Always a palette code: a label without a saved color comes back with the default one.
	color: string,
};

export type LabelCounters = {
	[labelId: string]: number,
};

export type RuleConditionDto = {
	// The set of codes belongs to the server registry, so the client carries the code it was given.
	type: string,
	// 'Y' or 'N' for a boolean condition type.
	value: string,
};

export type LabelRuleDto = {
	id: number,
	labelId: number,
	// Joined by AND when the rule is matched.
	conditions: RuleConditionDto[],
};

// The kinds of value the client knows how to edit, unlike the open set of condition types.
export type RuleConditionValueType = 'email' | 'domain' | 'string' | 'bool';

export type RuleConditionTypeDto = {
	type: string,
	valueType: RuleConditionValueType,
	// Localized by the server, ready to be shown.
	title: string,
	// What the name of the condition does not say, empty when there is nothing to add. Comes from the
	// same registry that decides the check, so it cannot promise what the check does not do.
	hint: string,
};
