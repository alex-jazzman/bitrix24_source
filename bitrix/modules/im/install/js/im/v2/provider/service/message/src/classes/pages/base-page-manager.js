import { Core } from 'im.v2.application.core';

import { type ImModelChat } from 'im.v2.model';
import { type RawMessage } from 'im.v2.provider.service.types';
import { type PaginationFields, type PaginationRestResult } from '../../types/message';

// A page fetched in reserve belongs in a list that still holds the message it was asked from: a jump
// into the history replaces the list with a window of its own
// (im/.ai/knowledge-base/notes/message-feed-pagination.md)
type PreparedPage = {
	messages: RawMessage[],
	requestLastId: number,
	pagination: PaginationFields,
};

const getEmptyPreparedPage = (): PreparedPage => ({ messages: [], requestLastId: 0, pagination: {} });

export class BasePageManager
{
	#chatId: number;
	#preparedPage: PreparedPage = getEmptyPreparedPage();

	constructor(chatId: number)
	{
		this.#chatId = chatId;
	}

	getLogName(): string
	{
		throw new Error('BasePageManager: getLogName');
	}

	hasMorePages(): boolean
	{
		throw new Error('BasePageManager: hasMorePages');
	}

	getRequestLastId(): number
	{
		throw new Error('BasePageManager: getRequestLastId');
	}

	getOrder(): { id: 'ASC' | 'DESC' }
	{
		throw new Error('BasePageManager: getOrder');
	}

	getPagination(result: PaginationRestResult): PaginationFields
	{
		throw new Error('BasePageManager: getPagination');
	}

	isStaleAfterNewMessage(): boolean
	{
		throw new Error('BasePageManager: isStaleAfterNewMessage');
	}

	getChatId(): number
	{
		return this.#chatId;
	}

	getDialog(): ImModelChat
	{
		return Core.getStore().getters['chats/getByChatId'](this.getChatId());
	}

	getRawData(result: PaginationRestResult): PaginationRestResult
	{
		return { ...result, hasPrevPage: null, hasNextPage: null, ...this.getPagination(result) };
	}

	getFieldsForEmptyAnswer(rawData: PaginationRestResult, lastId: number): PaginationRestResult
	{
		// an answer may outlive its question: a verdict about the message the list no longer continues from
		// would close a direction that still has messages
		// (im/.ai/knowledge-base/notes/message-feed-pagination.md)
		const hasSameMessageToContinueFrom = this.getRequestLastId() === lastId;
		if (hasSameMessageToContinueFrom)
		{
			return rawData;
		}

		return { ...rawData, hasNextPage: null, hasPrevPage: null };
	}

	storePage(result: PaginationRestResult, lastId: number): void
	{
		this.#preparedPage = {
			messages: result.messages,
			requestLastId: lastId,
			pagination: this.getPagination(result),
		};
	}

	forgetPreparedPage(): void
	{
		this.#preparedPage = getEmptyPreparedPage();
	}

	getPreparedPageMessages(): RawMessage[]
	{
		return this.#preparedPage.messages;
	}

	getPreparedPagePagination(): PaginationFields
	{
		return this.#preparedPage.pagination;
	}

	hasPreparedPage(): boolean
	{
		const { messages, requestLastId } = this.#preparedPage;
		if (messages.length === 0)
		{
			return false;
		}

		// On an emptied feed the two directions answer differently - history with nothing, unread with a
		// zero - so the question is whether there is a message to continue from, not whether it is a zero
		const hasMessageToContinueFrom = Boolean(this.getRequestLastId());
		if (!hasMessageToContinueFrom)
		{
			return true;
		}

		return Core.getStore().getters['messages/hasMessage']({ chatId: this.getChatId(), messageId: requestLastId });
	}

	drawPreparedPage(): Promise
	{
		if (!this.hasPreparedPage())
		{
			this.#preparedPage = getEmptyPreparedPage();

			return Promise.resolve();
		}

		const { messages, pagination } = this.#preparedPage;
		const acceptedMessages = messages
			.map((message) => Core.getStore().getters['messages/getById'](message.id))
			.filter(Boolean);
		const fields = this.isStaleAfterNewMessage() ? { hasNextPage: null, hasPrevPage: null } : pagination;

		return Core.getStore().dispatch('messages/setChatCollection', { messages: acceptedMessages })
			.then(() => Core.getStore().dispatch('chats/update', {
				dialogId: this.getDialog().dialogId,
				fields,
			}))
			.then(() => {
				this.#preparedPage = getEmptyPreparedPage();

				return true;
			});
	}

	// messages loaded but not drawn yet are gone from the server, drawing them would resurrect them;
	// a message that arrived above the border of the cleanup is still there and keeps its place.
	// An absent or zero border means the whole history is gone, the way the models read it
	keepMessagesAboveBorder(lastId: ?number): void
	{
		const isBorderKnown = lastId > 0;
		if (!isBorderKnown)
		{
			this.#preparedPage.messages = [];

			return;
		}

		this.#preparedPage.messages = this.#preparedPage.messages.filter((message: RawMessage) => {
			return message.id > lastId;
		});
	}
}
