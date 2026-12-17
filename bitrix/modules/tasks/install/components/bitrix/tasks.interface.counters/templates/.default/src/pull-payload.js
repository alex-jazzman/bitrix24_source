import { Type } from 'main.core';

export type PullSource = { GROUP: number, ROLE: string, KEY: string } | null;

type CountersWithSource = { [code: string]: { PULL_SOURCE?: PullSource } };
type PullPayload = { [key: string]: mixed };
type PullValues = { [code: string]: number };

function resolveValue(source: PullSource, payload: PullPayload): number | null
{
	const groupBlock = payload[source.GROUP];
	if (!Type.isObjectLike(groupBlock))
	{
		return payload.countersComplete === true ? 0 : null;
	}

	const roleBlock = groupBlock[source.ROLE];
	const value = Type.isObjectLike(roleBlock) ? roleBlock[source.KEY] : undefined;

	return Type.isNumber(value) ? value : null;
}

export function resolvePullValues(counters: CountersWithSource, payload: PullPayload): PullValues
{
	return Object.entries(counters).reduce((values: PullValues, [code, counter]) => {
		const source = counter.PULL_SOURCE;
		if (!source)
		{
			return values;
		}

		const value = resolveValue(source, payload);

		return value === null ? values : { ...values, [code]: value };
	}, {});
}

export function hasUnresolvedValues(counters: CountersWithSource, values: PullValues): boolean
{
	return Object.entries(counters).some(([code, counter]) => {
		return Boolean(counter.PULL_SOURCE) && !Object.hasOwn(values, code);
	});
}
