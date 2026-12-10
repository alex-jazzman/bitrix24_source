import { Type } from 'main.core';

import {
	type AuditContextDto,
	type AuditInitiatorDto,
	type AuditListItemDto,
	type AuditPageDto,
	type AuditStateDto,
	type AuditStorageDto,
	type AuditTargetDto,
} from './types';

export type AuditFilterOptionsDto = {
	state: AuditStateDto,
	eventCode: string[],
	targetType: string[],
	channel: string[],
	result: string[],
	initiatorType: string[],
};

export type AuditSettingsDto = {
	enabled: boolean,
	retentionPeriod: AuditRetentionPeriod,
	wasEverEnabled: boolean,
	canCollect: boolean,
	canView: boolean,
	canEditSettings: boolean,
	licenseAvailable: boolean,
	blockedReason: string | null,
};

export const AUDIT_RETENTION_PERIODS = Object.freeze([
	'P1M',
	'P3M',
	'P6M',
	'P1Y',
	'P2Y',
	'P3Y',
] as const);

export type AuditRetentionPeriod = typeof AUDIT_RETENTION_PERIODS[number];

const auditRetentionPeriods = new Set<string>(AUDIT_RETENTION_PERIODS);

type RawDto = { [key: string]: unknown };

const auditStates = new Set<AuditStateDto>([
	'ok',
	'empty',
	'disabled',
	'license_unavailable',
	'access_denied',
	'temporary_error',
]);

function getDto(value: unknown, field: string): RawDto
{
	if (!Type.isPlainObject(value))
	{
		throw new TypeError(`Invalid audit DTO field: ${field}.`);
	}

	return value as RawDto;
}

function getString(value: unknown, field: string): string
{
	if (!Type.isString(value))
	{
		throw new TypeError(`Invalid audit DTO field: ${field}.`);
	}

	return value;
}

function getNullableString(value: unknown, field: string): string | null
{
	if (Type.isNil(value))
	{
		return null;
	}

	return getString(value, field);
}

function getInteger(value: unknown, field: string, minimum: number): number
{
	if (!Type.isInteger(value) || value < minimum)
	{
		throw new TypeError(`Invalid audit DTO field: ${field}.`);
	}

	return value;
}

function getNullableInteger(value: unknown, field: string): number | null
{
	if (Type.isNil(value))
	{
		return null;
	}

	return getInteger(value, field, 1);
}

function getBoolean(value: unknown, field: string): boolean
{
	if (!Type.isBoolean(value))
	{
		throw new TypeError(`Invalid audit DTO field: ${field}.`);
	}

	return value;
}

function getStringArray(value: unknown, field: string): string[]
{
	if (!Type.isArray(value) || value.some((item) => !Type.isStringFilled(item)))
	{
		throw new TypeError(`Invalid audit DTO field: ${field}.`);
	}

	return [...value] as string[];
}

function getAuditState(value: unknown, field: string): AuditStateDto
{
	if (!Type.isStringFilled(value) || !auditStates.has(value as AuditStateDto))
	{
		throw new TypeError(`Invalid audit DTO field: ${field}.`);
	}

	return value as AuditStateDto;
}

function getAuditRetentionPeriod(value: unknown): AuditRetentionPeriod
{
	if (!Type.isStringFilled(value) || !auditRetentionPeriods.has(value))
	{
		throw new TypeError('Invalid audit DTO field: retentionPeriod.');
	}

	return value as AuditRetentionPeriod;
}

function mapInitiator(value: unknown): AuditInitiatorDto
{
	const dto = getDto(value, 'initiator');

	return {
		type: getString(dto.type, 'initiator.type'),
		id: getString(dto.id, 'initiator.id'),
		name: getString(dto.name, 'initiator.name'),
	};
}

function mapContext(value: unknown): AuditContextDto
{
	const dto = getDto(value, 'context');

	return {
		type: getString(dto.type, 'context.type'),
		entityType: getNullableString(dto.entityType, 'context.entityType'),
		entityId: getNullableString(dto.entityId, 'context.entityId'),
		entityName: getNullableString(dto.entityName, 'context.entityName'),
	};
}

function mapTarget(value: unknown): AuditTargetDto
{
	const dto = getDto(value, 'target');

	return {
		type: getString(dto.type, 'target.type'),
		id: getString(dto.id, 'target.id'),
		name: getString(dto.name, 'target.name'),
	};
}

function mapStorage(value: unknown): AuditStorageDto
{
	const dto = getDto(value, 'storage');

	return {
		id: getNullableInteger(dto.id, 'storage.id'),
		name: getNullableString(dto.name, 'storage.name'),
	};
}

export function mapAuditListItemDto(value: unknown): AuditListItemDto
{
	const dto = getDto(value, 'item');
	const occurredAt = getString(dto.occurredAt, 'occurredAt');

	if (!Type.isNumber(Date.parse(occurredAt)))
	{
		throw new TypeError('Invalid audit DTO field: occurredAt.');
	}

	return {
		id: getInteger(dto.id, 'id', 1),
		eventCode: getString(dto.eventCode, 'eventCode'),
		occurredAt,
		initiator: mapInitiator(dto.initiator),
		channel: getString(dto.channel, 'channel'),
		context: mapContext(dto.context),
		target: mapTarget(dto.target),
		result: getString(dto.result, 'result'),
		storage: mapStorage(dto.storage),
	};
}

export function mapAuditPageDto(value: unknown): AuditPageDto
{
	const dto = getDto(value, 'page');
	const state = getAuditState(dto.state, 'state');

	if (!Type.isArray(dto.items) || !Type.isBoolean(dto.hasNext))
	{
		throw new TypeError('Invalid audit page DTO.');
	}

	const page = getInteger(dto.page, 'page', 1);
	const pageSize = getInteger(dto.pageSize, 'pageSize', 1);
	const total = getInteger(dto.total, 'total', 0);
	if (dto.hasNext !== (page * pageSize < total))
	{
		throw new TypeError('Invalid audit page metadata.');
	}

	return {
		state,
		items: dto.items.map((item) => mapAuditListItemDto(item)),
		page,
		pageSize,
		total,
		hasNext: dto.hasNext,
	};
}

export function mapAuditFilterOptionsDto(value: unknown): AuditFilterOptionsDto
{
	const dto = getDto(value, 'filterOptions');

	return {
		state: getAuditState(dto.state, 'state'),
		eventCode: getStringArray(dto.eventCode, 'eventCode'),
		targetType: getStringArray(dto.targetType, 'targetType'),
		channel: getStringArray(dto.channel, 'channel'),
		result: getStringArray(dto.result, 'result'),
		initiatorType: getStringArray(dto.initiatorType, 'initiatorType'),
	};
}

export function mapAuditSettingsDto(value: unknown): AuditSettingsDto
{
	const dto = getDto(value, 'settings');

	return {
		enabled: getBoolean(dto.enabled, 'enabled'),
		retentionPeriod: getAuditRetentionPeriod(dto.retentionPeriod),
		wasEverEnabled: getBoolean(dto.wasEverEnabled, 'wasEverEnabled'),
		canCollect: getBoolean(dto.canCollect, 'canCollect'),
		canView: getBoolean(dto.canView, 'canView'),
		canEditSettings: getBoolean(dto.canEditSettings, 'canEditSettings'),
		licenseAvailable: getBoolean(dto.licenseAvailable, 'licenseAvailable'),
		blockedReason: getNullableString(dto.blockedReason, 'blockedReason'),
	};
}
