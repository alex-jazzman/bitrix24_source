import { Core } from 'im.v2.application.core';
import { ActionByRole, ChatType, LocalStorageKey, type ChatTypeItem } from 'im.v2.const';
import { Feature, FeatureManager } from 'im.v2.lib.feature';
import { LocalStorageManager } from 'im.v2.lib.local-storage';
import { PermissionManager } from 'im.v2.lib.permission';
import { type ImModelChat, type ImModelMessage } from 'im.v2.model';

export const ChannelManager = {
	channelTypes: new Set([ChatType.generalChannel, ChatType.channel, ChatType.openChannel]),

	isChannel(dialogId: string): boolean
	{
		const { type }: ImModelChat = Core.getStore().getters['chats/get'](dialogId, true);

		return ChannelManager.channelTypes.has(type);
	},

	getChannelTypes(): ChatTypeItem[]
	{
		return [...ChannelManager.channelTypes];
	},

	isCommentsPostMessage(message: ImModelMessage, dialogId: string): boolean
	{
		const { type: contextChatType }: ImModelChat = Core.getStore().getters['chats/get'](dialogId, true);
		if (contextChatType !== ChatType.comment)
		{
			return false;
		}

		const { dialogId: messageDialogId }: ImModelChat = Core.getStore().getters['chats/getByChatId'](message.chatId, true);

		return messageDialogId !== dialogId;
	},
};

// Client mirror of Chat::checkThreadActionAccess(): the structural half, then the switch of the chat
// that keeps the thread settings, then the role. The switch is no part of the permission block, so a
// role alone still passes in a chat with threads turned off, where the server answers THREADS_DISABLED.
// Only the actions the server refuses that way go through here - reading a thread that already exists
// stays open at any value of the switch.
const canPerformThreadAction = (action: string, dialogId: string): boolean => {
	if (!ThreadManager.areThreadsAvailable(dialogId))
	{
		return false;
	}

	if (ThreadManager.areThreadsTurnedOff(dialogId))
	{
		return false;
	}

	return PermissionManager.getInstance().canPerformActionByRole(action, dialogId);
};

export const ThreadManager = {
	// Whether messages of this chat can carry threads. The set of such chats is decided by the server
	// from the relation registry of the chat tree and arrives in `canHaveThreads`, so the client keeps
	// no type list of its own. Channels are excluded: their discussions are comments and keep their
	// own rules, the thread flag does not reach them.
	areThreadsAvailable(dialogId: string): boolean
	{
		if (!FeatureManager.isFeatureAvailable(Feature.isChatThreadsAvailable))
		{
			return false;
		}

		const { type, canHaveThreads }: ImModelChat = Core.getStore().getters['chats/get'](dialogId, true);

		return Boolean(canHaveThreads) && !ChannelManager.channelTypes.has(type);
	},

	// The read-later mark of a discussion lives on the client alone: the server keeps no mark for a chat
	// without a recent row (CONTRACT-UNREAD-01), so a reload would otherwise turn the plate of the mark
	// back into the plate of new messages. Kept per user and site by the storage itself, and only for as
	// long as the unread it stands for - the read of the marked reply forgets it.
	rememberLocalMark(dialogId: string, messageId: number): void
	{
		const storage = LocalStorageManager.getInstance();
		const marks = storage.get(LocalStorageKey.threadLocalMarks, {});
		if (messageId > 0)
		{
			marks[dialogId] = messageId;
		}
		else
		{
			delete marks[dialogId];
		}

		storage.set(LocalStorageKey.threadLocalMarks, marks);
	},

	forgetLocalMark(dialogId: string): void
	{
		ThreadManager.rememberLocalMark(dialogId, 0);
	},

	getLocalMark(dialogId: string): number
	{
		const marks = LocalStorageManager.getInstance().get(LocalStorageKey.threadLocalMarks, {});

		return Number(marks[dialogId] ?? 0);
	},

	// Puts a remembered mark back into the chat after a reload. The mark is dropped when the reply it
	// points at is already read: the unread it stood for is gone and the plate would have nothing to mark.
	restoreLocalMark(dialogId: string): void
	{
		const messageId = ThreadManager.getLocalMark(dialogId);
		if (messageId === 0)
		{
			return;
		}

		const chat: ImModelChat = Core.getStore().getters['chats/get'](dialogId, true);
		if (chat.lastReadId >= messageId)
		{
			ThreadManager.forgetLocalMark(dialogId);

			return;
		}

		void Core.getStore().dispatch('chats/update', {
			dialogId,
			fields: { localMarkedId: messageId },
		});
	},

	// The chat itself, not its parent: a comment chat is a thread when the chat it hangs on carries
	// threads. Under a channel the very same chat is the comments of a post and keeps channel rules.
	isThread(dialogId: string): boolean
	{
		const { type }: ImModelChat = Core.getStore().getters['chats/get'](dialogId, true);
		if (type !== ChatType.comment)
		{
			return false;
		}

		const parentChat: ?ImModelChat = Core.getStore().getters['chats/getParent'](dialogId);
		if (!parentChat)
		{
			return false;
		}

		return ThreadManager.areThreadsAvailable(parentChat.dialogId);
	},

	// The question behind every entry point under a message: is there a discussion to open here?
	// Until threads it was answered by the channel type set alone.
	hasDiscussions(dialogId: string): boolean
	{
		return ChannelManager.isChannel(dialogId) || ThreadManager.areThreadsAvailable(dialogId);
	},

	// LBS-84: the bell on the message plate and the follow toggle in the thread panel header must show
	// the same state, so both ask the parent chat - a thread of its own may not be in the store yet.
	canSubscribe(parentDialogId: string): boolean
	{
		return PermissionManager.getInstance().canPerformActionByRole(
			ActionByRole.subscribeToComments,
			parentDialogId,
		);
	},

	// Whether a thread can be started on a message of this chat (AC-045).
	canCreateThread(dialogId: string): boolean
	{
		return canPerformThreadAction(ActionByRole.createThread, dialogId);
	},

	// Whether the user can write into a discussion of this chat. Asked of the parent, as the server asks
	// it: a discussion keeps neither switch nor rules of its own (CommentChat::getThreadSettingsChat()).
	canPostInThread(parentDialogId: string): boolean
	{
		return canPerformThreadAction(ActionByRole.postInThread, parentDialogId);
	},

	// ERR-002: of everything that closes the reply field, only the switch of the parent can be explained
	// to the user - the thread itself stays readable and the reason takes the place of the field. A chat
	// that carries no threads at all has no switch to speak of and answers no.
	areThreadsTurnedOff(parentDialogId: string): boolean
	{
		if (!ThreadManager.areThreadsAvailable(parentDialogId))
		{
			return false;
		}

		// absent from the payload of a chat that keeps no thread settings, and then the default of the model
		// answers - the same answer the server gives for such a chat
		const { threadsEnabled }: ImModelChat = Core.getStore().getters['chats/get'](parentDialogId, true);

		return !threadsEnabled;
	},
};
