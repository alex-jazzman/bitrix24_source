/**
 * @module im/messenger/lib/thread-local-mark
 */
jn.define('im/messenger/lib/thread-local-mark', (require, exports, module) => {
	const { Type } = require('type');
	const { CacheNamespace, DialogType } = require('im/messenger/const');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { getLogger } = require('im/messenger/lib/logger');

	const logger = getLogger('lib--thread-local-mark');

	const STORAGE_ID = `${CacheNamespace}thread-local-mark`;
	const MARKS_KEY = 'marks';
	const MARK_LIMIT = 50;

	/**
	 * @desc The read-later mark of a chat without a recent row. The server keeps no mark for such a
	 * chat, so for a discussion the client mark is the only one there is (CONTRACT-UNREAD-01) and a
	 * restart of the application would otherwise turn the plate of the mark back into the plate of new
	 * messages. Kept in the key-value storage of the application, under the namespace of the user and
	 * the portal the rest of the client storage of the messenger uses, and only for as long as the
	 * unread it stands for - the read of the marked reply forgets it.
	 * @class ThreadLocalMarkStore
	 */
	class ThreadLocalMarkStore
	{
		/**
		 * @param {string} dialogId
		 * @param {number} messageId a zero forgets the mark
		 */
		static remember(dialogId, messageId)
		{
			const marks = readMarks();
			// written anew even when it stands already: the id then moves to the end of the storage and
			// the oldest mark, not the freshest one, is the one the limit below drops
			delete marks[dialogId];
			if (Type.isNumber(messageId) && messageId > 0)
			{
				marks[dialogId] = messageId;
			}

			writeMarks(marks);
		}

		/**
		 * @param {string} dialogId
		 */
		static forget(dialogId)
		{
			ThreadLocalMarkStore.remember(dialogId, 0);
		}

		/**
		 * @param {string} dialogId
		 * @return {number}
		 */
		static get(dialogId)
		{
			const messageId = readMarks()[dialogId];

			return Type.isNumber(messageId) && messageId > 0 ? messageId : 0;
		}

		/**
		 * @desc Puts a remembered mark back into the chat. The mark is dropped when the reply it points
		 * at is already read: the unread it stood for is gone and the plate would have nothing to mark.
		 * A chat that is not in the model yet keeps its mark in the storage - the restore comes again
		 * once the chat has arrived.
		 * @param {string} dialogId
		 * @return {Promise<boolean>} whether the mark reached the model
		 */
		static async restore(dialogId)
		{
			const messageId = ThreadLocalMarkStore.get(dialogId);
			if (messageId === 0)
			{
				return false;
			}

			const store = serviceLocator.get('core').getStore();
			const dialog = store.getters['dialoguesModel/getById'](dialogId);
			if (!dialog || dialog.type !== DialogType.comment)
			{
				return false;
			}

			if (dialog.lastReadId >= messageId)
			{
				ThreadLocalMarkStore.forget(dialogId);

				return false;
			}

			if (dialog.localMarkedId === messageId)
			{
				return false;
			}

			await store.dispatch('dialoguesModel/update', {
				dialogId,
				fields: { localMarkedId: messageId },
			});

			return true;
		}
	}

	/**
	 * @return {Record<string, number>}
	 */
	function readMarks()
	{
		const { marks } = getStorage().getObject(MARKS_KEY, { marks: {} });

		return Type.isPlainObject(marks) ? marks : {};
	}

	/**
	 * @param {Record<string, number>} marks
	 */
	function writeMarks(marks)
	{
		// a mark of a discussion the user never came back to has nothing to forget it, and the storage
		// of the application outlives any single session, so the oldest ones give way to the fresh one
		const dialogIds = Object.keys(marks);
		const keptIds = dialogIds.slice(Math.max(dialogIds.length - MARK_LIMIT, 0));
		if (keptIds.length !== dialogIds.length)
		{
			logger.log(`ThreadLocalMarkStore: ${dialogIds.length - keptIds.length} of the oldest marks are dropped by the limit`);
		}

		const kept = {};
		keptIds.forEach((dialogId) => {
			kept[dialogId] = marks[dialogId];
		});

		getStorage().setObject(MARKS_KEY, { marks: kept });
	}

	function getStorage()
	{
		// eslint-disable-next-line no-undef
		return Application.storageById(STORAGE_ID);
	}

	module.exports = { ThreadLocalMarkStore };
});
