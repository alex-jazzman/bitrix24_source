/* eslint-disable es/no-nullish-coalescing-operators */

/**
 * @module im/messenger/provider/services/lib/chat-data-extractor
 */
jn.define('im/messenger/provider/services/lib/chat-data-extractor', (require, exports, module) => {
	const { Type } = require('type');
	const { last } = require('utils/array');

	const { UserManager } = require('im/messenger/lib/user-manager');
	const { DialogType } = require('im/messenger/const');
	const { CounterHelper, OpenlineHelper } = require('im/messenger/lib/helper');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');

	/**
	 * @class ChatDataExtractor
	 */
	class ChatDataExtractor
	{
		restResult;

		constructor(restResult)
		{
			this.restResult = restResult;

			// im.v2.Chat.Message.tail and im.v2.Chat.load does not guarantee that the messages in the batch will be sorted
			// but this is important for forming a linked list
			if (Type.isObject(this.restResult) && Type.isArrayFilled(this.restResult.messages))
			{
				this.restResult.messages.sort((a, b) => a.id - b.id);
			}
		}

		getChatId()
		{
			return this.restResult.chat.id;
		}

		getDialogId()
		{
			return this.restResult.chat.dialogId;
		}

		getMessagesAutoDeleteDelay()
		{
			return this.restResult.messagesAutoDeleteConfigs?.[0]?.delay ?? 0;
		}

		isOpenlinesChat()
		{
			return this.restResult.chat.type === DialogType.lines;
		}

		/**
		 * @return {object|null} the openlines block of imopenlines.v2.Chat.load
		 */
		getOpenlinesInfo()
		{
			return Type.isPlainObject(this.restResult.openlines) ? this.restResult.openlines : null;
		}

		/**
		 * @return {object|null} the session entity of the popup data (Session::getRestEntityName)
		 */
		getOpenlinesSession()
		{
			return Type.isPlainObject(this.restResult.session) ? this.restResult.session : null;
		}

		/**
		 * Only the blocks present in the answer go into the item: the model merges it into the stored
		 * one, so a missing block must leave its fields untouched. im.v2.Chat.loadInContext brings no
		 * openlines block, and the session entity comes only while the chat has a session.
		 *
		 * @return {Partial<OpenlinesSessionModelState>|null}
		 */
		getOpenlinesModelItem()
		{
			if (!this.isOpenlinesChat())
			{
				return null;
			}

			const session = this.getOpenlinesSession();
			const info = this.getOpenlinesInfo();
			if (!session && !info)
			{
				return null;
			}

			const current = info?.currentSession ?? {};

			return {
				chatId: this.getChatId(),
				...(session && this.getOpenlinesSessionFields(session, info)),
				pinned: session?.pinned === true || current.pause === true,
				silentMode: session?.silentMode === true || current.silentMode === true,
				...(info && this.getOpenlinesLineFields(info)),
			};
		}

		/**
		 * @param {object} session
		 * @param {object|null} info
		 * @return {Partial<OpenlinesSessionModelState>}
		 */
		getOpenlinesSessionFields(session, info)
		{
			return {
				id: session.id ?? info?.currentSession?.sessionId ?? 0,
				operatorId: session.operatorId ?? 0,
				operatorIsBot: session.operatorIsBot === true,
				status: session.status ?? 'NEW',
				queueId: Number(session.queueId ?? info?.connector?.lineId ?? 0),
				isClosed: OpenlineHelper.resolveSessionClosed(session, null).isClosed,
			};
		}

		/**
		 * @param {object} info
		 * @return {Partial<OpenlinesSessionModelState>}
		 */
		getOpenlinesLineFields(info)
		{
			const current = info.currentSession ?? {};

			return {
				lineId: Number(info.lineSettings?.lineId ?? info.connector?.lineId ?? 0),
				lineName: info.lineName ?? '',
				connectorId: info.connector?.connectorId ?? '',
				connectorName: info.connectorName ?? '',
				blockDate: Number(current.blockDate ?? 0),
				blockReason: current.blockReason ?? '',
				crm: info.crm ?? null,
			};
		}

		getMainChat()
		{
			return {
				...this.restResult.chat,
				hasPrevPage: this.restResult.hasPrevPage,
				hasNextPage: this.restResult.hasNextPage,
			};
		}

		getParentChat()
		{
			return this.restResult.parentChat ?? null;
		}

		getChats()
		{
			const mainChat = {
				...this.restResult.chat,
				messagesAutoDeleteDelay: this.getMessagesAutoDeleteDelay(),
				recentConfig: this.getRecentConfig(),
				tariffRestrictions: this.getTariffRestrictions(),
				hasPrevPage: this.restResult.hasPrevPage,
				hasNextPage: this.restResult.hasNextPage,
			};

			const storedDialogData = serviceLocator.get('core').getStore()
				.getters['dialoguesModel/getById'](mainChat.dialogId)
			;

			if (storedDialogData && storedDialogData.lastReadId > mainChat.lastId)
			{
				delete mainChat.counter;
			}

			const chats = {
				[this.restResult.chat.dialogId]: mainChat,
			};
			this.restResult.users.forEach((user) => {
				if (chats[user.id])
				{
					chats[user.id] = { ...chats[user.id], ...UserManager.getDialogForUser(user) };
				}
				else
				{
					chats[user.id] = UserManager.getDialogForUser(user);
				}
			});

			return Object.values(chats);
		}

		getTariffRestrictions()
		{
			return this.restResult?.tariffRestrictions;
		}

		getFiles()
		{
			return this.restResult.files ?? [];
		}

		getUsers()
		{
			return this.restResult.users ?? [];
		}

		getAdditionalUsers()
		{
			return this.restResult.usersShort ?? [];
		}

		getMessages()
		{
			return this.restResult.messages ?? [];
		}

		getMessagesToStore()
		{
			return this.restResult.additionalMessages ?? [];
		}

		/**
		 *
		 * @return {Array<RawPin>}
		 */
		getPins()
		{
			return this.restResult.pins ?? [];
		}

		getPinnedMessages()
		{
			return this.collectPinnedMessages(this.getPins());
		}

		/**
		 * A server older than the client brings no block of personal marks at all, and an answer
		 * without the block says nothing about the marks of the chat. An empty block, on the contrary,
		 * is an answer: the chat has none of them left. Mirror of hasPersonalPinsBlock() of the web.
		 *
		 * @return {boolean}
		 */
		hasPersonalPinsBlock()
		{
			return Type.isArray(this.restResult.personalPins);
		}

		/**
		 * The personal marks of the current user in this chat (CONTRACT-DTO-02). An answer without
		 * the key (a server older than the client) is a regular case: the set stays empty.
		 *
		 * @return {Array<RawPin>}
		 */
		getPersonalPins()
		{
			return this.restResult.personalPins ?? [];
		}

		/**
		 * The texts of the personally marked messages. The contract brings no separate key for them:
		 * both kinds of marks take their texts from additionalMessages.
		 *
		 * @return {Array<RawMessage>}
		 */
		getPersonalPinnedMessages()
		{
			return this.collectPinnedMessages(this.getPersonalPins());
		}

		/**
		 * Both blocks of the answer are capped by the controller limit, not by the pin ceiling, so in
		 * a chat that went over the ceiling a block arrives truncated. Until the rest is read, the set
		 * must not be numbered, searched or sequenced (CONTRACT-ALG-01, rule 6).
		 *
		 * @return {boolean}
		 */
		hasNextPinsPage()
		{
			return this.restResult.pinsHasNextPage ?? false;
		}

		/**
		 * Meaningful only next to a block that came: an answer without the block says nothing about
		 * the completeness of the set either, so the caller asks this behind hasPersonalPinsBlock().
		 *
		 * @return {boolean}
		 */
		hasNextPersonalPinsPage()
		{
			return this.restResult.personalPinsHasNextPage ?? false;
		}

		/**
		 * @return {number | null}
		 */
		getLastPinnedMessageId()
		{
			return this.getPagingCursor(this.getPins());
		}

		/**
		 * The shared block comes ordered by the pinned message descending, so the paging cursor of the
		 * block is the message of its last record and not the identifier of the pin row
		 * (CONTRACT-API-03). A personal set gets no cursor of its own: it is never truncated, because
		 * its ceiling of twenty marks per chat is lower than the fifty records of the block.
		 *
		 * @param {Array<RawPin>} pins
		 * @return {number | null}
		 */
		getPagingCursor(pins)
		{
			return last(pins)?.messageId ?? null;
		}

		/**
		 * @param {Array<RawPin>} pins
		 * @return {Array<RawMessage>}
		 */
		collectPinnedMessages(pins)
		{
			const result = [];
			pins.forEach((pin) => {
				const pinnedMessage = this.getMessagesToStore()
					.find((message) => message.id === pin.messageId)
				;

				if (pinnedMessage)
				{
					result.push(pinnedMessage);
				}
			});

			return result;
		}

		getPinnedMessageIds()
		{
			const pinnedMessageIds = [];
			const pins = this.restResult.pins ?? [];
			pins.forEach((pin) => {
				pinnedMessageIds.push(pin.messageId);
			});

			return pinnedMessageIds;
		}

		getCommentInfo()
		{
			return this.restResult.commentInfo ?? [];
		}

		getCollabInfo()
		{
			return {
				dialogId: this.getMainChat()?.dialogId ?? 0,
				...this.restResult.collabInfo,
			};
		}

		getReactions()
		{
			if (!Type.isArrayFilled(this.restResult.reactions))
			{
				return [];
			}

			const dialogId = this.getMainChat()?.dialogId ?? 0;

			return this.restResult.reactions.map((reaction) => {
				// eslint-disable-next-line no-param-reassign
				reaction.dialogId = dialogId;

				return reaction;
			});
		}

		getCopilot()
		{
			return this.restResult.copilot ?? {};
		}

		getRecentConfig()
		{
			return this.restResult.recentConfig ?? null;
		}

		getStickers()
		{
			return this.restResult.stickers;
		}
	}

	module.exports = {
		ChatDataExtractor,
	};
});
