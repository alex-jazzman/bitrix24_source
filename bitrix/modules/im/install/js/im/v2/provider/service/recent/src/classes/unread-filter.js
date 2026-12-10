import { Core } from 'im.v2.application.core';
import { type ImModelChat, type ImModelRecentItem } from 'im.v2.model';

import { type ActivityCursor } from './activity-cursor';

export class UnreadFilter
{
	#cursor: ActivityCursor;

	constructor(cursor: ActivityCursor)
	{
		this.#cursor = cursor;
	}

	getVisibleCollection(collection: ImModelRecentItem[]): ImModelRecentItem[]
	{
		return collection.filter((row: ImModelRecentItem) => this.#shows(row));
	}

	#shows(row: ImModelRecentItem): boolean
	{
		const { dialogId } = row;

		// The row of the chat the user stands in stays whatever its date says. The rule answers whether
		// the row may go right now, so the depth must not take it back either: a chat reached from below
		// the loaded rows is read the moment it opens, and its row would leave under the open chat.
		if (this.#isChatOpen(dialogId))
		{
			return true;
		}

		if (!this.#isUnread(dialogId))
		{
			return false;
		}

		if (this.#isShownAtAnyDepth(dialogId))
		{
			return true;
		}

		return !this.#cursor.cuts(row);
	}

	// A row stands in the list by its last message. A mark by hand and unread in child chats
	// do not move that date, so the depth of the list says nothing about such a row.
	#isShownAtAnyDepth(dialogId: string): boolean
	{
		return this.#isMarkedAsUnread(dialogId) || this.#hasUnreadOnlyInChildren(dialogId);
	}

	#isUnread(dialogId: string): boolean
	{
		return Core.getStore().getters['recent/isUnread'](dialogId);
	}

	#isChatOpen(dialogId: string): boolean
	{
		return Core.getStore().getters['application/isChatOpen'](dialogId);
	}

	#isMarkedAsUnread(dialogId: string): boolean
	{
		return Core.getStore().getters['recent/isMarkedAsUnread'](dialogId);
	}

	#hasUnreadOnlyInChildren(dialogId: string): boolean
	{
		const chat: ?ImModelChat = Core.getStore().getters['chats/get'](dialogId);
		if (!chat)
		{
			return false;
		}

		const { chatId } = chat;

		return Core.getStore().getters['counters/getCounterByChatId'](chatId) === 0
			&& Core.getStore().getters['counters/getParentsWithUnreadChildren'].has(chatId)
		;
	}
}
