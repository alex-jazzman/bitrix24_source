/**
 * @module im/messenger/lib/converter/ui/message
 */
jn.define('im/messenger/lib/converter/ui/message', (require, exports, module) => {
	const { Type } = require('type');

	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const {
		DialogType,
	} = require('im/messenger/const');
	const { CopilotManager } = require('im/messenger/lib/copilot');
	const { EmptyMessage } = require('im/messenger/lib/element/dialog');
	const { DialogHelper, MessageHelper } = require('im/messenger/lib/helper');
	const { parser } = require('im/messenger/lib/parser');
	const { Logger } = require('im/messenger/lib/logger');
	const { messageTypeRules } = require('im/messenger/lib/converter/ui/message/src/message-type-rules');

	/**
	 * @class MessageUiConverter
	 */
	class MessageUiConverter
	{
		/**
		 * @constructor
		 * @param {DialogId} dialogId
		 * @param {DialogLocator} dialogCode
		 */
		constructor({ dialogId, dialogCode })
		{
			this.dialogCode = dialogCode;
			this.dialogId = dialogId;
		}

		/**
		 * @param {MessagesModelState} modelMessage
		 * @param {CreateMessageOptions|{}} options
		 * @return {Message}
		 */
		createMessage(modelMessage, options = {})
		{
			const messageHelper = MessageHelper.createByModel(modelMessage);

			try
			{
				return this.#findRule(messageHelper).create(modelMessage, options);
			}
			catch (error)
			{
				Logger.error('MessageUiConverter.createMessage catch error:', error);

				return new EmptyMessage(modelMessage);
			}
		}

		/**
		 * @desc Type of the rule the stored message is drawn by, one of MessageType.
		 * @param {number|string} messageId
		 * @return {string|null} null when the store has no such message or the rule lookup fails
		 */
		getMessageTypeById(messageId)
		{
			const modelMessage = serviceLocator.get('core').getStore().getters['messagesModel/getById'](messageId);
			if (Type.isNil(modelMessage.id))
			{
				return null;
			}

			try
			{
				return this.#findRule(MessageHelper.createByModel(modelMessage)).type;
			}
			catch (error)
			{
				Logger.error('MessageUiConverter.getMessageTypeById catch error:', error);

				return null;
			}
		}

		/**
		 * @param {Array<MessagesModelState>} modelMessageList
		 * @return {Array<Message>}
		 */
		createMessageList(modelMessageList)
		{
			if (!Type.isArrayFilled(modelMessageList))
			{
				return [];
			}

			const dialog = serviceLocator.get('core').getStore().getters['dialoguesModel/getById'](this.dialogId);
			const options = this.prepareSharedOptionsForMessages(dialog);

			return modelMessageList.map((modelMessage) => this.createMessage(modelMessage, options));
		}

		createMessageFromRecent()
		{
			const recentItem = serviceLocator.get('core').getStore().getters['recentModel/getById'](this.dialogId);
			const recentMessage = recentItem?.message;
			if (!recentMessage?.id || !recentMessage?.text)
			{
				return null;
			}

			const defaultOptions = {
				showUsername: false,
				showAvatar: false,
			};

			const defaultModelMessage = {
				id: recentMessage.id,
				templateId: '',
				chatId: 0,
				authorId: recentMessage.senderId,
				date: recentMessage.date,
				text: recentMessage.text,
				loadText: '',
				params: {},
				files: [],
				unread: false,
				viewed: true,
				viewedByOthers: false,
				sending: false,
				error: false,
				errorReason: 0,
				retry: false,
				isPlaying: false,
				playingTime: 0,
			};

			if (recentItem.message.sticker)
			{
				defaultModelMessage.text = parser.simplify({
					text: '',
					sticker: true,
				});
			}

			const dialog = serviceLocator.get('core').getStore().getters['dialoguesModel/getById'](this.dialogId);

			const options = dialog
				? this.prepareSharedOptionsForMessages(dialog)
				: defaultOptions
			;

			const storedMessage = serviceLocator.get('core').getStore().getters['messagesModel/getById'](recentMessage.id);

			const modelMessage = ('id' in storedMessage)
				? storedMessage
				: defaultModelMessage
			;

			return this.createMessage(modelMessage, options);
		}

		/**
		 *
		 * @param {DialoguesModelState} dialog
		 * @return {CreateMessageOptions}
		 */
		prepareSharedOptionsForMessages(dialog)
		{
			/** @type {CreateMessageOptions} */
			const options = {
				dialogCode: this.dialogCode,
			};
			if (dialog.type === DialogType.user || dialog.type === DialogType.private)
			{
				options.showUsername = false;
				options.showAvatar = false;
			}

			if (dialog.type === DialogType.copilot)
			{
				options.canBeQuoted = false;
				// the display rule of the repeat button is a check of the whole chat: it is built
				// once for the pass, and the panel of every answer only compares identifiers
				options.isRegenerateAvailable = CopilotManager.createRegenerateAvailabilityCheck(dialog.dialogId);
			}

			const dialogHelper = DialogHelper.createByModel(dialog);
			if (dialogHelper?.hostsDiscussions)
			{
				options.showCommentInfo = true;
			}

			// the thread signs of a chat are read once per pass: a new map every pass, so a change of
			// the role or of the thread switch shows in the next one
			options.threadFlagsByChatId = new Map();
			if (dialogHelper)
			{
				const hostsThreads = dialogHelper.hostsThreads;
				options.threadFlagsByChatId.set(dialog.chatId, {
					hostsThreads,
					isThreadEntryAllowed: !hostsThreads || dialogHelper.canCreateThread,
				});
			}

			if ([DialogType.openChannel, DialogType.channel, DialogType.generalChannel].includes(dialog.type))
			{
				options.showAvatarsInReaction = false;
			}

			if (dialog.type === DialogType.comment)
			{
				options.initialPostMessageId = String(dialog.parentMessageId);
			}

			const applicationSettingState = serviceLocator.get('core').getStore().getters['applicationModel/getSettings']();
			options.audioRate = applicationSettingState ? applicationSettingState.audioRate : 1;
			options.dialogId = dialog.dialogId;

			return options;
		}

		/**
		 * @param {MessageHelper|null} messageHelper
		 * @return {MessageTypeRule}
		 */
		#findRule(messageHelper)
		{
			return messageTypeRules.find((rule) => rule.isSuitable(messageHelper));
		}
	}

	module.exports = {
		MessageUiConverter,
	};
});
