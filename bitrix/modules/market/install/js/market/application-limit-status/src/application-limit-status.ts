import { Type } from 'main.core';

export const ApplicationLimitState = Object.freeze({
	REACHED: 'reached',
	EXCEEDED: 'exceeded',
} as const);

export type ApplicationLimitStatus = {
	state: typeof ApplicationLimitState[keyof typeof ApplicationLimitState];
	count: number;
	limit: number;
};

export function getApplicationLimitStatus(value: unknown): ApplicationLimitStatus | null
{
	if (!Type.isPlainObject(value))
	{
		return null;
	}

	const { state, count, limit } = value as ApplicationLimitStatus;
	if (
		!Number.isInteger(count)
		|| !Number.isInteger(limit)
		|| count < 0
		|| limit < 0
	)
	{
		return null;
	}

	if (
		(state === ApplicationLimitState.REACHED && count === limit)
		|| (state === ApplicationLimitState.EXCEEDED && count > limit)
	)
	{
		return value as ApplicationLimitStatus;
	}

	return null;
}
