import { ajax as Ajax, Type } from 'main.core';
import { type VibeofficeBoxState, type VibeofficeError, type VibeofficeResult } from '../types';

const ACTION_PREFIX = 'disk.api.integration.b24documents.';

export class VibeofficeConnectionApi
{
	getState(): Promise<VibeofficeBoxState>
	{
		return this.#request('getVibeofficeState');
	}

	connect(serviceUrl: string, languageId: string): Promise<VibeofficeResult>
	{
		return this.#request('connectVibeoffice', { serviceUrl, languageId });
	}

	restore(
		serviceUrl: string,
		languageId: string,
		compromised: boolean,
		confirmedDomain: ?string,
	): Promise<VibeofficeResult>
	{
		return this.#request('restoreVibeoffice', {
			serviceUrl,
			languageId,
			compromised: compromised ? 'Y' : 'N',
			confirmedDomain: confirmedDomain ?? '',
		});
	}

	check(): Promise<VibeofficeResult>
	{
		return this.#request('checkVibeoffice');
	}

	rotate(): Promise<VibeofficeResult>
	{
		return this.#request('rotateVibeofficeKey');
	}

	setEnabled(enabled: boolean): Promise<VibeofficeResult>
	{
		return this.#request('setVibeofficeEnabled', { enabled: enabled ? 'Y' : 'N' });
	}

	async #request(action: string, data: Object = {}): Promise<Object>
	{
		try
		{
			const response = await Ajax.runAction(`${ACTION_PREFIX}${action}`, { data });
			if (!Type.isPlainObject(response?.data))
			{
				throw new TypeError('Missing action response');
			}

			return response.data;
		}
		catch (response)
		{
			throw this.#normalizeError(response);
		}
	}

	#normalizeError(response): VibeofficeError
	{
		const error = Array.isArray(response?.errors) ? response.errors[0] : null;
		if (!Type.isStringFilled(error?.code))
		{
			return { code: 'vibeoffice_request_interrupted', data: {} };
		}

		const customData = Type.isPlainObject(error.customData) ? error.customData : {};
		if (error.code === 'vibeoffice_quiet_required')
		{
			return { code: error.code, data: this.#quietData(customData) };
		}

		if (error.code === 'vibeoffice_domain_confirmation_required' || error.code === 'domain_verification')
		{
			return { code: error.code, data: this.#domainData(customData) };
		}

		return { code: error.code, data: {} };
	}

	#quietData(customData: Object): Object
	{
		const data = {};
		if (Type.isBoolean(customData.enabled))
		{
			data.enabled = customData.enabled;
		}

		for (const field of ['activeSessions', 'pendingDeliveries'])
		{
			if (Number.isSafeInteger(customData[field]) && customData[field] >= 0)
			{
				data[field] = customData[field];
			}
		}

		return data;
	}

	#domainData(customData: Object): Object
	{
		const data = {};
		for (const field of ['requestDomain', 'domain'])
		{
			if (Type.isString(customData[field]))
			{
				data[field] = customData[field];
			}
		}

		return data;
	}
}
