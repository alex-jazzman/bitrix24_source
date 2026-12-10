import { ApiClient } from '../../../lib/api-client/api-client';
import type { UserSummary } from '../../../model/summary/types';
import { mapDtoToModel } from './mappers';

export class UserSummaryService
{
	#client = new ApiClient();

	async load(userId: number): Promise<UserSummary>
	{
		const data = await this.#client.run('intranet.v2.AnnualSummaryAdmin.getUser', { userId });
		const summary = mapDtoToModel(data);
		if (summary.user.id !== userId)
		{
			throw new Error('Annual summary user does not match the request.');
		}

		return summary;
	}
}
