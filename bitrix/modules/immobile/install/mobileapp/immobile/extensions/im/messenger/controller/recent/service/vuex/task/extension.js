/**
 * @module im/messenger/controller/recent/service/vuex/task
 */
jn.define('im/messenger/controller/recent/service/vuex/task', (require, exports, module) => {
	const { Type } = require('type');
	const { NavigationTabId, RecentTab, ROOT_PARENT_CHAT_ID } = require('im/messenger/const');
	const { BaseRecentService } = require('im/messenger/controller/recent/service/base');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { AnchorMutationHandler } = require('im/messenger/controller/recent/service/vuex/lib/handlers/anchor');
	const { CounterMutationHandler } = require('im/messenger/controller/recent/service/vuex/lib/handlers/counter');
	const { FolderPinMutationHandler } = require('im/messenger/controller/recent/service/vuex/lib/handlers/folder-pin');
	const { RecentFilteredSync } = require('im/messenger/controller/recent/service/vuex/lib/sync/filter');
	const { createFolderPinSorter } = require('im/messenger/controller/recent/service/lib/folder-pin');
	const { isOnline } = require('device/connection');

	/**
	 * @implements {IVuexService}
	 * @class TaskVuexService
	 */
	class TaskVuexService extends BaseRecentService
	{
		onInit()
		{
			this.logger.log('onInit');

			this.anchor = new AnchorMutationHandler(this.recentLocator, this.logger);
			this.counter = new CounterMutationHandler(this.recentLocator, this.logger);
			this.folderPin = new FolderPinMutationHandler(this.recentLocator, this.logger);
			this.recentFilteredSync = new RecentFilteredSync(this.recentLocator, this.logger);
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
			this.recentFilteredSync.subscribeStoreMutation();
			this.storeManager
				.on('recentModel/add', this.recentAddHandler)
				.on('recentModel/update', this.recentUpdateHandler)
				.on('recentModel/delete', this.recentDeleteHandler)
				.on('recentModel/storeNestedIdCollection', this.recentFirstPageHandler)
				.on('recentModel/deleteFromNestedIdCollection', this.recentDeleteFromIdCollectionHandler)
				.on('recentModel/recentFilteredModel/setCurrentFilter', this.filterChangeHandler)
				.on('recentModel/recentFilteredModel/setIdCollection', this.filteredIdCollectionChangeHandler)
				.on('recentModel/recentFilteredModel/clearIdCollection', this.filteredIdCollectionChangeHandler)
				.on('dialoguesModel/add', this.dialogUpdateHandler)
				.on('dialoguesModel/update', this.dialogUpdateHandler)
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
			this.recentFilteredSync.unsubscribeStoreMutation();
			this.storeManager
				.off('recentModel/add', this.recentAddHandler)
				.off('recentModel/update', this.recentUpdateHandler)
				.off('recentModel/delete', this.recentDeleteHandler)
				.off('recentModel/storeNestedIdCollection', this.recentFirstPageHandler)
				.off('recentModel/deleteFromNestedIdCollection', this.recentDeleteFromIdCollectionHandler)
				.off('recentModel/recentFilteredModel/setCurrentFilter', this.filterChangeHandler)
				.off('recentModel/recentFilteredModel/setIdCollection', this.filteredIdCollectionChangeHandler)
				.off('recentModel/recentFilteredModel/setIdCollection', this.filteredIdCollectionChangeHandler)
				.off('recentModel/recentFilteredModel/clearIdCollection', this.filteredIdCollectionChangeHandler)
				.off('dialoguesModel/add', this.dialogUpdateHandler)
				.off('dialoguesModel/update', this.dialogUpdateHandler)
				.off('dialoguesModel/clearAllCounters', this.dialogReadAllCountersHandler)
				.off('counterModel/set', this.counter.setHandler)
				.off('counterModel/delete', this.counter.deleteHandler)
				.off('anchorModel/add', this.anchor.addHandler)
				.off('anchorModel/delete', this.anchor.deleteHandler)
				.off('anchorModel/deleteMany', this.anchor.deleteManyHandler)
				.off('folderPinModel/add', this.folderPin.addHandler)
				.off('folderPinModel/delete', this.folderPin.deleteHandler)
				.off('folderPinModel/set', this.folderPin.setHandler)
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
			const filteredFieldsItem = this.#filterByTaskCollection(items, (item) => item.fields?.id);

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
				this.logger.log('validateAndGetRecentItems: no task items found after filtering');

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

			if (payload?.data.recentSection !== RecentTab.tasksTask)
			{
				this.logger.log('recentFirstPageHandler: recentSection is not tasksTask, skipping');

				return;
			}

			const firstPageItems = this.#getFirstPageItems();
			if (firstPageItems.length === 0)
			{
				this.logger.log('recentFirstPageHandler: firstPageItems is empty');
			}

			this.recentLocator.get('render').setItems(firstPageItems);
			void this.recentLocator.get('render').renderInstant();
		};

		/**
		 * @param {MutationPayload<RecentFilteredSetIdCollectionData>} payload
		 * @void
		 */
		filteredIdCollectionChangeHandler = ({ payload }) => {
			this.logger.log('filteredIdCollectionChangeHandler', payload);

			if (payload?.data?.tabId !== NavigationTabId.task)
			{
				this.logger.log('filteredIdCollectionChangeHandler: tab is not task, skipping');

				return;
			}

			this.#setFirstPageToRender();
		};

		/**
		 * @desc Puts the set in the render queue without an immediate pass: the delivery is kept, the
		 * immediacy is not. The immediate pass is added by the caller only when the user changed the
		 * filter, so under an active filter a live event reaches the screen on the next queue tick.
		 */
		#setFirstPageToRender()
		{
			this.recentLocator.get('render').setItems(this.#getFirstPageItems());
		}

		/**
		 * The first page of the tab, ordered by the pin set of the folder behind it while the list
		 * has a folder-scoped source of the pin. The page query of the model is called directly and
		 * not through recentModel/getTaskFirstPage: that getter is shared with the forward selector,
		 * which stays on the general pin flag.
		 *
		 * @return {Array<RecentModelState>}
		 */
		#getFirstPageItems()
		{
			const idCollection = this.storeManager.store.getters['recentModel/getTaskIdCollection']();

			return this.storeManager.store.getters['recentModel/getFirstPageByIdCollection'](
				idCollection,
				createFolderPinSorter(this.recentLocator),
			);
		}

		/**
		 * @return {boolean}
		 */
		#isFilterChangedBySelf()
		{
			if (!this.recentLocator.has('filter'))
			{
				return false;
			}

			return this.recentLocator.get('filter').consumeChangedBySelf();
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

			if (
				(payload.data?.parentChatId ?? ROOT_PARENT_CHAT_ID) !== ROOT_PARENT_CHAT_ID
				|| payload.data?.recentSection !== RecentTab.tasksTask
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
				this.logger.log('recentDeleteFromIdCollectionHandler: deleting an item not from the Task tab, skipping', itemId);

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
			const recentItem = this.storeManager.store.getters['recentModel/getById'](String(dialogId));

			this.#updateItems(recentItem ? [recentItem] : [{ id: String(dialogId) }]);
		};

		/**
		 * @param {MutationPayload<DialoguesClearAllCountersData, DialoguesClearAllCountersActions>} payload
		 */
		dialogReadAllCountersHandler({ payload })
		{
			this.logger.log('dialogReadAllCountersHandler', payload);
			const dialogIdList = payload.data.affectedDialogs;

			if (!Type.isArrayFilled(dialogIdList))
			{
				this.logger.warn('dialogReadAllCountersHandler: affectedDialogs is empty, skipping');

				return;
			}

			const items = dialogIdList.map((id) => {
				const recentItem = this.storeManager.store.getters['recentModel/getById'](String(id));

				return recentItem ?? { id: String(id) };
			});

			this.#updateItems(items);
		}

		/**
		 * @param {Array<RecentModelState>} items
		 */
		#updateItems(items)
		{
			if (!this.recentLocator.has('render'))
			{
				this.logger.error('#updateItems', 'render is not ready, skipping');

				return;
			}

			const collection = this.storeManager.store.getters['recentModel/getTaskIdCollection']();
			const render = this.recentLocator.get('render');
			const { toUpsert, toDelete } = this.#partitionItemsForUpdate(items, collection, render);

			if (Type.isArrayFilled(toUpsert))
			{
				render.upsertItems(toUpsert);
			}

			if (Type.isArrayFilled(toDelete))
			{
				render.deleteItems(toDelete);
			}
		}

		/**
		 * @param {Array<RecentModelState>} items
		 * @param {Set<string>} collection
		 * @param {IRenderService} render
		 * @returns {{ toUpsert: Array<RecentModelState>, toDelete: Array<RecentModelState> }}
		 */
		#partitionItemsForUpdate(items, collection, render)
		{
			const toUpsert = [];
			const toDelete = [];

			items.forEach((item) => {
				const id = String(item.id ?? item.dialogId ?? '');
				if (!Type.isStringFilled(id))
				{
					return;
				}

				if (collection.has(id))
				{
					toUpsert.push(item);
				}
				else if (render.hasItemPending(id))
				{
					toDelete.push({ id });
				}
			});

			return { toUpsert, toDelete };
		}

		/**
		 * @param {MutationPayload<{tabId: string, filterId: FilterId}, 'setCurrentFilter'>} payload
		 */
		filterChangeHandler = ({ payload }) => {
			this.logger.log('filterChangeHandler', payload);

			if (payload?.data?.tabId !== NavigationTabId.task)
			{
				this.logger.log('filterChangeHandler: tab is not task, skipping');

				return;
			}

			serviceLocator.get('messenger-header-manager').redrawRightButtonsIfNeeded(NavigationTabId.task);

			// the filtered item list is recalculated by the sync subscribed to this mutation before this handler
			if (this.#isFilterChangedBySelf())
			{
				this.#setFirstPageToRender();
				// an explicit filter change is a direct user action: the call goes through a scope
				void this.recentLocator.get('render').renderInstant({ force: true });
			}
		};

		/**
		 * @param {Array<object>} items
		 * @param {function(any): string|number} [idExtractor]
		 * @return {Array<object>}
		 */
		#filterByTaskCollection(items, idExtractor = (item) => item.fields?.id)
		{
			if (!Type.isArrayFilled(items))
			{
				return [];
			}

			const collection = this.storeManager.store.getters['recentModel/getTaskIdCollection']();

			return items.filter((item) => {
				const id = idExtractor(item);

				return id && collection.has(id);
			});
		}
	}

	module.exports = TaskVuexService;
});
