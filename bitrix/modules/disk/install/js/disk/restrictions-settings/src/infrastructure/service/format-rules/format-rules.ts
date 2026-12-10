import { ajax, Type } from 'main.core';

import { type FormatRule } from '../../../model/format-rule/format-rule';
import { type EffectivePolicy, type FormatRuleDraft } from '../../../model/format-rule/types';

import {
	type FormatRuleSaveFailure,
	mapDraftToDto,
	mapEffectivePolicyToModel,
	mapFailureToModel,
	mapRuleToModel,
} from './mappers';
import {
	type EffectivePolicyResponseDto,
	type FormatRuleErrorDto,
	type RuleListResponseDto,
	type RuleResponseDto,
} from './types';

export type { FormatRuleSaveFailure } from './mappers';

const ACTION_PREFIX = 'disk.api.restrictions.formatRule';

export const FormatRuleErrorCode = Object.freeze({
	Transport: 'transport',
	AlreadyExists: 'FORMAT_RULE_ALREADY_EXISTS',
	EmptyAppend: 'FORMAT_RULE_EMPTY_APPEND',
	EmptyReplaceUnconfirmed: 'FORMAT_RULE_EMPTY_REPLACE_UNCONFIRMED',
	LimitExceeded: 'FORMAT_RULE_LIMIT_EXCEEDED',
	AddresseeInvalid: 'FORMAT_RULE_ADDRESSEE_INVALID',
	NotFound: 'FORMAT_RULE_NOT_FOUND',
	ModeInvalid: 'FORMAT_RULE_MODE_INVALID',
	UserNotFound: 'FORMAT_RULE_USER_NOT_FOUND',
	InvalidPage: 'INVALID_PAGE',
	InvalidExtensions: 'INVALID_EXTENSIONS',
	PolicyTooLarge: 'POLICY_TOO_LARGE',
	InvalidPresets: 'INVALID_PRESETS',
	Unavailable: 'RESTRICTIONS_UNAVAILABLE',
	AccessDenied: 'ACCESS_DENIED',
});

// A refusal the controller named keeps its code, its own text and what it named back; everything
// else arrives as a transport failure without a message the section could show.
export class FormatRuleRequestError extends Error
{
	readonly failure: FormatRuleSaveFailure;

	constructor(failure: FormatRuleSaveFailure)
	{
		super(failure.message);
		this.name = 'FormatRuleRequestError';
		this.failure = failure;
	}

	get code(): string
	{
		return this.failure.code;
	}
}

function toRequestError(failure: unknown): FormatRuleRequestError
{
	const errors = Type.isPlainObject(failure) ? (failure as { errors?: unknown }).errors : null;
	if (Type.isArray(errors) && errors.length > 0)
	{
		const error = errors[0] as { code?: unknown, message?: unknown, customData?: unknown };
		if (Type.isStringFilled(error.code))
		{
			return new FormatRuleRequestError(mapFailureToModel(
				error.code,
				Type.isStringFilled(error.message) ? error.message : '',
				Type.isPlainObject(error.customData) ? (error.customData as FormatRuleErrorDto) : {},
			));
		}
	}

	return createTransportError();
}

function createTransportError(): FormatRuleRequestError
{
	return new FormatRuleRequestError(mapFailureToModel(FormatRuleErrorCode.Transport, '', {}));
}

function assertSucceeded(response: unknown): void
{
	if (!Type.isPlainObject(response) || (response as { status?: unknown }).status !== 'success')
	{
		throw createTransportError();
	}
}

function assertSuccess<Data>(response: unknown): Data
{
	assertSucceeded(response);

	if (!Type.isPlainObject((response as { data?: unknown }).data))
	{
		throw createTransportError();
	}

	return (response as { data: Data }).data;
}

/**
 * The reading actions answer GET only, and what they are asked travels in the query string:
 * runAction leaves config.data to the body of the request, and a GET request has no body to read.
 */
async function read<Data>(action: string, parameters: Record<string, number>): Promise<Data>
{
	const response = await ajax
		.runAction(`${ACTION_PREFIX}.${action}`, { method: 'GET', getParameters: parameters })
		.catch((failure: unknown) => {
			throw toRequestError(failure);
		});

	return assertSuccess<Data>(response);
}

async function write(action: string, data: Record<string, unknown>): Promise<unknown>
{
	return ajax
		.runAction(`${ACTION_PREFIX}.${action}`, { data })
		.catch((failure: unknown) => {
			throw toRequestError(failure);
		});
}

/**
 * Transport of the private rules of the format policy. Every refusal is thrown as
 * FormatRuleRequestError. Reading stays open where the portal does not apply the policy, saving
 * does not.
 */
export const formatRulesService = Object.freeze({
	async list(offset: number, limit: number): Promise<{ items: FormatRule[], total: number }>
	{
		const answer = await read<RuleListResponseDto>('list', { offset, limit });

		return {
			items: answer.items.map((rule) => mapRuleToModel(rule)),
			total: answer.total,
		};
	},

	async get(id: number): Promise<FormatRule>
	{
		const answer = await read<RuleResponseDto>('get', { id });

		return mapRuleToModel(answer.rule);
	},

	// Answers with the rule as it was stored: the server normalizes the list it takes.
	async save(draft: FormatRuleDraft): Promise<FormatRule>
	{
		const response = await write('save', { rule: mapDraftToDto(draft) });

		return mapRuleToModel(assertSuccess<RuleResponseDto>(response).rule);
	},

	// The removal answers with an empty list: its success is all there is to read.
	async remove(id: number): Promise<void>
	{
		assertSucceeded(await write('delete', { id }));
	},

	async getEffectivePolicy(userId: number): Promise<EffectivePolicy>
	{
		const answer = await read<EffectivePolicyResponseDto>('getEffectivePolicy', { userId });

		return mapEffectivePolicyToModel(answer);
	},
});

export type FormatRulesService = typeof formatRulesService;
