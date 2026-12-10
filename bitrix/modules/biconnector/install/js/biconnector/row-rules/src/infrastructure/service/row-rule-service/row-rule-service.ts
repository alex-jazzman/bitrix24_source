import { ajax, Type } from 'main.core';

import { NETWORK_ERROR_CODE, RuleError } from '../../../const/rule-error/rule-error';
import type { Rule, RuleFields } from '../../../model/rule/types';
import { mapPlace, mapRule } from './mappers';
import type { DeleteResponseDto, ErrorDto, RuleDto } from './types';

const ACTION_PREFIX = 'biconnector.rowrule.';

function toNullableInt(value: unknown): number | null
{
	if (value === null || value === undefined || value === '')
	{
		return null;
	}

	const number = Number(value);

	return Number.isInteger(number) ? number : null;
}

function toRuleError(reason: unknown): RuleError
{
	if (reason instanceof RuleError)
	{
		return reason;
	}

	// ajax.runAction rejects with the controller response, or with NETWORK_ERROR when there is no such response.
	const errors = Type.isPlainObject(reason) ? (reason as { errors?: unknown }).errors : null;
	const error: ErrorDto | null = (Type.isArray(errors) && Type.isPlainObject(errors[0])) ? errors[0] : null;
	if (error === null || !Type.isStringFilled(error.code) || error.code === NETWORK_ERROR_CODE)
	{
		return RuleError.network();
	}

	const customData = Type.isPlainObject(error.customData) ? error.customData : {};

	return new RuleError({
		code: error.code,
		message: Type.isStringFilled(error.message) ? error.message : RuleError.network().message,
		field: Type.isStringFilled(customData.field) ? customData.field : null,
		index: toNullableInt(customData.index),
		existingId: toNullableInt(customData.existingId),
		usageCount: toNullableInt(customData.usageCount),
		places: Type.isArray(customData.places)
			? customData.places.filter((place) => Type.isPlainObject(place)).map((place) => mapPlace(place))
			: [],
		confirmToken: Type.isStringFilled(customData.confirmToken) ? customData.confirmToken : null,
	});
}

/**
 * Resolves with the `data` of the controller answer; rejects with a RuleError.
 */
async function runAction<T>(action: string, data: object): Promise<T>
{
	try
	{
		const response = await ajax.runAction(ACTION_PREFIX + action, { data });

		return response.data as T;
	}
	catch (reason)
	{
		throw toRuleError(reason);
	}
}

export class RowRuleService
{
	async get(id: number): Promise<Rule>
	{
		return mapRule(await runAction<RuleDto>('get', { id }));
	}

	async add(fields: RuleFields): Promise<Rule>
	{
		return mapRule(await runAction<RuleDto>('add', { fields }));
	}

	/**
	 * A used rule is saved only with the token of ROW_RULE_CONFIRM_REQUIRED.
	 */
	async update(id: number, fields: RuleFields, confirmToken?: string): Promise<Rule>
	{
		const data = Type.isStringFilled(confirmToken) ? { id, fields, confirmToken } : { id, fields };

		return mapRule(await runAction<RuleDto>('update', data));
	}

	/**
	 * A used rule is deleted only with the token of ROW_RULE_CONFIRM_REQUIRED.
	 */
	async delete(id: number, confirmToken?: string): Promise<number>
	{
		const data = Type.isStringFilled(confirmToken) ? { id, confirmToken } : { id };
		const response = await runAction<DeleteResponseDto>('delete', data);

		return Number(response?.id);
	}
}

export const rowRuleService = new RowRuleService();
