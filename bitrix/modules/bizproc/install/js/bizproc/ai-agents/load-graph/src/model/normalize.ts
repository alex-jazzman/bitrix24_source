import { Type } from 'main.core';

import { type LoadPoint } from '../types';

const MIN_VALUE = 0;
const MAX_VALUE = 100;

function isFiniteNumber(raw: unknown): raw is number
{
	return Type.isNumber(raw) && Number.isFinite(raw);
}

export function normalizeValue(raw: unknown): number | null
{
	if (!isFiniteNumber(raw))
	{
		return null;
	}

	return Math.min(MAX_VALUE, Math.max(MIN_VALUE, raw));
}

export function normalizePoint(raw: unknown): LoadPoint | null
{
	if (!Type.isObjectLike(raw))
	{
		return null;
	}

	const { start, value, absolute } = raw;
	if (!isFiniteNumber(start))
	{
		return null;
	}

	const point: LoadPoint = {
		start,
		value: normalizeValue(value),
	};

	if (isFiniteNumber(absolute))
	{
		point.absolute = absolute;
	}

	return point;
}
