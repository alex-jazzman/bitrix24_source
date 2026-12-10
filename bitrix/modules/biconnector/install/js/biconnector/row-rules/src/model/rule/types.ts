export type FieldType = 'int' | 'double' | 'string' | 'date' | 'datetime';

export type FieldKind = '' | 'employee' | 'department' | 'dictionary';

export type RuleOperator = 'equal' | 'in';

export type RuleValue = {
	type: 'token',
	code: string,
	title: string,
} | {
	type: 'constant',
	value: string,
	title: string,
};

export type RuleUser = {
	id: number,
	name: string,
};

export type Rule = {
	id: number,
	tableCode: string,
	tableName: string,
	fieldCode: string,
	fieldName: string,
	fieldType: FieldType | null,
	fieldKind: FieldKind | null,
	operator: RuleOperator,
	values: RuleValue[],
	description: string,
	isUsed: boolean,
	// Number of cells of roles that refer to the rule.
	usageCount: number,
	// The rule is used and the user may not edit table rights: it is shown, not edited.
	isReadOnly: boolean,
	createdBy: RuleUser,
	updatedBy: RuleUser,
	dateCreate: string,
	dateModify: string,
};

// A cell of a role that refers to a rule.
// `isLast`: the rule is the only one of the cell: without it the role sees every row.
export type RulePlace = {
	tableCode: string,
	tableName: string,
	roleId: number,
	roleName: string,
	isLast: boolean,
};

export type RuleDraft = Pick<Rule, 'tableCode' | 'fieldCode' | 'operator' | 'values' | 'description'>;

export type FieldToken = {
	code: string,
	title: string,
};

export type Field = {
	code: string,
	name: string,
	type: FieldType,
	kind: FieldKind,
	tokens: FieldToken[],
};

export type DraftErrorCode = 'required' | 'equal_many' | 'in_few' | 'invalid' | 'server';

export type DraftError = {
	code: DraftErrorCode,
	index?: number,
	// Server text, shown as plain text next to the field.
	message?: string,
};

export type DraftErrorField = 'tableCode' | 'fieldCode' | 'operator' | 'values' | 'description';

export type DraftErrors = Partial<Record<DraftErrorField, DraftError>>;

export type RuleFieldsValue = {
	type: 'token',
	code: string,
} | {
	type: 'constant',
	value: string,
};

export type RuleFields = {
	tableCode: string,
	fieldCode: string,
	operator: RuleOperator,
	values: RuleFieldsValue[],
	description: string,
};
