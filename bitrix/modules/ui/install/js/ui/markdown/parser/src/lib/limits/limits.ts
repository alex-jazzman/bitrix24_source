import { Type } from 'main.core';

import { type MarkdownDiagnosticCode } from '../../const/diagnostic-code';

export type Limits = { readonly maxSourceLength: number; readonly maxNodes: number; readonly maxDepth: number };
export const defaultLimits: Limits = { maxSourceLength: 1_000_000, maxNodes: 50000, maxDepth: 64 };

export class LimitExceeded extends Error
{
	readonly code: MarkdownDiagnosticCode;
	readonly limit: number;
	readonly actual: number;

	constructor(code: MarkdownDiagnosticCode, limit: number, actual: number)
	{
		super(code);
		this.code = code;
		this.limit = limit;
		this.actual = actual;
	}
}

export type LimitSet = Readonly<Record<string, number>>;

// Every limit set works the same way: a caller may lower a default, never raise it or pass a fraction.
export function mergeLimits<T extends LimitSet>(defaults: T, input: Partial<T> = {}): T
{
	if (!Type.isPlainObject(input))
	{
		throw new TypeError('limits must be an object');
	}
	const result: { -readonly [K in keyof T]: T[K] } = { ...defaults };
	for (const key of Object.keys(defaults) as (keyof T)[])
	{
		const value = Type.isUndefined(input[key]) ? defaults[key] : input[key];
		if (!Type.isNumber(value) || !Number.isFinite(value))
		{
			throw new TypeError(`${String(key)} must be a number`);
		}

		if (!Type.isInteger(value) || value < 1 || value > defaults[key])
		{
			throw new RangeError(`${String(key)} is outside the allowed range`);
		}
		result[key] = value as T[keyof T];
	}

	return result;
}

export function readLimits(input: Partial<Limits> = {}): Limits
{
	return mergeLimits(defaultLimits, input);
}
