import { Type } from 'main.core';

export const DeadlineType = Object.freeze({
	CreationDay: 'creation_day',
});

export type DeadlineReplicateParams = {
	deadlineOffset?: number | null,
	deadlineType?: string | null,
};

// Mirrors the backend DeadlineOffsetResolver: a legacy zero offset without the type means
// "no deadline", only the explicit creation_day type means "on the creation day",
// and a positive offset wins over a stale type.
export function getEffectiveDeadlineOffset(replicateParams: DeadlineReplicateParams | null | undefined): number | null
{
	const deadlineOffset = replicateParams?.deadlineOffset;
	if (Type.isNumber(deadlineOffset) && deadlineOffset > 0)
	{
		return deadlineOffset;
	}

	if (replicateParams?.deadlineType === DeadlineType.CreationDay)
	{
		return 0;
	}

	return null;
}

export function withDeadlineOffset(
	replicateParams: DeadlineReplicateParams,
	offsetSec: number | null,
): DeadlineReplicateParams
{
	return {
		...replicateParams,
		deadlineOffset: offsetSec,
		deadlineType: offsetSec === 0 ? DeadlineType.CreationDay : null,
	};
}
