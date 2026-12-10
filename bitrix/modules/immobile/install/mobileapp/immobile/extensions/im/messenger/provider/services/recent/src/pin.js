/**
 * @module im/messenger/provider/services/recent/pin
 */
jn.define('im/messenger/provider/services/recent/pin', (require, exports, module) => {
	const { Type } = require('type');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { Runtime } = require('runtime');
	const { Logger } = require('im/messenger/lib/logger');

	const { RecentRest } = require('im/messenger/provider/rest');
	const { showPinLimitAlert } = require('im/messenger/provider/services/recent/pin-limit');

	/** @type {PinLimitPhraseCodes} */
	const PIN_LIMIT_PHRASES = Object.freeze({
		general: 'IMMOBILE_MESSENGER_PROVIDER_SERVICES_RECENT_ERROR_MAX_PINNED_V2',
		folder: 'IMMOBILE_MESSENGER_PROVIDER_SERVICES_RECENT_ERROR_MAX_PINNED_IN_FOLDER',
		project: 'IMMOBILE_MESSENGER_PROVIDER_SERVICES_RECENT_ERROR_MAX_PINNED_IN_PROJECT',
	});

	/**
	 * @class PinService
	 */
	class PinService
	{
		/**
		 * @constructor
		 * @param {object} store
		 */
		constructor()
		{
			this.store = serviceLocator.get('core').getStore();
			this.sendPinRequestDebounced = Runtime.debounce(this.sendPinRequest, 500);
			this.sendUnpinRequestDebounced = Runtime.debounce(this.sendUnpinRequest, 500);
		}

		/**
		 * @param {DialogId} dialogId
		 * @param {?number} [folderId]
		 */
		pinChat(dialogId, folderId = null)
		{
			Logger.log(`${this.constructor.name}.pinChat dialogId:`, dialogId, 'folderId:', folderId);
			this.#updatePinInScope(dialogId, folderId, true);

			this.sendPinRequestDebounced(dialogId, folderId);
		}

		/**
		 * @param {DialogId} dialogId
		 * @param {?number} [folderId]
		 */
		unpinChat(dialogId, folderId = null)
		{
			Logger.log(`${this.constructor.name}.unpinChat dialogId:`, dialogId, 'folderId:', folderId);
			this.#updatePinInScope(dialogId, folderId, false);

			this.sendUnpinRequestDebounced(dialogId, folderId);
		}

		/**
		 * @desc Send request with call method
		 * @param {DialogId} dialogId
		 * @param {?number} [folderId]
		 */
		async sendPinRequest(dialogId, folderId = null)
		{
			RecentRest.pinChat(dialogId, folderId)
				.catch((error) => {
					Logger.error(`${this.constructor.name}.sendPinRequest error:`, error);

					showPinLimitAlert(error, PIN_LIMIT_PHRASES);

					this.#updatePinInScope(dialogId, folderId, false);
				})
			;
		}

		/**
		 * @desc Send request with call method
		 * @param {string} dialogId
		 * @param {?number} [folderId]
		 */
		async sendUnpinRequest(dialogId, folderId = null)
		{
			RecentRest.unpinChat(dialogId, folderId)
				.catch((error) => {
					Logger.error(`${this.constructor.name}.sendUnpinRequest error:`, error);

					this.#updatePinInScope(dialogId, folderId, true);
				})
			;
		}

		/**
		 * Writes the pin inside the scope the caller named: the pin set of that folder, or the
		 * general flag of the row when no folder was named. A rollback goes through the same call
		 * with the same folder, so a failed request takes the pin back from the very state it marked.
		 *
		 * The caller resolves the folder through the folder pin factory of its list, and that factory
		 * is the single place asking whether pins of the portal are scoped by folder at all: without
		 * such a source it hands out no folder, and the write stays what it is today.
		 *
		 * @param {DialogId} dialogId
		 * @param {?number} folderId
		 * @param {boolean} pinned
		 */
		#updatePinInScope(dialogId, folderId, pinned)
		{
			if (!Type.isNumber(folderId))
			{
				this.store.dispatch('recentModel/set', [{
					id: dialogId,
					pinned,
				}]);

				return;
			}

			const chatId = this.store.getters['dialoguesModel/getById'](dialogId)?.chatId;
			if (!Type.isNumber(chatId) || chatId === 0)
			{
				// a row with no chat of its own is no member of a folder
				return;
			}

			this.store.dispatch(pinned ? 'folderPinModel/add' : 'folderPinModel/delete', { folderId, chatId });
		}
	}

	module.exports = {
		PinService,
	};
});
