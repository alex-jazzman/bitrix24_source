import { Loc } from 'main.core';

export function getAgentName(): string
{
	return Loc.getMessage('VIBECODECONNECTOR_AI_LIMITS_PERSONAL_SUBSCRIPTION_NAME') ?? '';
}
