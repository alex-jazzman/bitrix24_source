/**
 * @module im/messenger/controller/recent/service/server-load/copilot
 */
jn.define('im/messenger/controller/recent/service/server-load/copilot', (require, exports, module) => {
	const { Type } = require('type');
	const { uniqBy } = require('utils/array');

	const {
		MessengerInitRestMethod,
		DialogType,
		NavigationTabId,
		RecentFilterId,
	} = require('im/messenger/const');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { RecentRest } = require('im/messenger/provider/rest');
	const { BaseRecentService } = require('im/messenger/controller/recent/service/base');
	const { PaginationState } = require('im/messenger/controller/recent/service/pagination/lib/state');
	const { ServerLoadUtils } = require('im/messenger/controller/recent/service/server-load/lib/utils');
	const {
		getTitleRevision, bindPageTitleRevision, getPageTitleRevision, preserveTitlesChangedAfterRequest,
	} = require('im/messenger/model/dialogues/copilot/title-state');

	/**
	 * @implements {IServerLoadService}
	 * @class CopilotServerLoadService
	 */
	class CopilotServerLoadService extends BaseRecentService
	{
		#titleRevisionByInitResult = new WeakMap();

		bindInitResultContext(initResult, context)
		{
			if (initResult && typeof initResult === 'object' && context)
			{
				this.#titleRevisionByInitResult.set(initResult, context.titleRevision);
			}
		}

		onInit()
		{
			this.logger.log('onInit');
		}

		/**
		 * @param {RefreshModeType} mode
		 * @return string
		 */
		getInitRequestMethod(mode)
		{
			this.logger.log(`getInitRequestMethod mode:${mode} methods:`, MessengerInitRestMethod.copilotList);

			return MessengerInitRestMethod.copilotList;
		}

		/**
		 * @param {RefreshModeType} mode
		 * @param {ServerLoadRequestContext} [context]
		 * @return {object}
		 */
		getInitRequestOptions(mode, context = {})
		{
			const { currentFilterId } = context;
			context.titleRevision = getTitleRevision();

			return currentFilterId === RecentFilterId.unread ? { unreadOnly: 'Y' } : {};
		}

		/**
		 * @return {MessengerCoreStore}
		 */
		get store()
		{
			return serviceLocator.get('core')
				.getStore();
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

			const restOptions = this.getRestListOptions(currentLastItem);
			const resultRequestData = await this.createRequest(restOptions);
			await this.processResult(resultRequestData);
			const newLastItem = ServerLoadUtils.getLastItem(resultRequestData.items, this.logger);

			this.hideLoaderByNextPageResult(resultRequestData);

			return {
				hasMore: resultRequestData.hasMore,
				lastItem: newLastItem,
			};
		}

		/**
		 * @param {immobileTabCopilotLoadResultCopilotList|imV2RecentCopilotResult} result
		 */
		showLoaderByRestResult(result)
		{
			if (result.hasMorePages || result.hasMore)
			{
				this.renderService?.showLoader();
			}
		}

		/**
		 * @param {imV2RecentCopilotResult} result
		 */
		hideLoaderByNextPageResult(result)
		{
			if (!result.hasMorePages && !result.hasMore)
			{
				this.renderService?.hideLoader();
			}
		}

		/**
		 * @param {RecentItemData} lastItem
		 * @return {RecentListRestOptions}
		 */
		getRestListOptions(lastItem)
		{
			const lastActivityDate = lastItem.date_last_activity ?? lastItem.message.date;

			return {
				skipOpenlines: true,
				onlyCopilot: true,
				lastActivityDate,
			};
		}

		/**
		 * @param {RecentListRestOptions} restOptions
		 * @return {imV2RecentCopilotResult}
		 */
		async createRequest(restOptions)
		{
			try
			{
				const titleRevision = getTitleRevision();
				this.logger.log('createRequest the remaining rest options are formed, request...', restOptions);
				const resultRequest = await RecentRest.getList(restOptions);
				this.logger.log('createRequest result data:', resultRequest.data());

				const page = resultRequest.data();
				bindPageTitleRevision(page, titleRevision);

				return page;
			}
			catch (error)
			{
				this.logger.error(error);

				return Promise.reject(error);
			}
		}

		/**
		 * @param {RefreshModeType} mode
		 * @param {immobileTabCopilotLoadResultV2} initResult
		 * @return {Promise<void>}
		 */
		async handleInitResult(mode, initResult)
		{
			this.logger.log('handleInitResult:', mode, initResult);

			if (!initResult || !Type.isPlainObject(initResult) || !Type.isArray(initResult.copilotList?.items))
			{
				const errorMsg = `handleInitResult: invalid initResult structure for mode "${mode}"`;
				this.logger.error(errorMsg, initResult);

				return;
			}

			try
			{
				await this.processResult(
					initResult.copilotList, true, this.#titleRevisionByInitResult.get(initResult),
				);
				this.setPaginationState(initResult.copilotList);
			}
			catch (error)
			{
				this.logger.error('handleInitResult: processResult catch:', error);
			}
		}

		/**
		 * @param {immobileTabCopilotLoadResultCopilotList|imV2RecentCopilotResult} recentData
		 * @param {boolean} [firstPage]
		 * @return {Promise<void>}
		 */
		async processResult(recentData, firstPage = false, titleRevision = undefined)
		{
			if (!recentData || !Type.isArray(recentData.items))
			{
				const errorMsg = 'processResult: invalid recentData structure';
				this.logger.error(errorMsg, recentData);

				return;
			}

			const modelData = this.prepareDataForModels(recentData);
			const changedTitles = preserveTitlesChangedAfterRequest(
				modelData, this.store, titleRevision ?? getPageTitleRevision(recentData),
			);

			try
			{
				const recentAction = firstPage ? 'recentModel/setFirstPageByRecentSection' : 'recentModel/setCopilot';
				await Promise.all([
					this.store.dispatch('usersModel/set', modelData.users),
					this.store.dispatch('dialoguesModel/set', modelData.dialogues),
					this.store.dispatch('dialoguesModel/copilotModel/setCollection', modelData.copilot),
					this.store.dispatch(recentAction, {
						recentSection: this.recentLocator.get('recentSection'),
						itemList: modelData.recent,
						parentChatId: this.recentLocator.get('parentChatId'),
					}),
				]);

				const section = this.recentLocator.get('recentSection');
				const dialogIds = modelData.recent.map((item) => String(item.id));
				await serviceLocator.get('core').getRepository().recent
					.ensureSectionForDialogIds(dialogIds, section);

				this.showLoaderByRestResult(recentData);
				ServerLoadUtils.refreshStaleCopilotTitles(this.store, changedTitles);
			}
			catch (error)
			{
				this.logger.error('processResult: dispatch failed', error);
			}
		}

		/**
		 * @param {immobileTabCopilotLoadResultCopilotList|imV2RecentCopilotResult} recentData
		 * @return {{users,dialogues,recent,copilot}}
		 */
		prepareDataForModels(recentData)
		{
			const copilotChatsInitial = ServerLoadUtils.prepareCopilotChats(recentData.copilot?.chats);

			let users = [];
			const dialogues = [];
			const recent = [];
			const copilotChats = { ...copilotChatsInitial };

			recentData.items.forEach((item) => {
				const result = this.processRecentItem(item, copilotChats);
				if (result.user)
				{
					users.push(result.user);
				}

				dialogues.push(result.dialogue);
				recent.push(result.recentItem);

				if (result.updateCopilotChat)
				{
					copilotChats[item.id] = item;
				}
			});

			const copilot = ServerLoadUtils.buildCopilotResults({
				copilotChats,
				recentData,
			});

			users = uniqBy(users, 'id');

			return {
				users,
				dialogues,
				recent,
				copilot,
			};
		}

		/**
		 * @param {RecentItemData} item
		 * @param {Record<string,boolean>} copilotChats
		 * @return {{user,dialogue,recentItem,updateCopilotChat}}
		 */
		processRecentItem(item, copilotChats)
		{
			let user = null;
			let updateCopilotChat = false;

			if (item.user && item.user.id > 0)
			{
				user = item.user;
			}

			const dialogue = this.buildDialogueItem(item);
			const recentItem = ServerLoadUtils.prepareRecentItem(item);

			if (copilotChats[item.id])
			{
				updateCopilotChat = true;
			}

			return {
				user,
				dialogue,
				recentItem,
				updateCopilotChat,
			};
		}

		/**
		 * @param {RecentItemData} item
		 * @return {RawChat}
		 */
		buildDialogueItem(item)
		{
			let dialogItem = {};
			if (item.chat && item.chat?.type === DialogType.copilot)
			{
				dialogItem = {
					...item.chat,
					dialogId: item.id,
				};
				if (item.message)
				{
					dialogItem.lastMessageId = item.message.id;
				}
			}

			if (item.last_id)
			{
				dialogItem.last_id = item.last_id;
			}

			return dialogItem;
		}

		setLastItem(lastItem)
		{}

		/**
		 * @param {immobileTabCopilotLoadResultCopilotList} initResultList
		 */
		setPaginationState(initResultList)
		{
			const lastItem = ServerLoadUtils.getLastItem(initResultList.items, this.logger);

			this.paginationService?.setFirstPageData(PaginationState.SERVER_SOURCE, {
				hasMore: initResultList.hasMore,
				nextPage: 2,
				lastItem,
			});
		}

		subscribeEvents()
		{
			this.logger.log('subscribeEvents');
		}

		unsubscribeEvents()
		{
			this.logger.log('unsubscribeEvents');
		}
	}

	module.exports = CopilotServerLoadService;
});
