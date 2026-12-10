import { Core } from 'im.v2.application.core';
import { RestMethod } from 'im.v2.const';
import { runAction } from 'im.v2.lib.rest';
import { UserManager } from 'im.v2.lib.user';

import { type JsonObject } from 'main.core';
import { type Store } from 'ui.vue3.vuex';

const REQUEST_ITEMS_LIMIT = 50;

// DTO-04
type RawThreadListItem = {
	chatId: number,
	dialogId: string,
	parentMessageId: number,
	messageCount: number,
	replyCount: number,
	unreadCount: number,
	lastMessageDate: string,
	lastUserIds: number[],
	isUserSubscribed: boolean,
};

// API-01. The popup block carries no `chats` key: the cell holds the identifiers it needs itself.
type ThreadListResponse = {
	threads: RawThreadListItem[],
	hasNextPage: boolean,
	nextOffset: number,
	messages?: JsonObject[],
	users?: JsonObject[],
	files?: JsonObject[],
};

type ThreadUnread = {
	chatId: number,
	counter: number,
	isMarkedAsUnread: boolean,
};

export class ThreadListService
{
	#store: Store<any>;
	#dialogId: string;
	#chatId: number;
	#userManager: UserManager;
	#requestQueue: Promise<void> = Promise.resolve();

	constructor({ dialogId }: { dialogId: string })
	{
		this.#store = Core.getStore();
		this.#dialogId = dialogId;
		this.#chatId = this.#store.getters['chats/get'](dialogId, true).chatId;
		this.#userManager = new UserManager();
	}

	loadFirstPage(): Promise<void>
	{
		return this.#enqueue(async () => {
			if (this.#store.getters['sidebar/threads/isInited'](this.#chatId))
			{
				return;
			}

			await this.requestPage(0);
		});
	}

	reloadFirstPage(): Promise<void>
	{
		return this.#enqueue(async () => {
			await this.#store.dispatch('sidebar/threads/reset', { chatId: this.#chatId });
			await this.requestPage(0);
		});
	}

	/**
	 * The pagination is by offset and not by cursor: the order follows what this reader has left
	 * unread and shifts as they read. The offset comes from the answer and not from the number of
	 * cells held: the server drops empty and unreachable threads out of the window it read them in,
	 * so a page walked fifty places can hand back three cells - or none at all.
	 */
	loadNextPage(): Promise<void>
	{
		return this.#enqueue(async () => {
			if (!this.#store.getters['sidebar/threads/hasNextPage'](this.#chatId))
			{
				return;
			}

			const nextOffset = this.#store.getters['sidebar/threads/getNextOffset'](this.#chatId);
			await this.requestPage(nextOffset);
		});
	}

	refreshLoadedPages(): Promise<void>
	{
		return this.#enqueue(async () => {
			if (!this.#store.getters['sidebar/threads/isInited'](this.#chatId))
			{
				return;
			}

			const loadedNextOffset = this.#store.getters['sidebar/threads/getNextOffset'](this.#chatId);
			const threads: RawThreadListItem[] = [];
			const lastResponse = await this.#requestLoadedWindow(0, loadedNextOffset, threads);

			await this.#store.dispatch('sidebar/threads/replace', {
				chatId: this.#chatId,
				threads,
				hasNextPage: lastResponse.hasNextPage,
				nextOffset: lastResponse.nextOffset,
			});
		});
	}

	/**
	 * API-03, the only bulk way to clear the unread of threads: leaving a thread-capable parent does
	 * not auto-clear them the way leaving a channel does.
	 *
	 * The optimistic clearing and its rollback live here and not in the shared comments service: its
	 * three methods serve channels too and have no rollback of their own.
	 */
	async readAll(): Promise<void>
	{
		const unreadBeforeRead = this.#takeUnreadSnapshot();
		if (unreadBeforeRead.length === 0)
		{
			return;
		}

		this.#applyUnread(unreadBeforeRead.map(({ chatId }: ThreadUnread) => {
			return { chatId, counter: 0, isMarkedAsUnread: false };
		}));

		try
		{
			await this.requestReadAll();
		}
		catch (error)
		{
			this.#restoreUnread(unreadBeforeRead);

			throw error;
		}
	}

	async requestPage(offset: number): Promise<void>
	{
		const response = await this.requestPageData(offset);

		await this.updateModels(response);
	}

	requestPageData(offset: number): Promise<ThreadListResponse>
	{
		return runAction(RestMethod.imV2ChatCommentList, {
			data: {
				dialogId: this.#dialogId,
				limit: REQUEST_ITEMS_LIMIT,
				offset,
			},
		});
	}

	requestReadAll(): Promise<void>
	{
		return runAction(RestMethod.imV2ChatCommentReadAll, { data: { dialogId: this.#dialogId } });
	}

	async updateModels(response: ThreadListResponse): Promise<void>
	{
		const { threads, hasNextPage, nextOffset } = response;

		await this.updateRelatedModels(response);
		await this.#store.dispatch('sidebar/threads/set', {
			chatId: this.#chatId,
			threads,
			hasNextPage,
			nextOffset,
		});
	}

	async updateRelatedModels(response: ThreadListResponse): Promise<void>
	{
		const { users = [], files = [], messages = [] } = response;

		// The root posts must be in the store before the cells that quote them are rendered
		await Promise.all([
			this.#userManager.setUsersToModel(users),
			this.#store.dispatch('files/set', files),
			this.#store.dispatch('messages/store', messages),
		]);
	}

	async #requestLoadedWindow(
		offset: number,
		loadedNextOffset: number,
		threads: RawThreadListItem[],
	): Promise<ThreadListResponse>
	{
		const response = await this.requestPageData(offset);
		await this.updateRelatedModels(response);
		threads.push(...response.threads);

		const loadedWindowReached = response.nextOffset >= loadedNextOffset;
		if (!response.hasNextPage || loadedWindowReached)
		{
			return response;
		}

		if (response.nextOffset <= offset)
		{
			throw new Error('Thread list pagination did not advance');
		}

		return this.#requestLoadedWindow(response.nextOffset, loadedNextOffset, threads);
	}

	#enqueue(request: () => Promise<void>): Promise<void>
	{
		const queuedRequest = this.#requestQueue.catch(() => {}).then(request);
		this.#requestQueue = queuedRequest;

		return queuedRequest;
	}

	/**
	 * A counter that changed while the request was in flight came from pull, and pull carries the
	 * number the server itself computed - it is newer than the snapshot and outranks it. Put back
	 * only the cells still holding the optimistic zero this service wrote.
	 */
	#restoreUnread(snapshot: ThreadUnread[]): void
	{
		const untouched = snapshot.filter(({ chatId }: ThreadUnread) => {
			return this.#store.getters['counters/getCounterByChatId'](chatId) === 0
				&& this.#store.getters['counters/getUnreadStatus'](chatId) === false;
		});

		this.#applyUnread(untouched);
	}

	// The action clears every thread of the chat on the server, so the snapshot covers the whole
	// counter tree of the parent and not only the threads of the pages already loaded.
	#takeUnreadSnapshot(): ThreadUnread[]
	{
		const threadChatIds: number[] = this.#store.getters['counters/getThreadChildrenIds'](this.#chatId);

		return threadChatIds
			.map((chatId: number): ThreadUnread => {
				return {
					chatId,
					counter: this.#store.getters['counters/getCounterByChatId'](chatId),
					isMarkedAsUnread: this.#store.getters['counters/getUnreadStatus'](chatId),
				};
			})
			.filter(({ counter, isMarkedAsUnread }: ThreadUnread) => counter > 0 || isMarkedAsUnread);
	}

	#applyUnread(unreadItems: ThreadUnread[]): void
	{
		unreadItems.forEach(({ chatId, counter, isMarkedAsUnread }: ThreadUnread) => {
			void this.#store.dispatch('counters/setCounter', { chatId, counter });
			void this.#store.dispatch('counters/setUnreadStatus', { chatId, status: isMarkedAsUnread });
		});
	}
}
