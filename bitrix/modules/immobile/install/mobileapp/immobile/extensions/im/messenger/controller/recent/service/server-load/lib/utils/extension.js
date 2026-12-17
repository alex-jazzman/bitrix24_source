/**
 * @module im/messenger/controller/recent/service/server-load/lib/utils
 */
jn.define('im/messenger/controller/recent/service/server-load/lib/utils', (require, exports, module) => {
	/* global ChatMessengerCommon */
	const { Type } = require('type');
	const { DialogType, MessageStatus, RestMethod } = require('im/messenger/const');
	const { ChatPermission } = require('im/messenger/lib/permission-manager');
	const { runAction } = require('im/messenger/lib/rest');
	const { ChatDataExtractor } = require('im/messenger/provider/services/lib/chat-data-extractor');
	const { getLocalTitleRevision } = require('im/messenger/model/dialogues/copilot/title-state');
	const refreshingTitles = new Map();

	// Array fields of a fragment whose sizes are worth a record: the rows and the profiles themselves
	// carry chat titles, user names and avatar urls, so only their counts go to the log.
	const DESCRIBED_ARRAY_FIELDS = {
		items: 'itemsCount',
		recentItems: 'recentItemsCount',
		users: 'usersCount',
	};

	/**
	 * A v2 page carries the read state of a message as viewedByOthers and no status, while a v1 row
	 * comes with the status of the server, and a row without a message holds a stub with no id.
	 *
	 * @param {any} message
	 * @return {boolean}
	 */
	const isMessageWithoutStatus = (message) => Type.isPlainObject(message)
		&& Type.isNumber(message.id)
		&& message.id > 0
		&& !Type.isString(message.status)
	;

	class ServerLoadUtils
	{
		static refreshStaleCopilotTitles(store, changedTitles)
		{
			for (const guarded of changedTitles)
			{
				const active = refreshingTitles.get(guarded.dialogId);
				if (active)
				{
					if (guarded.revision > (active.pending?.revision ?? active.revision))
					{
						active.pending = guarded;
					}
					continue;
				}
				const entry = { revision: guarded.revision, pending: null };
				refreshingTitles.set(guarded.dialogId, entry);
				(async () => {
					let next = guarded;
					while (next)
					{
						entry.revision = next.revision;
						await ServerLoadUtils.refreshStaleCopilotTitle(store, next);
						const pending = entry.pending;
						entry.pending = null;
						if (!pending || pending.revision === next.revision)
						{
							if (refreshingTitles.get(guarded.dialogId) === entry)
							{
								refreshingTitles.delete(guarded.dialogId);
							}
							return;
						}
						next = pending;
					}
				})().catch(() => {
				if (refreshingTitles.get(guarded.dialogId) === entry)
				{
					refreshingTitles.delete(guarded.dialogId);
				}
			});
			}
		}

		static async refreshStaleCopilotTitle(store, guarded)
		{
			try
			{
				const response = await runAction(RestMethod.imV2ChatGet, {
					data: { dialogId: guarded.dialogId },
				});
				const extractor = new ChatDataExtractor(response);
				const chat = extractor.getMainChat();
				const flags = extractor.getCopilot()?.chats
					?.find((item) => item.dialogId === guarded.dialogId);
				if (chat?.dialogId !== guarded.dialogId || !Type.isStringFilled(chat.name)
					|| !Type.isBoolean(flags?.titleIsCustom) || !Type.isBoolean(flags?.titleIsDefault))
				{
					return;
				}

				const currentName = store.getters['dialoguesModel/getById'](guarded.dialogId)?.name;
				const currentFlags = store.getters['dialoguesModel/copilotModel/getByDialogId'](guarded.dialogId)
					?.chats?.find((item) => item.dialogId === guarded.dialogId);
				if (getLocalTitleRevision(guarded.dialogId) !== guarded.revision
					|| currentName !== guarded.name
					|| currentFlags?.titleIsCustom !== guarded.titleIsCustom
					|| currentFlags?.titleIsDefault !== guarded.titleIsDefault)
				{
					return;
				}

				if (chat.name === currentName && flags.titleIsCustom === currentFlags.titleIsCustom
					&& flags.titleIsDefault === currentFlags.titleIsDefault)
				{
					return;
				}
				const recent = store.getters['recentModel/getById'](guarded.dialogId);
				await Promise.all([
					store.dispatch('dialoguesModel/copilotModel/updateTitleFlags', {
						dialogId: guarded.dialogId,
						titleIsCustom: flags.titleIsCustom,
						titleIsDefault: flags.titleIsDefault,
					}),
					store.dispatch('dialoguesModel/update', {
						dialogId: guarded.dialogId, fields: { name: chat.name },
					}),
					...(recent ? [store.dispatch('recentModel/update', [{
						id: guarded.dialogId, name: chat.name,
						...(recent.chat ? { chat: { ...recent.chat, name: chat.name } } : {}),
					}])] : []),
				]);
			}
			catch
			{
				// Keep the local tuple when the authenticated read fails.
			}
		}

		/**
		 * @param {object} recentItem
		 * @param {Array<object>} allMessages
		 * @return {object|null}
		 */
		static resolveOwnMessage(recentItem, allMessages)
		{
			const ownMessageId = recentItem.ownMessageId;
			if (Type.isNumber(ownMessageId) && ownMessageId > 0)
			{
				const ownMessage = allMessages.find((message) => message.id === ownMessageId);

				return ownMessage
					? { ...ownMessage, text: ChatMessengerCommon.purifyText(ownMessage.text, ownMessage.params) }
					: null;
			}

			return null;
		}

		/**
		 * @param {Array<MessagesAutoDeleteConfigs>} configs
		 * @return {Object}
		 */
		static prepareAutoDeleteConfigs(configs)
		{
			const map = {};
			if (Type.isArray(configs))
			{
				configs.forEach((item) => {
					map[item.chatId] = item;
				});
			}

			return map;
		}

		/**
		 * @param {Array<ChatsCopilotDataItem>} chats
		 * @return {Object}
		 */
		static prepareCopilotChats(chats)
		{
			const map = {};
			if (Type.isArray(chats))
			{
				chats.forEach((copilotChat) => {
					map[copilotChat.dialogId] = true;
				});
			}

			return map;
		}

		/**
		 * @param {Object} params
		 * @param {Object} params.copilotChats
		 * @param {immobileTabChatLoadResultRecentList
		 * |imV2RecentChatsResult|immobileTabCopilotLoadResultCopilotList
		 * |imV2RecentCopilotResult} params.recentData
		 * @return {Array}
		 */
		static buildCopilotResults({ copilotChats, recentData })
		{
			const copilotResult = [];
			const copilotChatsArr = recentData.copilot?.chats || [];
			const copilotRoles = recentData.copilot?.roles;
			const copilotMessagesArr = recentData.copilot?.messages || [];
			const copilotEngines = recentData.copilot?.engines || [];

			Object.entries(copilotChats)
				.forEach(([dialogId, chat]) => {
					const chats = copilotChatsArr.find((c) => c.dialogId === dialogId);
					const copilotMessages = copilotMessagesArr.find((message) => chat && message.id === chat.message?.id);

					const copilotItem = {
						dialogId,
						chats: [chats],
						messages: [copilotMessages],
						aiProvider: '',
						roles: copilotRoles,
						engines: copilotEngines,
					};

					copilotResult.push(copilotItem);
				});

			return copilotResult;
		}

		/**
		 * @param {RecentItemData|any} recenItem
		 * @return {RecentItemData}
		 */
		static prepareRecentItem(recenItem)
		{
			const preparedRecentItem = {
				...recenItem,
				avatar: recenItem.avatar?.url,
				color: recenItem.avatar?.color,
				counter: recenItem.counter,
			};

			if (Type.isPlainObject(preparedRecentItem.message?.file) && preparedRecentItem.message.file?.id)
			{
				preparedRecentItem.message.params = { withFile: [String(preparedRecentItem.message.file.id)] };
			}

			['message', 'ownMessage'].forEach((field) => {
				const message = preparedRecentItem[field];
				if (isMessageWithoutStatus(message))
				{
					preparedRecentItem[field] = {
						...message,
						status: ServerLoadUtils.getMessageStatus(message.viewedByOthers),
					};
				}
			});

			return preparedRecentItem;
		}

		/**
		 * The same rule the sync applies to the message of a row.
		 *
		 * @param {unknown} viewedByOthers
		 * @return {'received'|'delivered'}
		 */
		static getMessageStatus(viewedByOthers)
		{
			return viewedByOthers === true ? MessageStatus.delivered : MessageStatus.received;
		}

		/**
		 * @param {Array<RecentItemData>} restItems
		 * @param {Logger} logger
		 * @return {RecentItemData}
		 */
		static getLastItem(restItems, logger)
		{
			if (!Type.isArrayFilled(restItems))
			{
				return null;
			}
			const lastOriginalFromServer = restItems[restItems.length - 1];

			const filteredPined = restItems.filter((item) => !item.pinned);
			if (filteredPined.length > 0)
			{
				return lastOriginalFromServer;
			}

			const sorted = [...filteredPined].sort((a, b) => {
				const dateA = new Date(a.date_last_activity).getTime();
				const dateB = new Date(b.date_last_activity).getTime();

				return dateB - dateA;
			});

			const lastSorted = sorted[sorted.length - 1];
			if (!lastOriginalFromServer || !lastSorted)
			{
				return lastSorted || lastOriginalFromServer || null;
			}

			if (lastOriginalFromServer.id !== lastSorted.id)
			{
				logger.error(
					'getLastItem: last item from server restItems array differs from sorted by date_last_activity',
					{
						lastOriginalFromServer,
						lastSorted,
						restItems,
					},
				);
			}

			return lastSorted;
		}

		/**
		 * A v2 answer names its page and its continuation differently depending on the fragment it
		 * comes from, and may arrive wrapped into a section key. Readers of a page get one shape.
		 *
		 * @param {object} data
		 * @return {object}
		 */
		static normalizeV2Response(data)
		{
			const recentData = data?.recent ?? data?.recentList ?? data;

			return {
				...recentData,
				items: recentData?.items ?? recentData?.recentItems ?? [],
				hasMore: recentData?.hasMore ?? recentData?.hasMorePages ?? recentData?.hasNextPage ?? false,
			};
		}

		/**
		 * Whether a fragment carries a page of rows on the level the normalizer reads it from, the
		 * wrappers `recent` and `recentList` included.
		 *
		 * @param {any} fragment
		 * @return {boolean}
		 */
		static hasPageRows(fragment)
		{
			if (!Type.isPlainObject(fragment))
			{
				return false;
			}

			const page = fragment.recent ?? fragment.recentList ?? fragment;

			return Type.isArray(page?.recentItems) || Type.isArray(page?.items);
		}

		/**
		 * A row of a colleague the reader has never talked to: it carries no chat of its own.
		 *
		 * @param {object} recentItem
		 * @return {boolean}
		 */
		static isRowWithoutChat(recentItem)
		{
			return recentItem.type === DialogType.user && (Number(recentItem.chatId) || 0) <= 0;
		}

		/**
		 * A row of a colleague the reader has never talked to carries no entry in `chats`, so its
		 * dialogue is built from the profile of the same response, the way the legacy list path does
		 * it. Without the dialogue the row is dropped on the way to the local database, which joins
		 * recent rows with dialogues.
		 *
		 * chatId is left out on purpose: it defaults to 0 for a new record, while an existing entry
		 * keeps the real chat it already has instead of being overwritten with a zero.
		 *
		 * @param {Array<RecentItemData>} recentItems
		 * @param {Array<object>} users
		 * @return {Array<DialoguesModelState>}
		 */
		static buildDialoguesWithoutChat(recentItems, users)
		{
			// a personal folder and a feed with the colleague stream off carry no such row at all,
			// so the common case pays one pass over the page and nothing else
			const rowsWithoutChat = recentItems.filter((recentItem) => ServerLoadUtils.isRowWithoutChat(recentItem));

			if (rowsWithoutChat.length === 0)
			{
				return [];
			}

			const usersById = new Map(users.map((user) => [Number(user.id), user]));

			return rowsWithoutChat
				.map((recentItem) => usersById.get(Number(recentItem.dialogId)))
				.filter(Boolean)
				.map((user) => ({
					dialogId: String(user.id),
					type: DialogType.private,
					name: user.name,
					avatar: user.avatar,
					color: user.color,
					permissions: ChatPermission.getActionGroupsByChatType(DialogType.user),
				}))
			;
		}

		/**
		 * The shape of a fragment for the log, never its content: errors are printed in a production
		 * build too, and a fragment of the list is made of rows naming chats and people.
		 *
		 * @param {any} fragment
		 * @return {object}
		 */
		static describeFragment(fragment)
		{
			if (fragment === null)
			{
				return { type: 'null' };
			}

			if (typeof fragment !== 'object')
			{
				return { type: typeof fragment };
			}

			if (Array.isArray(fragment))
			{
				return { type: 'array', length: fragment.length };
			}

			const description = { keys: Object.keys(fragment) };
			Object.entries(DESCRIBED_ARRAY_FIELDS).forEach(([field, countName]) => {
				if (Array.isArray(fragment[field]))
				{
					description[countName] = fragment[field].length;
				}
			});

			return description;
		}
	}

	module.exports = { ServerLoadUtils };
});
