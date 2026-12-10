import { Loc } from 'main.core';

import {
	FormatRuleRequestError,
	formatRulesService,
	type FormatRulesService,
} from '../../infrastructure/service/format-rules/format-rules';
import { type FormatRule } from '../../model/format-rule/format-rule';

export type FormatRulePage = {
	items: FormatRule[],
	total: number,
};

/**
 * Reads one page of the private rules. The page is counted from one, as the numbers under the list
 * count it.
 */
export async function loadFormatRulePage(
	page: number,
	pageSize: number,
	service: FormatRulesService = formatRulesService,
): Promise<[string | null, FormatRulePage | null]>
{
	try
	{
		return [null, await service.list((page - 1) * pageSize, pageSize)];
	}
	catch (error)
	{
		return [resolveMessage(error, 'DISK_RESTRICTIONS_SETTINGS_RULES_LOAD_ERROR'), null];
	}
}

// Reads the rule the list may not hold on its page - the one a duplicate addressee ran into.
export async function loadFormatRule(
	ruleId: number,
	service: FormatRulesService = formatRulesService,
): Promise<[string | null, FormatRule | null]>
{
	try
	{
		return [null, await service.get(ruleId)];
	}
	catch (error)
	{
		return [resolveMessage(error, 'DISK_RESTRICTIONS_SETTINGS_RULES_LOAD_ERROR'), null];
	}
}

function resolveMessage(error: unknown, fallback: string): string
{
	if (error instanceof FormatRuleRequestError && error.message !== '')
	{
		return error.message;
	}

	return Loc.getMessage(fallback) ?? '';
}
