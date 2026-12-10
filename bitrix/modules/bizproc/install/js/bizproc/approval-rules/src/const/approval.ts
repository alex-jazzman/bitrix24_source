import { type AiScope, type Logic, type Outcome } from './types';

/**
 * The closed lists and the limits of a set. They repeat what `Bitrix\Bizproc\Controller\ApprovalRules`
 * accepts: the editor offers nothing the server would refuse, and the server stays the one who decides.
 */

export const LOGIC: Logic[] = ['AND', 'OR'];

export const LOGIC_PHRASES: Record<Logic, string> = {
	AND: 'BIZPROC_APPROVAL_RULES_LOGIC_AND',
	OR: 'BIZPROC_APPROVAL_RULES_LOGIC_OR',
};

export const OUTCOME: { APPROVE: 'APPROVE', REJECT: 'REJECT', MANUAL: 'MANUAL' } = {
	APPROVE: 'APPROVE',
	REJECT: 'REJECT',
	/** the rule stops the parsing: the task is left to the employee, the heads are not asked */
	MANUAL: 'MANUAL',
};

export const OUTCOMES: Outcome[] = [OUTCOME.APPROVE, OUTCOME.REJECT, OUTCOME.MANUAL];

export const OUTCOME_PHRASES: Record<Outcome, string> = {
	APPROVE: 'BIZPROC_APPROVAL_RULES_OUTCOME_APPROVE',
	REJECT: 'BIZPROC_APPROVAL_RULES_OUTCOME_REJECT',
	MANUAL: 'BIZPROC_APPROVAL_RULES_OUTCOME_MANUAL',
};

export const CONDITION_KIND: { FIELD: 'FIELD', AI: 'AI' } = {
	FIELD: 'FIELD',
	AI: 'AI',
};

export const AI_SCOPE: { WHOLE: 'WHOLE', FIELDS: 'FIELDS' } = {
	/** the printed values of every field of the document, the ones the employee sees in the task */
	WHOLE: 'WHOLE',
	FIELDS: 'FIELDS',
};

export const AI_SCOPES: AiScope[] = [AI_SCOPE.WHOLE, AI_SCOPE.FIELDS];

export const AI_SCOPE_PHRASES: Record<AiScope, string> = {
	WHOLE: 'BIZPROC_APPROVAL_RULES_AI_SCOPE_WHOLE',
	FIELDS: 'BIZPROC_APPROVAL_RULES_AI_SCOPE_FIELDS',
};

export const OPERATORS: string[] = [
	'eq',
	'ne',
	'gt',
	'gte',
	'lt',
	'lte',
	'contains',
	'not_contains',
	'regexp',
	'empty',
	'not_empty',
];

export const OPERATOR_PHRASES: Record<string, string> = {
	eq: 'BIZPROC_APPROVAL_RULES_OPERATOR_EQ',
	ne: 'BIZPROC_APPROVAL_RULES_OPERATOR_NE',
	gt: 'BIZPROC_APPROVAL_RULES_OPERATOR_GT',
	gte: 'BIZPROC_APPROVAL_RULES_OPERATOR_GTE',
	lt: 'BIZPROC_APPROVAL_RULES_OPERATOR_LT',
	lte: 'BIZPROC_APPROVAL_RULES_OPERATOR_LTE',
	contains: 'BIZPROC_APPROVAL_RULES_OPERATOR_CONTAINS',
	not_contains: 'BIZPROC_APPROVAL_RULES_OPERATOR_NOT_CONTAINS',
	regexp: 'BIZPROC_APPROVAL_RULES_OPERATOR_REGEXP',
	empty: 'BIZPROC_APPROVAL_RULES_OPERATOR_EMPTY',
	not_empty: 'BIZPROC_APPROVAL_RULES_OPERATOR_NOT_EMPTY',
};

/** the operators that need no value beside them */
export const PRESENCE_OPERATORS: string[] = ['empty', 'not_empty'];

/** the only operator whose value the editor can check before the save */
export const REGEXP_OPERATOR = 'regexp';

export const LIMIT = {
	RULES: 50,
	GROUPS: 10,
	CONDITIONS: 20,
	TEXT_LENGTH: 1000,
	/** the fields an AI condition of the narrow scope lists; the server bounds them by MAX_CONDITIONS */
	AI_FIELDS: 20,
	FIELD_LENGTH: 255,
	NAME_LENGTH: 255,
	/** the description the rules are drafted from; `ApprovalRules::MAX_DRAFT_TEXT_LENGTH` of the server */
	DRAFT_TEXT_LENGTH: 4000,
};

/**
 * The least `max_input_vars` a portal of the product is set up with: the check of the box requires it
 * of a portal (`main/classes/general/site_checker.php`), while php itself defaults to a tenth of that.
 */
export const MAX_INPUT_VARS = 10000;

/**
 * How many form fields a write of the editor may spell. The rest is left to the fields of the request
 * beside the set - the token of the session, the name of the action, the switch and the name of the
 * set. A set that asks for more is refused here: php would take it, cut it on whatever field the
 * limit fell on and leave the request looking whole.
 */
export const FORM_FIELDS_BUDGET = MAX_INPUT_VARS - 100;

/** the step between the sorts of neighbours, so a rule can be squeezed between two without a renumber */
export const SORT_STEP = 10;

export const ACTION = {
	GET: 'bizproc.ApprovalRules.get',
	SAVE: 'bizproc.ApprovalRules.save',
	SET_USER_SWITCH: 'bizproc.ApprovalRules.setUserSwitch',
	SET_NOTIFY_SWITCH: 'bizproc.ApprovalRules.setNotifySwitch',
	GET_ASSIGNABLE: 'bizproc.ApprovalRules.getAssignable',
	ASSIGN: 'bizproc.ApprovalRules.assign',
	UNASSIGN: 'bizproc.ApprovalRules.unassign',
	/** asks the model for a draft and answers with the hash of the queue job, not with the draft */
	DRAFT_FROM_TEXT: 'bizproc.ApprovalRules.draftFromText',
	/** reads the answer that came on the pull channel into a set, by the checks of the save */
	NORMALIZE_DRAFT: 'bizproc.ApprovalRules.normalizeDraft',
	/** reads the decision history of the opened type into rules; writes nothing */
	SUGGEST: 'bizproc.ApprovalRules.suggest',
	/** reads the answer of the model on the signed candidates into rules; writes nothing */
	RECONCILE_SUGGESTIONS: 'bizproc.ApprovalRules.reconcileSuggestions',
};

/**
 * How long the suggestions wait for the answer of the model. When it does not come in time, the rules
 * of the statistics stay as they are.
 */
export const SUGGESTION_ANSWER_TIMEOUT = 60 * 1000;

/** The entity of `ui.entity-selector` the subordinates are picked from and the names are read by. */
export const USER_ENTITY = 'user';

/** The context both pickers of the editor share, so what one of them remembers the other knows. */
export const SELECTOR_CONTEXT = 'BIZPROC_APPROVAL_RULES';
