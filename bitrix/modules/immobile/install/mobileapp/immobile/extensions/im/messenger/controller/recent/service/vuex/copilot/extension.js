/**
 * @module im/messenger/controller/recent/service/vuex/copilot
 */
jn.define('im/messenger/controller/recent/service/vuex/copilot', (require, exports, module) => {
	const { Type } = require('type');
	const { RecentTab, ROOT_PARENT_CHAT_ID } = require('im/messenger/const');
	const { BaseRecentService } = require('im/messenger/controller/recent/service/base');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { AnchorMutationHandler } = require('im/messenger/controller/recent/service/vuex/lib/handlers/anchor');
	const { CounterMutationHandler } = require('im/messenger/controller/recent/service/vuex/lib/handlers/counter');
	const { FolderPinMutationHandler } = require('im/messenger/controller/recent/service/vuex/lib/handlers/folder-pin');
	const { createFolderPinSorter } = require('im/messenger/controller/recent/service/lib/folder-pin');

	/**
	 * @implements {IVuexService}
	 * @class CopilotVuexService
	 */
	class CopilotVuexService extends BaseRecentService
	{
		onInit()
		{
			this.logger.log('onInit');

			this.anchor = new AnchorMutationHandler(this.recentLocator, this.logger);
			this.counter = new CounterMutationHandler(this.recentLocator, this.logger);
			this.folderPin = new FolderPinMutationHandler(this.recentLocator, this.logger);
			this.subscribeEvents();
		}

		/**
		 * @return {MessengerCoreStoreManager}
		 */
		get storeManager()
		{
			return serviceLocator.get('core').getStoreManager();
		}

		subscribeEvents()
		{
			super.subscribeEvents();
			this.#subscribeStoreMutation();
		}

		unsubscribeEvents()
		{
			super.unsubscribeEvents();
			this.#unsubscribeStoreMutation();
		}

		#subscribeStoreMutation()
		{
			this.storeManager
				.on('recentModel/add', this.recentAddHandler)
				.on('recentModel/update', this.recentUpdateHandler)
				.on('recentModel/delete', this.recentDeleteHandler)
				.on('recentModel/storeNestedIdCollection', this.recentFirstPageHandler)
				.on('recentModel/deleteFromNestedIdCollection', this.recentDeleteFromIdCollectionHandler)
				.on('dialoguesModel/add', this.dialogUpdateHandler)
				.on('dialoguesModel/update', this.dialogUpdateHandler)
				.on('dialoguesModel/copilotModel/update', this.dialogUpdateHandler)
				.on('dialoguesModel/clearAllCounters', this.dialogReadAllCountersHandler)
				.on('counterModel/set', this.counter.setHandler)
				.on('counterModel/delete', this.counter.deleteHandler)
				.on('anchorModel/add', this.anchor.addHandler)
				.on('anchorModel/delete', this.anchor.deleteHandler)
				.on('anchorModel/deleteMany', this.anchor.deleteManyHandler)
				.on('folderPinModel/add', this.folderPin.addHandler)
				.on('folderPinModel/delete', this.folderPin.deleteHandler)
				.on('folderPinModel/set', this.folderPin.setHandler)
			;
		}

		#unsubscribeStoreMutation()
		{
			this.storeManager
				.off('recentModel/add', this.recentAddHandler)
				.off('recentModel/update', this.recentUpdateHandler)
				.off('recentModel/delete', this.recentDeleteHandler)
				.off('recentModel/storeNestedIdCollection', this.recentFirstPageHandler)
				.off('recentModel/deleteFromNestedIdCollection', this.recentDeleteFromIdCollectionHandler)
				.off('dialoguesModel/add', this.dialogUpdateHandler)
				.off('dialoguesModel/update', this.dialogUpdateHandler)
				.off('dialoguesModel/copilotModel/update', this.dialogUpdateHandler)
				.off('dialoguesModel/clearAllCounters', this.dialogReadAllCountersHandler)
				.off('counterModel/set', this.counter.setHandler)
				.off('counterModel/delete', this.counter.deleteHandler)
				.off('anchorModel/add', this.anchor.addHandler)
				.off('anchorModel/delete', this.anchor.deleteHandler)
				.off('anchorModel/deleteMany', this.anchor.deleteManyHandler)
				.off('folderPinModel/add', this.folderPin.addHandler)
				.off('folderPinModel/delete', this.folderPin.deleteHandler)
				.off('folderPinModel/set', this.folderPin.setHandler)
			;
		}

		/**
		 * @param {MutationPayload<RecentAddData|RecentUpdateData>} payload
		 * @return {boolean}
		 */
		#isFirstPageByTabAction(payload)
		{
			return payload?.actionName === 'setFirstPageByTab';
		}

		/**
		 * @param {Array<{fields: Partial<RecentModelState>}>} items
		 * @return {Array<RecentModelState>}
		 */
		#getFilteredRecentItems(items)
		{
			const filteredFieldsItem = this.#filterByCopilotCollection(items, (item) => item.fields?.id);

			return filteredFieldsItem
				.map((fieldItem) => this.storeManager.store.getters['recentModel/getById'](fieldItem.fields.id))
				.filter(Boolean);
		}

		/**
		 * @param {MutationPayload<RecentAddData|RecentUpdateData>} payload
		 * @return {Array<RecentModelState>|null}
		 */
		#validateAndGetRecentItems(payload)
		{
			if (this.#isFirstPageByTabAction(payload))
			{
				this.logger.log('validateAndGetRecentItems: skip by setFirstPageByTab action');

				return null;
			}

			const recentItemList = payload?.data?.recentItemList;
			if (!Type.isArray(recentItemList) || recentItemList.length === 0)
			{
				this.logger.warn('validateAndGetRecentItems:recentItemList is empty or invalid', recentItemList);

				return null;
			}

			const recentItems = this.#getFilteredRecentItems(recentItemList);
			if (recentItems.length === 0)
			{
				this.logger.log('validateAndGetRecentItems: no copilot items found after filtering');

				return null;
			}

			return recentItems;
		}

		/**
		 * @param {MutationPayload<RecentAddData>} payload
		 * @void
		 */
		recentAddHandler = ({ payload }) => {
			this.logger.log('recentAddHandler', payload);

			const recentItems = this.#validateAndGetRecentItems(payload);
			if (!recentItems)
			{
				return;
			}

			this.#updateItems(recentItems);
			// the add mutation only fires for records new to the model, and the items are already
			// filtered by the tab collection: a chat appeared in the tab set
			this.recentLocator.get('render')?.markCompositionChanged();
		};

		/**
		 * @param {MutationPayload<RecentUpdateData>} payload
		 * @void
		 */
		recentUpdateHandler = ({ payload }) => {
			this.logger.log('recentUpdateHandler', payload);

			const recentItems = this.#validateAndGetRecentItems(payload);
			if (!recentItems)
			{
				return;
			}

			this.#updateItems(recentItems);
		};

		/**
		 * @param {MutationPayload<RecentStoreNestedIdCollectionData>} payload
		 * @void
		 */
		recentFirstPageHandler = ({ payload }) => {
			this.logger.log('recentFirstPageHandler', payload);

			if ((payload?.data.parentChatId ?? ROOT_PARENT_CHAT_ID) !== ROOT_PARENT_CHAT_ID)
			{
				this.logger.log('recentFirstPageHandler: skipping nested chat update');

				return;
			}

			if (payload?.data.recentSection !== RecentTab.copilot)
			{
				this.logger.log('recentFirstPageHandler: recentSection is not copilot, skipping');

				return;
			}

			this.#renderFirstPage();
		};

		/**
		 * The first page of the tab, ordered by the pin set of the folder behind it while the list
		 * has a folder-scoped source of the pin.
		 */
		#renderFirstPage()
		{
			const idCollection = this.storeManager.store.getters['recentModel/getCopilotIdCollection']();
			// the page query is called directly: recentModel/getCopilotFirstPage is shared with the
			// selectors, which stay on the general pin flag
			const firstPageItems = this.storeManager.store.getters['recentModel/getFirstPageByIdCollection'](
				idCollection,
				createFolderPinSorter(this.recentLocator),
			);
			if (firstPageItems.length === 0)
			{
				this.logger.log('#renderFirstPage: firstPageItems is empty');
			}

			this.recentLocator.get('render').setItems(firstPageItems);
			void this.recentLocator.get('render').renderInstant();
		}

		/**
		 * @param {MutationPayload<RecentDeleteData>} payload
		 * @void
		 */
		recentDeleteHandler = ({ payload }) => {
			this.logger.log('recentDeleteHandler', payload);
			const itemId = payload?.data?.id;
			if (!itemId)
			{
				this.logger.log('recentDeleteHandler: recent id is invalid:', payload);

				return;
			}

			this.recentLocator.get('render').deleteItems([{ id: itemId }]);
		};

		/**
		 * @param {MutationPayload<RecentDeleteFromNestedIdCollectionData>} payload
		 */
		recentDeleteFromIdCollectionHandler = ({ payload }) => {
			this.logger.log('recentDeleteFromIdCollectionHandler', payload);

			const hideActions = ['hideByRecentConfigTabs'];
			if (!hideActions.includes(payload.actionName))
			{
				return;
			}

			const relevantSections = [RecentTab.chat, RecentTab.copilot];
			if (
				(payload.data?.parentChatId ?? ROOT_PARENT_CHAT_ID) !== ROOT_PARENT_CHAT_ID
				|| !relevantSections.includes(payload.data?.recentSection)
			)
			{
				return;
			}

			const itemId = payload?.data?.id;
			if (!itemId)
			{
				this.logger.log('recentDeleteFromIdCollectionHandler: recent id is invalid:', payload);

				return;
			}

			if (!this.recentLocator.has('render'))
			{
				this.logger.log('recentDeleteFromIdCollectionHandler: render service is not defined, skipping', itemId);

				return;
			}

			if (!this.recentLocator.get('render').hasItemPending(itemId))
			{
				this.logger.log('recentDeleteFromIdCollectionHandler: deleting an item not from the Copilot tab, skipping', itemId);

				return;
			}

			this.recentLocator.get('render').deleteItems([{ id: itemId }]);
		};

		/**
		 * @param {MutationPayload<DialoguesUpdateData|DialoguesAddData>} payload
		 */
		dialogUpdateHandler = ({ payload }) => {
			this.logger.log('dialogUpdateHandler', payload);
			const dialogId = payload.data.dialogId;

			const isCopilotItems = this.#filterByCopilotCollection([{ id: dialogId }], (item) => item.id).length > 0;
			if (!isCopilotItems)
			{
				this.logger.warn('dialogUpdateHandler: dialog updating an item not from the Copilot tab, skipping');

				return;
			}

			const recentItem = this.storeManager.store.getters['recentModel/getById'](String(dialogId));
			if (recentItem)
			{
				this.#updateItems([recentItem]);
			}
		};

		/**
		 * @param {MutationPayload<DialoguesClearAllCountersData, DialoguesClearAllCountersActions>} payload
		 */
		dialogReadAllCountersHandler = ({ payload }) => {
			this.logger.log('dialogReadAllCountersHandler', payload);
			const dialogIdList = payload.data.affectedDialogs;

			if (!Type.isArrayFilled(dialogIdList))
			{
				this.logger.warn('dialogReadAllCountersHandler: affectedDialogs is empty, skipping');

				return;
			}

			const recentIdList = dialogIdList.map((id) => ({ id }));
			const copilotRecentItemList = this.#filterByCopilotCollection(recentIdList, (item) => item.id);
			if (!Type.isArrayFilled(copilotRecentItemList))
			{
				this.logger.warn('dialogReadAllCountersHandler: update recent list after filtering is empty, skipping');

				return;
			}

			const recentItemList = copilotRecentItemList
				.map((item) => this.storeManager.store.getters['recentModel/getById'](String(item.id)))
				.filter(Boolean);

			this.#updateItems(recentItemList);
		};

		/**
		 * @param {Array<RecentModelState>} items
		 */
		#updateItems(items)
		{
			this.recentLocator.get('render').upsertItems(items);
		}

		/**
		 * @param {Array<object>} items
		 * @param {function(any): string|number} [idExtractor]
		 * @return {Array<object>}
		 */
		#filterByCopilotCollection(items, idExtractor = (item) => item.fields?.id)
		{
			if (!Type.isArrayFilled(items))
			{
				return [];
			}

			const copilotCollection = this.storeManager.store.getters['recentModel/getCopilotIdCollection']();

			return items.filter((item) => {
				const id = idExtractor(item);

				return id && copilotCollection.has(id);
			});
		}
	}

	module.exports = CopilotVuexService;
});
