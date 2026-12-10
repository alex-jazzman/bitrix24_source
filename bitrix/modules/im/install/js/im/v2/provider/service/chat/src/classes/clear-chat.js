import { type Store } from 'ui.vue3.vuex';
import { Runtime } from 'main.core';
import { EventEmitter } from 'main.core.events';

import { Core } from 'im.v2.application.core';
import { RestMethod, EventType } from 'im.v2.const';
import { Logger } from 'im.v2.lib.logger';
import { runAction } from 'im.v2.lib.rest';
import { Notifier } from 'im.v2.lib.notifier';
import { type ImModelChat } from 'im.v2.model';
import { MessageService } from 'im.v2.provider.service.message';

const RECENT_SERVICE_EXTENSION = 'im.v2.provider.service.recent';

type CounterState = {
	counter: number,
	isMarkedAsUnread: boolean,
};

type ChatSnapshot = CounterState & {
	lastMessageId: number,
	historyBorder: number,
	recentHistoryBorder: number,
};

type StoreMutation = {
	type: string,
	payload: any,
};

// What the server managed to report while the request was in flight: anything that makes the snapshot
// of the counter outdated - the read of the chat, a new message - and the cleanup it did apply.
type ServerUpdates = {
	counterChanged: boolean,
	historyCleared: boolean,
};

type ServerWatch = {
	getUpdates: () => ServerUpdates,
	stop: () => void,
};

export class ClearChatHistoryService
{
	#store: Store;

	constructor()
	{
		this.#store = Core.getStore();
	}

	clearHistoryForSelf(dialogId: string): Promise<void>
	{
		return this.#clearHistory(dialogId, RestMethod.imV2ChatClearHistory);
	}

	clearHistoryForAll(dialogId: string): Promise<void>
	{
		return this.#clearHistory(dialogId, RestMethod.imV2ChatClearHistoryForAll);
	}

	#clearHistory(dialogId: string, method: string): Promise<void>
	{
		Logger.warn(`ClearChatHistoryService: clearHistory, dialogId: ${dialogId}, method: ${method}`);

		const chat: ImModelChat = this.#store.getters['chats/get'](dialogId, true);
		const { chatId } = chat;
		if (!chatId)
		{
			return Promise.resolve();
		}

		const lastId = this.#getKnownLastMessageId(chat);
		const snapshot = this.#getChatSnapshot(chatId, dialogId, lastId);

		this.#clearChatStores(chatId, dialogId, lastId);
		EventEmitter.emit(EventType.dialog.onHistoryCleared, { chatId, lastId });

		// the optimistic writes are committed by now, so the watch only sees what comes after them
		const serverWatch = this.#watchServerUpdates(chatId);

		return runAction(method, {
			data: { dialogId },
		}).then(() => {
			serverWatch.stop();
		}).catch(([error]) => {
			Logger.error('ClearChatHistoryService: clearHistory error:', error);

			const restore = () => {
				const serverUpdates = serverWatch.getUpdates();
				serverWatch.stop();

				this.#restoreChatState(chatId, dialogId, snapshot, serverUpdates);
			};

			Notifier.chat.onClearError(restore, serverWatch.stop);
		});
	}

	/**
	 * The optimistic clear is kept as it is; the recovery re-requests what the client dropped, so
	 * the messenger opened as a slider does not take the page under it down with a reload. A cleanup
	 * the server did apply and reported by pull meanwhile is the state of the server itself, so what
	 * that event has written is left alone and only the rest is put back.
	 */
	#restoreChatState(chatId: number, dialogId: string, snapshot: ChatSnapshot, serverUpdates: ServerUpdates): void
	{
		const { counterChanged, historyCleared } = serverUpdates;

		// the borders have to be gone before the requests go out: the responses are written through
		// messages/setChatCollection, recent/set and the panels, each of which drops what its border covers
		this.#restoreHistoryBorder(chatId, dialogId, snapshot, historyCleared);

		(new MessageService({ chatId })).reloadMessageList();

		this.#restoreLastMessageId(dialogId, snapshot, historyCleared);
		this.#restoreCounterState(chatId, snapshot, counterChanged);
		void this.#reloadRecentList();

		// the emptied panels ask the server for their data only while the chat is off the inited list
		void this.#store.dispatch('sidebar/resetInited', chatId);
	}

	/**
	 * The clear wrote the border through Math.max, so the value it left is the higher of the two, and
	 * expectedLastId keeps the restore off a border somebody has moved since. The value alone tells a
	 * confirmed cleanup apart no more though - the pull event of the server takes the newest message
	 * of the chat just as the optimistic clear did - so that one is recognised by the mutation it
	 * commits, and its border stays: the messages behind it are gone for good.
	 *
	 * The sidebar panels are taken back by the border of the messages: the two are written by the same
	 * callers with the same value - this clear and the pull event of a cleanup - so a panel holds no
	 * border of its own to snapshot. The recent list is keyed by dialog and keeps a border of its own.
	 */
	#restoreHistoryBorder(chatId: number, dialogId: string, snapshot: ChatSnapshot, historyCleared: boolean): void
	{
		if (historyCleared)
		{
			return;
		}

		const expectedLastId = Math.max(snapshot.historyBorder, snapshot.lastMessageId);

		void this.#store.dispatch('messages/revertHistoryBorder', {
			chatId,
			expectedLastId,
			lastId: snapshot.historyBorder,
		});
		void this.#store.dispatch('sidebar/revertHistoryBorder', {
			chatId,
			expectedLastId,
			lastId: snapshot.historyBorder,
		});
		void this.#store.dispatch('recent/revertHistoryBorder', {
			dialogId,
			expectedLastId: Math.max(snapshot.recentHistoryBorder, snapshot.lastMessageId),
			lastId: snapshot.recentHistoryBorder,
		});
	}

	/**
	 * Neither the message list nor the recent list is asked for this field - the first one requests
	 * messages, the second one reaches the chat only while it is on the first page - so the recovery
	 * puts it back itself. The field only grows, so a message that arrived while the request was in
	 * flight already raised it above the snapshot and stays untouched. A confirmed cleanup is the one
	 * case the snapshot is wrong: it names a message the server has deleted, while the pull event has
	 * already written the id of what is left of the chat.
	 */
	#restoreLastMessageId(dialogId: string, snapshot: ChatSnapshot, historyCleared: boolean): void
	{
		if (historyCleared)
		{
			return;
		}

		const chat: ImModelChat = this.#store.getters['chats/get'](dialogId, true);
		const restoredId = Math.max(chat.lastMessageId, snapshot.lastMessageId);
		if (restoredId === chat.lastMessageId)
		{
			return;
		}

		void this.#store.dispatch('chats/update', {
			dialogId,
			fields: { lastMessageId: restoredId },
		});
	}

	/**
	 * The counter has no request of its own - it comes with the init data and the pull event - so the
	 * recovery puts back the value the clear found instead of reading it from the server. Anything
	 * that has written the counter meanwhile is newer than the snapshot and is left as it is: a zero
	 * of its own is indistinguishable from the zero of the optimistic clear.
	 */
	#restoreCounterState(chatId: number, snapshot: ChatSnapshot, counterChanged: boolean): void
	{
		if (counterChanged)
		{
			return;
		}

		const { counter, isMarkedAsUnread } = this.#getCounterState(chatId);
		if (counter !== 0 || isMarkedAsUnread)
		{
			return;
		}

		void this.#store.dispatch('counters/setCounter', { chatId, counter: snapshot.counter });
		void this.#store.dispatch('counters/setUnreadStatus', { chatId, status: snapshot.isMarkedAsUnread });
	}

	/**
	 * The watch ends with the operation, and every way out of it stops the watch: the answer of the
	 * server, the restore, the notification of the refusal closing - nothing can ask for the updates
	 * after that - and both of its bits being set, they are all the restore reads. Any of them can
	 * come first, so stopping again does nothing.
	 */
	#watchServerUpdates(chatId: number): ServerWatch
	{
		const updates: ServerUpdates = { counterChanged: false, historyCleared: false };
		let unsubscribe = null;

		const stop = () => {
			unsubscribe?.();
			unsubscribe = null;
		};

		unsubscribe = this.#store.subscribe((mutation: StoreMutation) => {
			if (this.#updatesChatCounter(mutation, chatId))
			{
				updates.counterChanged = true;
			}

			if (this.#clearsChatHistory(mutation, chatId))
			{
				updates.historyCleared = true;
			}

			if (updates.counterChanged && updates.historyCleared)
			{
				stop();
			}
		});

		return {
			getUpdates: () => ({ ...updates }),
			stop,
		};
	}

	/**
	 * The border of a cleanup is written by messages/clearChatCollection alone, and only by the calls
	 * that carry one: leaving a chat, deleting it and loading it empty the same collection without the
	 * server removing anything. So a border committed after the optimistic clear can only come from
	 * the pull event of a cleanup the server did apply.
	 */
	#clearsChatHistory(mutation: StoreMutation, chatId: number): boolean
	{
		return mutation.type === 'messages/setHistoryBorder' && mutation.payload.chatId === chatId;
	}

	#updatesChatCounter(mutation: StoreMutation, chatId: number): boolean
	{
		const { type, payload } = mutation;
		switch (type)
		{
			case 'counters/clearCollection':
				return true;
			case 'counters/delete':
			case 'counters/resetToIndicator':
				return payload === chatId;
			case 'counters/setCounters':
				return payload.some((counterItem) => counterItem.chatId === chatId);
			case 'counters/setCounter':
			case 'counters/setUnreadStatus':
				return payload.chatId === chatId;
			default:
				return false;
		}
	}

	#getChatSnapshot(chatId: number, dialogId: string, lastId: number): ChatSnapshot
	{
		return {
			...this.#getCounterState(chatId),
			lastMessageId: lastId,
			historyBorder: this.#store.getters['messages/getHistoryBorder'](chatId),
			recentHistoryBorder: this.#store.getters['recent/getHistoryBorder'](dialogId),
		};
	}

	#getCounterState(chatId: number): CounterState
	{
		return {
			counter: this.#store.getters['counters/getCounterByChatId'](chatId),
			isMarkedAsUnread: this.#store.getters['counters/getUnreadStatus'](chatId),
		};
	}

	// the recent service is needed on this failure branch alone, so the bundle does not depend on it
	async #reloadRecentList(): Promise<void>
	{
		try
		{
			const { BaseRecentService } = await Runtime.loadExtension(RECENT_SERVICE_EXTENSION);

			await (new BaseRecentService()).loadFirstPage();
		}
		catch (error)
		{
			Logger.error('ClearChatHistoryService: recent restore error:', error);
		}
	}

	/**
	 * The border of the cleanup comes with the pull event, which is not here yet, so the optimistic
	 * clear takes the newest message this client knows about. A message that arrives later gets a
	 * bigger id and is left alone; the pull event then repeats the clear with the border of the server.
	 */
	#getKnownLastMessageId(chat: ImModelChat): number
	{
		const lastLoadedMessageId = this.#store.getters['messages/getLastId'](chat.chatId);

		return Math.max(chat.lastMessageId, lastLoadedMessageId);
	}

	/**
	 * Cleared optimistically is only what {@link #restoreChatState} can put back: the request may be
	 * refused, and a store emptied with nothing to refill it stays empty until the page is reloaded.
	 * Pins and anchors have no such request, so they wait for the pull event, which reaches the
	 * initiator of the cleanup as well.
	 *
	 * The border goes to every collection the clear empties, not to the messages alone: a request of a
	 * panel or of the recent list that went out before the clear answers after it, and a collection
	 * without the border would take the cleared items back from that answer.
	 */
	#clearChatStores(chatId: number, dialogId: string, lastId: number): void
	{
		// the border is the newest message this client knows, so nothing of the chat is left above it
		void this.#store.dispatch('chats/update', {
			dialogId,
			fields: { lastMessageId: 0 },
		});
		void this.#store.dispatch('counters/setCounter', { chatId, counter: 0 });
		void this.#store.dispatch('counters/setUnreadStatus', { chatId, status: false });
		void this.#store.dispatch('messages/clearChatCollection', { chatId, lastId });
		void this.#store.dispatch('sidebar/clear', { chatId, lastId });
		void this.#store.dispatch('recent/setHistoryBorder', { dialogId, lastId });
		void this.#store.dispatch('recent/delete', { dialogId });
	}
}
