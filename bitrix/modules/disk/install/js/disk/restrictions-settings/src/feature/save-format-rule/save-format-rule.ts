import { Loc } from 'main.core';

import {
	FormatRuleErrorCode,
	FormatRuleRequestError,
	formatRulesService,
	type FormatRulesService,
} from '../../infrastructure/service/format-rules/format-rules';
import { type FormatRule } from '../../model/format-rule/format-rule';
import { type CanSaveReason } from '../../model/format-rule/types';

/**
 * What came of a save, as the editor shows it. Only 'saved' closes the editor: every other answer
 * leaves what was entered where it was.
 */
export type FormatRuleSaveResult = {
	status: 'saved',
	rule: FormatRule,
} | {
	status: 'invalid',
	reason: CanSaveReason,
	message: string,
} | {
	status: 'cancelled',
} | {
	status: 'refused-addressee',
	message: string,
} | {
	status: 'duplicate',
	ruleId: number,
	message: string,
} | {
	status: 'failed',
	message: string,
	rejectedExtensions: string[],
	rejectedPresets: string[],
};

// Asks the administrator to confirm an empty replacement of the rule it is given.
export type ConfirmEmptyReplace = (rule: FormatRule) => Promise<boolean>;

const INVALID_MESSAGES: Record<CanSaveReason, string> = {
	'no-addressee': 'DISK_RESTRICTIONS_SETTINGS_RULE_ADDRESSEE_REQUIRED',
	'empty-append': 'DISK_RESTRICTIONS_SETTINGS_RULE_EMPTY_APPEND',
};

/**
 * Saves a private rule. What cannot be saved is said before any request; an empty replacement lifts
 * every restriction from its addressee and is confirmed at every such save, and a refused
 * confirmation sends nothing.
 */
export async function saveFormatRule(
	rule: FormatRule,
	askEmptyReplace: ConfirmEmptyReplace,
	service: FormatRulesService = formatRulesService,
): Promise<FormatRuleSaveResult>
{
	const verdict = rule.canSave();
	if (!verdict.ok)
	{
		const reason = verdict.reason ?? 'no-addressee';

		return { status: 'invalid', reason, message: phrase(INVALID_MESSAGES[reason]) };
	}

	const isEmptyReplace = rule.isEmptyReplace();
	if (isEmptyReplace && !await askEmptyReplace(rule))
	{
		return { status: 'cancelled' };
	}

	try
	{
		return { status: 'saved', rule: await service.save(rule.toDraft(isEmptyReplace)) };
	}
	catch (error)
	{
		return resolveFailure(error);
	}
}

function resolveFailure(error: unknown): FormatRuleSaveResult
{
	if (!(error instanceof FormatRuleRequestError))
	{
		return failed(localMessage(), [], []);
	}

	const { failure } = error;
	const message = failure.message === '' ? localMessage() : failure.message;

	if (failure.code === FormatRuleErrorCode.AlreadyExists && failure.ruleId !== undefined)
	{
		return { status: 'duplicate', ruleId: failure.ruleId, message };
	}

	if (failure.code === FormatRuleErrorCode.AddresseeInvalid)
	{
		return { status: 'refused-addressee', message };
	}

	return failed(message, failure.rejectedExtensions, failure.rejectedPresets);
}

function failed(message: string, rejectedExtensions: string[], rejectedPresets: string[]): FormatRuleSaveResult
{
	return { status: 'failed', message, rejectedExtensions: [...rejectedExtensions], rejectedPresets: [...rejectedPresets] };
}

function localMessage(): string
{
	return phrase('DISK_RESTRICTIONS_SETTINGS_RULE_SAVE_ERROR');
}

function phrase(code: string): string
{
	return Loc.getMessage(code) ?? '';
}
