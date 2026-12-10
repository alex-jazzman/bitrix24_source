import { Loc } from 'main.core';

import type { RulePlace } from '../../model/rule/types';

export const NETWORK_ERROR_CODE = 'NETWORK_ERROR';

export class RuleError extends Error
{
	readonly code: string;
	readonly field: string | null;
	readonly index: number | null;
	readonly existingId: number | null;
	readonly usageCount: number | null;
	readonly places: RulePlace[];
	readonly confirmToken: string | null;
	readonly isNetwork: boolean;

	constructor(params: {
		code: string,
		message: string,
		field?: string | null,
		index?: number | null,
		existingId?: number | null,
		usageCount?: number | null,
		places?: RulePlace[],
		confirmToken?: string | null,
	})
	{
		super(params.message);
		this.name = 'RuleError';
		this.code = params.code;
		this.field = params.field ?? null;
		this.index = params.index ?? null;
		this.existingId = params.existingId ?? null;
		this.usageCount = params.usageCount ?? null;
		this.places = params.places ?? [];
		this.confirmToken = params.confirmToken ?? null;
		this.isNetwork = params.code === NETWORK_ERROR_CODE;
	}

	static network(): RuleError
	{
		return new RuleError({
			code: NETWORK_ERROR_CODE,
			message: Loc.getMessage('BICONNECTOR_ROW_RULES_ERROR_NETWORK') ?? '',
		});
	}

	// The service rejects with RuleError only, anything else is a failure with no answer of the server.
	static from(reason: unknown): RuleError
	{
		return reason instanceof RuleError ? reason : RuleError.network();
	}
}

const FEATURE_DISABLED_CODE = 'ROW_RULE_FEATURE_DISABLED';
const NOT_FOUND_CODE = 'ROW_RULE_NOT_FOUND';
// The access filter of BI Builder refuses with these before the rule controller is reached.
const DENIED_CODES = new Set([
	'ROW_RULE_ACCESS_DENIED',
	FEATURE_DISABLED_CODE,
	'TOOL_DISABLED',
	'INSUFFICIENT_TARIFF',
]);

// Neither the missing right nor the switched off feature or tool passes on a retry.
export function isDeniedError(error: RuleError): boolean
{
	return DENIED_CODES.has(error.code);
}

export function isFeatureDisabledError(error: RuleError): boolean
{
	return error.code === FEATURE_DISABLED_CODE;
}

// The rule was deleted by someone else: a retry finds nothing either.
export function isNotFoundError(error: RuleError): boolean
{
	return error.code === NOT_FOUND_CODE;
}

// The rule is used: the save or the deletion waits for a confirmation with the token of the error.
export function isConfirmRequiredError(error: RuleError): boolean
{
	return error.code === 'ROW_RULE_CONFIRM_REQUIRED';
}

// The rule is used and the user may not edit table rights: the rule is only shown.
export function isInUseError(error: RuleError): boolean
{
	return error.code === 'ROW_RULE_IN_USE';
}

// The table or the field of a used rule does not change; `field` names the input.
export function isInUseLockedError(error: RuleError): boolean
{
	return error.code === 'ROW_RULE_IN_USE_LOCKED';
}
