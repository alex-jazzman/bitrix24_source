import { type JsonObject } from 'main.core';

import { LegacyRecentService } from '../legacy-recent';

export class UnreadRecentService extends LegacyRecentService
{
	static instance = null;

	static getInstance(): UnreadRecentService
	{
		if (!this.instance)
		{
			this.instance = new this();
		}

		return this.instance;
	}

	getQueryParams(firstPage: boolean): JsonObject
	{
		return {
			...super.getQueryParams(firstPage),
			UNREAD_ONLY: 'Y',
		};
	}

	getUnreadMode(): boolean
	{
		return true;
	}
}
