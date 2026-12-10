import { Type } from 'main.core';

import { AuditService } from '../../infrastructure/service/audit-service';
import {
	type AuditContextDto,
	type AuditInitiatorDto,
	type AuditStorageDto,
	type AuditTargetDto,
} from '../../infrastructure/service/types';

type RawDto = { [key: string]: unknown };
export type AuditRight = {
	domain: string,
	taskId: number,
	taskName: string,
	negative: boolean,
};
type AuditDetailValue = boolean | number | string | null | AuditRight[];

export type AuditObjectLink = {
	available: boolean,
	url: string | null,
	reason: string | null,
};

// The member a rights event is about, named by the portal when the card is read; the name is
// null for a member the portal no longer knows, and then the card shows the code.
export type AuditAccessSubject = {
	code: string,
	name: string | null,
	userId: number | null,
	avatar: string | null,
	scope: string | null,
};

// The entity an action came from as the portal has it now - a chat with the colour and picture
// the messenger draws it with and the kind of a special chat, a task with its title and the
// colour of its chat; null when it is gone or not read.
export type AuditContextEntity = {
	name: string | null,
	color: string | null,
	avatar: string | null,
	special: string | null,
};

export type AuditEventCard = {
	id: number,
	eventCode: string,
	occurredAt: string,
	initiator: AuditInitiatorDto,
	channel: string,
	context: AuditContextDto,
	target: AuditTargetDto,
	result: string,
	storage: AuditStorageDto,
	ip: string | null,
	details: { [key: string]: AuditDetailValue },
	objectLink: AuditObjectLink,
	pathSnapshot: string | null,
	storageName: string | null,
	parentId: string | null,
	canOpenObject: boolean,
	accessSubject: AuditAccessSubject | null,
	contextEntity: AuditContextEntity | null,
	storageNames: { [storageId: string]: string },
};

export type AuditEventCardState =
	| 'ok'
	| 'not_found'
	| 'access_denied'
	| 'license_unavailable'
	| 'temporary_error'
;

export type AuditEventCardResult = {
	state: AuditEventCardState,
	card: AuditEventCard | null,
};

const ERROR_STATE_MAP = Object.freeze({
	AUDIT_EVENT_NOT_FOUND: 'not_found',
	ACCESS_DENIED: 'access_denied',
	AUDIT_LICENSE_UNAVAILABLE: 'license_unavailable',
} as const);

function getDto(value: unknown, field: string): RawDto
{
	if (!Type.isPlainObject(value))
	{
		throw new TypeError(`Invalid audit card field: ${field}.`);
	}

	return value as RawDto;
}

function getString(value: unknown, field: string): string
{
	if (!Type.isString(value))
	{
		throw new TypeError(`Invalid audit card field: ${field}.`);
	}

	return value;
}

function getNullableString(value: unknown, field: string): string | null
{
	return Type.isNil(value) ? null : getString(value, field);
}

function getInteger(value: unknown, field: string): number
{
	if (!Type.isInteger(value) || value < 1)
	{
		throw new TypeError(`Invalid audit card field: ${field}.`);
	}

	return value;
}

function getNullableInteger(value: unknown, field: string): number | null
{
	return Type.isNil(value) ? null : getInteger(value, field);
}

function mapInitiator(value: unknown): AuditInitiatorDto
{
	const dto = getDto(value, 'initiator');

	return {
		type: getString(dto.type, 'initiator.type'),
		id: getString(dto.id, 'initiator.id'),
		name: getString(dto.name, 'initiator.name'),
		avatar: getNullableString(dto.avatar, 'initiator.avatar'),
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
		type: Type.isNil(dto.type) ? '' : getString(dto.type, 'target.type'),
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

function mapRights(value: unknown, field: string): AuditRight[]
{
	if (!Type.isArray(value))
	{
		throw new TypeError(`Invalid audit card field: ${field}.`);
	}

	return value.map((right, index) => {
		const rowField = `${field}.${index}`;
		const dto = getDto(right, rowField);
		if (Object.keys(dto).length !== 4 || !Type.isBoolean(dto.negative))
		{
			throw new TypeError(`Invalid audit card field: ${rowField}.`);
		}

		return {
			domain: getString(dto.domain, `${rowField}.domain`),
			taskId: getInteger(dto.taskId, `${rowField}.taskId`),
			taskName: getString(dto.taskName, `${rowField}.taskName`),
			negative: dto.negative,
		};
	});
}

function mapDetails(value: unknown): { [key: string]: AuditDetailValue }
{
	if (Type.isArray(value) && value.length === 0)
	{
		return {};
	}

	const dto = getDto(value, 'details');
	const details: { [key: string]: AuditDetailValue } = {};

	for (const [key, detail] of Object.entries(dto))
	{
		if (key === 'oldRights' || key === 'newRights')
		{
			details[key] = mapRights(detail, `details.${key}`);
			continue;
		}

		if (!Type.isString(detail) && !Type.isNumber(detail) && !Type.isBoolean(detail) && !Type.isNil(detail))
		{
			throw new TypeError(`Invalid audit card field: details.${key}.`);
		}

		details[key] = Type.isNil(detail) ? null : detail;
	}

	return details;
}

function mapObjectLink(value: unknown): AuditObjectLink
{
	const dto = getDto(value, 'objectLink');
	if (!Type.isBoolean(dto.available))
	{
		throw new TypeError('Invalid audit card field: objectLink.available.');
	}

	return {
		available: dto.available,
		url: getNullableString(dto.url, 'objectLink.url'),
		reason: getNullableString(dto.reason, 'objectLink.reason'),
	};
}

function mapAccessSubject(value: unknown): AuditAccessSubject | null
{
	if (Type.isNil(value))
	{
		return null;
	}

	const dto = getDto(value, 'accessSubject');

	return {
		code: getString(dto.code, 'accessSubject.code'),
		name: getNullableString(dto.name, 'accessSubject.name'),
		userId: getNullableInteger(dto.userId, 'accessSubject.userId'),
		avatar: getNullableString(dto.avatar, 'accessSubject.avatar'),
		scope: getNullableString(dto.scope, 'accessSubject.scope'),
	};
}

function mapContextEntity(value: unknown): AuditContextEntity | null
{
	if (Type.isNil(value))
	{
		return null;
	}

	const dto = getDto(value, 'contextEntity');

	return {
		name: getNullableString(dto.name, 'contextEntity.name'),
		color: getNullableString(dto.color, 'contextEntity.color'),
		avatar: getNullableString(dto.avatar, 'contextEntity.avatar'),
		special: getNullableString(dto.special, 'contextEntity.special'),
	};
}

// The names of the disks a move went between, by id; none when the event names no disk.
function mapStorageNames(value: unknown): { [storageId: string]: string }
{
	if (Type.isNil(value))
	{
		return {};
	}

	const dto = getDto(value, 'storageNames');

	return Object.fromEntries(
		Object.entries(dto).map(([storageId, name]) => [storageId, getString(name, `storageNames.${storageId}`)]),
	);
}

function mapAuditEventCard(value: unknown): AuditEventCard
{
	const dto = getDto(value, 'card');
	if (!Type.isBoolean(dto.canOpenObject))
	{
		throw new TypeError('Invalid audit card field: canOpenObject.');
	}

	return {
		id: getInteger(dto.id, 'id'),
		eventCode: getString(dto.eventCode, 'eventCode'),
		occurredAt: getString(dto.occurredAt, 'occurredAt'),
		initiator: mapInitiator(dto.initiator),
		channel: getString(dto.channel, 'channel'),
		context: mapContext(dto.context),
		target: mapTarget(dto.target),
		result: getString(dto.result, 'result'),
		storage: mapStorage(dto.storage),
		ip: getNullableString(dto.ip, 'ip'),
		details: mapDetails(dto.details),
		objectLink: mapObjectLink(dto.objectLink),
		pathSnapshot: getNullableString(dto.pathSnapshot, 'pathSnapshot'),
		storageName: getNullableString(dto.storageName, 'storageName'),
		parentId: getNullableString(dto.parentId, 'parentId'),
		canOpenObject: dto.canOpenObject,
		accessSubject: mapAccessSubject(dto.accessSubject),
		contextEntity: mapContextEntity(dto.contextEntity),
		storageNames: mapStorageNames(dto.storageNames),
	};
}

function collectErrorCodes(value: unknown): string[]
{
	if (!Type.isObjectLike(value))
	{
		return [];
	}

	const source = value as { errors?: unknown, response?: unknown };
	if (Type.isArray(source.errors))
	{
		return source.errors
			.map((error) => (
				Type.isObjectLike(error) ? (error as { code?: unknown }).code : null
			))
			.filter((code): code is string => Type.isStringFilled(code));
	}

	return collectErrorCodes(source.response);
}

function resolveErrorState(error: unknown): AuditEventCardState
{
	for (const code of collectErrorCodes(error))
	{
		if (code in ERROR_STATE_MAP)
		{
			return ERROR_STATE_MAP[code as keyof typeof ERROR_STATE_MAP];
		}
	}

	return 'temporary_error';
}

export class LoadAuditEventCard
{
	#service: AuditService;

	constructor(service: AuditService)
	{
		this.#service = service;
	}

	async execute(id: number): Promise<AuditEventCardResult>
	{
		try
		{
			return {
				state: 'ok',
				card: mapAuditEventCard(await this.#service.getById(id)),
			};
		}
		catch (error)
		{
			return {
				state: resolveErrorState(error),
				card: null,
			};
		}
	}
}
