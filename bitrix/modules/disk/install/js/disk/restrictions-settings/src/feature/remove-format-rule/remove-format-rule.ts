import { Loc } from 'main.core';

import {
	FormatRuleErrorCode,
	FormatRuleRequestError,
	formatRulesService,
	type FormatRulesService,
} from '../../infrastructure/service/format-rules/format-rules';

/**
 * Removes a private rule for good and answers with the text of a refusal, or nothing.
 *
 * A rule already gone is the state asked for: the list was stale and the reading that follows
 * drops the row.
 */
export async function removeFormatRule(
	ruleId: number,
	service: FormatRulesService = formatRulesService,
): Promise<string | null>
{
	try
	{
		await service.remove(ruleId);

		return null;
	}
	catch (error)
	{
		if (!(error instanceof FormatRuleRequestError))
		{
			return localMessage();
		}

		if (error.code === FormatRuleErrorCode.NotFound)
		{
			return null;
		}

		return error.message === '' ? localMessage() : error.message;
	}
}

function localMessage(): string
{
	return Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_RULE_DELETE_ERROR') ?? '';
}
