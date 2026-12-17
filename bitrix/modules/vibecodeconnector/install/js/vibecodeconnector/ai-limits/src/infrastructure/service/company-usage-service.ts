import { ajax, Type } from 'main.core';
import { type CompanyUsage, type CompanyWindowId } from '../../const/types';

export class CompanyUsageService
{
	async load(windowId: CompanyWindowId, refresh = false): Promise<CompanyUsage>
	{
		if (!['day', 'week', 'month'].includes(windowId))
		{
			throw new Error('Invalid company usage window');
		}

		const native: { xhr: XMLHttpRequest | null } = { xhr: null };
		try
		{
			const response = await ajax.runAction('vibecodeconnector.AiLimits.companyUsage', {
				method: 'POST',
				data: { windowId, ...(refresh ? { refresh: 'Y' } : {}) },
				onrequeststart: (request: XMLHttpRequest) => {
					native.xhr = request;
				},
			});
			if (response.status !== 'success')
			{
				throw response;
			}

			return normalizeUsage(response.data, windowId);
		}
		catch (error)
		{
			throw Object.assign(new Error('Company usage request failed'), {
				accessDenied: [401, 403].includes(native.xhr?.status ?? 0) || accessDenied(error),
			});
		}
	}
}

export function normalizeUsage(value: unknown, windowId: CompanyWindowId): CompanyUsage
{
	const dto = record(value);
	if (dto.windowId !== windowId || !['fresh', 'stale', 'unavailable'].includes(dto.availability as string))
	{
		throw new Error('Invalid company usage response');
	}

	if (dto.availability === 'unavailable')
	{
		return {
			windowId,
			availability: 'unavailable',
			actualAt: null,
			totalUsedPercent: null,
			groups: [],
			...(dto.refreshStatus === 'error' ? { refreshStatus: dto.refreshStatus } : {}),
		};
	}

	if (!Type.isString(dto.actualAt) || !Number.isFinite(Date.parse(dto.actualAt))
		|| !isPercent(dto.totalUsedPercent) || !Array.isArray(dto.groups))
	{
		throw new Error('Invalid company usage data');
	}
	const groups = dto.groups.map((item) => {
		const group = record(item);
		if (!Type.isString(group.id) || group.id.trim() === '' || !isPercent(group.usedPercent)
			|| !Type.isString(group.title) || group.title.trim() === '')
		{
			throw new Error('Invalid company usage group');
		}

		return { id: group.id, usedPercent: group.usedPercent, title: group.title.trim() };
	});

	return {
		windowId,
		availability: dto.availability as 'fresh' | 'stale',
		actualAt: dto.actualAt,
		totalUsedPercent: dto.totalUsedPercent,
		groups,
		...(dto.refreshStatus === 'success' || dto.refreshStatus === 'error' ? { refreshStatus: dto.refreshStatus } : {}),
	};
}

function isPercent(value: unknown): value is number
{
	return Type.isNumber(value) && Number.isFinite(value) && value >= 0;
}

function record(value: unknown): Record<string, unknown>
{
	return Type.isObject(value) && !Array.isArray(value)
		? value as Record<string, unknown> : {};
}

function accessDenied(error: unknown): boolean
{
	const errors = record(error).errors;

	const deniedCodes = new Set(['ACCESS_DENIED', 'AUTHENTICATION_REQUIRED', 'INVALID_AUTHENTICATION']);

	return Array.isArray(errors) && errors.some((item) => deniedCodes.has(String(record(item).code).toUpperCase()));
}
