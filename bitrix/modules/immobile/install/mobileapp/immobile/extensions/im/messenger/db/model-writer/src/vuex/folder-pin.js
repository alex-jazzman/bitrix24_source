/**
 * @module im/messenger/db/model-writer/src/vuex/folder-pin
 */
jn.define('im/messenger/db/model-writer/src/vuex/folder-pin', (require, exports, module) => {
	const { Writer } = require('im/messenger/db/model-writer/vuex/writer');

	const { getLoggerWithContext } = require('im/messenger/lib/logger');
	const logger = getLoggerWithContext('writer--folder-pin', 'FolderPinWriter');

	// The `set` mutation is shared by two sources: the pin set of a server page, which has to be
	// saved, and the restore from the local database, which must not be written back.
	const SET_SAVE_ACTIONS = new Set([
		'set',
	]);

	class FolderPinWriter extends Writer
	{
		initRouters()
		{
			super.initRouters();

			this.setRouter = this.setRouter.bind(this);
		}

		subscribeEvents()
		{
			this.storeManager
				.on('folderPinModel/set', this.setRouter)
				.on('folderPinModel/add', this.addRouter)
				.on('folderPinModel/delete', this.deleteRouter)
			;
		}

		unsubscribeEvents()
		{
			this.storeManager
				.off('folderPinModel/set', this.setRouter)
				.off('folderPinModel/add', this.addRouter)
				.off('folderPinModel/delete', this.deleteRouter)
			;
		}

		/**
		 * @param {MutationPayload<FolderPinSetData>} mutation.payload
		 */
		setRouter(mutation)
		{
			if (this.checkIsValidMutation(mutation) === false)
			{
				return;
			}

			if (!SET_SAVE_ACTIONS.has(mutation.payload.actionName))
			{
				return;
			}

			const { folderId, chatIds } = mutation.payload.data || {};

			this.repository.folderPin.saveChatIds(folderId, chatIds)
				.catch((error) => {
					logger.error(error);
				});
		}

		/**
		 * @param {MutationPayload<FolderPinPairData>} mutation.payload
		 */
		addRouter(mutation)
		{
			if (this.checkIsValidMutation(mutation) === false)
			{
				return;
			}

			const { folderId, chatId } = mutation.payload.data || {};

			this.repository.folderPin.addChatId(folderId, chatId)
				.catch((error) => {
					logger.error(error);
				});
		}

		/**
		 * @param {MutationPayload<FolderPinPairData>} mutation.payload
		 */
		deleteRouter(mutation)
		{
			if (this.checkIsValidMutation(mutation) === false)
			{
				return;
			}

			const { folderId, chatId } = mutation.payload.data || {};

			this.repository.folderPin.deleteChatId(folderId, chatId)
				.catch((error) => {
					logger.error(error);
				});
		}
	}

	module.exports = {
		FolderPinWriter,
	};
});
