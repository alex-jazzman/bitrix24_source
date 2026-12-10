import { type JsonObject } from 'main.core';

import { RestMethod } from 'im.v2.const';
import { runAction } from 'im.v2.lib.rest';
import { UserManager } from 'im.v2.lib.user';

import { type MessageSearchParams, type MessageSearchResult } from './types/types';

export class MessageSearchService
{
	#userManager = new UserManager();

	async search({ query, sort, offset, limit }: MessageSearchParams): Promise<MessageSearchResult>
	{
		const result: MessageSearchResult = await runAction(RestMethod.imV2SearchMessageSearch, {
			data: { query, sort, offset, limit },
		});

		return result;
	}

	/**
	 * The authors of a portion, put into the store as a separate step: whoever asked for the portion is
	 * the only one who knows whether its answer is still the current one, and the users of an answer
	 * nobody is going to draw have no business being written into the model.
	 */
	addUsersToModel(users: JsonObject[]): Promise<void>
	{
		return this.#userManager.addUsersToModel(users);
	}
}
