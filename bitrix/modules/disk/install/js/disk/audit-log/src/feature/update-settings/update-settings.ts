import { Type } from 'main.core';

import {
	AuditService,
	type UpdateAuditSettingsRequestDto,
} from '../../infrastructure/service/audit-service';
import { type AuditSettingsDto } from '../../infrastructure/service/mappers';

export type AuditSettingsUpdateState =
	| 'saved'
	| 'access_denied'
	| 'license_unavailable'
	| 'blocked'
	| 'invalid_retention_period'
	| 'temporary_error'
;

export type AuditSettingsUpdateResult = {
	state: AuditSettingsUpdateState,
	settings: AuditSettingsDto | null,
};

const ERROR_STATE_MAP = Object.freeze({
	ACCESS_DENIED: 'access_denied',
	AUDIT_LICENSE_UNAVAILABLE: 'license_unavailable',
	AUDIT_SETTINGS_UPDATE_LOCK_FAILED: 'blocked',
	INVALID_RETENTION_PERIOD: 'invalid_retention_period',
	RETENTION_DECREASE_CONFIRMATION_REQUIRED: 'blocked',
} as const);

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

function resolveErrorState(error: unknown): AuditSettingsUpdateState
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

export class UpdateAuditSettings
{
	#service: AuditService;
	#pending: boolean = false;

	constructor(service: AuditService)
	{
		this.#service = service;
	}

	async execute(request: UpdateAuditSettingsRequestDto): Promise<AuditSettingsUpdateResult>
	{
		if (this.#pending)
		{
			return { state: 'blocked', settings: null };
		}

		this.#pending = true;
		try
		{
			return {
				state: 'saved',
				settings: await this.#service.updateSettings(request),
			};
		}
		catch (error)
		{
			return {
				state: resolveErrorState(error),
				settings: null,
			};
		}
		finally
		{
			this.#pending = false;
		}
	}
}
