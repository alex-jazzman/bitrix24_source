import { ApiClient } from '../../lib/api-client';
import { type Scope } from '../../const/types';
import { type LimitsSource } from './types';

export class LimitsService implements LimitsSource
{
	constructor(private client = new ApiClient())
	{}

	load(scope: Scope, refresh = false): Promise<unknown>
	{
		if (scope !== 'personal' && scope !== 'company')
		{
			return Promise.reject(new Error('Invalid AI limits scope'));
		}

		return this.client.read(scope, refresh);
	}

	refresh(scope: Scope): Promise<unknown>
	{
		return this.load(scope);
	}
}
