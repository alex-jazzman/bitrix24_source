import { Loc } from 'main.core';

import {
	FormatRuleRequestError,
	formatRulesService,
	type FormatRulesService,
} from '../../infrastructure/service/format-rules/format-rules';
import { type EffectivePolicy } from '../../model/format-rule/types';

/**
 * Reads what one employee may not write and the rules it came from (AC-081). A refusal the server
 * explained speaks for itself; a broken transport falls back to the local text.
 */
export async function loadEffectivePolicy(
	userId: number,
	service: FormatRulesService = formatRulesService,
): Promise<[string | null, EffectivePolicy | null]>
{
	try
	{
		return [null, await service.getEffectivePolicy(userId)];
	}
	catch (error)
	{
		if (error instanceof FormatRuleRequestError && error.message !== '')
		{
			return [error.message, null];
		}

		return [Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_EFFECTIVE_LOAD_ERROR') ?? '', null];
	}
}
