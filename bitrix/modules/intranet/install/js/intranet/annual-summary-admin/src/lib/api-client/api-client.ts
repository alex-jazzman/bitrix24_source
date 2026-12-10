import { ajax } from 'main.core';

export class ApiClient
{
	async run(action: string, data: { userId: number }): Promise<unknown>
	{
		const response = await ajax.runAction(action, { data });
		if (response.status !== 'success' || response.errors?.length > 0)
		{
			throw new Error('Annual summary request failed.');
		}

		return response.data;
	}
}
