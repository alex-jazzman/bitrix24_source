/**
 * @module im/messenger/lib/helper/dialog
 */
jn.define('im/messenger/lib/helper/dialog', (require, exports, module) => {
	const { Type } = require('type');
	const { isNil } = require('utils/type');
	const { Feature } = require('im/messenger/lib/feature');
	const {
		DialogType,
		DialogActionType,
		UserRole,
		UrlGetParameter,
	} = require('im/messenger/const');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { getLogger } = require('im/messenger/lib/logger');
	const { MessagesAutoDeleteDelay, BotCode } = require('im/messenger/const');
	const { MessengerParams } = require('im/messenger/lib/params');
	const { ChatPermission } = require('im/messenger/lib/permission-manager');

	const logger = getLogger('helpers--dialog');

	/**
	 * @class DialogHelper
	 */
	class DialogHelper
	{
		/** @type {DialoguesModelState} */
		dialogModel = null;

		/** @type {DialogHelper|null} */
		#parentHelper = null;

		#isParentLookedUp = false;

		/**
		 * @param chatId
		 * @return {boolean}
		 */
		static isChatId(chatId)
		{
			return Type.isNumber(Number(chatId));
		}

		/**
		 * @param dialogId
		 * @return {boolean}
		 */
		static isDialogId(dialogId)
		{
			if (!Type.isStringFilled(dialogId) && !Type.isNumber(dialogId))
			{
				return false;
			}

			return (
				dialogId.toString().startsWith('chat')
				&& Type.isNumber(Number(dialogId.slice(4)))
			);
		}

		/**
		 * @param {DialoguesModelState} dialogModel
		 * @return {DialogHelper|null}
		 */
		static createByModel(dialogModel)
		{
			if (!Type.isPlainObject(dialogModel))
			{
				logger.error('DialogHelper.getByModel error: dialogModel is not an object', dialogModel);

				return null;
			}

			return new DialogHelper(dialogModel);
		}

		/**
		 * @param {DialogId} dialogId
		 * @return {DialogHelper|null}
		 */
		static createByDialogId(dialogId)
		{
			if (!Type.isNumber(dialogId) && !Type.isStringFilled(dialogId))
			{
				logger.warn('DialogHelper.getByDialogId error: dialogId is not a number or string filled', dialogId);

				return null;
			}

			const dialogModel = DialogHelper.getDialogModel(dialogId);
			if (!dialogModel)
			{
				logger.warn('DialogHelper.getByDialogId: dialog not found', dialogId);

				return null;
			}

			return DialogHelper.createByModel(dialogModel);
		}

		/**
		 * @param dialogId
		 * @returns {?DialoguesModelState}
		 */
		static getDialogModel(dialogId)
		{
			return serviceLocator.get('core').getStore().getters['dialoguesModel/getById'](dialogId);
		}

		/**
		 * @param {number} chatId
		 * @return {DialogHelper|null}
		 */
		static createByChatId(chatId)
		{
			if (!Type.isNumber(chatId))
			{
				logger.warn('DialogHelper.getByChatId error: chatId is not a number', chatId);

				return null;
			}

			const dialogModel = serviceLocator.get('core').getStore().getters['dialoguesModel/getByChatId'](chatId);
			if (!dialogModel)
			{
				logger.warn('DialogHelper.getByChatId: dialog not found', chatId);

				return null;
			}

			return DialogHelper.createByModel(dialogModel);
		}

		/**
		 * @param {DialoguesModelState} dialogModel
		 */
		constructor(dialogModel)
		{
			this.dialogModel = dialogModel;
		}

		get dialogId()
		{
			return this.dialogModel.dialogId;
		}

		get chatId()
		{
			return this.dialogModel.chatId;
		}

		get isNotes()
		{
			return this.isDirect && Number(this.dialogId) === serviceLocator.get('core').getUserId();
		}

		get isDirect()
		{
			return this.constructor.isChatId(this.dialogModel.dialogId) && [
				DialogType.user,
				DialogType.private,
			].includes(this.dialogModel.type);
		}

		get isBot()
		{
			if (this.isDirect)
			{
				const store = serviceLocator.get('core').getStore();
				const userModelState = store.getters['usersModel/getById'](this.dialogId);

				return (userModelState?.bot === true);
			}

			return false;
		}

		/**
		 * @desc Return check is bot ai assistant
		 * @return {boolean}
		 */
		get isAiAssistant()
		{
			if (this.isDirect)
			{
				const store = serviceLocator.get('core').getStore();
				const userModelState = store.getters['usersModel/getById'](this.dialogId);

				return userModelState?.botData?.code === BotCode.aiAssistant;
			}

			return false;
		}

		get isChannel()
		{
			return [
				DialogType.generalChannel,
				DialogType.openChannel,
				DialogType.channel,
			].includes(this.dialogModel.type);
		}

		/**
		 * ALG-04: the chat admits threads. The client keeps no list of thread-capable types:
		 * the answer is the server field canHaveThreads (DTO-06), so a new type in the server
		 * registry needs no mobile change.
		 *
		 * @return {boolean}
		 */
		get isThreadCapableParent()
		{
			if (!Feature.isChatThreadsAvailable)
			{
				return false;
			}

			return this.dialogModel?.canHaveThreads === true;
		}

		/**
		 * The chat hosts discussions: channel comments or threads. Replaces the plain isChannel
		 * check in the gates of the comment machinery. The channel family stays in by type alone,
		 * so its comments work by the former rules at any value of the threads flag.
		 *
		 * @return {boolean}
		 */
		get hostsDiscussions()
		{
			return this.isChannel || this.isThreadCapableParent;
		}

		/**
		 * The chat hosts threads rather than channel comments. The channel family is thread capable
		 * too, so the server field alone does not tell the two apart: channels keep the comment
		 * wording of today (AC-006).
		 *
		 * @return {boolean}
		 */
		get hostsThreads()
		{
			return this.isThreadCapableParent && !this.isChannel;
		}

		/**
		 * Whether a thread can be started on a message of this chat (AC-045).
		 *
		 * @return {boolean}
		 */
		get canCreateThread()
		{
			return this.#canPerformThreadAction(DialogActionType.createThread);
		}

		/**
		 * Whether the reader may write into a discussion of this chat. Asked of the chat that keeps
		 * the thread settings, as the server asks it: a discussion keeps neither switch nor rules of
		 * its own (CommentChat::getThreadSettingsChat()).
		 *
		 * @return {boolean}
		 */
		get canPostInThread()
		{
			return this.#canPerformThreadAction(DialogActionType.postInThread);
		}

		/**
		 * Whether the thread rules leave this dialog writable. Only a thread is weighed, and the
		 * answer belongs to the chat that carries it; every other chat, the comments of a channel
		 * included, answers yes - the rule does not reach it.
		 *
		 * @return {boolean}
		 */
		get allowsThreadPosting()
		{
			const settingsOwner = this.threadSettingsOwner;

			return settingsOwner === null || settingsOwner.canPostInThread;
		}

		/**
		 * Whether this dialog is a thread left read-only by the switch of its own settings owner, as
		 * opposed to a role that forbids the reply (ERR-002). The reason is what the surface explains,
		 * so the two are kept apart here.
		 *
		 * @return {boolean}
		 */
		get threadsTurnedOff()
		{
			const settingsOwner = this.threadSettingsOwner;

			return settingsOwner !== null && !settingsOwner.dialogModel.threadsEnabled;
		}

		/**
		 * @return {?DialogHelper} the chat that keeps the thread rules of this dialog, null when the
		 * dialog is no thread of its own
		 */
		get threadSettingsOwner()
		{
			if (!this.isComment)
			{
				return null;
			}

			const parent = this.#getParentHelper();

			return parent?.hostsThreads ? parent : null;
		}

		/**
		 * The parent is looked up once per helper: a helper lives no longer than one operation, so the
		 * snapshot of the model it holds does not outlive it.
		 *
		 * @return {DialogHelper|null}
		 */
		#getParentHelper()
		{
			if (!this.#isParentLookedUp)
			{
				this.#parentHelper = DialogHelper.createByChatId(this.parentChatId);
				this.#isParentLookedUp = true;
			}

			return this.#parentHelper;
		}

		/**
		 * Client mirror of Chat::checkThreadActionAccess(): the structural half, then the switch of
		 * the chat that keeps the thread settings, then the role. The switch is no part of the
		 * permission block, so a role alone still passes in a chat with threads turned off, where the
		 * server answers THREADS_DISABLED. Only the actions the server refuses that way go through
		 * here - reading a thread that already exists stays open at any value of the switch.
		 *
		 * @param {string} action
		 * @return {boolean}
		 */
		#canPerformThreadAction(action)
		{
			if (!this.hostsThreads)
			{
				return false;
			}

			// absent from the payload of a chat that keeps no thread settings, and then the default of
			// the model answers - the same answer the server gives for such a chat
			if (!this.dialogModel.threadsEnabled)
			{
				return false;
			}

			return ChatPermission.canPerformActionByRole(action, this.dialogModel);
		}

		get isNested()
		{
			return this.dialogModel.parentChatId > 0;
		}

		get parentChatId()
		{
			return this.dialogModel.parentChatId;
		}

		/**
		 * @return {boolean}
		 */
		get inheritsParentChatMembership()
		{
			if (!this.isNested)
			{
				return false;
			}

			return ![DialogType.tasksTask, DialogType.calendar].includes(this.dialogModel.type);
		}

		get isCollab()
		{
			return this.dialogModel.type === DialogType.collab;
		}

		get isVibecodeApp()
		{
			return this.dialogModel.type === DialogType.vibecodeApp;
		}

		get isOpenChannel()
		{
			return this.dialogModel.type === DialogType.openChannel;
		}

		get isComment()
		{
			return this.dialogModel.type === DialogType.comment;
		}

		get isChannelOrComment()
		{
			return this.isComment || this.isChannel;
		}

		get isCopilot()
		{
			return this.dialogModel.type === DialogType.copilot;
		}

		get isCopilotDirect()
		{
			return this.isCopilot && this.dialogModel.userCounter === 2;
		}

		get isCopilotGroupChat()
		{
			return this.isCopilot && this.dialogModel.userCounter > 2;
		}

		get isOpenChat()
		{
			return this.dialogModel.type === DialogType.open;
		}

		get isOpenlines()
		{
			return this.dialogModel.type === DialogType.lines;
		}

		get isGeneral()
		{
			return this.dialogModel.type === DialogType.general;
		}

		get isGeneralChannel()
		{
			return this.dialogModel.type === DialogType.generalChannel;
		}

		get isExtranet()
		{
			return this.dialogModel.extranet === true;
		}

		get isAnnouncement()
		{
			return this.dialogModel.type === DialogType.announcement;
		}

		get isSupport24Notifier()
		{
			return this.dialogModel.type === DialogType.support24Notifier;
		}

		get isSupport24Question()
		{
			return this.dialogModel.type === DialogType.support24Question;
		}

		get isTaskComment()
		{
			return this.dialogModel.type === DialogType.tasksTask;
		}

		get isCurrentUserOwner()
		{
			return Number(this.dialogModel.owner) === serviceLocator.get('core').getUserId();
		}

		get isCurrentUserManager()
		{
			return this.dialogModel.role === UserRole.manager;
		}

		get isCurrentUserGuest()
		{
			return this.dialogModel.role === UserRole.guest;
		}

		get isCurrentUserParticipant()
		{
			return !([UserRole.none, UserRole.guest].includes(this.dialogModel.role));
		}

		get isLocalStorageSupported()
		{
			const hasRecentConfig = this.dialogModel.recentConfig?.chatId > 0;
			const isIntoSomeRecentTab = Type.isArrayFilled(this.dialogModel.recentConfig?.sections);
			if (hasRecentConfig && !isIntoSomeRecentTab)
			{
				return false;
			}

			if (this.isComment)
			{
				return false;
			}

			if (this.isOpenlines)
			{
				return false;
			}

			if (this.isOpenChannel)
			{
				if (!this.dialogModel.role || this.dialogModel.role === UserRole.none)
				{
					return false;
				}

				return !this.isCurrentUserGuest;
			}

			return true;
		}

		get canBeDeleted()
		{
			return ChatPermission.canDeleteChat(this.dialogModel);
		}

		get canClearHistoryForSelf()
		{
			return ChatPermission.canClearHistoryForSelf(this.dialogModel);
		}

		get canClearHistoryForAll()
		{
			return ChatPermission.canClearHistoryForAll(this.dialogModel);
		}

		get canCopyChatLink()
		{
			// Group copilot (userCounter > 2) is an exception: copy-link is shown on web for group copilot only, not for 1:1 copilot direct.
			return !this.isCollab && (!this.isCopilot || this.isCopilotGroupChat) && !this.isDirect;
		}

		get hasCollaber()
		{
			return Boolean(this.dialogModel.containsCollaber);
		}

		/**
		 * Server rule (Limit::isChatTypeAllowed()): a discussion keeps no history rule of its own and is
		 * weighed by the rule of the chat it belongs to - one step up and no further. The comments of a
		 * channel reach the channel this way and keep the exception it has.
		 *
		 * A parent the model does not hold answers nothing, and the chat stays exempt: a discussion is
		 * only ever opened from its parent, so this is the state before the tree is loaded.
		 *
		 * @return {boolean}
		 */
		get isExemptFromHistoryLimit()
		{
			const ruleOwner = this.isComment ? this.#getParentHelper() : this;

			return !ruleOwner || ruleOwner.isChannel;
		}

		/**
		 * @return {boolean}
		 */
		get isHistoryLimitExceeded()
		{
			return !this.isExemptFromHistoryLimit
				&& !MessengerParams.isFullChatHistoryAvailable()
				&& this.dialogModel?.tariffRestrictions?.isHistoryLimitExceeded;
		}

		get isMessagesAutoDeleteDelayEnabled()
		{
			const delay = this.dialogModel.messagesAutoDeleteDelay;

			return !isNil(delay)
				&& MessagesAutoDeleteDelay.off !== delay
				&& Feature.isMessagesAutoDeleteNativeAvailable;
		}

		/**
		 * @returns {string}
		 */
		get chatLink()
		{
			const parameters = {
				[DialogType.copilot]: UrlGetParameter.openCopilotChat,
				[DialogType.tasksTask]: UrlGetParameter.openTaskChat,
				[DialogType.collab]: UrlGetParameter.openCollab,
				[DialogType.lines]: UrlGetParameter.openLines,
			};

			const chatGetParameter = parameters[this.dialogModel.type] ?? UrlGetParameter.openChat;

			return `${serviceLocator.get('core').getHost()}/online/?${chatGetParameter}=${this.dialogId}`;
		}

		/**
		 * @return {boolean}
		 */
		get isMuted()
		{
			return this.dialogModel.muteList?.includes(MessengerParams.getUserId());
		}

		/**
		 * @return {boolean}
		 */
		get isPinned()
		{
			const store = serviceLocator.get('core').getStore();
			const recentItemState = store.getters['recentModel/getById'](this.dialogModel.dialogId);

			return recentItemState?.pinned;
		}

		get isCopilotMentionSupported()
		{
			if (this.isChannel)
			{
				return false;
			}

			if (this.isCopilot)
			{
				return false;
			}

			return true;
		}
	}

	module.exports = {
		DialogHelper,
	};
});
