/**
 * @module im/messenger/provider/push/message-handler/database
 */
jn.define('im/messenger/provider/push/message-handler/database', (require, exports, module) => {
	/* global ChatMessengerCommon */
	const { Type } = require('type');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { BasePushMessageHandler } = require('im/messenger/provider/push/message-handler/base');
	const { RecentDataConverter } = require('im/messenger/lib/converter/data/recent');

	/**
	 * @class DatabasePushMessageHandler
	 */
	class DatabasePushMessageHandler extends BasePushMessageHandler
	{
		constructor()
		{
			super();

			const repositoryCollection = serviceLocator.get('core').getRepository();
			/**
			 * @type {DialogRepository}
			 */
			this.dialogRepository = repositoryCollection.dialog;
			/**
			 * @type {UserRepository}
			 */
			this.userRepository = repositoryCollection.user;
			/**
			 * @type {FileRepository}
			 */
			this.fileRepository = repositoryCollection.file;
			/**
			 * @type {MessageRepository}
			 */
			this.messageRepository = repositoryCollection.message;
			/**
			 * @type {RecentRepository}
			 */
			this.recentRepository = repositoryCollection.recent;
			/**
			 * @type {StickerRepository}
			 */
			this.stickerRepository = repositoryCollection.sticker;
		}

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

		async setDialogs(dialogs = [])
		{
			if (!Type.isArrayFilled(dialogs))
			{
				return Promise.resolve();
			}

			return this.dialogRepository.saveFromPush(dialogs);
		}

		async setUsers(users = [])
		{
			if (!Type.isArrayFilled(users))
			{
				return Promise.resolve();
			}

			return this.userRepository.saveFromPush(users);
		}

		async setFiles(files = [])
		{
			if (!Type.isArrayFilled(files))
			{
				return Promise.resolve();
			}

			return this.fileRepository.saveFromPush(files);
		}

		async setMessages(messages = [])
		{
			if (!Type.isArrayFilled(messages))
			{
				return Promise.resolve();
			}

			return this.messageRepository.saveFromPush(messages);
		}

		/**
		 * @param {Array<{event: MessengerPushEvent, helper: PushHelper}>} items
		 * @return {Array<{
		 *   recentItem?: object,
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
				const sections = helper.getRecentSections();

				const recentItem = RecentDataConverter.fromPushToModel({
					id: dialogId,
					chat: helper.getChat(),
					user: helper.getSender(),
					lines: event.params.lines,
					counter: event.params.counter,
					liked: false,
					lastActivityDate: event.params.message.date,
					dateMessage: event.params.message.date,
					message,
				});

				uniqueRecentItems.set(recentItem.id, { recentItem, sections });
			}

			return [...uniqueRecentItems.values()];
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

		async setRecent(recentItems = [])
		{
			if (!Type.isArrayFilled(recentItems))
			{
				return Promise.resolve();
			}

			const itemsToSet = [];
			const itemsToUpdate = [];

			recentItems.forEach((item) => {
				if (item.skipRecentUpdate === true)
				{
					itemsToUpdate.push(item);

					return;
				}

				itemsToSet.push(item);
			});

			const recentRepository = serviceLocator.get('core').getRepository().recent;

			await Promise.all([
				...itemsToSet.map(({ recentItem, sections }) =>
					recentRepository.setSections(String(recentItem.id), sections),
				),
				...itemsToUpdate.map(({ dialogId, ownMessage, lastActivityDate }) =>
					recentRepository.updateOwnMessageIfExists(dialogId, ownMessage, lastActivityDate),
				),
			]);

			if (!Type.isArrayFilled(itemsToSet))
			{
				return Promise.resolve();
			}

			return this.recentRepository.saveFromPush(itemsToSet.map(({ recentItem }) => recentItem));
		}

		/**
		 * @param {Array<StickerState>} stickers
		 * @return {Promise<void>}
		 */
		async setStickers(stickers = [])
		{
			if (!Type.isArrayFilled(stickers))
			{
				return Promise.resolve();
			}

			return this.stickerRepository.saveFromPush(stickers);
		}

		/**
		 * @desc Local storage of counters is not supported
		 * @param counters
		 * @return {Promise<unknown>}
		 */
		async setCounters(counters)
		{
			return Promise.resolve({});
		}
	}

	module.exports = { DatabasePushMessageHandler };
});
