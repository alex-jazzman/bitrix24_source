/* eslint-disable */
this.BX = this.BX || {};
this.BX.Messenger = this.BX.Messenger || {};
this.BX.Messenger.v2 = this.BX.Messenger.v2 || {};
(function (exports, im_v2_application_core, im_v2_const, im_v2_lib_rest, im_v2_lib_user) {
	'use strict';

	const REQUEST_ITEMS_LIMIT = 50;
	class ThreadListService {
		#store;
		#dialogId;
		#chatId;
		#userManager;
		#requestQueue = Promise.resolve();
		constructor({
			dialogId
		}) {
			this.#store = im_v2_application_core.Core.getStore();
			this.#dialogId = dialogId;
			this.#chatId = this.#store.getters['chats/get'](dialogId, true).chatId;
			this.#userManager = new im_v2_lib_user.UserManager();
		}
		loadFirstPage() {
			return this.#enqueue(async () => {
				if (this.#store.getters['sidebar/threads/isInited'](this.#chatId)) {
					return;
				}
				await this.requestPage(0);
			});
		}
		reloadFirstPage() {
			return this.#enqueue(async () => {
				await this.#store.dispatch('sidebar/threads/reset', {
					chatId: this.#chatId
				});
				await this.requestPage(0);
			});
		}
		loadNextPage() {
			return this.#enqueue(async () => {
				if (!this.#store.getters['sidebar/threads/hasNextPage'](this.#chatId)) {
					return;
				}
				const nextOffset = this.#store.getters['sidebar/threads/getNextOffset'](this.#chatId);
				await this.requestPage(nextOffset);
			});
		}
		refreshLoadedPages() {
			return this.#enqueue(async () => {
				if (!this.#store.getters['sidebar/threads/isInited'](this.#chatId)) {
					return;
				}
				const loadedNextOffset = this.#store.getters['sidebar/threads/getNextOffset'](this.#chatId);
				const threads = [];
				const lastResponse = await this.#requestLoadedWindow(0, loadedNextOffset, threads);
				await this.#store.dispatch('sidebar/threads/replace', {
					chatId: this.#chatId,
					threads,
					hasNextPage: lastResponse.hasNextPage,
					nextOffset: lastResponse.nextOffset
				});
			});
		}
		async readAll() {
			const unreadBeforeRead = this.#takeUnreadSnapshot();
			if (unreadBeforeRead.length === 0) {
				return;
			}
			this.#applyUnread(unreadBeforeRead.map(({
				chatId
			}) => {
				return {
					chatId,
					counter: 0,
					isMarkedAsUnread: false
				};
			}));
			try {
				await this.requestReadAll();
			} catch (error) {
				this.#restoreUnread(unreadBeforeRead);
				throw error;
			}
		}
		async requestPage(offset) {
			const response = await this.requestPageData(offset);
			await this.updateModels(response);
		}
		requestPageData(offset) {
			return im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2ChatCommentList, {
				data: {
					dialogId: this.#dialogId,
					limit: REQUEST_ITEMS_LIMIT,
					offset
				}
			});
		}
		requestReadAll() {
			return im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2ChatCommentReadAll, {
				data: {
					dialogId: this.#dialogId
				}
			});
		}
		async updateModels(response) {
			const {
				threads,
				hasNextPage,
				nextOffset
			} = response;
			await this.updateRelatedModels(response);
			await this.#store.dispatch('sidebar/threads/set', {
				chatId: this.#chatId,
				threads,
				hasNextPage,
				nextOffset
			});
		}
		async updateRelatedModels(response) {
			const {
				users = [],
				files = [],
				messages = []
			} = response;
			await Promise.all([this.#userManager.setUsersToModel(users), this.#store.dispatch('files/set', files), this.#store.dispatch('messages/store', messages)]);
		}
		async #requestLoadedWindow(offset, loadedNextOffset, threads) {
			const response = await this.requestPageData(offset);
			await this.updateRelatedModels(response);
			threads.push(...response.threads);
			const loadedWindowReached = response.nextOffset >= loadedNextOffset;
			if (!response.hasNextPage || loadedWindowReached) {
				return response;
			}
			if (response.nextOffset <= offset) {
				throw new Error('Thread list pagination did not advance');
			}
			return this.#requestLoadedWindow(response.nextOffset, loadedNextOffset, threads);
		}
		#enqueue(request) {
			const queuedRequest = this.#requestQueue.catch(() => {}).then(request);
			this.#requestQueue = queuedRequest;
			return queuedRequest;
		}
		#restoreUnread(snapshot) {
			const untouched = snapshot.filter(({
				chatId
			}) => {
				return this.#store.getters['counters/getCounterByChatId'](chatId) === 0 && this.#store.getters['counters/getUnreadStatus'](chatId) === false;
			});
			this.#applyUnread(untouched);
		}
		#takeUnreadSnapshot() {
			const threadChatIds = this.#store.getters['counters/getThreadChildrenIds'](this.#chatId);
			return threadChatIds.map(chatId => {
				return {
					chatId,
					counter: this.#store.getters['counters/getCounterByChatId'](chatId),
					isMarkedAsUnread: this.#store.getters['counters/getUnreadStatus'](chatId)
				};
			}).filter(({
				counter,
				isMarkedAsUnread
			}) => counter > 0 || isMarkedAsUnread);
		}
		#applyUnread(unreadItems) {
			unreadItems.forEach(({
				chatId,
				counter,
				isMarkedAsUnread
			}) => {
				void this.#store.dispatch('counters/setCounter', {
					chatId,
					counter
				});
				void this.#store.dispatch('counters/setUnreadStatus', {
					chatId,
					status: isMarkedAsUnread
				});
			});
		}
	}

	exports.ThreadListService = ThreadListService;

})(this.BX.Messenger.v2.Service = this.BX.Messenger.v2.Service || {}, BX.Messenger.v2.Application, BX.Messenger.v2.Const, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib);
//# sourceMappingURL=thread-list.bundle.js.map
