/**
 * @module im/messenger/provider/data/chat/deleter
 */
jn.define('im/messenger/provider/data/chat/deleter', (require, exports, module) => {
	const { BaseDataProvider } = require('im/messenger/provider/data/base');
	const { ChatGetter } = require('im/messenger/provider/data/chat/getter');
	const { DialogHelper } = require('im/messenger/lib/helper');

	/**
	 * @class ChatDeleter
	 */
	class ChatDeleter extends BaseDataProvider
	{
		constructor()
		{
			super();
			this.chatGetter = new ChatGetter();
		}

		/**
		 * @param {number|string} dialogId
		 */
		async deleteByDialogId(dialogId)
		{
			const chatDataResult = await this.chatGetter.getByDialogId(dialogId);
			if (!chatDataResult.hasData())
			{
				return;
			}

			await this.#deleteFromModel(chatDataResult.getData());

			await this.#deleteFromDatabase(chatDataResult.getData());

			await this.#deleteDraft(chatDataResult.getData());
		}

		/**
		 * @param {number} chatId
		 */
		async deleteByChatId(chatId)
		{
			const chatDataResult = await this.chatGetter.getByChatId(chatId);
			if (!chatDataResult.hasData())
			{
				return;
			}

			await this.#deleteFromModel(chatDataResult.getData());

			await this.#deleteFromDatabase(chatDataResult.getData());

			await this.#deleteDraft(chatDataResult.getData());
		}

		/**
		 * @param {DialogId} dialogId
		 */
		async deleteFromModelByDialogId(dialogId)
		{
			const chatDataResult = await this.chatGetter.getByDialogId(dialogId);
			if (!chatDataResult.hasData())
			{
				return;
			}

			await this.#deleteFromModel(chatDataResult.getData());
		}

		/**
		 * @param {number} chatId
		 */
		async deleteFromModelByChatId(chatId)
		{
			const chatDataResult = await this.chatGetter.getByChatId(chatId);
			if (!chatDataResult.hasData())
			{
				return;
			}

			await this.#deleteFromModel(chatDataResult.getData());
		}

		/**
		 * @param {DialogId} dialogId
		 */
		async deleteFromDatabaseByDialogId(dialogId)
		{
			const chatDataResult = await this.chatGetter.getByDialogId(dialogId);
			if (!chatDataResult.hasData())
			{
				return;
			}

			await this.#deleteFromDatabase(chatDataResult.getData());

			await this.#deleteDraftOfChatDroppedFromDatabase(chatDataResult.getData());
		}

		/**
		 * @param {number} chatId
		 */
		async deleteFromDatabaseByChatId(chatId)
		{
			const chatDataResult = await this.chatGetter.getByChatId(chatId);
			if (!chatDataResult.hasData())
			{
				return;
			}

			await this.#deleteFromDatabase(chatDataResult.getData());

			await this.#deleteDraftOfChatDroppedFromDatabase(chatDataResult.getData());
		}

		/**
		 * @param {DialoguesModelState} chatData
		 */
		async #deleteFromModel(chatData)
		{
			const { dialogId, chatId } = chatData;

			// by dialogId
			await this.store.dispatch('dialoguesModel/deleteFromModel', { dialogId });
			// await this.store.dispatch('recentModel/deleteFromModel', { id: dialogId });

			// by chatId
			await this.store.dispatch('filesModel/deleteByChatId', { chatId });
			await this.store.dispatch('filesModel/transcriptModel/deleteByChatId', { chatId });
			await this.store.dispatch('messagesModel/reactionsModel/deleteByChatId', { chatId });
			await this.store.dispatch('messagesModel/pinModel/deleteMessagesByChatId', { chatId });
			await this.store.dispatch('messagesModel/personalPinModel/deleteMessagesByChatId', { chatId });
			await this.store.dispatch('messagesModel/voteModel/deleteByChatId', { chatId });

			await this.store.dispatch('messagesModel/deleteByChatId', { chatId });
			await this.store.dispatch('sidebarModel/delete', { dialogId, chatId });
			await this.store.dispatch('counterModel/delete', { chatIdList: [chatId] });
		}

		/**
		 *
		 * @param {DialoguesModelState} chatData
		 */
		async #deleteFromDatabase(chatData)
		{
			const { dialogId, chatId } = chatData;

			// by dialogId
			await this.repository.dialog.deleteById(dialogId);
			// await this.repository.recent.deleteById(dialogId);
			await this.repository.copilot.deleteByIdList([dialogId]);

			// by chatId
			await this.repository.reaction.deleteByChatId(chatId);
			await this.repository.file.deleteByChatId(chatId);
			await this.repository.transcript.deleteByChatId(chatId);
			await this.repository.pinMessage.deleteByChatId(chatId);
			await this.repository.personalPinMessage.deleteByChatId(chatId);
			await this.repository.tempMessage.deleteByChatId(chatId);
			await this.repository.vote.deleteByChatId(chatId);

			await this.repository.message.deleteByChatId(chatId);

			await this.repository.comment.deleteByParentChatId(chatId);
			// the deleted chat can be a discussion of its own, and its row keeps that chat in
			// commentChatId, so the delete by parent alone would leave the relation behind
			await this.repository.comment.deleteByCommentChatId(chatId);
			await this.repository.counter.deleteByChatIdList([chatId])
		}

		/**
		 * Dropping the chat from the database alone is how leaving a channel goes: ChatDeletionManager
		 * sends the whole channel family that way, and the cascade of the model is not run at all.
		 * Only an open channel is still reachable afterwards - it stays in the model as a guest and
		 * keeps its place in the "Channels" section - so only its draft is kept. The row of that draft
		 * is kept away by the role of the guest, see isChatOutsideDraftRow of the model of the recent
		 * list, and not by hideRecentSections: the mark of the hiding goes with the next message of the
		 * channel. A closed channel is gone for the user: a draft left there would hold a row nothing
		 * can take off any more, because no emptied draft can ever arrive from a chat that cannot be
		 * opened.
		 *
		 * @param {DialoguesModelState} chatData
		 */
		async #deleteDraftOfChatDroppedFromDatabase(chatData)
		{
			if (DialogHelper.createByModel(chatData)?.isOpenChannel === true)
			{
				return;
			}

			await this.#deleteDraft(chatData);
		}

		/**
		 * The draft goes where the chat goes, and nowhere else: it is the text the user typed and
		 * never sent, so a chat that stays must keep it.
		 * Left behind after a real delete, the draft would hold a row of the recent list against
		 * convergence and be offered back to the user the moment a chat of the same dialogId
		 * appears again, so both halves of it go at once and never one without the other - the model
		 * and the database would otherwise tell different stories until the next start. That holds
		 * for the drop from the database too: the draft is one piece of data, not a layer of one.
		 *
		 * @param {DialoguesModelState} chatData
		 */
		async #deleteDraft(chatData)
		{
			const { dialogId } = chatData;

			await this.store.dispatch('draftModel/delete', { dialogId });

			await this.repository.draft.deleteById(dialogId);
		}
	}

	module.exports = { ChatDeleter };
});
