	/**
 * @module im/messenger/controller/recent/service/server-load/nested-list
 */
jn.define('im/messenger/controller/recent/service/server-load/nested-list', (require, exports, module) => {
	/* global ChatMessengerCommon */
	const { Type } = require('type');
	const { uniqBy } = require('utils/array');

	const { MessengerInitRestMethod, RecentFilterId } = require('im/messenger/const');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { RecentRest } = require('im/messenger/provider/rest');
	const { BaseRecentService } = require('im/messenger/controller/recent/service/base');
	const { PaginationState } = require('im/messenger/controller/recent/service/pagination/lib/state');
	const { ServerLoadUtils } = require('im/messenger/controller/recent/service/server-load/lib/utils');

	const REST_PAGE_TAIL_LIMIT = 50;

	/**
	 * @implements {IServerLoadService}
	 * @class NestedListLoadService
	 */
	class NestedListLoadService extends BaseRecentService
	{
		onInit()
		{
			this.logger.log('onInit');
		}

		/**
		 * @param {RefreshModeType} mode
		 * @return {string}
		 */
		getInitRequestMethod(mode)
		{
			return MessengerInitRestMethod.nestedList;
		}

		/**
		 * @param {RefreshModeType} mode
		 * @param {ServerLoadRequestContext} [context]
		 * @return {object}
		 */
		getInitRequestOptions(mode, { currentFilterId } = {})
		{
			const filter = {
				parentId: this.requestParentId,
				recentSection: this.recentSection,
			};

			if (currentFilterId === RecentFilterId.unread)
			{
				filter.unread = 'Y';
			}

			return { filter };
		}

		/**
		 * @return {MessengerCoreStore}
		 */
		get store()
		{
			return serviceLocator.get('core').getStore();
		}

		/**
		 * @return {string}
		 */
		get recentSection()
		{
			return this.props.recentSection ?? this.recentLocator.get('recentSection');
		}

		/**
		 * The parent scope of the request. A tab whose folder flattens nested chats into the root
		 * list asks for the whole section: zero would close the answer down to top-level chats,
		 * and the chats of project meetings would never arrive. Null is what the server reads as
		 * "any parent" - the web list of the same folder asks the same way.
		 *
		 * @return {number|null}
		 */
		get requestParentId()
		{
			if (this.props.ignoreParentChatId)
			{
				return null;
			}

			return this.recentLocator.get('parentChatId');
		}

		/**
		 * @returns {IPaginationService|null}
		 */
		get paginationService()
		{
			return this.recentLocator.get('pagination') ?? null;
		}

		/**
		 * @returns {IRenderService|null}
		 */
		get renderService()
		{
			return this.recentLocator.get('render') ?? null;
		}

		/**
		 * @param {RefreshModeType} mode
		 * @param {object} initResult
		 * @return {Promise<void>}
		 */
		async handleInitResult(mode, initResult)
		{
			this.logger.log('handleInitResult:', mode, initResult);

			if (!initResult || !Type.isPlainObject(initResult) || !Type.isArray(initResult.nestedList?.recentItems))
			{
				const errorMsg = `handleInitResult: invalid initResult structure for mode "${mode}"`;
				this.logger.error(errorMsg, initResult);

				return;
			}

			try
			{
				await this.processResult(initResult.nestedList, true);
				this.setPaginationState(initResult.nestedList);
			}
			catch (error)
			{
				this.logger.error('handleInitResult: processResult catch:', error);
			}
		}

		/**
		 * @param {object} recentData
		 * @param {boolean} [firstPage]
		 * @return {Promise<void>}
		 */
		async processResult(recentData, firstPage = false)
		{
			if (!recentData || !Type.isArray(recentData.recentItems))
			{
				const errorMsg = 'processResult: invalid recentData structure';
				this.logger.error(errorMsg, recentData);

				return;
			}

			const modelData = this.prepareDataForModels(recentData);
			const { regular: regularRecentItems, fixed: fixedRecentItems } = this.#partitionByFixed(
				modelData.recent,
				recentData.sectionMeta,
			);

			try
			{
				const recentAction = firstPage
					? 'recentModel/setFirstPageByRecentSection'
					: 'recentModel/setByRecentSection'
				;

				const dispatches = [
					this.store.dispatch('usersModel/set', modelData.users),
					this.store.dispatch('messagesModel/store', modelData.messages),
					this.store.dispatch('filesModel/set', modelData.files),
					this.store.dispatch('dialoguesModel/set', modelData.dialogues),
					this.store.dispatch(
						recentAction,
						{
							recentSection: this.recentSection,
							itemList: regularRecentItems,
							parentChatId: this.recentLocator.get('parentChatId'),
							tabId: this.recentLocator.get('id'),
						},
					),
				];

				if (Type.isArrayFilled(fixedRecentItems))
				{
					// Put fixed items into collection (for #parentRecentItem and counter updates),
					// but not into nestedIdCollection — they are rendered separately as fake items.
					dispatches.push(this.store.dispatch('recentModel/set', fixedRecentItems));
				}

				await Promise.all(dispatches);

				const section = this.recentSection;
				const dialogIds = regularRecentItems.map((item) => String(item.dialogId));
				await serviceLocator.get('core').getRepository().recent
					.ensureSectionForDialogIds(dialogIds, section);

				if (recentData.hasNextPage)
				{
					this.renderService?.showLoader();
				}
			}
			catch (error)
			{
				this.logger.error('processResult: dispatch failed', error);
			}
		}

		/**
		 * @param {object} recentData
		 * @return {{users: Array, dialogues: Array, recent: Array, messages: Array, files: Array}}
		 */
		prepareDataForModels(recentData)
		{
			const result = {
				users: [],
				dialogues: [],
				files: [],
				recent: [],
				messages: [],
			};

			if (Type.isArray(recentData.users))
			{
				result.users = uniqBy(recentData.users, 'id');
			}

			if (Type.isArray(recentData.files))
			{
				result.files = recentData.files;
			}

			const allMessages = [];
			if (Type.isArray(recentData.messages))
			{
				allMessages.push(...recentData.messages);
			}

			if (Type.isArray(recentData.additionalMessages))
			{
				allMessages.push(...recentData.additionalMessages);
			}
			result.messages = allMessages;

			if (Type.isArray(recentData.recentItems))
			{
				recentData.recentItems.forEach((recentItem) => {
					const message = allMessages.find((msg) => recentItem.messageId === msg.id);

					let itemMessage = {};
					if (message)
					{
						itemMessage = {
							...message,
							text: ChatMessengerCommon.purifyText(message.text, message.params),
						};
					}

					const item = ServerLoadUtils.prepareRecentItem({
						...recentItem,
						liked: false,
						message: itemMessage,
						ownMessage: ServerLoadUtils.resolveOwnMessage(recentItem, allMessages),
					});

					result.recent.push(item);
				});
			}

			const messagesAutoDeleteConfigs = ServerLoadUtils.prepareAutoDeleteConfigs(
				recentData.messagesAutoDeleteConfigs,
			);

			if (Type.isArray(recentData.chats))
			{
				recentData.chats.forEach((chatItem) => {
					const chat = { ...chatItem };

					if (messagesAutoDeleteConfigs[chatItem.id])
					{
						chat.messagesAutoDeleteDelay = messagesAutoDeleteConfigs[chatItem.id].delay;
					}

					result.dialogues.push(chat);
				});
			}

			return result;
		}

		/**
		 * Splits recentItems into regular (scrollable list) and fixed (rendered separately).
		 * Fixed items go into state.collection for Vuex reactivity but NOT into nestedIdCollection.
		 *
		 * @param {Array} recentItems
		 * @param {object|undefined} sectionMeta
		 * @return {{ regular: Array, fixed: Array }}
		 */
		#partitionByFixed(recentItems, sectionMeta)
		{
			const fixedChatIds = sectionMeta?.fixedChatIds;
			if (!Type.isArrayFilled(fixedChatIds))
			{
				return { regular: recentItems, fixed: [] };
			}

			const fixedSet = new Set(fixedChatIds.map(Number));
			const regular = [];
			const fixed = [];

			recentItems.forEach((item) => {
				if (fixedSet.has(Number(item.chatId)))
				{
					fixed.push(item);
				}
				else
				{
					regular.push(item);
				}
			});

			return { regular, fixed };
		}

		/**
		 * @param {object} initResultList
		 */
		setPaginationState(initResultList)
		{
			const lastItem = this.#getLastItem(initResultList);

			this.paginationService?.setFirstPageData(
				PaginationState.SERVER_SOURCE,
				{
					hasMore: initResultList.hasNextPage ?? false,
					nextPage: 2,
					lastItem,
				},
			);
		}

		/**
		 * @param {object} restResult
		 * @return {{lastActivityDate: string} | null}
		 */
		#getLastItem(restResult)
		{
			const candidates = this.#getCursorCandidates(restResult);
			if (candidates.length === 0)
			{
				return null;
			}

			let oldest = candidates[0];
			candidates.forEach((item) => {
				const itemTime = new Date(item.dateLastActivity).getTime();
				const oldestTime = new Date(oldest.dateLastActivity).getTime();
				if (!Number.isNaN(itemTime) && (Number.isNaN(oldestTime) || itemTime < oldestTime))
				{
					oldest = item;
				}
			});

			return { lastActivityDate: oldest.dateLastActivity ?? null };
		}

		/**
		 * @param {object} restResult
		 * @return {Array}
		 */
		#getCursorCandidates(restResult)
		{
			const { recentItems, sectionMeta } = restResult;
			if (!Type.isArray(recentItems))
			{
				return [];
			}

			const fixedChatIds = (sectionMeta?.fixedChatIds ?? []).map(Number);
			const fixedSet = new Set(fixedChatIds)

			return recentItems.filter((item) => {
				if (item.pinned === true)
				{
					return false;
				}

				if (fixedSet.has(Number(item.chatId)))
				{
					return false;
				}

				return true;
			});
		}

		setLastItem(lastItem)
		{}

		/**
		 * @return {Promise<LoadNextPageResult>}
		 */
		async loadNextPage()
		{
			this.logger.log('loadNextPage');

			const currentLastItem = this.paginationService?.getLastItem(PaginationState.SERVER_SOURCE);
			if (!currentLastItem)
			{
				this.logger.error('loadNextPage currentLastItem is invalid, load aborted', currentLastItem);
				throw new Error('loadNextPage currentLastItem is invalid, load aborted');
			}
			const filter = {
				lastActivityDate: currentLastItem.lastActivityDate,
				parentId: this.requestParentId,
				recentSection: this.recentSection,
			};

			if (this.recentLocator.get('filter')?.getCurrentFilterId() === RecentFilterId.unread)
			{
				filter.unread = 'Y';
			}

			const restOptions = {
				limit: REST_PAGE_TAIL_LIMIT,
				filter,
			};

			const resultRequestData = await this.#createRequest(restOptions);
			await this.processResult(resultRequestData);

			const newLastItem = this.#getLastItem(resultRequestData);

			if (!resultRequestData.hasNextPage)
			{
				this.renderService?.hideLoader();
			}

			return {
				hasMore: resultRequestData.hasNextPage ?? false,
				lastItem: newLastItem,
			};
		}

		/**
		 * @param {object} restOptions
		 * @return {Promise<object>}
		 */
		async #createRequest(restOptions)
		{
			try
			{
				this.logger.log('createRequest', restOptions);
				const result = await RecentRest.getNestedList(restOptions);
				this.logger.log('createRequest result:', result);

				return result;
			}
			catch (error)
			{
				this.logger.error('createRequest error', error);

				return Promise.reject(error);
			}
		}
	}

	module.exports = NestedListLoadService;
});
