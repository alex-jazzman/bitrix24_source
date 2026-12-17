// Model <-> wire translation for the search transport. DTO-01 is the rule model verbatim,
// so `ruleToDto`/`dtoToRule` are identity on purpose — they exist so every
// call site reads the same as the other eight transport methods, not because there is anything
// to translate.
import { Loc, Type } from 'main.core';
import type { AjaxError } from 'main.core';

import type { RuleCondition, SearchRule } from '../../../types';

export function ruleToDto(rule: SearchRule): SearchRule
{
	return rule.map((condition: RuleCondition): RuleCondition => ({ ...condition }));
}

export function dtoToRule(dto: SearchRule): SearchRule
{
	return dto.map((condition: RuleCondition): RuleCondition => ({ ...condition }));
}

export class SearchServiceError extends Error
{
	readonly code: string;

	readonly customData: Record<string, unknown> | null;

	constructor(code: string, message: string, customData: Record<string, unknown> | null = null)
	{
		super(message);
		this.code = code;
		this.customData = customData;
	}
}

/**
 * `ajax.runAction()` rejects with the raw `AjaxResponse` envelope (core_ajax.js), not with an
 * Error instance. This turns that rejection into a typed, throwable error carrying the code and
 * customData the controller sent — nothing about the failure is lost on the way to
 * `lib/error-view`.
 */
export function toServiceError(rejection: unknown): SearchServiceError
{
	const ajaxError = extractFirstError(rejection);
	if (ajaxError === null)
	{
		// No server error envelope at all — a genuine transport failure (offline, timed out,
		// CORS...), not one of the documented API codes. `String(rejection)` is a technical value
		// (often literally "[object Object]" for a rejected `AjaxResponse`), not something to put in
		// front of a user.
		return new SearchServiceError(
			'DUPLICATE_SEARCH_TRANSPORT_ERROR',
			Loc.getMessage('CRM_DUPLICATE_SEARCH_ERROR_TRANSPORT') ?? String(rejection),
		);
	}

	return new SearchServiceError(
		String(ajaxError.code),
		ajaxError.message,
		(ajaxError.customData ?? null) as Record<string, unknown> | null,
	);
}

function extractFirstError(rejection: unknown): AjaxError | null
{
	if (!Type.isObject(rejection))
	{
		return null;
	}

	const errors = (rejection as { errors?: unknown }).errors;
	if (!Array.isArray(errors) || errors.length === 0)
	{
		return null;
	}

	return errors[0] as AjaxError;
}
