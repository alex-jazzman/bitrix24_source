/**
 * The set of rules of the employee as the editor keeps it. The shape repeats the answer of
 * `bizproc.ApprovalRules.get` field for field, with one addition: every rule carries a `clientId` the
 * editor orders and redraws by, because a rule that was never saved has no id of its own yet.
 */

export type Logic = 'AND' | 'OR';

export type Outcome = 'APPROVE' | 'REJECT' | 'MANUAL';

export type ConditionKind = 'FIELD' | 'AI';

export type AiScope = 'WHOLE' | 'FIELDS';

export type FieldCondition = {
	/** the editor addresses a condition by this and never sends it: the server knows no such field */
	clientId: string,
	kind: 'FIELD',
	field: string,
	operator: string,
	value: string,
};

/** The question of an AI condition travels flat: the question, the scope and the listed fields. */
export type AiCondition = {
	clientId: string,
	kind: 'AI',
	question: string,
	scope: AiScope,
	fields: string[],
};

export type Condition = FieldCondition | AiCondition;

export type ConditionGroup = {
	clientId: string,
	sort: number,
	logic: Logic,
	conditions: Condition[],
};

export type Rule = {
	clientId: string,
	id: number | null,
	sort: number,
	logic: Logic,
	outcome: Outcome,
	/** signed document type the rule is bound to; null means every type */
	documentType: string | null,
	groups: ConditionGroup[],
};

export type Assignment = {
	userId: number,
	isSubordinate: boolean,
};

export type RuleSet = {
	id: number | null,
	ownerId: number | null,
	name: string,
	isActive: boolean,
	/** who handed the set out; null in the own set of the employee */
	assignedBy: number | null,
	rules: Rule[],
	assignedTo: Assignment[],
};

/**
 * A document type the rules may be written for. The editor signs none itself: the identifier is the
 * signed type the surface that opened the editor handed over, and the server takes no other.
 */
export type DocumentTypeOption = {
	id: string,
	name: string,
};

export type DocumentField = {
	id: string,
	name: string,
	type: string,
	multiple: boolean,
	/** the operators the server allows for this very field */
	operators: string[],
};

/** Everything one call of `get` brings: the own set, both personal switches and what the heads handed. */
export type ApprovalRulesState = {
	set: RuleSet | null,
	isAiEnabled: boolean,
	userSwitch: boolean,
	notifySwitch: boolean,
	assignedSets: RuleSet[],
	fields: DocumentField[],
};

/**
 * A refusal addressed to the place it belongs to. `groupIndex` is null when the rule as a whole is
 * refused, `conditionIndex` - when the group is.
 */
export type ValidationError = {
	ruleIndex: number | null,
	groupIndex: number | null,
	conditionIndex: number | null,
	field: string,
	message: string,
};

export type ValidationResult = {
	valid: boolean,
	errors: ValidationError[],
};

/**
 * A rule the server read out of the decisions of the employee, not saved anywhere yet. `basis` is how
 * many decisions back it; it lives on the client only and never travels with a save.
 */
export type RuleSuggestion = {
	rule: Rule,
	basis: number,
};

/** `not_enough_history` is an answer, not a refusal: there is nothing to suggest from yet. */
export type SuggestionStatus = 'ok' | 'not_enough_history';

/**
 * What one call of `suggest` brings: the rules of the statistics, the signed package of their
 * candidates and the hash of the queue job the answer of the model comes by. Both are null when the
 * model was not asked.
 */
export type SuggestionBatch = {
	status: SuggestionStatus,
	suggestions: RuleSuggestion[],
	package: string | null,
	hash: string | null,
};
