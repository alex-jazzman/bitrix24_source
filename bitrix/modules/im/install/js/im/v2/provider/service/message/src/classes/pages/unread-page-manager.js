import { Type } from 'main.core';

import { Core } from 'im.v2.application.core';

import { type RawMessage } from 'im.v2.provider.service.types';

import { type PaginationFields, type PaginationRestResult } from '../../types/message';
import { BasePageManager } from './base-page-manager';

export class UnreadPageManager extends BasePageManager
{
	getLogName(): string
	{
		return 'loadUnread';
	}

	hasMorePages(): boolean
	{
		return this.getDialog().hasNextPage;
	}

	getRequestLastId(): number
	{
		return Core.getStore().getters['messages/getLastId'](this.getChatId());
	}

	getOrder(): { id: 'ASC' | 'DESC' }
	{
		return { id: 'ASC' };
	}

	getPagination(result: PaginationRestResult): PaginationFields
	{
		return { hasNextPage: result.hasNextPage };
	}

	isStaleAfterNewMessage(): boolean
	{
		// only an answer that closes the direction can be overtaken by a message: while the direction stays
		// open the chat goes down to the server again anyway, and that request brings the message along
		const { hasNextPage } = this.getPreparedPagePagination();
		if (hasNextPage !== false)
		{
			return false;
		}

		// a mistake here falls on the safe side on purpose: the direction simply stays open and the next
		// approach to the end of the list spends one request, whose empty answer closes it the ordinary way
		return this.getDialog().lastMessageId > this.#getPreparedPageLastMessageId();
	}

	// only server numbers take part: a message of our own still being sent lives under a temporary string one
	#getPreparedPageLastMessageId(): number
	{
		const serverMessageIds = this.getPreparedPageMessages()
			.map((message: RawMessage) => message.id)
			.filter((messageId: number | string) => Type.isNumber(messageId));

		if (serverMessageIds.length === 0)
		{
			return 0;
		}

		return Math.max(...serverMessageIds);
	}
}
