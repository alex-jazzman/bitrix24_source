import { Type } from 'main.core';

import { type AvailabilityResponse, type ScenarioAvailability } from '../../const/types';

export function mapScenario(value: unknown): ScenarioAvailability | null
{
	if (!Type.isPlainObject(value))
	{
		return null;
	}

	const dto = value as Record<string, unknown>;
	if (!Type.isBoolean(dto.allowed) || !Type.isArray(dto.reasons) || !Type.isArray(dto.missingPermissions))
	{
		return null;
	}

	const reasons = dto.reasons as unknown[];
	const permissions = dto.missingPermissions as unknown[];
	const validEntry = (entry: unknown, first: string, second: string): boolean => {
		if (!Type.isPlainObject(entry))
		{
			return false;
		}

		const fields = entry as Record<string, unknown>;

		return Type.isStringFilled(fields[first]) && Type.isStringFilled(fields[second]);
	};

	if (
		!reasons.every((reason) => validEntry(reason, 'code', 'message'))
		|| !permissions.every((permission) => validEntry(permission, 'id', 'name'))
		|| (dto.allowed && (reasons.length > 0 || permissions.length > 0))
		|| (!dto.allowed && reasons.length === 0)
	)
	{
		return null;
	}

	return {
		allowed: dto.allowed as boolean,
		reasons: reasons.map((reason) => {
			const entry = reason as Record<string, string>;

			return { code: entry.code, message: entry.message };
		}),
		missingPermissions: permissions.map((permission) => {
			const entry = permission as Record<string, string>;

			return { id: entry.id, name: entry.name };
		}),
	};
}

export function mapResponse(value: unknown): AvailabilityResponse | null
{
	if (!Type.isPlainObject(value))
	{
		return null;
	}

	const dto = value as Record<string, unknown>;
	if (dto.version !== 1 || !Type.isPlainObject(dto.scenarios))
	{
		return null;
	}

	const entries = Object.entries(dto.scenarios as Record<string, unknown>);
	if (entries.length === 0)
	{
		return null;
	}

	const scenarios: Record<string, ScenarioAvailability> = Object.create(null);
	for (const [name, scenarioValue] of entries)
	{
		const scenario = mapScenario(scenarioValue);
		if (!Type.isStringFilled(name) || !scenario)
		{
			return null;
		}

		scenarios[name] = scenario;
	}

	return { version: 1, scenarios };
}

export function mapError(error: unknown): { scenario: string; availability: ScenarioAvailability } | null
{
	if (!Type.isPlainObject(error))
	{
		return null;
	}

	const customData = (error as Record<string, unknown>).customData;
	if (!Type.isPlainObject(customData))
	{
		return null;
	}

	const dto = customData as Record<string, unknown>;
	const availability = mapScenario({ ...dto, allowed: false });
	if (dto.version !== 1 || !Type.isStringFilled(dto.scenario) || !availability)
	{
		return null;
	}

	return { scenario: dto.scenario as string, availability };
}
