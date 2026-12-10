/**
 * @module im/messenger/provider/push/message-handler/lib/helper
 */
jn.define('im/messenger/provider/push/message-handler/lib/helper', (require, exports, module) => {
	const { Type } = require('type');
	const { DialogType, RecentTab } = require('im/messenger/const');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');

	/**
	 * @class PushHelper
	 */
	class PushHelper
	{
		/** @type {MessengerPushEvent} */
		#event;

		/**
		 * @param {MessengerPushEvent} event
		 */
		constructor(event)
		{
			this.#event = event;
		}

		/**
		 *
		 * @return {"message" | "messageChat"}
		 */
		getEventName()
		{
			return this.#event.command;
		}

		/**
		 * @return {number}
		 */
		getCurrentUserId()
		{
			return serviceLocator.get('core').getUserId();
		}

		/**
		 * @return {PushRawMessage}
		 */
		getMessage()
		{
			return this.#event.params.message;
		}

		/**
		 * @return {Array<RawUser>}
		 */
		getUsers()
		{
			return Object.values(this.#event.params.users);
		}

		/**
		 * @return {Array<RawFile>}
		 */
		getFiles()
		{
			return Object.values(this.#event.params.files);
		}

		/**
		 * @return {number}
		 */
		getChatId()
		{
			return this.#event.params.chatId;
		}

		/**
		 * @return {boolean}
		 */
		isChatExist()
		{
			return Boolean(this.getChat());
		}

		/**
		 * @return {PushRawChat|null}
		 */
		getChat()
		{
			const chatId = this.getChatId();

			return this.#event.params.chat?.[chatId] ?? null;
		}

		/**
		 * @return {string}
		 */
		getChatType()
		{
			const chat = this.getChat();

			return chat?.type ?? '';
		}

		/**
		 * @return {DialogId}
		 */
		getDialogId()
		{
			return this.#event.params.dialogId;
		}

		/**
		 * @return {number}
		 */
		getSenderId()
		{
			return this.getMessage().senderId;
		}

		/**
		 * @return {RawUser|{id: number}}
		 */
		getSender()
		{
			const senderId = this.getSenderId();

			return this.#event.params.users?.[senderId] ?? { id: 0 };
		}

		/**
		 * @return {StickerState|null}
		 */
		getSticker()
		{
			if (Type.isPlainObject(this.#event.params.sticker))
			{
				return this.#event.params.sticker;
			}

			return null;
		}

		/**
		 * @return {boolean}
		 */
		isChannelChat()
		{
			return [DialogType.channel, DialogType.openChannel, DialogType.generalChannel].includes(this.getChatType());
		}

		/**
		 * @return {boolean}
		 */
		isOpenChannelChat()
		{
			return this.getChatType() === DialogType.openChannel;
		}

		/**
		 * @return {boolean}
		 */
		isCopilotChat()
		{
			return this.getChatType() === DialogType.copilot;
		}

		/**
		 * @return {boolean}
		 */
		isCollabChat()
		{
			return this.getChatType() === DialogType.collab;
		}

		/**
		 * @return {boolean}
		 */
		isTaskChat()
		{
			return this.getChatType() === DialogType.tasksTask;
		}

		/**
		 * @return {boolean}
		 */
		isLines()
		{
			return !Type.isNil(this.#event.params.lines);
		}

		/**
		 * @return {number}
		 */
		getParentChatId()
		{
			return this.getChat()?.parent_chat_id ?? 0;
		}

		/**
		 * @return {number}
		 */
		getParentMessageId()
		{
			return this.getChat()?.parent_message_id ?? 0;
		}

		/**
		 * @return {RecentConfigSections}
		 */
		getRecentConfigSections()
		{
			return this.#event.params.recentConfig?.sections ?? [];
		}

		/**
		 * @deprecated Use getRecentConfigSections() instead
		 * @return {RecentConfigSections}
		 */
		getRecentSections()
		{
			const sections = this.getRecentConfigSections();
			if (sections.length > 0)
			{
				return sections;
			}

			// A discussion chat is shown on its parent post, not as a row of its own. Other nested
			// chats - a task chat of a project, for one - keep their own section, so the check is by
			// the type of the chat and not by the mere presence of a parent.
			if (this.getChatType() === DialogType.comment)
			{
				return [];
			}

			if (this.isLines())
			{
				return [RecentTab.openlines];
			}

			if (this.isTaskChat())
			{
				return [RecentTab.tasksTask];
			}

			if (this.isCopilotChat())
			{
				return [RecentTab.chat, RecentTab.copilot];
			}

			if (this.isOpenChannelChat())
			{
				return [RecentTab.chat, RecentTab.openChannel];
			}

			if (this.isCollabChat())
			{
				return [RecentTab.chat, RecentTab.collab];
			}

			return [RecentTab.chat];
		}

		/**
		 * @return {boolean}
		 */
		isUserInChat()
		{
			const { userInChat } = this.#event.params;
			if (Type.isArray(userInChat))
			{
				return true;
			}

			// Membership cannot be confirmed without the list, and the caller uses the answer to
			// decide whether the event of an open channel reaches a non-member: absent data reads
			// as "not a member".
			const chatUsers = userInChat?.[this.getChatId()];
			if (!Type.isArray(chatUsers))
			{
				return false;
			}

			return chatUsers.includes(this.getCurrentUserId());
		}
	}

	module.exports = { PushHelper };
});
