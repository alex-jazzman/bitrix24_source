/**
 * @module im/messenger/controller/recent/service/base/base
 */
jn.define('im/messenger/controller/recent/service/base/base', (require, exports, module) => {
	const { getLoggerWithContext } = require('im/messenger/lib/logger');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { RecentEventType, RecentServiceName } = require('im/messenger/controller/recent/const');

	/**
	 * @implements Unsubscribable
	 * @template Tprops
	 * @abstract
	 * @class BaseRecentService
	 */
	class BaseRecentService
	{
		#serviceId;
		#isFolderModelSubscribed = false;

		/**
		 * @param {RecentLocator} recentLocator
		 * @param {string} serviceId
		 * @param {object} props
		 */
		constructor(recentLocator, serviceId, props)
		{
			this.#serviceId = serviceId;
			/**
			 * @type {RecentLocator}
			 */
			this.recentLocator = recentLocator;
			/** @type {Tprops} */
			this.props = props;
			this.logger = getLoggerWithContext(`recent-service--${serviceId}`, `${recentLocator.get('id')}-${recentLocator.get('parentChatId')} ${this.constructor.name}`);

			recentLocator.get('emitter')
				.once(RecentEventType.onInit, () => {
					this.logger.info('start init');
					this.onInit();
				})
			;
		}

		/**
		 * @abstract
		 */
		unsubscribeEvents()
		{
			if (this.#serviceId !== RecentServiceName.vuex || !this.#isFolderModelSubscribed)
			{
				return;
			}

			this.#isFolderModelSubscribed = false;
			serviceLocator.get('core').getStoreManager()
				.off('folderModel/add', this.#folderModelHandler)
				.off('folderModel/update', this.#folderModelHandler)
				.off('folderModel/delete', this.#folderModelHandler)
				.off('folderModel/setChats', this.#folderModelHandler)
				.off('folderModel/setState', this.#folderModelHandler)
			;
		}

		/**
		 * @abstract
		 */
		subscribeEvents()
		{
			if (this.#serviceId !== RecentServiceName.vuex || this.#isFolderModelSubscribed)
			{
				return;
			}

			this.#isFolderModelSubscribed = true;
			serviceLocator.get('core').getStoreManager()
				.on('folderModel/add', this.#folderModelHandler)
				.on('folderModel/update', this.#folderModelHandler)
				.on('folderModel/delete', this.#folderModelHandler)
				.on('folderModel/setChats', this.#folderModelHandler)
				.on('folderModel/setState', this.#folderModelHandler)
			;
		}

		/**
		 * @abstract
		 */
		onInit()
		{}

		/**
		 * Recreates every rendered content row after the folder rule set changes. A row resolves its
		 * effective mute only while it is built, and a rule may cover a descendant or a whole section,
		 * so repainting only the folder's direct chatIds would leave nested rows stale.
		 */
		#folderModelHandler = () => {
			if (!this.recentLocator.has('render'))
			{
				return;
			}

			const render = this.recentLocator.get('render');
			const getRecentById = serviceLocator.get('core').getStore().getters['recentModel/getById'];
			const recentItems = render.getItemList()
				.map((item) => getRecentById(item.id))
				.filter(Boolean)
			;

			if (recentItems.length === 0)
			{
				return;
			}

			render.upsertItems(recentItems, { skipCheckEquality: true });
		};
	}

	module.exports = { BaseRecentService };
});
