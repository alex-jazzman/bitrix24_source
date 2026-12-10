/**
 * @module im/messenger/provider/data/message/deleter
 */
jn.define('im/messenger/provider/data/message/deleter', (require, exports, module) => {
	const { BaseDataProvider } = require('im/messenger/provider/data/base');

	/**
	 * @class MessageDeleter
	 */
	class MessageDeleter extends BaseDataProvider
	{
		/**
		 * The database goes first: it rejects when the messages could not be deleted, and a model cleared
		 * ahead of it would show an empty chat whose history comes back with the next start. Nothing
		 * mirrors a delete of the whole chat from the model back into the rows, so the order costs nothing.
		 *
		 * @param {{ chatId: number, dialogId: DialogId }} chatData
		 */
		async deleteByChat(chatData)
		{
			await this.deleteFromDatabase(chatData);
			await this.deleteFromModel(chatData);
		}

		/**
		 * @param {{ chatId: number, dialogId: DialogId }} chatData
		 */
		async deleteFromModel(chatData)
		{
			const { dialogId, chatId } = chatData;

			// the chat survives the clear, and the files collection is global by file id: the ids a
			// message of another chat still shows stay, the same way the database keeps their rows
			await this.store.dispatch('filesModel/deleteByChatId', {
				chatId,
				keepFileIdList: this.store.getters['messagesModel/getFileIdListExceptChat'](chatId),
			});
			await this.store.dispatch('messagesModel/reactionsModel/deleteByChatId', { chatId });
			await this.store.dispatch('messagesModel/pinModel/deleteMessagesByChatId', { chatId });
			await this.store.dispatch('messagesModel/personalPinModel/deleteMessagesByChatId', { chatId });
			await this.store.dispatch('messagesModel/voteModel/deleteByChatId', { chatId });

			await this.store.dispatch('messagesModel/deleteByChatId', { chatId });
			await this.store.dispatch('sidebarModel/deleteTabsData', { dialogId, chatId });
		}

		/**
		 * @param {{ chatId: number, dialogId: DialogId }} chatData
		 */
		async deleteFromDatabase(chatData)
		{
			const { chatId } = chatData;

			await this.repository.reaction.deleteByChatId(chatId);
			await this.repository.pinMessage.deleteByChatId(chatId);
			await this.repository.personalPinMessage.deleteByChatId(chatId);
			await this.repository.tempMessage.deleteByChatId(chatId);
			await this.repository.vote.deleteByChatId(chatId);

			// the chat survives the clear, so the files it is credited with are dropped only when no
			// message of another chat shows them any more
			await this.repository.message.deleteByChatIdKeepingReferencedFiles(chatId);

			await this.repository.comment.deleteByParentChatId(chatId);
		}
	}

	module.exports = { MessageDeleter };
});
