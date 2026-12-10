/**
 * @module im/messenger/controller/sidebar-v2/services/thread-list-service
 */
jn.define('im/messenger/controller/sidebar-v2/services/thread-list-service', (require, exports, module) => {
	const { Type } = require('type');
	const { RestMethod } = require('im/messenger/const/rest');
	const { CommentRest } = require('im/messenger/provider/rest');
	const { CommentsService, ReadAllCommentsResult } = require('im/messenger/provider/services/chat/comments');
	const { UserManager } = require('im/messenger/lib/user-manager');
	const { SidebarDataProvider } = require('im/messenger/controller/sidebar-v2/services/data-provider');

	const PAGE_SIZE = 50;

	const ThreadListEvent = Object.freeze({
		changed: 'changed',
		failed: 'failed',
	});

	/**
	 * Holds the page of discussions of the parent chat exactly as the server ordered it. The list
	 * is deliberately kept here and not in a store collection: the order follows the unread of this
	 * reader and shifts between requests, so a keyed collection with a local sort would drift away
	 * from the offset pagination.
	 *
	 * @class SidebarThreadListService
	 */
	class SidebarThreadListService extends SidebarDataProvider
	{
		/** @type {ThreadListItem[]} */
		#items = [];
		#hasNextPage = true;
		#nextOffset = 0;
		#isLoaded = false;
		#pendingRequest = null;
		#emitter = new JNEventEmitter();

		/**
		 * @param {{ dialogId: DialogId, rest?: CommentRest }} props dialogId of the parent chat
		 */
		constructor(props)
		{
			super(props);

			this.rest = props.rest ?? CommentRest;
			this.userManager = new UserManager(this.store);
			this.commentsService = new CommentsService();
		}

		/**
		 * @return {DialogId} the parent chat: dialogId addresses it here, as it does for readAll
		 */
		get dialogId()
		{
			return this.props.dialogId;
		}

		getInitialQueryMethod()
		{
			return RestMethod.imV2ChatCommentList;
		}

		getInitialQueryParams()
		{
			return this.rest.buildThreadListParams({ dialogId: this.dialogId, limit: PAGE_SIZE });
		}

		getInitialQueryHandler()
		{
			return (response) => {
				const error = response.error();
				if (error)
				{
					this.logger.error('getInitialQueryHandler', error);
					this.#emit(ThreadListEvent.failed);

					return;
				}

				void this.#applyPage(response.data(), 0);
			};
		}

		/**
		 * @param {number} [offset=0]
		 * @return {Promise<ThreadListResponse>} rejects with the error of the request
		 */
		loadPage(offset = 0)
		{
			if (this.#pendingRequest)
			{
				return this.#pendingRequest;
			}

			const startFrom = Math.max(Number(offset) || 0, 0);

			this.#pendingRequest = this.rest
				.getThreadList({ dialogId: this.dialogId, limit: PAGE_SIZE, offset: startFrom })
				.then(async (response) => {
					const data = response.data();
					await this.#applyPage(data, startFrom);

					return data;
				})
				.catch((error) => {
					this.logger.error('loadPage', error, { offset: startFrom });
					this.#emit(ThreadListEvent.failed);

					throw error;
				})
				.finally(() => {
					this.#pendingRequest = null;
				})
			;

			return this.#pendingRequest;
		}

		/**
		 * The list and commentInfo stay outside the delta sync, so an opened tab can hold a list
		 * left over from before a long offline: entering the tab asks for the first page again.
		 *
		 * @return {Promise<ThreadListResponse>}
		 */
		reload()
		{
			return this.loadPage(0);
		}

		/**
		 * @return {ThreadListItem[]} in the order the server gave them, the client does not resort
		 */
		getItems()
		{
			return this.#items;
		}

		/**
		 * @return {boolean}
		 */
		hasNextPage()
		{
			return this.#hasNextPage;
		}

		/**
		 * @return {number} where the next page starts, as the server named it. Never the number of
		 *   cells held: the server drops empty and unreachable discussions out of the window it read
		 *   them in, so a page walked fifty places can hand back three cells - or none at all
		 */
		getNextOffset()
		{
			return this.#nextOffset;
		}

		/**
		 * @return {boolean} false until the first page has arrived, the tab shows its loader meanwhile
		 */
		isLoaded()
		{
			return this.#isLoaded;
		}

		/**
		 * Asks the server to read the whole subtree and gives up the unread of every loaded cell.
		 * This is the only bulk way to clear the unread of threads: closing a thread capable parent
		 * does not read them, unlike closing a channel.
		 *
		 * The cells wait for the server on purpose: the service leaves without asking it in two
		 * cases of its own, and clearing them beforehand would show the reader a success the server
		 * never gave. The button carries a loader for the wait.
		 *
		 * @return {Promise<ReadAllCommentsResult[keyof ReadAllCommentsResult]>} the outcome as the
		 *   service named it - the caller tells the reader about a refusal only, an answer that had
		 *   nothing to read is not one
		 */
		async readAll()
		{
			const result = await this.commentsService.readChannelComments(this.dialogId);
			if (result !== ReadAllCommentsResult.read)
			{
				return result;
			}

			this.#items = this.#items.map((item) => ({ ...item, unreadCount: 0 }));
			this.#emit(ThreadListEvent.changed);

			return result;
		}

		/**
		 * @param {function(): void} handler
		 * @return {this}
		 */
		onChanged(handler)
		{
			this.#emitter.on(ThreadListEvent.changed, handler);

			return this;
		}

		/**
		 * @param {function(): void} handler
		 * @return {this}
		 */
		offChanged(handler)
		{
			this.#emitter.off(ThreadListEvent.changed, handler);

			return this;
		}

		/**
		 * @param {function(): void} handler
		 * @return {this}
		 */
		onFailed(handler)
		{
			this.#emitter.on(ThreadListEvent.failed, handler);

			return this;
		}

		/**
		 * @param {function(): void} handler
		 * @return {this}
		 */
		offFailed(handler)
		{
			this.#emitter.off(ThreadListEvent.failed, handler);

			return this;
		}

		/**
		 * @param {ThreadListResponse} data
		 * @param {number} offset
		 * @return {Promise<void>}
		 */
		async #applyPage(data, offset)
		{
			const { users, files, messages } = data ?? {};
			const { threads, hasNextPage, nextOffset } = SidebarThreadListService.normalizePage(data);

			await this.#storePopupData({ users, files, messages });

			this.#items = offset > 0 ? SidebarThreadListService.mergePage(this.#items, threads) : threads;
			this.#hasNextPage = hasNextPage;
			// an answer without the offset leaves the cursor where it was: better a page asked for twice
			// than one derived from the cells, which the filters of the server make shorter than the window
			this.#nextOffset = nextOffset ?? offset;
			this.#isLoaded = true;

			this.#emit(ThreadListEvent.changed);
		}

		/**
		 * An answer without threads is a legitimate one, not a failure: a chat may simply have no
		 * discussions yet, and then there is nothing to page through either.
		 *
		 * @param {?ThreadListResponse} data
		 * @return {{ threads: ThreadListItem[], hasNextPage: boolean, nextOffset: ?number }}
		 */
		static normalizePage(data)
		{
			const { threads, hasNextPage, nextOffset } = data ?? {};

			return {
				threads: Type.isArray(threads) ? threads : [],
				hasNextPage: hasNextPage === true,
				nextOffset: Type.isNumber(nextOffset) ? nextOffset : null,
			};
		}

		/**
		 * The order of the list depends on what the reader has left unread, so a thread read on
		 * another device moves between pages and can arrive twice: the cells already seen win.
		 *
		 * @param {ThreadListItem[]} items
		 * @param {ThreadListItem[]} page
		 * @return {ThreadListItem[]}
		 */
		static mergePage(items, page)
		{
			const knownChatIds = new Set(items.map((item) => item.chatId));

			return [...items, ...page.filter((item) => !knownChatIds.has(item.chatId))];
		}

		/**
		 * Root messages, their authors and files ride in the popup block of the answer: the rows are
		 * drawn from the models, so the block goes into them before the cells are published.
		 *
		 * @param {{ users?: UsersModelState[], files?: FilesModelState[], messages?: MessagesModelState[] }} popupData
		 * @return {Promise<void>}
		 */
		async #storePopupData({ users, files, messages })
		{
			const updates = [];

			if (Type.isArrayFilled(users))
			{
				updates.push(this.userManager.setUsersToModel(users));
			}

			if (Type.isArrayFilled(files))
			{
				updates.push(this.store.dispatch('filesModel/set', files));
			}

			if (Type.isArrayFilled(messages))
			{
				updates.push(this.store.dispatch('messagesModel/store', messages));
			}

			await Promise.all(updates);
		}

		/**
		 * @param {string} event
		 */
		#emit(event)
		{
			this.#emitter.emit(event, []);
		}
	}

	module.exports = { SidebarThreadListService };
});
