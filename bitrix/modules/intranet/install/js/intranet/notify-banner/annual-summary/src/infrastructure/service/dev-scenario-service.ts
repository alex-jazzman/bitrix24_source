import { Loc } from 'main.core';

export type DevScenario = 'all' | 'empty';

export class DevScenarioService
{
	#url: string;

	constructor(url: string)
	{
		this.#url = url;
	}

	async load(scenario: DevScenario): Promise<unknown>
	{
		const response = await fetch(this.#url, {
			method: 'POST',
			credentials: 'same-origin',
			body: new URLSearchParams({ scenario, sessid: Loc.getMessage('bitrix_sessid') ?? '' }),
		});
		if (!response.ok)
		{
			throw new Error('Annual summary preview request failed');
		}
		const result = await response.json();
		if (result.status !== 'success')
		{
			throw new Error('Annual summary preview is unavailable');
		}

		return result.data;
	}
}
