import { ajax, Type } from 'main.core';

import { parseSettingsHubUpdatePresentation } from '../navigation/mappers';
import { type SettingsHubUpdatePresentation } from '../navigation/types';
import { SettingsPresentationRefreshError } from './settings-presentation-refresh-error';
import { parseSettingsPresentation } from './mappers';
import { type SettingsPresentation, type SettingValue } from './types';

const LIST_ACTION = 'crm.v2.SettingsHub.list';
const UPDATE_ACTION = 'crm.v2.SettingsHub.update';
const PRESENTATION_REFRESH_FAILED = 'SETTINGS_PRESENTATION_REFRESH_FAILED';

export { SettingsPresentationRefreshError } from './settings-presentation-refresh-error';

function isPresentationRefreshFailure(reason: unknown): boolean
{
	if (!Type.isPlainObject(reason) || !('errors' in reason))
	{
		return false;
	}

	const { errors } = reason;

	return Array.isArray(errors) && errors.some((error) => (
		Type.isPlainObject(error)
		&& 'code' in error
		&& error.code === PRESENTATION_REFRESH_FAILED
	));
}

type SettingsActionJson = Readonly<{
	id?: string,
	value?: SettingValue,
	eventId?: string,
}>;

type SettingsAjaxClient = Readonly<{
	runAction: (
		action: string,
		options: Readonly<{ json: SettingsActionJson }>,
	) => Promise<Readonly<{ data: Readonly<{ presentation: unknown }> }>>,
}>;

async function requestUpdate(
	client: SettingsAjaxClient,
	id: string,
	value: SettingValue,
	eventId?: string,
): Promise<Awaited<ReturnType<SettingsAjaxClient['runAction']>>>
{
	try
	{
		return await client.runAction(UPDATE_ACTION, {
			json: eventId === undefined ? { id, value } : { id, value, eventId },
		});
	}
	catch (error)
	{
		if (isPresentationRefreshFailure(error))
		{
			throw new SettingsPresentationRefreshError();
		}

		throw error;
	}
}

export class SettingsService
{
	#ajaxClient: SettingsAjaxClient;

	constructor(ajaxClient: SettingsAjaxClient = ajax)
	{
		this.#ajaxClient = ajaxClient;
	}

	async get(): Promise<SettingsPresentation>
	{
		const response = await this.#ajaxClient.runAction(LIST_ACTION, { json: {} });

		return parseSettingsPresentation(response.data.presentation);
	}

	async update(id: string, value: SettingValue, eventId?: string): Promise<SettingsHubUpdatePresentation>
	{
		const response = await requestUpdate(this.#ajaxClient, id, value, eventId);

		try
		{
			return parseSettingsHubUpdatePresentation(response.data.presentation);
		}
		catch
		{
			throw new SettingsPresentationRefreshError();
		}
	}
}
