import { Core } from 'im.v2.application.core';

import { type PaginationFields, type PaginationRestResult } from '../../types/message';
import { BasePageManager } from './base-page-manager';

export class HistoryPageManager extends BasePageManager
{
	getLogName(): string
	{
		return 'loadHistory';
	}

	hasMorePages(): boolean
	{
		return this.getDialog().hasPrevPage;
	}

	getRequestLastId(): number
	{
		return Core.getStore().getters['messages/getFirstId'](this.getChatId());
	}

	getOrder(): { id: 'ASC' | 'DESC' }
	{
		return { id: 'DESC' };
	}

	getPagination(result: PaginationRestResult): PaginationFields
	{
		return { hasPrevPage: result.hasNextPage };
	}

	isStaleAfterNewMessage(): boolean
	{
		// the conversation does not grow upwards, no new message ever arrives from that side
		return false;
	}
}
