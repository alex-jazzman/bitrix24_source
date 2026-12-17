/**
 * @module im/messenger/controller/recent/service/server-load/folder
 */
jn.define('im/messenger/controller/recent/service/server-load/folder', (require, exports, module) => {
	/* global ChatMessengerCommon */
	const coordinatorsByStore = new WeakMap();
	const contextsByTarget = new WeakMap();
	const subscriptionsByService = new WeakMap();
	const COPILOT_COORDINATOR_MUTATIONS = new Set([
		'dialoguesModel/copilotModel/add',
		'dialoguesModel/copilotModel/addCollection',
		'dialoguesModel/copilotModel/update',
		'dialoguesModel/copilotModel/updateCollection',
	]);
	const { Type } = require('type');
	const { uniqBy } = require('utils/array');
	const { DialogType, MessengerInitRestMethod, RecentFilterId } = require('im/messenger/const');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { FolderService } = require('im/messenger/provider/services/folder');
	const ChatServerLoadService = require('im/messenger/controller/recent/service/server-load/chat');
	const { PaginationState } = require('im/messenger/controller/recent/service/pagination/lib/state');
	const { ServerLoadUtils } = require('im/messenger/controller/recent/service/server-load/lib/utils');
	const {
		getTitleRevision, bindPageTitleRevision, getPageTitleRevision, preserveTitlesChangedAfterRequest,
	} = require('im/messenger/model/dialogues/copilot/title-state');
	const { createFolderPinPredicate } = require('im/messenger/controller/recent/service/lib/folder-pin');

	/**
	 * @implements {IServerLoadService}
	 * @class FolderServerLoadService
	 */
	class FolderServerLoadService extends ChatServerLoadService
	{
		onInit()
		{
			super.onInit();
			this.#initializeCopilotCoordinator();
			this.folderId = Number(this.props.folderId);
		}

		/**
		 * The server answers a request carrying a non-positive folder id with an empty list of its
		 * own accord (Tab::getFolderRecentList), so such a request is not built at all. The value of
		 * the id is checked and not the availability of folders: a guard tied to the same condition
		 * as its caller would disappear together with that condition.
		 *
		 * @return {boolean}
		 */
		#hasRequestableFolderId()
		{
			return Type.isNumber(this.folderId) && this.folderId > 0;
		}

		/**
		 * Either the whole folder page or its short form. One fragment and not a pair, as on the chats
		 * tab: the server merges the acquaintance stream into the tail of the folder page itself.
		 *
		 * The reasons to keep the whole page are the white list of the chats tab, the switch of the
		 * config included, and they are asked of the parent as a method instead of being repeated
		 * here. The options of the request do not fork - the short form is read by the same folder id
		 * and the same filter.
		 *
		 * @param {RefreshModeType} mode
		 * @param {{forceFullList?: boolean}} [context]
		 * @return {?string} null leaves the method out of the request set of the startup
		 */
		getInitRequestMethod(mode, { forceFullList = false } = {})
		{
			if (!this.#hasRequestableFolderId())
			{
				this.logger.log('getInitRequestMethod: no request, the folder id is not positive', this.folderId);

				return null;
			}

			const isFullListRequired = this.isFullListRequired(mode, { forceFullList });

			const method = isFullListRequired
				? MessengerInitRestMethod.folderRecentList
				: MessengerInitRestMethod.folderRecentShape
			;

			this.logger.log(`getInitRequestMethod mode:${mode} method:`, method);

			return method;
		}

		/**
		 * The context of the request carries what its answer is read by, since the answer comes back
		 * much later and the funnel may be switched or another request built in between: whether the
		 * short form was asked for, and the filter - the mode of the page.
		 *
		 * @param {RefreshModeType} mode
		 * @param {ServerLoadRequestContext} [context]
		 * @return {object}
		 */
		getInitRequestOptions(mode, context = {})
		{
			const { currentFilterId, forceFullList = false } = context;

			// a request that never goes out gets no answer to be read by its context
			if (!this.#hasRequestableFolderId())
			{
				this.logger.log('getInitRequestOptions: no request, the folder id is not positive', this.folderId);

				return {};
			}

			this.markInitRequest(context, !this.isFullListRequired(mode, { forceFullList }));

			const options = {
				folderId: this.folderId,
			};

			if (currentFilterId === RecentFilterId.unread)
			{
				options.filter = { unread: 'Y' };
			}
			if (this.isFullListRequired(mode, { forceFullList }))
			{
				this.#bindCopilotRequestContext(context, this.#createCopilotRequestContext());
			}

			return options;
		}

		/**
		 * The safety net of the light path is the one of the chats tab: the outcome is given only for
		 * the answer to a light request, and only when that answer failed - the short form is
		 * missing or unreadable, its application threw, it came empty over a tab showing rows, or
		 * not one of its rows is in the collection.
		 *
		 * @param {RefreshModeType} mode
		 * @param {object} initResult
		 * @return {Promise<?FullListFallbackOutcome>}
		 */
		async handleInitResult(mode, initResult)
		{
			this.logger.log('handleInitResult:', mode, initResult);

			const isLightRequested = this.isLightRequestOf(initResult);

			// the list of this folder was never asked for, so its absence from the response is no error
			if (!this.#hasRequestableFolderId())
			{
				this.logger.log('handleInitResult: nothing was requested, the folder id is not positive', this.folderId);

				return undefined;
			}

			const folderRecentList = initResult?.folderRecentList;
			const folderRecentShape = initResult?.folderRecentShape;
			const requestContext = this.getInitRequestContext(initResult);
			const copilotRequestContext = requestContext ? contextsByTarget.get(requestContext) : null;
			this.#bindCopilotRequestContext(
				folderRecentList,
				copilotRequestContext,
			);
			const hasFullPage = ServerLoadUtils.hasPageRows(folderRecentList);
			const shapeFailure = isLightRequested && !hasFullPage ? this.#getShapeFailure(initResult) : null;
			if (!hasFullPage && !ServerLoadUtils.hasPageRows(folderRecentShape))
			{
				// the envelope is described by its shape: its fragments are rows naming chats and people
				const errorMsg = `handleInitResult: invalid initResult structure for mode "${mode}"`;
				this.logger.error(errorMsg, ServerLoadUtils.describeFragment(initResult));

				return shapeFailure ? this.createFullListOutcome(shapeFailure) : undefined;
			}

			const requestedMode = this.#getRequestedMode(initResult);

			if (shapeFailure)
			{
				// a suspiciously empty or a wholly unknown short form is not laid over the list: the full
				// request is on its way, and the list keeps its rows until it lands
				return this.createFullListOutcome(shapeFailure);
			}

			try
			{
				if (hasFullPage)
				{
					const recentData = ServerLoadUtils.normalizeV2Response(folderRecentList);
					this.#bindCopilotRequestContext(recentData, copilotRequestContext);

					await this.#seedFolderPins(recentData, requestedMode);
					await this.processResult(
						recentData, true, requestedMode, this.getInitRequestContext(initResult)?.titleRevision,
					);
					this.#setPaginationStateOfMode(recentData, requestedMode);

					// a filtered page is a slice of the folder and confirms nothing about the folder
					if (requestedMode === RecentFilterId.all)
					{
						this.latchEmptyFullAnswer(recentData.items);
					}
				}
				else
				{
					await this.#applyFolderShape(folderRecentShape, requestedMode);
				}
			}
			catch (error)
			{
				this.logger.error('handleInitResult: processResult catch:', error);

				if (isLightRequested && !hasFullPage)
				{
					return this.createFullListOutcome('apply-error');
				}
			}

			return undefined;
		}

		/**
		 * @param {object} initResult
		 * @return {?FullListFallbackReason} null when the short form may be applied
		 */
		#getShapeFailure(initResult)
		{
			if (!Type.isPlainObject(initResult) || !Object.hasOwn(initResult, 'folderRecentShape'))
			{
				return 'missing';
			}

			if (!ServerLoadUtils.hasPageRows(initResult.folderRecentShape))
			{
				return 'malformed';
			}

			const { items } = ServerLoadUtils.normalizeV2Response(initResult.folderRecentShape);
			if (this.isEmptyShapeFailure(items))
			{
				return 'empty-shape';
			}

			// A row without a chat is judged by nothing: the composite "All" applies it whole, so it is
			// drawn without the collection, and the page of any other folder never carries one.
			if (items.some((recentItem) => ServerLoadUtils.isRowWithoutChat(recentItem)))
			{
				return null;
			}

			const rowIds = items.map((recentItem) => this.#getRowId(recentItem));

			return this.isUnknownShapeFailure(rowIds) ? 'empty-shape' : null;
		}

		/**
		 * A folder of a single section draws the bucket of its section, the way the chats tab does,
		 * and a personal folder draws the chats of the folder the collection holds.
		 *
		 * @protected
		 * @override
		 * @return {string[]}
		 */
		getVisibleRowIds()
		{
			if (Type.isStringFilled(this.recentLocator.get('recentSection')))
			{
				return super.getVisibleRowIds();
			}

			const chatIds = this.store.getters['folderModel/getChatIds'](this.folderId);

			return this.store.getters['recentModel/getByChatIdList'](chatIds).map((recentItem) => recentItem.id);
		}

		/**
		 * The short form of the same folder page goes the way the full one goes, minus the write of
		 * the rows: the pins of the folder are seeded, the cursor follows the same rule and the loader
		 * follows the page. What the page writes into the model is up to the tab, see applyShapePage().
		 *
		 * @param {object} shape
		 * @param {FilterId} requestedMode
		 * @return {Promise<void>}
		 */
		async #applyFolderShape(shape, requestedMode)
		{
			const shapeData = ServerLoadUtils.normalizeV2Response(shape);

			// the pins of a folder come in the `pinned` of every row, the short form carries them too
			await this.#seedFolderPins(shapeData, requestedMode);
			await this.#updateGeneralPinFlag(shapeData);
			await this.#updateMessageStatusByShape(shapeData);
			await this.applyShapePage(shapeData, requestedMode);
			this.#setPaginationStateOfMode(shapeData, requestedMode);
			this.showLoaderByRestResult(shapeData);
		}

		/**
		 * On a portal whose pins are not scoped by folder every folder tab draws the pin by the
		 * general flag of the row, and the full page is what writes it. The short form keeps doing
		 * that, or a pin made elsewhere would not reach the screen on any light refresh. Only the flag
		 * is written, only to a row the collection holds and only where it changed: the writer of the
		 * model saves the whole row into the local base. With folder-scoped pins the flag is left to
		 * the set of the folder, see #withoutGeneralPinFlag().
		 *
		 * @param {object} shapeData
		 * @return {Promise<void>}
		 */
		async #updateGeneralPinFlag(shapeData)
		{
			if (createFolderPinPredicate(this.folderId) !== null)
			{
				return;
			}

			const collection = this.store.state.recentModel.collection;
			const rows = Type.isArray(shapeData?.items) ? shapeData.items : [];
			const changedRows = rows
				.map((recentItem) => ({ id: this.#getRowId(recentItem), pinned: recentItem.pinned }))
				.filter(({ id, pinned }) => {
					return Type.isBoolean(pinned) && Object.hasOwn(collection, id) && collection[id].pinned !== pinned;
				})
			;

			if (changedRows.length === 0)
			{
				return;
			}

			await this.store.dispatch('recentModel/update', changedRows);
		}

		/**
		 * The short form of a folder carries no messages, only the read flags of the message of a row
		 * and of the own message of a collab row redirected to a child chat; a server that does not
		 * know them sends none, and nothing is written. Each flag becomes a fact on its message id, the
		 * model matches it against the messages of a known row, so a row is not invented. A row with no
		 * chat of its own is no source of a fact, the same in every kind of folder.
		 *
		 * @param {object} shapeData
		 * @return {Promise<void>}
		 */
		async #updateMessageStatusByShape(shapeData)
		{
			const rows = Type.isArray(shapeData?.items) ? shapeData.items : [];
			const facts = [];
			rows
				.filter((recentItem) => !ServerLoadUtils.isRowWithoutChat(recentItem))
				.forEach((recentItem) => {
					const id = this.#getRowId(recentItem);
					[
						[recentItem.messageId, recentItem.messageViewedByOthers],
						[recentItem.ownMessageId, recentItem.ownMessageViewedByOthers],
					].forEach(([messageId, viewedByOthers]) => {
						if (Type.isBoolean(viewedByOthers) && Number(messageId) > 0)
						{
							facts.push({
								id,
								messageId: Number(messageId),
								status: ServerLoadUtils.getMessageStatus(viewedByOthers),
							});
						}
					});
				})
			;

			if (facts.length === 0)
			{
				return;
			}

			await this.store.dispatch('recentModel/updateMessageStatus', facts);
		}

		/**
		 * Writes the short form of a page into the model the way the full path of the folder writes
		 * its page, minus the rows: a row is not invented out of an identifier. The fork is the one of
		 * #saveRecentToModel(). A folder of a single section replaces the set of the section by the
		 * page intersected with the collection and repairs the binding of the known rows in the local
		 * base - and only for the whole folder: a page of a filtered mode is not the first page of the
		 * tab. A personal folder holds no set, its composition is the list of chats of the folder, so
		 * the page adds nothing to it.
		 *
		 * A row without a chat of its own does not come on such a page by the construction of the
		 * server, and its identifier is skipped. The composite "All" folder overrides this as a whole.
		 *
		 * @param {object} shapeData
		 * @param {FilterId} requestedMode
		 * @return {Promise<void>}
		 */
		async applyShapePage(shapeData, requestedMode)
		{
			const section = this.recentLocator.get('recentSection');
			if (!Type.isStringFilled(section) || requestedMode !== RecentFilterId.all)
			{
				return;
			}

			const rows = Type.isArray(shapeData?.items) ? shapeData.items : [];
			const itemIds = rows
				.filter((recentItem) => !ServerLoadUtils.isRowWithoutChat(recentItem))
				.map((recentItem) => this.#getRowId(recentItem))
			;

			await this.store.dispatch('recentModel/setFirstPageShapeByRecentSection', {
				recentSection: section,
				itemIds,
				parentChatId: this.recentLocator.get('parentChatId'),
				tabId: this.recentLocator.get('id'),
			});

			const collection = this.store.state.recentModel.collection;
			const knownIds = itemIds.filter((itemId) => Object.hasOwn(collection, itemId));
			if (knownIds.length > 0)
			{
				await serviceLocator.get('core').getRepository().recent
					.ensureSectionForDialogIds(knownIds, section);
			}
		}

		/**
		 * @param {object} recentItem
		 * @return {string}
		 */
		#getRowId(recentItem)
		{
			return String(recentItem.dialogId ?? recentItem.id);
		}

		/**
		 * The cursor is one for the tab, so a page the server filtered by the previous mode may not
		 * become the first page of the current one: the next page would then be asked for from a depth
		 * of a differently filtered sequence. The page itself stays in the model - its chats are valid
		 * rows - only the cursor is left as it was. A tab holding no cursor yet is the exception: an
		 * approximate one beats a list unable to page at all.
		 *
		 * @param {object} recentData
		 * @param {FilterId} requestedMode
		 */
		#setPaginationStateOfMode(recentData, requestedMode)
		{
			if (requestedMode === this.#getCurrentMode() || !this.#hasServerCursor())
			{
				this.setPaginationState(recentData);

				return;
			}

			this.logger.log('handleInitResult: the page belongs to another mode, cursor kept', requestedMode);
		}

		/**
		 * The mode of the request the response answers, read off the context of that request and not
		 * off the request built last. A request without a filter asked for the whole folder. A
		 * response nobody bound a context to falls back to the mode the tab is in.
		 *
		 * @param {object} initResult
		 * @return {FilterId}
		 */
		#getRequestedMode(initResult)
		{
			const requestContext = this.getInitRequestContext(initResult);
			if (!requestContext)
			{
				return this.#getCurrentMode();
			}

			const { currentFilterId } = requestContext;

			return Type.isStringFilled(currentFilterId) ? currentFilterId : RecentFilterId.all;
		}

		/**
		 * @return {boolean}
		 */
		#hasServerCursor()
		{
			return Boolean(this.paginationService?.getLastItem(PaginationState.SERVER_SOURCE));
		}

		async loadFirstPage()
		{
			const page = await this.#loadPage();
			if (!page)
			{
				return;
			}

			await this.#seedFolderPins(page.recentData, page.requestedMode);
			await this.processResult(page.recentData, true, page.requestedMode);
			this.setPaginationState(page.recentData);
		}

		async loadNextPage()
		{
			this.logger.log('loadNextPage');

			const currentLastItem = this.paginationService?.getLastItem(PaginationState.SERVER_SOURCE);
			if (!currentLastItem)
			{
				this.logger.error('loadNextPage currentLastItem is invalid, load aborted', currentLastItem);
				throw new Error('loadNextPage currentLastItem is invalid, load aborted');
			}

			const page = await this.#loadPage(currentLastItem);
			if (!page)
			{
				// a refusal is not a failure of the source: the list keeps the rows and the cursor it
				// already has, and the pagination stops asking instead of going into the error state.
				// The loader row goes the way it goes on the ordinary path of a last page: a list
				// that asks for nothing more would keep it on the screen forever.
				this.renderService?.hideLoader();

				return { hasMore: false, lastItem: currentLastItem };
			}

			const { recentData, requestedMode } = page;
			await this.processResult(recentData, false, requestedMode);
			const newLastItem = ServerLoadUtils.getLastItem(recentData.items, this.logger);

			this.hideLoaderByNextPageResult(recentData);

			return {
				hasMore: recentData.hasMore,
				lastItem: newLastItem,
			};
		}

		/**
		 * The pin block of a folder comes in the answer of the first page only, so the set is replaced
		 * there and never by a page of the tail: a tail page carries no pinned row at all, and a
		 * replacement by it would empty the set. A page the server filtered - the unread funnel - is a
		 * slice of the folder and not the folder, so it seeds nothing: the set keeps what the last
		 * unfiltered read left in it.
		 *
		 * Rows are keyed by the chat of the row itself, the key of the server storage. A row with no
		 * chat of its own - a colleague never talked to - carries a zero there and is dropped by the
		 * model together with anything else that is not a positive number.
		 *
		 * The set is a copy of what the server holds, so a failure to refresh it must not cost the
		 * user the page it came with: the next full read seeds it again.
		 *
		 * @param {object} recentData
		 * @param {FilterId} requestedMode
		 * @return {Promise<void>}
		 */
		async #seedFolderPins(recentData, requestedMode)
		{
			const isWholeFolder = requestedMode === RecentFilterId.all;
			if (!Type.isNumber(this.folderId) || this.folderId <= 0 || !isWholeFolder)
			{
				return;
			}

			const items = Type.isArray(recentData?.items) ? recentData.items : [];
			const chatIds = items
				.filter((recentItem) => recentItem.pinned === true)
				.map((recentItem) => Number(recentItem.chatId))
			;

			try
			{
				await this.store.dispatch('folderPinModel/set', { folderId: this.folderId, chatIds });
			}
			catch (error)
			{
				this.logger.error('seedFolderPins: dispatch failed', error);
			}
		}

		/**
		 * A page of the tail together with the mode it was requested in. The mode is taken once, next
		 * to the options of the request, and travels with the page: the user may switch the funnel
		 * while the request is in flight, and the page belongs to the mode the server filtered it by.
		 *
		 * @param {RecentItemData|null} [lastItem]
		 * @return {Promise<?{recentData: imV2RecentChatsResult, requestedMode: FilterId}>} null when no request was built
		 */
		async #loadPage(lastItem = null)
		{
			const requestedMode = this.#getCurrentMode();
			const options = this.#getRequestOptions(lastItem, requestedMode);
			if (!options)
			{
				return null;
			}

			const titleRevision = getTitleRevision();
			const copilotEngineSnapshot = this.#createCopilotEngineSnapshot();
			const response = await FolderService.getRecentTail(options);
			const recentData = ServerLoadUtils.normalizeV2Response(response);
			bindPageTitleRevision(recentData, titleRevision);
			this.#bindCopilotEngineSnapshot(recentData, copilotEngineSnapshot);

			this.logger.log('loadPage result:', recentData);

			return this.#createLoadedPage(recentData, requestedMode, options);
		}

		/**
		 * The mode the tab is in. A tab declaring no filter service of its own, or one whose service
		 * names no mode, knows a single mode - the one every list is in until a filter is applied.
		 *
		 * @return {FilterId}
		 */
		#getCurrentMode()
		{
			const mode = this.filterService?.getCurrentFilterId();

			return Type.isStringFilled(mode) ? mode : RecentFilterId.all;
		}

		/**
		 * @param {RecentItemData|null} lastItem
		 * @param {FilterId} requestedMode
		 * @return {?object} null when no request is to be built
		 */
		#getRequestOptions(lastItem, requestedMode)
		{
			if (!this.#hasRequestableFolderId())
			{
				this.logger.log('getRequestOptions: no request, the folder id is not positive', this.folderId);

				return null;
			}

			const options = {
				folderId: this.folderId,
				limit: 50,
			};

			if (lastItem)
			{
				const lastMessageDate = lastItem.dateLastActivity
					?? lastItem.date_last_activity
					?? lastItem.lastActivityDate
					?? lastItem.message?.date
				;
				options.lastMessageDate = lastMessageDate instanceof Date
					? lastMessageDate.toISOString()
					: lastMessageDate
				;
			}

			if (requestedMode === RecentFilterId.unread)
			{
				options.unread = 'Y';
			}
			this.#bindCopilotRequestContext(options, this.#createCopilotRequestContext());

			return options;
		}

		#initializeCopilotCoordinator()
		{
			this.subscribeEvents();
		}

		#createLoadedPage(recentData, requestedMode, options)
		{
			this.#bindCopilotRequestContext(recentData, contextsByTarget.get(options));

			return { recentData, requestedMode };
		}

		#createCopilotEngineSnapshot()
		{
			return null;
		}

		#bindCopilotEngineSnapshot()
		{}

		subscribeEvents()
		{
			super.subscribeEvents();
			if (subscriptionsByService.has(this))
			{
				return;
			}

			subscriptionsByService.set(
				this,
				this.store.subscribe(this.#copilotCoordinatorMutationHandler),
			);
		}

		unsubscribeEvents()
		{
			super.unsubscribeEvents();
			const unsubscribe = subscriptionsByService.get(this);
			if (!Type.isFunction(unsubscribe))
			{
				return;
			}

			try
			{
				unsubscribe();
			}
			finally
			{
				subscriptionsByService.delete(this);
			}
		}

		#getCopilotCoordinator()
		{
			const store = this.store;
			let coordinator = coordinatorsByStore.get(store);
			if (!coordinator)
			{
				coordinator = {
					nextRequestId: 1,
					dialogs: new Map(),
					seenExplicitTitleMutations: new WeakSet(),
				};
				coordinatorsByStore.set(store, coordinator);
			}

			return coordinator;
		}

		#getCopilotDialogCoordinator(coordinator, dialogId)
		{
			let state = coordinator.dialogs.get(dialogId);
			if (!state)
			{
				state = {
					lastPreparedRequestId: 0,
					prepared: null,
					observedEngine: null,
					observedTitle: null,
					engineRevision: 0,
					titleRevision: 0,
				};
				coordinator.dialogs.set(dialogId, state);
			}

			return state;
		}

		#createCopilotRequestContext()
		{
			const coordinator = this.#getCopilotCoordinator();
			const requestId = coordinator.nextRequestId;
			coordinator.nextRequestId += 1;

			return {
				requestId,
				coordinator,
				snapshot: this.#createCopilotSnapshot(coordinator),
			};
		}

		#bindCopilotRequestContext(target, context)
		{
			if (Type.isObjectLike(target) && Type.isPlainObject(context))
			{
				contextsByTarget.set(target, context);
				if (Type.isObjectLike(target.copilot))
				{
					contextsByTarget.set(target.copilot, context);
				}
			}
		}

		#createCopilotSnapshot(coordinator)
		{
			const dialogIds = new Set();
			const getDialogues = this.store.getters['dialoguesModel/getList'];
			if (Type.isFunction(getDialogues))
			{
				const dialogues = getDialogues();
				if (Type.isArray(dialogues))
				{
					dialogues.forEach((dialogue) => {
						if (dialogue?.type === DialogType.copilot && Type.isStringFilled(dialogue.dialogId))
						{
							dialogIds.add(dialogue.dialogId);
						}
					});
				}
			}

			const collection = this.store.state?.dialoguesModel?.copilotModel?.collection;
			if (Type.isObjectLike(collection))
			{
				Object.entries(collection).forEach(([key, item]) => {
					const dialogId = Type.isStringFilled(item?.dialogId) ? item.dialogId : key;
					if (Type.isStringFilled(dialogId))
					{
						dialogIds.add(dialogId);
					}
				});
			}

			const snapshot = new Map();
			dialogIds.forEach((dialogId) => {
				const protectedState = this.#captureCopilotProtectedState(dialogId);
				const dialogState = this.#getCopilotDialogCoordinator(coordinator, dialogId);
				if (!dialogState.observedEngine)
				{
					dialogState.observedEngine = protectedState;
				}
				this.#observeCopilotTitleState(dialogState, protectedState);

				snapshot.set(dialogId, {
					protectedState,
					engineRevision: dialogState.engineRevision,
					titleRevision: dialogState.titleRevision,
					lastPreparedRequestId: dialogState.lastPreparedRequestId,
				});
			});

			return snapshot;
		}

		#getCurrentCopilotRecords(dialogId)
		{
			const getDialogue = this.store.getters['dialoguesModel/getById'];
			const getCopilot = this.store.getters['dialoguesModel/copilotModel/getByDialogId'];
			const dialogue = Type.isFunction(getDialogue)
				? getDialogue(dialogId)
				: (this.store.state?.dialoguesModel?.collection?.[dialogId] ?? null)
			;
			const copilot = Type.isFunction(getCopilot)
				? getCopilot(dialogId)
				: (this.store.state?.dialoguesModel?.copilotModel?.collection?.[dialogId] ?? null)
			;
			const chats = Type.isArray(copilot?.chats) ? copilot.chats : [];
			const chat = chats.find((item) => item?.dialogId === dialogId) ?? chats[0] ?? null;

			return { dialogue, copilot, chat };
		}

		#captureCopilotProtectedState(dialogId)
		{
			const records = this.#getCurrentCopilotRecords(dialogId);

			return this.#captureCopilotProtectedRecords(records.dialogue, records.copilot, records.chat);
		}

		#captureCopilotProtectedRecords(dialogue, copilot, chat)
		{
			const votes = new Map();
			if (Type.isArray(copilot?.messages))
			{
				copilot.messages.forEach((message) => {
					if (!Type.isNil(message?.id))
					{
						votes.set(message.id, this.#captureProperty(message, 'vote'));
					}
				});
			}

			return {
				dialoguePresent: Type.isObjectLike(dialogue),
				copilotPresent: Type.isObjectLike(copilot),
				chatPresent: Type.isObjectLike(chat),
				name: this.#captureProperty(dialogue, 'name'),
				engine: this.#captureEngine(copilot),
				changeEngine: this.#captureProperty(copilot, 'changeEngine'),
				chatEngine: this.#captureProperty(chat, 'engine'),
				titleIsCustom: this.#captureProperty(chat, 'titleIsCustom'),
				votes,
				engineObject: copilot?.engine,
			};
		}

		#captureProperty(target, property)
		{
			const has = Type.isObjectLike(target) && Object.hasOwn(target, property);

			return { has, value: has ? target[property] : undefined };
		}

		#captureEngine(copilot)
		{
			const has = Type.isObjectLike(copilot) && Object.hasOwn(copilot, 'engine');
			const value = has && Type.isObjectLike(copilot.engine) ? copilot.engine.code : undefined;

			return { has, value };
		}

		#sameCapturedProperty(left, right)
		{
			return Boolean(left && right && left.has === right.has && left.value === right.value);
		}

		#sameProtectedFields(left, right, fields)
		{
			return fields.every((field) => this.#sameCapturedProperty(left?.[field], right?.[field]));
		}

		#hasProtectedChange(current, snapshot, prepared, fields)
		{
			return fields.some((field) => {
				return !this.#sameCapturedProperty(current[field], snapshot[field])
					&& !this.#sameCapturedProperty(current[field], prepared?.[field]);
			});
		}

		#observeCopilotTitleState(state, current, explicitTitleMutation = false)
		{
			if (!state.observedTitle)
			{
				if (explicitTitleMutation)
				{
					state.titleRevision += 1;
				}
				state.observedTitle = current;

				return;
			}

			if (explicitTitleMutation || this.#hasProtectedChange(
				current,
				state.observedTitle,
				state.prepared?.protectedState,
				['name', 'titleIsCustom'],
			))
			{
				state.titleRevision += 1;
			}
			state.observedTitle = current;
		}

		#copilotCoordinatorMutationHandler = (mutation = {}) => {
			const isCopilotMutation = COPILOT_COORDINATOR_MUTATIONS.has(mutation.type);
			const isDialogueRename = mutation.type === 'dialoguesModel/update'
				&& mutation.payload?.actionName === 'update'
				&& Object.hasOwn(mutation.payload?.data?.fields ?? {}, 'name')
			;
			if (!isCopilotMutation && !isDialogueRename)
			{
				return;
			}

			try
			{
				const data = mutation.payload?.data;
				const dialogIds = new Set();
				if (Type.isStringFilled(data?.dialogId))
				{
					dialogIds.add(data.dialogId);
				}
				['addItems', 'updateItems'].forEach((key) => {
					if (Type.isArray(data?.[key]))
					{
						data[key].forEach((item) => {
							if (Type.isStringFilled(item?.dialogId))
							{
								dialogIds.add(item.dialogId);
							}
						});
					}
				});

				const coordinator = this.#getCopilotCoordinator();
				const explicitTitleMutation = isDialogueRename || [
					'updateTitleIsCustom',
					'updateTitleFlags',
					'restoreTitleFlags',
				].includes(mutation.payload?.actionName);
				const countExplicitTitleMutation = explicitTitleMutation
					&& !coordinator.seenExplicitTitleMutations.has(mutation)
				;
				const explicitEngineMutation = mutation.type === 'dialoguesModel/copilotModel/update'
					&& mutation.payload?.actionName === 'update'
					&& ['engine', 'changeEngine', 'chats'].some((field) => {
						return Object.hasOwn(data?.fields ?? {}, field);
					})
				;
				if (countExplicitTitleMutation)
				{
					coordinator.seenExplicitTitleMutations.add(mutation);
				}
				dialogIds.forEach((dialogId) => {
					const records = this.#getCurrentCopilotRecords(dialogId);
					if (
						isDialogueRename
						&& records.dialogue?.type !== DialogType.copilot
						&& !Type.isObjectLike(records.copilot)
					)
					{
						return;
					}
					const current = this.#captureCopilotProtectedRecords(
						records.dialogue,
						records.copilot,
						records.chat,
					);
					const state = this.#getCopilotDialogCoordinator(coordinator, dialogId);
					this.#observeCopilotTitleState(state, current, countExplicitTitleMutation);
					if (!isCopilotMutation)
					{
						return;
					}
					const fields = ['engine', 'changeEngine', 'chatEngine'];
					if (!state.observedEngine)
					{
						if (explicitEngineMutation)
						{
							state.engineRevision += 1;
						}
						state.observedEngine = current;

						return;
					}

					if (this.#sameProtectedFields(current, state.observedEngine, fields))
					{
						return;
					}

					if (
						explicitEngineMutation
						|| !this.#sameProtectedFields(current, state.prepared?.protectedState, fields)
					)
					{
						state.engineRevision += 1;
					}
					state.observedEngine = current;
				});
			}
			catch (error)
			{
				this.logger.error('copilotCoordinatorMutationHandler: state tracking failed', error);
			}
		};

		#normalizeCopilotTransport(copilotTransport, sourceItems)
		{
			if (!Type.isPlainObject(copilotTransport) || !Type.isArray(copilotTransport.chats))
			{
				return [];
			}

			const messages = Type.isArray(copilotTransport.messages) ? copilotTransport.messages : [];
			const roles = Type.isPlainObject(copilotTransport.roles) ? copilotTransport.roles : {};
			const engines = Type.isArray(copilotTransport.engines) ? copilotTransport.engines : [];
			const enginesByCode = new Map(
				engines.filter((item) => Type.isPlainObject(item)).map((item) => [item.code, item]),
			);
			const sourceItemsByDialogId = new Map(
				sourceItems.map((item) => [String(item.dialogId ?? item.id), item]),
			);
			const messagesById = new Map(messages.map((item) => [item?.id, item]));

			return copilotTransport.chats
				.filter((chat) => Type.isStringFilled(chat?.dialogId))
				.map((chat) => {
					const sourceItem = sourceItemsByDialogId.get(chat.dialogId);
					const message = messagesById.get(sourceItem?.messageId);
					const engine = enginesByCode.get(chat.engine);

					return {
						dialogId: chat.dialogId,
						chats: [chat],
						messages: message ? [message] : [],
						roles,
						engines: engine ? [engine] : [],
					};
				})
			;
		}

		#prepareCopilotResponse(dialogues, copilot, requestContext)
		{
			const preparedDialogues = [...dialogues];
			const dialogueIndexById = new Map(
				preparedDialogues.map((dialogue, index) => [dialogue.dialogId, index]),
			);
			const preparedCopilot = [];

			copilot.forEach((item) => {
				const dialogId = item.dialogId;
				const currentRecords = this.#getCurrentCopilotRecords(dialogId);
				const current = this.#captureCopilotProtectedRecords(
					currentRecords.dialogue,
					currentRecords.copilot,
					currentRecords.chat,
				);
				const dialogueIndex = dialogueIndexById.get(dialogId);
				let dialogue = Type.isNumber(dialogueIndex) ? preparedDialogues[dialogueIndex] : null;
				let preparedItem = this.#preserveCopilotVotes(item, currentRecords.copilot);
				const coordinator = requestContext?.coordinator;
				const state = coordinator
					? this.#getCopilotDialogCoordinator(coordinator, dialogId)
					: null
				;

				if (state && requestContext.requestId < state.lastPreparedRequestId)
				{
					if (dialogue && current.name.has)
					{
						dialogue = this.#withCapturedProperty(dialogue, 'name', current.name);
						preparedDialogues[dialogueIndex] = dialogue;
					}

					return;
				}

				if (state)
				{
					this.#observeCopilotTitleState(state, current);
				}

				const empty = this.#captureCopilotProtectedRecords(null, null, null);
				const snapshotEntry = requestContext?.snapshot?.get(dialogId);
				const snapshot = snapshotEntry?.protectedState ?? empty;
				const provenance = state
					&& state.lastPreparedRequestId > (snapshotEntry?.lastPreparedRequestId ?? 0)
					? state.prepared?.protectedState
					: null
				;
				const engineFields = ['engine', 'changeEngine', 'chatEngine'];
				const engineChanged = current.changeEngine.value === true
					|| (state && state.engineRevision !== (snapshotEntry?.engineRevision ?? 0))
					|| (requestContext && this.#hasProtectedChange(
						current, snapshot, provenance, engineFields,
					))
				;
				if (engineChanged)
				{
					preparedItem = this.#preserveCopilotEngineGroup(preparedItem, current);
				}

				const titleFields = ['name', 'titleIsCustom'];
				const localTitleChanged = requestContext && snapshotEntry
					&& this.#hasProtectedChange(current, snapshot, provenance, titleFields)
				;
				const titleChanged = localTitleChanged
					|| (state && state.titleRevision !== (snapshotEntry?.titleRevision ?? 0))
				;
				if (titleChanged)
				{
					if (dialogue && current.name.has)
					{
						dialogue = this.#withCapturedProperty(dialogue, 'name', current.name);
						preparedDialogues[dialogueIndex] = dialogue;
					}
					if (current.titleIsCustom.has)
					{
						preparedItem = this.#preserveCopilotTitleFlag(preparedItem, current.titleIsCustom);
					}
				}

				preparedCopilot.push(preparedItem);
				if (state)
				{
					state.lastPreparedRequestId = requestContext.requestId;
					state.prepared = {
						protectedState: this.#predictPreparedCopilotState(
							currentRecords, dialogue, preparedItem,
						),
					};
				}
			});

			return { dialogues: preparedDialogues, copilot: preparedCopilot };
		}

		#preserveCopilotVotes(copilot, currentCopilot)
		{
			if (!Type.isArray(copilot.messages))
			{
				return copilot;
			}

			const currentMessages = Type.isArray(currentCopilot?.messages) ? currentCopilot.messages : [];
			const currentMessagesById = new Map(currentMessages.map((message) => [message?.id, message]));
			const messages = copilot.messages.map((message) => {
				if (!Type.isPlainObject(message) || Object.hasOwn(message, 'vote'))
				{
					return message;
				}

				const currentMessage = currentMessagesById.get(message.id);
				if (!Type.isObjectLike(currentMessage) || !Object.hasOwn(currentMessage, 'vote'))
				{
					return message;
				}

				return { ...message, vote: currentMessage.vote };
			});

			return { ...copilot, messages };
		}

		#preserveCopilotEngineGroup(copilot, current)
		{
			const chats = copilot.chats.map((chat) => {
				return this.#withCapturedProperty(chat, 'engine', current.chatEngine);
			});

			return {
				...copilot,
				chats,
				engines: Type.isObjectLike(current.engineObject) ? [current.engineObject] : [],
				changeEngine: current.changeEngine.has ? current.changeEngine.value : false,
			};
		}

		#preserveCopilotTitleFlag(copilot, titleIsCustom)
		{
			return {
				...copilot,
				chats: copilot.chats.map((chat) => {
					return this.#withCapturedProperty(chat, 'titleIsCustom', titleIsCustom);
				}),
			};
		}

		#withCapturedProperty(target, property, captured)
		{
			const result = { ...target };
			if (captured.has)
			{
				result[property] = captured.value;
			}
			else
			{
				delete result[property];
			}

			return result;
		}

		#predictPreparedCopilotState(currentRecords, dialogue, copilot)
		{
			const engine = Type.isObjectLike(copilot.engines?.[0])
				? copilot.engines[0]
				: currentRecords.copilot?.engine
			;
			const incomingChat = copilot.chats?.[0];
			const chat = Type.isObjectLike(incomingChat)
				? { ...currentRecords.chat, ...incomingChat }
				: currentRecords.chat
			;
			const predictedCopilot = {
				...currentRecords.copilot,
				engine,
				changeEngine: Type.isBoolean(copilot.changeEngine) ? copilot.changeEngine : false,
			};
			const currentDialogue = Type.isObjectLike(currentRecords.dialogue) ? currentRecords.dialogue : {};
			let predictedDialogue = Type.isObjectLike(dialogue)
				? { ...currentDialogue, ...dialogue }
				: currentRecords.dialogue
			;
			if (Type.isNumber(predictedDialogue?.name) || Type.isStringFilled(predictedDialogue?.name))
			{
				predictedDialogue = {
					...predictedDialogue,
					name: jnComponent.convertHtmlEntities(predictedDialogue.name.toString()),
				};
			}

			return this.#captureCopilotProtectedRecords(
				predictedDialogue,
				predictedCopilot,
				chat,
			);
		}

		/**
		 * Folder.Recent.tail returns v2-shape: recentItems + adjacent chats/users/messages.
		 * The parent ChatServerLoadService produces legacy v1-shape (item.chat/user/message),
		 * so we override — otherwise dialoguesModel won't pull the recipients in and
		 * recentModel/getByChatIdList won't match private chats from the folder after a restart.
		 *
		 * The dialogues built for the rows without a chat are kept apart from the chats of the
		 * response: they go to the store as one batch, while the chats keep the per-item seed the
		 * rest of the messenger listens to.
		 *
		 * @override
		 * @param {object} recentData
		 * @return {{users: Array, dialogues: Array, dialoguesWithoutChat: Array, recent: Array, copilot: Array}}
		 */
		prepareDataForModels(recentData)
		{
			const messagesAutoDeleteConfigs = ServerLoadUtils.prepareAutoDeleteConfigs(
				recentData.messagesAutoDeleteConfigs,
			);

			const users = Type.isArray(recentData.users)
				? uniqBy(recentData.users, 'id')
				: [];

			const sourceItems = Type.isArray(recentData.recentItems)
				? recentData.recentItems
				: (Type.isArray(recentData.items) ? recentData.items : [])
			;

			let dialogues = [];
			if (Type.isArray(recentData.chats))
			{
				recentData.chats.forEach((chatItem) => {
					const chat = { ...chatItem };
					if (messagesAutoDeleteConfigs[chatItem.id])
					{
						chat.messagesAutoDeleteDelay = messagesAutoDeleteConfigs[chatItem.id].delay;
					}
					dialogues.push(chat);
				});
			}

			const normalizedCopilot = this.#normalizeCopilotTransport(recentData.copilot, sourceItems);
			const preparedCopilotResponse = this.#prepareCopilotResponse(
				dialogues,
				normalizedCopilot,
				contextsByTarget.get(recentData) ?? contextsByTarget.get(recentData.copilot),
			);
			dialogues = preparedCopilotResponse.dialogues;
			const copilot = preparedCopilotResponse.copilot;
			recentData = { ...recentData, copilot };

			const allMessages = [];
			if (Type.isArray(recentData.messages))
			{
				allMessages.push(...recentData.messages);
			}
			if (Type.isArray(recentData.additionalMessages))
			{
				allMessages.push(...recentData.additionalMessages);
			}

			const recent = sourceItems.map((recentItem) => {
				const message = allMessages.find((msg) => recentItem.messageId === msg.id);
				// a row with no message keeps the date of the row itself: an empty message would be
				// cast to the launch time and sort the row by a scale of its own
				const itemMessage = message
					? { ...message, text: ChatMessengerCommon.purifyText(message.text, message.params) }
					: { date: recentItem.dateLastActivity }
				;

				return ServerLoadUtils.prepareRecentItem({
					...recentItem,
					liked: false,
					message: itemMessage,
				});
			});

			return {
				users,
				dialogues,
				dialoguesWithoutChat: ServerLoadUtils.buildDialoguesWithoutChat(sourceItems, users),
				recent,
				copilot,
			};
		}

		/**
		 * The mode the page was requested in is reported with the page instead of being read here:
		 * the funnel may be switched while the request is in flight. This loader seeds one section
		 * and keeps no window of its own, so it only carries the argument on to the override of the
		 * composite tab.
		 *
		 * @param {object} recentData
		 * @param {boolean} [firstPage]
		 * @param {?FilterId} [requestedMode]
		 * @return {Promise<void>}
		 * @override
		 */
		async processResult(recentData, firstPage = false, requestedMode = null, titleRevision = undefined)
		{
			if (!recentData || !Type.isArray(recentData.items))
			{
				this.logger.error('processResult: invalid recentData structure', recentData);

				return;
			}

			const modelData = this.prepareDataForModels(recentData);
			const changedTitles = preserveTitlesChangedAfterRequest(
				modelData, this.store, titleRevision ?? getPageTitleRevision(recentData),
			);
			try
			{
				await Promise.all([
					this.store.dispatch('usersModel/set', modelData.users),
					this.store.dispatch('dialoguesModel/set', modelData.dialogues),
					this.store.dispatch('dialoguesModel/setCollection', modelData.dialoguesWithoutChat),
					this.store.dispatch('dialoguesModel/copilotModel/setCollection', modelData.copilot),
				]);

				await this.#saveRecentToModel(this.#withoutGeneralPinFlag(modelData.recent), firstPage);

				this.showLoaderByRestResult(recentData);
				ServerLoadUtils.refreshStaleCopilotTitles(this.store, changedTitles);
			}
			catch (error)
			{
				this.logger.error('processResult: dispatch failed', error);
			}
		}

		/**
		 * A tab that declares a recent section of its own keeps seeding it: its list service reads the
		 * tab through that section, and the local loader reads the local database through it too, so a
		 * folder answer that only filled the collection would leave out every row the tab has not met
		 * locally. A personal folder declares no section - its composition is an explicit list of
		 * chats - and keeps the flat seed it has today.
		 *
		 * @param {Array<RecentItemData>} recentItems
		 * @param {boolean} firstPage
		 * @return {Promise<void>}
		 */
		async #saveRecentToModel(recentItems, firstPage)
		{
			const section = this.recentLocator.get('recentSection');
			if (!Type.isStringFilled(section))
			{
				await this.store.dispatch('recentModel/set', {
					actionName: firstPage ? 'setFolderFirstPage' : 'setFolder',
					itemList: recentItems,
				});

				return;
			}

			await this.store.dispatch(
				firstPage ? 'recentModel/setFirstPageByRecentSection' : 'recentModel/setByRecentSection',
				{
					recentSection: section,
					itemList: recentItems,
					parentChatId: this.recentLocator.get('parentChatId'),
					tabId: this.recentLocator.get('id'),
				},
			);

			const dialogIds = recentItems.map((recentItem) => String(recentItem.id || recentItem.dialogId));
			await serviceLocator.get('core').getRepository().recent
				.ensureSectionForDialogIds(dialogIds, section);
		}

		/**
		 * The pin flag of a folder answer means "pinned in this folder", so it belongs to the pin set
		 * of the folder and must not reach the general flag of the recent row: that flag is shared by
		 * every tab, and a folder writing it would float the chat in tabs it was never pinned in.
		 * Leaving the field out keeps the flag the row already has - the model overwrites only the
		 * fields it is given.
		 *
		 * The composite "All" folder is the exception and keeps writing the flag, which is why this
		 * lives here and not in prepareDataForModels(): AllServerLoadService overrides processResult()
		 * as a whole, and its answer is the only folder answer seeding sections other than its own.
		 *
		 * The other fork is a portal whose pins are not scoped by folder: the server fans a copy of
		 * the pin out to every eligible folder, the flag of the answer means the general pin itself,
		 * and it is the only fact the row carries - dropping it would leave a chat pinned on the web
		 * drawn in the general section of a cold start. So the flag is dropped exactly where the set
		 * of the folder is the source the list is read by, and the question is asked of
		 * createFolderPinPredicate - the same single point every reader asks.
		 *
		 * @param {Array<RecentItemData>} recentItems
		 * @return {Array<RecentItemData>}
		 */
		#withoutGeneralPinFlag(recentItems)
		{
			if (createFolderPinPredicate(this.folderId) === null)
			{
				return recentItems;
			}

			return recentItems.map((recentItem) => {
				const row = { ...recentItem };
				delete row.pinned;

				return row;
			});
		}

		/**
		 * @param {imV2RecentChatsResult} result
		 */
		showLoaderByRestResult(result)
		{
			if (result.hasMorePages || result.hasMore)
			{
				this.renderService?.showLoader();
			}
		}

		/**
		 * @param {imV2RecentChatsResult} result
		 */
		hideLoaderByNextPageResult(result)
		{
			if (!result.hasMorePages && !result.hasMore)
			{
				this.renderService?.hideLoader();
			}
		}

		/**
		 * @param {immobileTabChatsLoadResultChatsList} initResultList
		 */
		setPaginationState(initResultList)
		{
			const lastItem = ServerLoadUtils.getLastItem(initResultList.items, this.logger);

			this.paginationService?.setFirstPageData(
				PaginationState.SERVER_SOURCE,
				{
					hasMore: initResultList.hasMore,
					nextPage: 2,
					lastItem,
				},
			);
		}
	}

	module.exports = FolderServerLoadService;
});
