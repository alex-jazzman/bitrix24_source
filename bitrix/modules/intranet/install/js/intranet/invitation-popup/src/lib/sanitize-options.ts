import { Text, Type } from 'main.core';

import {
	type InvitationPopupOptions,
	type SanitizedOptions,
} from '../const/types';

const SAFE_CONTEXT_KEYS = ['openingId'];

export function sanitizeOptions(options: InvitationPopupOptions): SanitizedOptions
{
	const source = options.source;
	const departmentIds = sanitizeDepartmentIds(options.departmentIds);
	const safeContext = sanitizeFlatContext(options.context);
	const context = {
		...safeContext,
		source,
		departmentIds,
		selector: sanitizeNamedObject(options.selector, ['id', 'role']),
		entity: sanitizeNamedObject(options.entity, ['type', 'id']),
	};

	return {
		variant: options.variant,
		source,
		departmentIds,
		context,
		legacyFallback: Type.isFunction(options.legacyFallback) ? options.legacyFallback : undefined,
		bindElement: Type.isDomNode(options.bindElement) ? options.bindElement : undefined,
	};
}

export function createOpeningId(): string
{
	return `invitation-popup-${Date.now()}-${Text.getRandom(6)}`;
}

function sanitizeDepartmentIds(value: unknown): number[]
{
	if (!Type.isArray(value))
	{
		return [];
	}

	const ids = value
		.map((id) => Number(id))
		.filter((id) => Number.isInteger(id) && id > 0)
	;

	return [...new Set(ids)];
}

function sanitizeNamedObject(value: unknown, safeKeys: string[]): Record<string, string> | null
{
	if (!Type.isPlainObject(value))
	{
		return null;
	}

	const result: Record<string, string> = {};
	const source = value as Record<string, unknown>;

	safeKeys.forEach((key) => {
		if (Type.isStringFilled(source[key]) || Type.isNumber(source[key]))
		{
			result[key] = String(source[key]).slice(0, 64);
		}
	});

	return Object.keys(result).length > 0 ? result : null;
}

function sanitizeFlatContext(value: unknown): Record<string, string>
{
	if (!Type.isPlainObject(value))
	{
		return {};
	}

	const result: Record<string, string> = {};
	const source = value as Record<string, unknown>;

	SAFE_CONTEXT_KEYS.forEach((key) => {
		if (Type.isStringFilled(source[key]))
		{
			result[key] = String(source[key]).slice(0, 64);
		}
	});

	return result;
}
