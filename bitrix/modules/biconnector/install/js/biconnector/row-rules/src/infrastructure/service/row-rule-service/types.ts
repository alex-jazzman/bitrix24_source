import type { FieldKind, FieldType } from '../../../model/rule/types';

export type RuleValueDto = {
	type: 'token',
	code: string,
	title?: string,
} | {
	type: 'constant',
	value: string | number,
	title?: string,
} | {
	type: 'department',
	value: string | number,
	subtree?: boolean,
	title?: string,
};

export type RuleUserDto = {
	id: number | string,
	name?: string,
};

export type RuleDto = {
	id: number | string,
	tableCode: string,
	tableName?: string,
	fieldCode: string,
	fieldName?: string,
	fieldType?: FieldType | null,
	fieldKind?: FieldKind | null,
	// The server derives it from the number of values; the window does not use it.
	operator?: string,
	values?: RuleValueDto[],
	description?: string | null,
	state?: string,
	isUsed?: boolean,
	usageCount?: number,
	isReadOnly?: boolean,
	createdBy?: RuleUserDto | null,
	updatedBy?: RuleUserDto | null,
	dateCreate?: string,
	dateModify?: string,
};

// The column as the column provider describes it: the item ID and title plus its custom data.
export type FieldDto = {
	code: string,
	name?: string,
	type: FieldType,
	kind?: FieldKind | null,
	tokens?: Array<{ code: string, title?: string }>,
	isSingleValue?: boolean,
	isPerson?: boolean,
};

export type RulePlaceDto = {
	tableCode?: string,
	tableName?: string,
	roleId?: number | string,
	roleName?: string,
	isLast?: boolean,
};

export type DeleteResponseDto = {
	id: number | string,
};

export type ErrorDto = {
	code?: string,
	message?: string,
	customData?: {
		field?: string,
		index?: number,
		existingId?: number | string,
		usageCount?: number | string,
		places?: RulePlaceDto[],
		confirmToken?: string,
		[key: string]: unknown,
	} | null,
};
