/**
 * @module im/messenger/controller/recent/service/database-load/common
 */
jn.define('im/messenger/controller/recent/service/database-load/common', (require, exports, module) => {
	const { Type } = require('type');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');

	const { PaginationState } = require('im/messenger/controller/recent/service/pagination/lib/state');
	const { BaseRecentService } = require('im/messenger/controller/recent/service/base');
	const { createFolderPinPredicate } = require('im/messenger/controller/recent/service/lib/folder-pin');

	/**
	 * @implements {IDatabaseLoadService}
	 * @class CommonDatabaseLoadService
	 */
	class CommonDatabaseLoadService extends BaseRecentService
	{
		#folderPinsRestored = false;

		onInit()
		{
			this.logger.log('onInit');

			this.core = serviceLocator.get('core');
			this.store = serviceLocator.get('core').getStore();
			/** @type {RecentRepository} */
			this.recentRepository = this.core.getRepository().recent;
			/** @type {DialogRepository} */
			this.dialogRepository = this.core.getRepository().dialog;
			/** @type {FolderPinRepository} */
			this.folderPinRepository = this.core.getRepository().folderPin;

			this.hasMore = true;
			this.setLastItem(null);
		}

		/**
		 * @param {object|null} lastItem
		 */
		setLastItem(lastItem)
		{
			this.lastItem = lastItem;
		}

		/**
		 * @return {Promise<LoadedPageCursor>}
		 */
		async loadNextPage()
		{
			this.logger.log('loadNextPage');

			const page = await this.loadPage(true);
			await this.savePageToModel(page);

			this.logger.log('loadNextPage complete');

			return this.#processLoadedPageData(page);
		}

		/**
		 * @return {Promise<LoadedPageCursor>}
		 */
		async loadFirstPage()
		{
			this.logger.log('loadFirstPage');

			await this.#restoreFolderPinsToModel();

			const page = await this.loadPage();
			await this.savePageToModel(page, true);
			await this.#saveFixedParentChatToModel();

			const loadedPageCursor = this.#processLoadedPageData(page);

			this.#setPaginationState(loadedPageCursor);

			this.logger.log('loadFirstPage complete');
		}

		/**
		 * @private
		 * @return {string}
		 */
		get section()
		{
			return this.props.recentSection ?? this.recentLocator.get('recentSection');
		}

		/**
		 * @private
		 * @return {number|null}
		 */
		get parentChatId()
		{
			if (this.props.filter?.ignoreParentChatId)
			{
				return null;
			}

			return this.recentLocator.get('parentChatId') ?? null;
		}

		/**
		 * @private
		 * @return {number}
		 */
		get limit()
		{
			return this.props.filter?.limit ?? 50;
		}

		/**
		 * The folder the list of the tab stands in, undefined when it stands in none. Declared by the
		 * configuration of the tab and read on every page: the layout of folders can arrive later than
		 * the services are built.
		 *
		 * @private
		 * @return {number|undefined}
		 */
		get folderId()
		{
			return this.props.folderId;
		}

		/**
		 * @private
		 * @return {string}
		 */
		get savePageAction()
		{
			return this.props.savePageAction;
		}

		/**
		 * @private
		 * @return {string}
		 */
		get saveFirstPageAction()
		{
			return this.props.saveFirstPageAction ?? 'recentModel/setFirstPageByRecentSection';
		}

		/**
		 * @private
		 * @return {?string}
		 */
		get savePageActionName()
		{
			return this.props.savePageActionName;
		}

		/**
		 * @private
		 * @return {?string}
		 */
		get saveFirstPageActionName()
		{
			return this.props.saveFirstPageActionName;
		}

		/**
		 * @private
		 * @return {string|null}
		 */
		get lastActivityDate()
		{
			return this.lastItem?.lastActivityDate;
		}

		/**
		 * @returns {IRenderService|null}
		 */
		get renderService()
		{
			return this.recentLocator.get('render') ?? null;
		}

		/**
		 * @returns {IPaginationService|null}
		 */
		get paginationService()
		{
			return this.recentLocator.get('pagination') ?? null;
		}

		/**
		 * @protected
		 * @param {boolean} [withCursor] pass true for subsequent pages to include lastActivityDate cursor
		 * @return {Promise<RecentListResult>}
		 */
		async loadPage(withCursor = false)
		{
			if (this.#hasChatIdsFilter())
			{
				const page = await this.recentRepository.getByChatIds(this.props.filter.chatIds);
				page.items = this.#sortPageItems(page.items).slice(0, this.limit);
				page.hasMore = false;

				this.logger.log('loadPage folder filter loaded:', page);

				return page;
			}

			const filter = {
				section: this.section,
				parentChatId: this.parentChatId,
				folderId: this.folderId,
				limit: this.limit,
				...(withCursor && { lastActivityDate: this.lastActivityDate }),
			};
			this.logger.log('loadPage filter:', filter);
			const page = await this.recentRepository.getListBySectionFilter(filter);
			this.logger.log('loadPage loaded:', page);

			return page;
		}

		#hasChatIdsFilter()
		{
			return Type.isArray(this.props.filter?.chatIds);
		}

		/**
		 * @param {Array<RecentModelState>} items
		 * @return {Array<RecentModelState>}
		 */
		#sortPageItems(items)
		{
			if (!Type.isArrayFilled(items))
			{
				return [];
			}

			const isPinned = this.#createPinnedReader();

			return [...items].sort((a, b) => {
				const aPinned = isPinned(a);
				const bPinned = isPinned(b);
				if (aPinned !== bPinned)
				{
					return aPinned ? -1 : 1;
				}

				return this.#getItemTimestamp(b) - this.#getItemTimestamp(a);
			});
		}

		/**
		 * The single rule this service reads the pin by: the set of the folder the list stands in when
		 * the list has a folder-scoped source of the pin, the general flag of the row otherwise. A row
		 * holds no chatId of its own, so the set is addressed through the dialog - the predicate does
		 * that itself. Resolved once per ordering, not per comparison.
		 *
		 * @return {function(RecentModelState): boolean}
		 */
		#createPinnedReader()
		{
			const isPinnedInFolder = createFolderPinPredicate(this.folderId);

			return isPinnedInFolder
				? (item) => isPinnedInFolder(item.id)
				: (item) => Boolean(item.pinned)
			;
		}

		/**
		 * The folder whose pin set this list reads, null when the list has no folder-scoped source of
		 * the pin. Whether such a source exists is asked of createFolderPinPredicate and of nothing
		 * else, exactly as the readers of the pin ask it, so a set can not be restored where it is
		 * not read - nor be missing where it is.
		 *
		 * @return {?number}
		 */
		get #folderPinScope()
		{
			return createFolderPinPredicate(this.folderId) === null ? null : this.folderId;
		}

		/**
		 * The set of the folder is read from the store while the page carries no row of it, so on a
		 * cold start every chat of the folder is drawn unpinned until the server answers - and with
		 * no network, for the whole session. The page is ordered by the same set, so this runs before
		 * the page is raised and not after it.
		 *
		 * The action is the one of the local database: `set` would be saved right back into the table
		 * it has just been read from by the writer of the model.
		 *
		 * Once per life of the service, counted by the read that succeeded: a failure of the local
		 * database would otherwise spend the single attempt and leave the set empty for the whole
		 * session, which is the very state this restore exists to prevent. A later return to the
		 * application brings the loader here again, and by then the answer of the server is the
		 * fresher set - the copy of the table, written asynchronously, would put stale pins over it.
		 *
		 * An empty table is no answer either: the mutation replaces the set whole, so a pin that
		 * arrived by a push event between the store being ready and the first page of the tab would
		 * be wiped by a copy of a table that has nothing to say.
		 *
		 * @return {Promise<void>}
		 */
		async #restoreFolderPinsToModel()
		{
			const folderId = this.#folderPinScope;
			if (folderId === null || this.#folderPinsRestored)
			{
				return;
			}

			try
			{
				const chatIds = await this.folderPinRepository.getChatIds(folderId);
				this.#folderPinsRestored = true;

				if (chatIds.length === 0 && this.store.getters['folderPinModel/getChatIds'](folderId).length > 0)
				{
					return;
				}

				await this.store.dispatch('folderPinModel/setFromLocalDatabase', { folderId, chatIds });
			}
			catch (error)
			{
				this.logger.error('#restoreFolderPinsToModel error:', error);
			}
		}

		/**
		 * @param {RecentModelState} item
		 * @return {number}
		 */
		#getItemTimestamp(item)
		{
			const date = item.lastActivityDate ?? item.message?.date;
			if (date instanceof Date)
			{
				return date.getTime();
			}

			return new Date(date).getTime() || 0;
		}

		/**
		 * @param {RecentListResult} page
		 * @return {LoadedPageCursor}
		 */
		#processLoadedPageData(page)
		{
			const lastActivityDate = this.#extractLastActivityDateFromPage(page);
			this.setLastItem({
				lastActivityDate,
			});

			this.logger.log('#processLoadedPage lastActivityDate:', lastActivityDate);

			this.#manageLoader(page.hasMore);

			return {
				hasMore: page.hasMore,
				lastItem: this.lastItem,
			};
		}

		/**
		 * Dispatches all related model data from a page (dialogues, users, messages, files, draft, stickers).
		 * Does NOT dispatch recent items — callers decide how to handle them.
		 *
		 * @protected
		 * @param {RecentListResult} page
		 * @return {Promise<void>}
		 */
		async saveRelatedDataToModel(page)
		{
			const saveList = [];

			const chatList = page.items.map((item) => item.chat).filter(Boolean);
			if (Type.isArrayFilled(chatList))
			{
				saveList.push(this.store.dispatch('dialoguesModel/setCollectionFromLocalDatabase', chatList));
			}

			// On cold start the dialoguesModel is empty until server load completes, so collab source-chat
			// names flash in late. Preload them via dialogRepository (source chats have no own recent-row).
			const chatListChatIds = new Set(chatList.map((c) => c.chatId).filter(Boolean));
			const sourceChatIds = [];
			for (const item of page.items)
			{
				const sourceChatId = item.message?.chatId;
				if (
					Type.isNumber(sourceChatId)
					&& sourceChatId > 0
					&& !chatListChatIds.has(sourceChatId)
				)
				{
					sourceChatIds.push(sourceChatId);
				}
			}

			const uniqueSourceChatIds = [...new Set(sourceChatIds)];
			if (Type.isArrayFilled(uniqueSourceChatIds) && this.dialogRepository)
			{
				const sourceDialogs = await this.dialogRepository.getByChatIds(uniqueSourceChatIds);
				if (Type.isArrayFilled(sourceDialogs))
				{
					saveList.push(
						this.store.dispatch('dialoguesModel/setCollectionFromLocalDatabase', sourceDialogs),
					);
				}
			}

			if (Type.isArrayFilled(page.users))
			{
				saveList.push(this.store.dispatch('usersModel/setFromLocalDatabase', page.users));
			}

			if (Type.isArrayFilled(page.messages))
			{
				saveList.push(this.store.dispatch('messagesModel/store', page.messages));
			}

			if (Type.isArrayFilled(page.files))
			{
				saveList.push(this.store.dispatch('filesModel/setFromLocalDatabase', page.files));
			}

			if (Type.isArrayFilled(page.draft))
			{
				saveList.push(this.store.dispatch('draftModel/setFromLocalDatabase', page.draft));
			}

			if (Type.isArrayFilled(page.stickers))
			{
				saveList.push(this.store.dispatch('stickerPackModel/addStickers', {
					stickers: page.stickers,
				}));
			}

			await Promise.all(saveList);
		}

		/**
		 * @protected
		 * @param {RecentListResult} page
		 * @param {boolean} firstPage
		 */
		async savePageToModel(page, firstPage = false)
		{
			try
			{
				await this.saveRelatedDataToModel(page);

				if (firstPage && !Type.isArrayFilled(page.items) && this.#hasItemsOnScreen())
				{
					this.logger.log('#savePageToModel: empty first page over a non-empty list, skipping dispatch');
					// The screen keeps what it shows - the snapshot is all the user has until the
					// server answers - but the snapshot itself no longer has a database behind it,
					// so it must not survive into the next start.
					this.recentLocator.get('quick-recent')?.invalidateSnapshot();

					return;
				}

				if (firstPage || Type.isArrayFilled(page.items))
				{
					const recentAction = firstPage ? this.saveFirstPageAction : this.savePageAction;
					const actionName = firstPage ? this.saveFirstPageActionName : this.savePageActionName;
					const payload = {
						recentSection: this.section,
						itemList: page.items ?? [],
						parentChatId: this.recentLocator.get('parentChatId'),
						tabId: this.recentLocator.get('id'),
					};
					if (Type.isStringFilled(actionName))
					{
						payload.actionName = actionName;
					}

					await this.store.dispatch(recentAction, payload);
				}
			}
			catch (error)
			{
				this.logger.error('saveFirstPageToModel error:', error);
			}
		}

		/**
		 * @desc An empty local database is not a statement about an empty list: the cache snapshot may
		 * already be on the screen while the database is reset (reinstall, migration).
		 * @return {boolean}
		 */
		#hasItemsOnScreen()
		{
			if (this.renderService?.getItemCollectionSize() > 0)
			{
				return true;
			}

			if (!this.recentLocator.has('quick-recent'))
			{
				return false;
			}

			return this.recentLocator.get('quick-recent').isNotEmptySnapshotRendered();
		}

		/**
		 * @param {RecentListResult} page
		 * @return {string|null}
		 */
		#extractLastActivityDateFromPage(page)
		{
			if (!page.items || page.items.length === 0)
			{
				return null;
			}

			const lastActivityDateObj = page.items[page.items.length - 1]?.lastActivityDate;

			return lastActivityDateObj?.toISOString() ?? null;
		}

		/**
		 * @param {boolean} hasMore
		 */
		#manageLoader(hasMore)
		{
			if (hasMore)
			{
				this.renderService?.showLoader();
			}
			// page from db should not hide  loader, there may be more items on server
		}

		/**
		 * @param {LoadedPageCursor} loadedPageCursor
		 */
		#setPaginationState(loadedPageCursor)
		{
			this.paginationService?.setFirstPageData(
				PaginationState.DATABASE_SOURCE,
				{
					hasMore: loadedPageCursor.hasMore,
					nextPage: 2,
					lastItem: loadedPageCursor.lastItem,
				},
			);
		}

		/**
		 * Loads the parent chat into state.collection without adding it to nestedIdCollection.
		 * Only runs when props.fetchFixedParentChat is true and parentChatId is set.
		 */
		async #saveFixedParentChatToModel()
		{
			if (!this.props.fetchFixedParentChat || !this.parentChatId)
			{
				return;
			}

			const dialogId = `chat${this.parentChatId}`;
			const page = await this.recentRepository.getByDialogIds([dialogId]);

			if (!Type.isArrayFilled(page.items))
			{
				return;
			}

			await this.saveRelatedDataToModel(page);

			// Dispatch to collection only — nestedIdCollection must not include the parent chat
			await this.store.dispatch('recentModel/set', page.items);
		}

		subscribeEvents()
		{}

		unsubscribeEvents()
		{}
	}

	module.exports = CommonDatabaseLoadService;
});
