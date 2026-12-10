import { Type } from 'main.core';

import { AuditService } from '../../infrastructure/service/audit-service';
import { type AuditSettingsDto } from '../../infrastructure/service/mappers';

export type { AuditSettingsDto } from '../../infrastructure/service/mappers';

export type AuditSettingsLoadState = 'ready' | 'access_denied' | 'license_unavailable' | 'temporary_error';

export type AuditSettingsLoadResult = {
	state: AuditSettingsLoadState,
	settings: AuditSettingsDto | null,
};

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

export class LoadAuditSettings
{
	#service: AuditService;

	constructor(service: AuditService)
	{
		this.#service = service;
	}

	async execute(): Promise<AuditSettingsLoadResult>
	{
		try
		{
			return {
				state: 'ready',
				settings: await this.#service.getSettings(),
			};
		}
		catch (error)
		{
			const errorCodes = collectErrorCodes(error);
			let state: AuditSettingsLoadState = 'temporary_error';
			if (errorCodes.includes('ACCESS_DENIED'))
			{
				state = 'access_denied';
			}
			else if (errorCodes.includes('AUDIT_LICENSE_UNAVAILABLE'))
			{
				state = 'license_unavailable';
			}

			return {
				state,
				settings: null,
			};
		}
	}
}
