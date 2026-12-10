/**
 * @module im/messenger/controller/recent/service/vuex/lib/handlers/folder-pin
 */
jn.define('im/messenger/controller/recent/service/vuex/lib/handlers/folder-pin', (require, exports, module) => {
	const { Type } = require('type');
	const { unique } = require('utils/array');
	const { ROOT_PARENT_CHAT_ID } = require('im/messenger/const');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const {
		isOwnFolderPinMutation,
		resolveFolderPinScope,
	} = require('im/messenger/controller/recent/service/lib/folder-pin');

	/**
	 * Redraws the rows whose pin has changed, and none of the others. A pin moves one row between the
	 * pinned block and the general part; what the tab holds it does not change, so the pages already
	 * loaded and the loading row under them stay on the screen. The native list carries the row over
	 * itself: the block, the icon and the swipe action of a row are read from the set of the folder
	 * at the moment it is converted.
	 *
	 * Shaped after the handlers of the counters and the anchors and used the same way: a mutation of
	 * a neighbouring model becomes an update of the rows of this tab.
	 */
	class FolderPinMutationHandler
	{
		/**
		 * @param {RecentLocator} recentLocator
		 * @param {Logger} logger
		 * @param {{recentSection?: SectionRecentValue}} [options] recentSection is set by a tab whose
		 *   id is not resolvable to a section by itself, e.g. a folder addressed by its numeric id
		 */
		constructor(recentLocator, logger, options = {})
		{
			/**
			 * @private
			 * @type {RecentLocator}
			 */
			this.recentLocator = recentLocator;
			/**
			 * @private
			 * @type {Logger}
			 */
			this.logger = logger;
			/**
			 * @private
			 * @type {MessengerCoreStore}
			 */
			this.store = serviceLocator.get('core').getStore();
			/**
			 * @private
			 * @type {?SectionRecentValue}
			 */
			this.recentSection = options.recentSection ?? null;
		}

		/**
		 * @param {MutationPayload<FolderPinPairData>} payload
		 */
		addHandler = ({ payload }) => {
			this.#redrawChat(payload);
		};

		/**
		 * @param {MutationPayload<FolderPinPairData>} payload
		 */
		deleteHandler = ({ payload }) => {
			this.#redrawChat(payload);
		};

		/**
		 * The whole set is replaced right before a first page of the server and on a restore from the
		 * local database. The rows that may change their block are the chats of the new set and the
		 * rows already drawn; the render drops the ones that describe the same state as the screen.
		 *
		 * No immediate pass is asked for: the first page following the new set replaces the queue
		 * anyway, and a restore from the database reaches the screen with the next tick of the worker.
		 *
		 * @param {MutationPayload<FolderPinSetData>} payload
		 */
		setHandler = ({ payload }) => {
			if (!this.#isOwnMutation(payload))
			{
				return;
			}

			this.logger.log('folderPinSetHandler', payload);

			const render = this.recentLocator.get('render');
			const idsToRedraw = new Set(this.#toDialogIds(payload?.data?.chatIds));
			this.#getIdCollection().forEach((id) => {
				if (render.hasItemRendered(id))
				{
					idsToRedraw.add(id);
				}
			});

			this.#upsertRows([...idsToRedraw]);
		};

		/**
		 * @param {MutationPayload<FolderPinPairData>} payload
		 */
		#redrawChat(payload)
		{
			if (!this.#isOwnMutation(payload))
			{
				return;
			}

			this.logger.log('folderPinChatHandler', payload);

			if (!this.#upsertRows(this.#toDialogIds([payload?.data?.chatId])))
			{
				return;
			}

			// a pin made on another device is a live external event: it reaches the screen through an
			// open coalescing scope, the way the swipe of the list does
			void this.recentLocator.get('render').renderInstant({ force: true });
		}

		/**
		 * Whether the mutation belongs to the folder this list is drawn by. A list that reads the
		 * general pin flag of a row and a list standing in another folder both answer no.
		 *
		 * @param {MutationPayload<FolderPinPairData|FolderPinSetData>} payload
		 * @return {boolean}
		 */
		#isOwnMutation(payload)
		{
			if (!this.recentLocator.has('render'))
			{
				return false;
			}

			return isOwnFolderPinMutation(resolveFolderPinScope(this.recentLocator), payload);
		}

		/**
		 * The set of a folder is keyed by chatId while a row is addressed by dialogId, so the key is
		 * resolved through the dialog, the way the composite folder tab resolves it.
		 *
		 * @param {Array<number>} [chatIds]
		 * @return {Array<string>}
		 */
		#toDialogIds(chatIds)
		{
			if (!Type.isArrayFilled(chatIds))
			{
				return [];
			}

			return unique(chatIds.filter(Boolean))
				.map((chatId) => this.store.getters['dialoguesModel/getByChatId'](chatId)?.dialogId)
				.filter(Boolean)
				.map(String)
			;
		}

		/**
		 * Puts the rows of the tab into the render queue. A chat outside the collection of the tab is
		 * left alone: a pin is no reason to bring a row the tab does not hold - or the filter has
		 * hidden - onto the screen.
		 *
		 * @param {Array<string>} dialogIds
		 * @return {boolean} whether anything was put in the queue
		 */
		#upsertRows(dialogIds)
		{
			const collection = this.#getIdCollection();
			const items = dialogIds
				.filter((id) => collection.has(id))
				.map((id) => this.store.getters['recentModel/getById'](id))
				.filter(Boolean)
			;

			if (!Type.isArrayFilled(items))
			{
				return false;
			}

			this.recentLocator.get('render').upsertItems(items);

			return true;
		}

		/**
		 * @return {Set<string>}
		 */
		#getIdCollection()
		{
			return this.store.getters['recentModel/getIdCollection'](
				this.recentLocator.get('id'),
				ROOT_PARENT_CHAT_ID,
				this.recentSection,
			);
		}
	}

	module.exports = { FolderPinMutationHandler };
});
