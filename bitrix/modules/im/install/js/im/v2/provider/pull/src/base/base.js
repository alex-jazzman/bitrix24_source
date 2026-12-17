import { BotPullHandler } from './handlers/bot';
import { MessagePullHandler } from './handlers/message';
import { ChatPullHandler } from './handlers/chat';
import { TariffPullHandler } from './handlers/tariff';
import { UserPullHandler } from './handlers/user';
import { DesktopPullHandler } from './handlers/desktop';
import { SettingsPullHandler } from './handlers/settings';
import { CommentsPullHandler } from './handlers/comments';
import { ApplicationPullHandler } from './handlers/application';
import { CollabPullHandler } from './handlers/collab';
import { AiPullHandler } from './handlers/ai';
import { type AiAssistantTitleParams } from '../types/ai';

export class BasePullHandler
{
	#messageHandler: MessagePullHandler;
	#chatHandler: ChatPullHandler;
	#userHandler: UserPullHandler;
	#desktopHandler: DesktopPullHandler;
	#settingsHandler: SettingsPullHandler;
	#commentsHandler: CommentsPullHandler;
	#tariffPullHandler: TariffPullHandler;
	#applicationPullHandler: ApplicationPullHandler;
	#collabPullHandler: CollabPullHandler;
	#botPullHandler: BotPullHandler;
	#aiPullHandler: AiPullHandler;

	constructor()
	{
		this.#messageHandler = new MessagePullHandler();
		this.#chatHandler = new ChatPullHandler();
		this.#userHandler = new UserPullHandler();
		this.#desktopHandler = new DesktopPullHandler();
		this.#settingsHandler = new SettingsPullHandler();
		this.#commentsHandler = new CommentsPullHandler();
		this.#tariffPullHandler = new TariffPullHandler();
		this.#applicationPullHandler = new ApplicationPullHandler();
		this.#collabPullHandler = new CollabPullHandler();
		this.#botPullHandler = new BotPullHandler();
		this.#aiPullHandler = new AiPullHandler();
	}

	getModuleId(): string
	{
		return 'im';
	}

	// region 'message'
	handleMessage(params)
	{
		this.#messageHandler.handleMessageAdd(params);
	}

	handleMessageChat(params)
	{
		this.#messageHandler.handleMessageAdd(params);
	}

	handleMessageUpdate(params)
	{
		this.#messageHandler.handleMessageUpdate(params);
	}

	handleMessageDeleteV2(params)
	{
		this.#messageHandler.handleMessageDeleteV2(params);
	}

	handleMessageDelete(params)
	{
		this.#messageHandler.handleMessageDelete(params);
	}

	handleMessageDeleteComplete(params)
	{
		this.#messageHandler.handleMessageDeleteComplete(params);
	}

	handleAddReaction(params)
	{
		this.#messageHandler.handleAddReaction(params);
	}

	handleDeleteReaction(params)
	{
		this.#messageHandler.handleDeleteReaction(params);
	}

	handleMessageParamsUpdate(params)
	{
		this.#messageHandler.handleMessageParamsUpdate(params);
	}

	handleReadMessage(params, extra)
	{
		this.#messageHandler.handleReadMessage(params, extra);
	}

	handleReadMessageChat(params, extra)
	{
		this.#messageHandler.handleReadMessage(params, extra);
	}

	handleReadMessageOpponent(params)
	{
		this.#messageHandler.handleReadMessageOpponent(params);
	}

	handleReadMessageChatOpponent(params)
	{
		this.#messageHandler.handleReadMessageOpponent(params);
	}

	handlePinAdd(params)
	{
		this.#messageHandler.handlePinAdd(params);
	}

	handlePinDelete(params)
	{
		this.#messageHandler.handlePinDelete(params);
	}

	handlePersonalPinAdd(params)
	{
		this.#messageHandler.handlePersonalPinAdd(params);
	}

	handlePersonalPinDelete(params)
	{
		this.#messageHandler.handlePersonalPinDelete(params);
	}

	handleMessageBlockElementAppend(params)
	{
		this.#messageHandler.handleMessageBlockElementAppend(params);
	}

	handleMessageBlockElementUpdate(params)
	{
		this.#messageHandler.handleMessageBlockElementUpdate(params);
	}

	handleMessageBlockElementDelete(params)
	{
		this.#messageHandler.handleMessageBlockElementDelete(params);
	}
	// endregion 'message'

	// region 'chat'
	handleChatOwner(params)
	{
		this.#chatHandler.handleChatOwner(params);
	}

	handleChatManagers(params)
	{
		this.#chatHandler.handleChatManagers(params);
	}

	handleChatUserAdd(params)
	{
		this.#chatHandler.handleChatUserAdd(params);
	}

	handleChatUserLeave(params)
	{
		this.#chatHandler.handleChatUserLeave(params);
	}

	handleInputActionNotify(params)
	{
		this.#chatHandler.handleInputActionNotify(params);
	}

	handleChatUnread(params)
	{
		this.#chatHandler.handleChatUnread(params);
	}

	handleChatMuteNotify(params)
	{
		this.#chatHandler.handleChatMuteNotify(params);
	}

	handleChatRename(params)
	{
		this.#chatHandler.handleChatRename(params);
	}

	handleChatHistoryDeletedForSelf(params)
	{
		this.#chatHandler.handleChatHistoryDeletedForSelf(params);
	}

	handleChatHistoryDeletedForAll(params)
	{
		this.#chatHandler.handleChatHistoryDeletedForAll(params);
	}

	handleChatAvatar(params)
	{
		this.#chatHandler.handleChatAvatar(params);
	}

	handleChatUpdate(params)
	{
		this.#chatHandler.handleChatUpdate(params);
	}

	handleChatFieldsUpdate(params)
	{
		this.#chatHandler.handleChatFieldsUpdate(params);
	}

	handleChatDelete(params)
	{
		this.#chatHandler.handleChatDelete(params);
	}

	handleChatConvert(params)
	{
		this.#chatHandler.handleChatConvert(params);
	}

	handleMessagesAutoDeleteDelayChanged(params)
	{
		this.#chatHandler.handleMessagesAutoDeleteDelayChanged(params);
	}
	// endregion 'chat'

	// region 'user'
	handleUserInvite(params)
	{
		this.#userHandler.handleUserInvite(params);
	}

	handleUserShowInRecent(params)
	{
		this.#userHandler.handleUserShowInRecent(params);
	}

	handleUserLogout(params)
	{
		this.#userHandler.handleUserLogout(params);
	}
	// endregion 'user'

	// region 'desktop'
	handleDesktopOnline(params)
	{
		this.#desktopHandler.handleDesktopOnline(params);
	}

	handleDesktopOffline()
	{
		this.#desktopHandler.handleDesktopOffline();
	}
	// endregion 'desktop'

	// region 'settings'
	handleSettingsUpdate(params, extra)
	{
		this.#settingsHandler.handleSettingsUpdate(params, extra);
	}
	// endregion 'settings'

	// region 'comments'
	handleCommentSubscribe(params)
	{
		this.#commentsHandler.handleCommentSubscribe(params);
	}
	// endregion 'comments'

	// region 'tariff'
	handleChangeTariff(params)
	{
		this.#tariffPullHandler.handleChangeTariff(params);
	}
	// endregion 'tariff'

	// region 'collab'
	handleUpdateCollabEntityCounter(params)
	{
		this.#collabPullHandler.handleUpdateCollabEntityCounter(params);
	}

	handleUpdateCollabGuestCount(params)
	{
		this.#collabPullHandler.handleUpdateCollabGuestCount(params);
	}
	// endregion 'collab'

	// region 'application'
	handleApplicationOpenChat(params)
	{
		this.#applicationPullHandler.handleApplicationOpenChat(params);
	}
	// endregion 'application'

	// region 'bot'
	handleBotAdd(params)
	{
		this.#botPullHandler.handleBotAdd(params);
	}

	handleBotUpdate(params)
	{
		this.#botPullHandler.handleBotUpdate(params);
	}
	// endregion 'bot'

	// region 'ai'
	handleChangeEngine(params)
	{
		this.#aiPullHandler.handleChangeEngine(params);
	}

	handleFileTranscription(params)
	{
		this.#aiPullHandler.handleFileTranscription(params);
	}

	handleDictation(params)
	{
		this.#aiPullHandler.handleDictation(params);
	}

	handleChatCopilotRoleUpdate(params)
	{
		this.#aiPullHandler.handleChatCopilotRoleUpdate(params);
	}

	handleSetCopilotTitle(params: AiAssistantTitleParams)
	{
		this.#aiPullHandler.handleSetCopilotTitle(params);
	}

	handleCopilotGenerationState(params)
	{
		this.#aiPullHandler.handleCopilotGenerationState(params);
	}

	handleAutoTaskStatus(params, extra)
	{
		this.#aiPullHandler.handleAutoTaskStatus(params, extra);
	}
	// endregion 'ai'
}
