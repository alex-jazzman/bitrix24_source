/**
 * @module im/messenger/controller/recent/service/server-load/all
 */
jn.define('im/messenger/controller/recent/service/server-load/all', (require, exports, module) => {
	const { Type } = require('type');
	const { PerfPoint } = require('debug/prism');
	const { RecentTab, ROOT_PARENT_CHAT_ID } = require('im/messenger/const');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const FolderServerLoadService = require('im/messenger/controller/recent/service/server-load/folder');
	const { ServerLoadUtils } = require('im/messenger/controller/recent/service/server-load/lib/utils');
	const {
		getPageTitleRevision, preserveTitlesChangedAfterRequest,
	} = require('im/messenger/model/dialogues/copilot/title-state');

	/**
	 * @implements {IServerLoadService}
	 * @class AllServerLoadService
	 */
	class AllServerLoadService extends FolderServerLoadService
	{
		/**
		 * The composite tail of the "All" folder carries chats of every member section, so a flat
		 * seed into a single section is not enough: each item is written to the sections the server
		 * reports for its chat, the same way sync and pull do it.
		 *
		 * The seed is additive for any page, so the first page needs no special handling and the
		 * inherited firstPage argument is not used.
		 *
		 * @override
		 * @param {object} recentData
		 * @param {boolean} [firstPage]
		 * @param {?FilterId} [requestedMode] the mode the loader requested the page in
		 * @return {Promise<void>}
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
			const point = new PerfPoint('recent-all-server-tail', this.recentLocator.get('id')).start();

			try
			{
				point.startPoint('related-models');
				await Promise.all([
					this.store.dispatch('usersModel/set', modelData.users),
					this.store.dispatch('dialoguesModel/set', modelData.dialogues),
					this.store.dispatch('dialoguesModel/setCollection', modelData.dialoguesWithoutChat),
					this.store.dispatch('dialoguesModel/copilotModel/setCollection', modelData.copilot),
				]);
				point.endPoint('related-models');

				const items = this.buildSectionItems(modelData.recent, recentData);
				if (Type.isArrayFilled(items))
				{
					point.startPoint('model-seed');
					await this.store.dispatch('recentModel/setByRecentConfigTabsBatch', { items });
					point.endPoint('model-seed', { itemsCount: items.length });

					point.startPoint('sections-save');
					await this.saveSections(items);
					point.endPoint('sections-save', { itemsCount: items.length });

					// a tail page lies below the bottom of the previous one, so it is outside the
					// window of the list service until it is reported; it moves the window of the
					// mode it was requested in, never of the one the tab happens to be in now
					this.recentLocator.get('vuex')?.addLoadedPage(
						items.map((item) => this.#getItemId(item)),
						requestedMode,
					);
				}

				this.showLoaderByRestResult(recentData);
				ServerLoadUtils.refreshStaleCopilotTitles(this.store, changedTitles);
			}
			catch (error)
			{
				this.logger.error('processResult: dispatch failed', error);

				// closes the phase that was open when it failed; an already closed key is a no-op
				point.endPoint('related-models', { error });
				point.endPoint('model-seed', { error });
				point.endPoint('sections-save', { error });
			}
			finally
			{
				point.end();
			}
		}

		/**
		 * The list of the tab is the union of the buckets of the sections the folder is built from.
		 *
		 * @protected
		 * @override
		 * @return {string[]}
		 */
		getVisibleRowIds()
		{
			const sections = this.store.getters['folderModel/getSourceSections'](this.folderId);

			return [...this.store.getters['recentModel/getRootUnionIdCollection']([...sections])];
		}

		/**
		 * The short form of the page is read by the row and not by the fragment. A row with a chat of
		 * its own is a row the client already has, and only its identifier is taken: the short row
		 * carries no message, and writing it would wipe the preview of the last message. A row
		 * without a chat is an acquaintance and is applied whole, the way the chats tab applies its
		 * acquaintance section.
		 *
		 * The membership of every row of the page is written the way the full path writes it, into
		 * the buckets and into the local base: the list of the tab is the union of the buckets, and a
		 * row that lost its binding is repaired here or nowhere. No set is replaced - the buckets are
		 * shared with the member tabs, which the page of this folder does not represent.
		 *
		 * The window moves last: it renders the rows it reaches through the union, and before the
		 * membership is written the row is not in the union yet. The general pin flag of the known rows
		 * is written before this, by the base loader, the same way for every folder.
		 *
		 * @override
		 * @param {object} shapeData
		 * @param {FilterId} requestedMode
		 * @return {Promise<void>}
		 */
		async applyShapePage(shapeData, requestedMode)
		{
			const rows = Type.isArray(shapeData?.items) ? shapeData.items : [];
			if (!Type.isArrayFilled(rows))
			{
				return;
			}

			const acquaintanceRows = rows.filter((recentItem) => ServerLoadUtils.isRowWithoutChat(recentItem));
			await this.#applyAcquaintanceRows(acquaintanceRows, shapeData.users);

			const items = this.#buildMembershipItems(rows, shapeData);
			if (Type.isArrayFilled(items))
			{
				await this.store.dispatch('recentModel/setSectionMembership', { items });

				const recentRepository = serviceLocator.get('core').getRepository().recent;
				await Promise.all(items.map((item) => recentRepository.setSections(item.dialogId, item.sections)));
			}

			this.recentLocator.get('vuex')?.addLoadedPage(
				rows.map((recentItem) => this.#getRowId(recentItem)),
				requestedMode,
			);
		}

		/**
		 * Only the profiles of the acquaintances are written: the profiles of the short form are short,
		 * and a profile the client already holds in full must not be cut down to them.
		 *
		 * @param {Array<object>} rows
		 * @param {?Array<object>} users
		 * @return {Promise<void>}
		 */
		async #applyAcquaintanceRows(rows, users)
		{
			if (!Type.isArrayFilled(rows))
			{
				return;
			}

			const userIds = new Set(rows.map((recentItem) => Number(recentItem.dialogId)));
			const modelData = this.prepareDataForModels({
				recentItems: rows,
				users: (Type.isArray(users) ? users : []).filter((user) => userIds.has(Number(user.id))),
			});

			await Promise.all([
				this.store.dispatch('usersModel/set', modelData.users),
				this.store.dispatch('dialoguesModel/setCollection', modelData.dialoguesWithoutChat),
			]);

			await this.store.dispatch('recentModel/setChat', {
				itemList: modelData.recent,
				parentChatId: ROOT_PARENT_CHAT_ID,
			});

			// the acquaintance stream exists only while the folder holds the chats section
			await serviceLocator.get('core').getRepository().recent.ensureSectionForDialogIds(
				rows.map((recentItem) => this.#getRowId(recentItem)),
				RecentTab.chat,
			);
		}

		/**
		 * The short form carries no chats, so the parent of a row is read from the dialogue the client
		 * already holds for it.
		 *
		 * @param {Array<object>} rows
		 * @param {object} shapeData
		 * @return {Array<{ dialogId: string, sections: Array<string>, parentChatId: number }>}
		 */
		#buildMembershipItems(rows, shapeData)
		{
			if (!Type.isArrayFilled(shapeData.recentConfigs))
			{
				const errorMsg = 'applyShapePage: recentConfigs are missing';
				this.logger.error(errorMsg, ServerLoadUtils.describeFragment(shapeData));

				return [];
			}

			const sectionsByChatId = new Map(
				shapeData.recentConfigs.map((config) => [Number(config.chatId), config.sections]),
			);

			return rows
				.map((recentItem) => {
					const sections = sectionsByChatId.get(Number(recentItem.chatId) || 0);
					if (!Type.isArrayFilled(sections))
					{
						return null;
					}

					const dialogId = this.#getRowId(recentItem);
					const parentChatId = Number(this.store.getters['dialoguesModel/getById'](dialogId)?.parentChatId);

					return {
						dialogId,
						sections,
						parentChatId: parentChatId > 0 ? parentChatId : ROOT_PARENT_CHAT_ID,
					};
				})
				.filter(Boolean)
			;
		}

		/**
		 * Groups the tail items by the sections of their chat. Every section of a chat is seeded,
		 * not only the ones the "All" folder is built from: the model stays consistent and the
		 * union getter reads the sections it needs itself.
		 *
		 * @param {Array<object>} recentItems
		 * @param {object} recentData
		 * @return {Array<{ sections: Array<string>, itemList: object, parentChatId: number }>}
		 */
		buildSectionItems(recentItems, recentData)
		{
			if (!Type.isArrayFilled(recentData.recentConfigs))
			{
				this.logger.error('buildSectionItems: recentConfigs are missing', recentData);

				return [];
			}

			const sectionsByChatId = new Map(
				recentData.recentConfigs.map((config) => [Number(config.chatId), config.sections]),
			);

			const chats = Type.isArray(recentData.chats) ? recentData.chats : [];
			const parentChatIdByChatId = new Map(
				chats.map((chat) => [Number(chat.id), Number(chat.parentChatId) || ROOT_PARENT_CHAT_ID]),
			);

			return recentItems
				.map((recentItem) => {
					const chatId = Number(recentItem.chatId);
					const sections = sectionsByChatId.get(chatId);
					if (!Type.isArrayFilled(sections))
					{
						return null;
					}

					return {
						sections,
						itemList: recentItem,
						parentChatId: parentChatIdByChatId.get(chatId) ?? ROOT_PARENT_CHAT_ID,
					};
				})
				.filter(Boolean);
		}

		/**
		 * Persists section membership so a cold start restores the same buckets (as pull does).
		 *
		 * @param {Array<{ sections: Array<string>, itemList: object }>} items
		 * @return {Promise<void>}
		 */
		async saveSections(items)
		{
			const recentRepository = serviceLocator.get('core').getRepository().recent;

			await Promise.all(items.map((item) => recentRepository.setSections(
				this.#getItemId(item),
				item.sections,
			)));
		}

		/**
		 * @param {{ itemList: object }} item
		 * @return {string}
		 */
		#getItemId(item)
		{
			return String(item.itemList.id || item.itemList.dialogId);
		}

		/**
		 * @param {object} recentItem
		 * @return {string}
		 */
		#getRowId(recentItem)
		{
			return String(recentItem.dialogId ?? recentItem.id);
		}
	}

	module.exports = AllServerLoadService;
});
