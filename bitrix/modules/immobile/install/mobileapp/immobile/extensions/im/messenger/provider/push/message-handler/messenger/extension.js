/**
 * @module im/messenger/provider/push/message-handler/messenger
 */
jn.define('im/messenger/provider/push/message-handler/messenger', (require, exports, module) => {
	/* global ChatMessengerCommon */
	const { Type } = require('type');
	const { RecentDataConverter } = require('im/messenger/lib/converter/data/recent');
	const { BasePushMessageHandler } = require('im/messenger/provider/push/message-handler/base');

	/**
	 * @class MessengerPushMessageHandler
	 */
	class MessengerPushMessageHandler extends BasePushMessageHandler
	{
		/**
		 * @param {Array<MessengerPushEvent>} eventList
		 * @return {Array<MessengerPushEvent>}
		 */
		filterMessageEvents(eventList)
		{
			const verifiedEvents = [];
			for (const event of eventList)
			{
				if (event.command === 'message')
				{
					verifiedEvents.push(event);

					continue;
				}

				const helper = this.getHelper(event);

				if (helper.isLines())
				{
					continue;
				}

				if (!helper.isChatExist())
				{
					continue;
				}

				if (helper.isOpenChannelChat() && !helper.isUserInChat())
				{
					continue;
				}

				verifiedEvents.push(event);
			}

			return verifiedEvents;
		}

		/**
		 * @param {Array<{event: MessengerPushEvent, helper: PushHelper}>} items
		 * @return {Array<{
		 *   recentItem?: object,
		 *   parentChatId?: number,
		 *   sections?: Array<string>,
		 *   skipRecentUpdate?: true,
		 *   dialogId?: string,
		 *   ownMessage?: object,
		 *   lastActivityDate?: string,
		 * }>}
		 */
		prepareRecentItems(items)
		{
			/** @type {Map<string, object>} */
			const uniqueRecentItems = new Map();

			for (const { event, helper } of items)
			{
				const dialogId = String(helper.getDialogId());
				if (event.params.skipRecentUpdate === true)
				{
					uniqueRecentItems.set(dialogId, {
						skipRecentUpdate: true,
						dialogId,
						ownMessage: this.#prepareOwnMessage({ event, helper }),
						lastActivityDate: event.params.message.date,
					});

					continue;
				}

				const message = this.prepareRecentMessage({ event, helper });
				const parentChatId = helper.getParentChatId();
				const sections = helper.getRecentSections();

				const recentItem = RecentDataConverter.fromPushToModel({
					id: dialogId,
					chat: helper.getChat(),
					user: helper.getSender(),
					lines: event.params.lines, // undefined it's OK
					counter: event.params.counter,
					liked: false,
					lastActivityDate: event.params.message.date,
					dateMessage: event.params.message.date,
					message,
				});

				uniqueRecentItems.set(recentItem.id, { recentItem, parentChatId, sections });
			}

			return [...uniqueRecentItems.values()];
		}

		/**
		 * @param {Array<{
		 *   recentItem?: object,
		 *   parentChatId?: number,
		 *   sections?: Array<string>,
		 *   skipRecentUpdate?: true,
		 *   dialogId?: string,
		 *   ownMessage?: object,
		 *   lastActivityDate?: string,
		 * }>} recentItems
		 */
		async setRecent(recentItems = [])
		{
			const itemsToSet = [];
			const itemsToUpdate = [];

			recentItems.forEach((item) => {
				if (item.skipRecentUpdate === true)
				{
					const fields = {
						id: item.dialogId,
						ownMessage: item.ownMessage,
						lastActivityDate: item.lastActivityDate,
					};
					const recentItem = this.store.getters['recentModel/getById'](item.dialogId);
					if (
						item.ownMessage?.uuid
						&& item.ownMessage.uuid === recentItem?.uploadingState?.message?.id
					)
					{
						fields.uploadingState = null;
					}

					itemsToUpdate.push(fields);

					return;
				}

				itemsToSet.push(item);
			});

			if (Type.isArrayFilled(itemsToSet))
			{
				await this.store.dispatch('recentModel/setByRecentConfigTabsBatch', {
					items: itemsToSet.map(({ recentItem, parentChatId, sections }) => ({
						sections,
						itemList: recentItem,
						parentChatId,
					})),
				});
			}

			if (Type.isArrayFilled(itemsToUpdate))
			{
				await this.store.dispatch('recentModel/update', itemsToUpdate);
			}
		}

		/**
		 * @param {{event: MessengerPushEvent, helper: PushHelper}} item
		 * @return {PushRawMessage & {status: string}}
		 */
		#prepareOwnMessage(item)
		{
			const ownMessage = this.prepareRecentMessage(item);
			ownMessage.senderId = ownMessage.author_id ?? ownMessage.authorId ?? ownMessage.senderId;
			ownMessage.text = ChatMessengerCommon.purifyText(ownMessage.text, ownMessage.params);

			return ownMessage;
		}

		async setCounters(counterList = [])
		{
			if (!Type.isArrayFilled(counterList))
			{
				return;
			}

			await this.store.dispatch('counterModel/setList', { counterList });
		}

		/**
		 * @param {Array<StickerState>} stickers
		 * @return {Promise<void>}
		 */
		async setStickers(stickers = [])
		{
			if (!Type.isArrayFilled(stickers))
			{
				return;
			}

			await this.store.dispatch('stickerPackModel/addStickersFromPush', {
				stickers,
			});
		}
	}

	module.exports = { MessengerPushMessageHandler };
});
