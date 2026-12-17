import type {
	Field,
	Rule,
	RuleDraft,
	RuleFields,
	RuleFieldsValue,
	RulePlace,
	RuleUser,
	RuleValue,
} from '../../../model/rule/types';
import type {
	FieldDto,
	RuleDto,
	RulePlaceDto,
	RuleUserDto,
	RuleValueDto,
} from './types';

function toText(value: unknown): string
{
	if (typeof value === 'string')
	{
		return value;
	}

	return (typeof value === 'number' && Number.isFinite(value)) ? String(value) : '';
}

function toId(value: unknown): number
{
	const id = Number(value);

	return Number.isInteger(id) ? id : 0;
}

function mapUser(dto: RuleUserDto | null | undefined): RuleUser
{
	return {
		id: toId(dto?.id),
		name: toText(dto?.name),
	};
}

function mapValue(dto: RuleValueDto): RuleValue
{
	if (dto.type === 'token')
	{
		const code = toText(dto.code);

		return { type: 'token', code, title: toText(dto.title) || code };
	}

	const value = toText(dto.value);
	if (dto.type === 'department')
	{
		return { type: 'department', value, subtree: dto.subtree === true, title: toText(dto.title) || value };
	}

	return { type: 'constant', value, title: toText(dto.title) || value };
}

export function mapRule(dto: RuleDto): Rule
{
	const values = Array.isArray(dto.values) ? dto.values.map((value) => mapValue(value)) : [];
	const tableCode = toText(dto.tableCode);
	const fieldCode = toText(dto.fieldCode);

	return {
		id: toId(dto.id),
		tableCode,
		tableName: toText(dto.tableName) || tableCode,
		fieldCode,
		fieldName: toText(dto.fieldName) || fieldCode,
		fieldType: dto.fieldType ?? null,
		fieldKind: dto.fieldKind ?? null,
		values,
		description: toText(dto.description),
		isUsed: dto.isUsed === true,
		usageCount: Math.max(0, toId(dto.usageCount)),
		isReadOnly: dto.isReadOnly === true,
		createdBy: mapUser(dto.createdBy),
		updatedBy: mapUser(dto.updatedBy),
		dateCreate: toText(dto.dateCreate),
		dateModify: toText(dto.dateModify),
	};
}

export function mapPlace(dto: RulePlaceDto): RulePlace
{
	const tableCode = toText(dto?.tableCode);
	const roleId = toId(dto?.roleId);

	return {
		tableCode,
		tableName: toText(dto?.tableName) || tableCode,
		roleId,
		roleName: toText(dto?.roleName) || String(roleId),
		isLast: dto?.isLast === true,
	};
}

function mapFieldsValue(value: RuleValue): RuleFieldsValue
{
	switch (value.type)
	{
		case 'token':
			return { type: 'token', code: value.code };
		case 'department':
			return { type: 'department', value: String(value.value), subtree: value.subtree };
		default:
			return { type: 'constant', value: String(value.value) };
	}
}

export function mapRuleFields(draft: RuleDraft): RuleFields
{
	return {
		tableCode: draft.tableCode,
		fieldCode: draft.fieldCode,
		values: draft.values.map((value) => mapFieldsValue(value)),
		description: draft.description,
	};
}

export function mapField(dto: FieldDto): Field
{
	const code = toText(dto.code);
	const tokens = Array.isArray(dto.tokens) ? dto.tokens : [];

	return {
		code,
		name: toText(dto.name) || code,
		type: dto.type,
		kind: dto.kind ?? '',
		tokens: tokens.map((token) => {
			const tokenCode = toText(token.code);

			return { code: tokenCode, title: toText(token.title) || tokenCode };
		}),
		isSingleValue: dto.isSingleValue === true,
		isPerson: dto.isPerson === true,
	};
}
