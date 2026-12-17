import { ajax, Extension, Type } from 'main.core';

import { type AvailabilityResponse, type LaunchContext, type ScenarioAvailability } from '../../const/types';
import { mapResponse, mapError } from './mappers';

export class LaunchAvailability
{
	#requestId: number = 0;
	#disposed: boolean = false;

	static isEnabled(): boolean
	{
		return Extension.getSettings('crm.ai.launch-availability').get('isPermissionsEnabled', false) === true;
	}

	async load(context: LaunchContext): Promise<AvailabilityResponse>
	{
		const requestId = ++this.#requestId;
		if (this.#disposed)
		{
			throw new Error('Launch availability is disposed.');
		}

		if (!LaunchAvailability.isEnabled())
		{
			const scenarios: AvailabilityResponse['scenarios'] = {};
			for (const scenario of [
				'full', 'transcribe_record', 'summarize', 'fill_fields', 'call_scoring', 'call_scoring_v2',
				'analyze_communication',
			])
			{
				scenarios[scenario] = { allowed: true, reasons: [], missingPermissions: [] };
			}

			return { version: 1, scenarios };
		}

		const { activityId, ownerTypeId, ownerId, assessmentSettingsId, mode = 'launch' } = context;
		if (
			![activityId, ownerTypeId, ownerId].every((id) => Type.isInteger(id) && id > 0)
			|| (!Type.isUndefined(assessmentSettingsId)
				&& (!Type.isInteger(assessmentSettingsId) || assessmentSettingsId <= 0))
			|| !['launch', 'reassess'].includes(mode)
		)
		{
			throw new Error('Invalid launch availability context.');
		}

		const data: LaunchContext = { activityId, ownerTypeId, ownerId, mode };
		if (!Type.isUndefined(assessmentSettingsId))
		{
			data.assessmentSettingsId = assessmentSettingsId;
		}

		const response = await ajax.runAction('crm.copilot.manualLaunchAvailability.get', { data });
		if (this.#disposed || requestId !== this.#requestId)
		{
			throw new Error('Launch availability request is no longer current.');
		}

		const availability = mapResponse(response.data);
		if (!availability)
		{
			throw new Error('Invalid launch availability response.');
		}

		return availability;
	}

	fromErrors(errors: unknown): ScenarioAvailability | null
	{
		if (!LaunchAvailability.isEnabled() || this.#disposed || !Type.isArrayFilled(errors))
		{
			return null;
		}

		const entries = (errors as unknown[]).map((error) => mapError(error));
		if (entries.some((entry) => !entry))
		{
			return null;
		}

		const parsed = entries as { scenario: string; availability: ScenarioAvailability }[];
		if (new Set(parsed.map((entry) => entry.scenario)).size !== 1)
		{
			return null;
		}

		const reasons = parsed.flatMap((entry) => entry.availability.reasons);
		const permissions = parsed.flatMap((entry) => entry.availability.missingPermissions);

		return {
			allowed: false,
			reasons: reasons.filter((reason, index) => reasons.findIndex((item) => (
				item.code === reason.code && item.message === reason.message
			)) === index),
			missingPermissions: permissions.filter((permission, index) => permissions.findIndex((item) => (
				item.id === permission.id && item.name === permission.name
			)) === index),
		};
	}

	dispose(): void
	{
		this.#disposed = true;
		this.#requestId++;
	}
}
