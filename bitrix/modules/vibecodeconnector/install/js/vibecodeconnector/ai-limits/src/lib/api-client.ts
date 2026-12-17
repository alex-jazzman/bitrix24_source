import { ajax, Type } from 'main.core';
import { type Scope, type ResetBody, type OperationSelector } from '../const/types';

export class ApiClient
{
	async read(action: Scope, refresh = false): Promise<unknown>
	{
		const response = await ajax.runAction(`vibecodeconnector.AiLimits.${action}`, {
			method: 'POST',
			data: refresh ? { refresh: 'Y' } : {},
		});
		if (response.status !== 'success' || response.data === null || response.data === undefined)
		{
			throw new Error('Invalid AI limits response');
		}

		return response.data;
	}

	async markOnboardingSeen(): Promise<{ seen: true }>
	{
		const value = await this.request('markOnboardingSeen', {}) as { seen?: unknown } | null;
		if (!value || value.seen !== true)
		{
			throw new Error('Invalid AI onboarding response');
		}

		return { seen: true };
	}

	async notifyAdmin(requestId: string): Promise<void>
	{
		const value = await this.request('notifyAdmin', { requestId }) as { sent?: boolean };
		if (value?.sent !== true) { throw new Error('Invalid notification response'); }
	}

	reset(scope: Scope, body: ResetBody): Promise<unknown>
	{
		return this.request(scope === 'personal' ? 'resetPersonal' : 'resetCompany', body);
	}

	operation(scope: Scope, selector: OperationSelector): Promise<unknown>
	{
		return this.request('operation', selector);
	}

	private async request(action: string, body: object): Promise<unknown>
	{
		const native: { xhr: XMLHttpRequest | null } = { xhr: null };
		try
		{
			const response = await ajax.runAction(`vibecodeconnector.AiLimits.${action}`, {
				method: 'POST',
				data: structuredClone(body),
				onrequeststart: (request: XMLHttpRequest) => {
					native.xhr = request;
				},
			});
			if (response.status !== 'success' || response.data === null || response.data === undefined)
			{
				throw response;
			}

			return response.data;
		}
		catch (error)
		{
			let hint: string | null = null;
			try
			{
				hint = native.xhr?.getResponseHeader('Retry-After') ?? null;
			}
			catch
			{
				// Network failures have no headers.
			}
			const delay = hint === null ? 0 : (/^\d+$/.test(hint.trim())
				? Number(hint) * 1000 : Math.max(0, Date.parse(hint) - Date.now()));
			if (Number.isFinite(delay) && delay > 0 && error && Type.isObject(error))
			{
				throw Object.assign(new Error('AI limits request failed'), error, { retryAfterMs: delay });
			}

			throw error;
		}
	}
}
