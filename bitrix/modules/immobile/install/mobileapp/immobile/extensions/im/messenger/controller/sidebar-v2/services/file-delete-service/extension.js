/**
 * @module im/messenger/controller/sidebar-v2/services/file-delete-service
 */
jn.define('im/messenger/controller/sidebar-v2/services/file-delete-service', (require, exports, module) => {
	const { PerfPoint } = require('debug/prism');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { DiskService } = require('im/messenger/provider/services/disk');

	const { getLogger } = require('im/messenger/lib/logger');
	const logger = getLogger('SidebarV2--file-delete-service');

	/**
	 * Removal of a file behind a row of a sidebar tab: the server answers first, the local collection
	 * is corrected after it. The order is deliberate - a row dropped ahead of the answer would leave
	 * the list telling a lie about the chat whenever the server refuses.
	 *
	 * @class SidebarFileDeleteService
	 */
	class SidebarFileDeleteService
	{
		constructor()
		{
			/** @type {MessengerCoreStore} */
			this.store = serviceLocator.get('core').getStore();
			this.diskService = new DiskService();
		}

		/**
		 * @param {object} params
		 * @param {number|string} params.chatId
		 * @param {number|string} params.sidebarFileId id of the record of the tab, the key of the collection
		 * @param {number|string} params.fileId id of the file behind that record
		 * @returns {Promise}
		 */
		async delete({ chatId, sidebarFileId, fileId })
		{
			// The two waits of the tap live here and not in the caller: the caller reaches this method
			// from the callback of the confirmation, so the wait for the person is already behind us and
			// stays out of the sample. Both waits follow one irreversible action whose delay the person
			// watches in the list, so the answer of the server and the redraw of the rows are told apart.
			const point = new PerfPoint('IM Sidebar Delete File', `chat ${chatId}`).start();

			try
			{
				try
				{
					point.startPoint('Server Delete');
					await this.diskService.delete({ chatId, fileId });
					point.endPoint('Server Delete', { status: 'ok' });
				}
				catch (error)
				{
					point.endPoint('Server Delete', { status: 'error' });
					logger.error('delete:', error, { chatId, sidebarFileId, fileId });

					throw error;
				}

				// The action of the model keeps to numbers and leaves silently on anything else, while these
				// ids come out of a REST payload. An id that converts to no number would leave the row of an
				// already removed file on the screen, so it is named a failure rather than passed for success.
				const collectionChatId = Number(chatId);
				const collectionItemId = Number(sidebarFileId);

				if (!Number.isFinite(collectionChatId) || !Number.isFinite(collectionItemId))
				{
					throw new Error(
						`${this.constructor.name}.delete: chatId=${chatId}, id=${sidebarFileId} are not numbers`,
					);
				}

				point.startPoint('Apply To List');
				await this.store.dispatch('sidebarModel/sidebarFilesModel/delete', {
					chatId: collectionChatId,
					id: collectionItemId,
					fileId,
				});
				point.endPoint('Apply To List');
			}
			finally
			{
				// A throw out of the correction of the list leaves its phase open, and `endPoint` of a
				// phase already closed does nothing, so this one key closes the only phase that a branch
				// getting here can have left running.
				point.endPoint('Apply To List', { status: 'error' });
				point.end();
			}
		}
	}

	module.exports = { SidebarFileDeleteService };
});
