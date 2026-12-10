/* eslint-disable */
this.BX = this.BX || {};
this.BX.Messenger = this.BX.Messenger || {};
this.BX.Messenger.v2 = this.BX.Messenger.v2 || {};
(function (exports, im_v2_application_core, im_v2_const, im_v2_lib_feature, im_v2_lib_localStorage, im_v2_lib_permission) {
	'use strict';

	const ChannelManager = {
		channelTypes: new Set([im_v2_const.ChatType.generalChannel, im_v2_const.ChatType.channel, im_v2_const.ChatType.openChannel]),
		isChannel(dialogId) {
			const {
				type
			} = im_v2_application_core.Core.getStore().getters['chats/get'](dialogId, true);
			return ChannelManager.channelTypes.has(type);
		},
		getChannelTypes() {
			return [...ChannelManager.channelTypes];
		},
		isCommentsPostMessage(message, dialogId) {
			const {
				type: contextChatType
			} = im_v2_application_core.Core.getStore().getters['chats/get'](dialogId, true);
			if (contextChatType !== im_v2_const.ChatType.comment) {
				return false;
			}
			const {
				dialogId: messageDialogId
			} = im_v2_application_core.Core.getStore().getters['chats/getByChatId'](message.chatId, true);
			return messageDialogId !== dialogId;
		}
	};

	// Client mirror of Chat::checkThreadActionAccess(): the structural half, then the switch of the chat
	// that keeps the thread settings, then the role. The switch is no part of the permission block, so a
	// role alone still passes in a chat with threads turned off, where the server answers THREADS_DISABLED.
	// Only the actions the server refuses that way go through here - reading a thread that already exists
	// stays open at any value of the switch.
	const canPerformThreadAction = (action, dialogId) => {
		if (!ThreadManager.areThreadsAvailable(dialogId)) {
			return false;
		}
		if (ThreadManager.areThreadsTurnedOff(dialogId)) {
			return false;
		}
		return im_v2_lib_permission.PermissionManager.getInstance().canPerformActionByRole(action, dialogId);
	};
	const ThreadManager = {
		// Whether messages of this chat can carry threads. The set of such chats is decided by the server
		// from the relation registry of the chat tree and arrives in `canHaveThreads`, so the client keeps
		// no type list of its own. Channels are excluded: their discussions are comments and keep their
		// own rules, the thread flag does not reach them.
		areThreadsAvailable(dialogId) {
			if (!im_v2_lib_feature.FeatureManager.isFeatureAvailable(im_v2_lib_feature.Feature.isChatThreadsAvailable)) {
				return false;
			}
			const {
				type,
				canHaveThreads
			} = im_v2_application_core.Core.getStore().getters['chats/get'](dialogId, true);
			return Boolean(canHaveThreads) && !ChannelManager.channelTypes.has(type);
		},
		// The read-later mark of a discussion lives on the client alone: the server keeps no mark for a chat
		// without a recent row (CONTRACT-UNREAD-01), so a reload would otherwise turn the plate of the mark
		// back into the plate of new messages. Kept per user and site by the storage itself, and only for as
		// long as the unread it stands for - the read of the marked reply forgets it.
		rememberLocalMark(dialogId, messageId) {
			const storage = im_v2_lib_localStorage.LocalStorageManager.getInstance();
			const marks = storage.get(im_v2_const.LocalStorageKey.threadLocalMarks, {});
			if (messageId > 0) {
				marks[dialogId] = messageId;
			} else {
				delete marks[dialogId];
			}
			storage.set(im_v2_const.LocalStorageKey.threadLocalMarks, marks);
		},
		forgetLocalMark(dialogId) {
			ThreadManager.rememberLocalMark(dialogId, 0);
		},
		getLocalMark(dialogId) {
			const marks = im_v2_lib_localStorage.LocalStorageManager.getInstance().get(im_v2_const.LocalStorageKey.threadLocalMarks, {});
			return Number(marks[dialogId] ?? 0);
		},
		// Puts a remembered mark back into the chat after a reload. The mark is dropped when the reply it
		// points at is already read: the unread it stood for is gone and the plate would have nothing to mark.
		restoreLocalMark(dialogId) {
			const messageId = ThreadManager.getLocalMark(dialogId);
			if (messageId === 0) {
				return;
			}
			const chat = im_v2_application_core.Core.getStore().getters['chats/get'](dialogId, true);
			if (chat.lastReadId >= messageId) {
				ThreadManager.forgetLocalMark(dialogId);
				return;
			}
			void im_v2_application_core.Core.getStore().dispatch('chats/update', {
				dialogId,
				fields: {
					localMarkedId: messageId
				}
			});
		},
		// The chat itself, not its parent: a comment chat is a thread when the chat it hangs on carries
		// threads. Under a channel the very same chat is the comments of a post and keeps channel rules.
		isThread(dialogId) {
			const {
				type
			} = im_v2_application_core.Core.getStore().getters['chats/get'](dialogId, true);
			if (type !== im_v2_const.ChatType.comment) {
				return false;
			}
			const parentChat = im_v2_application_core.Core.getStore().getters['chats/getParent'](dialogId);
			if (!parentChat) {
				return false;
			}
			return ThreadManager.areThreadsAvailable(parentChat.dialogId);
		},
		// The question behind every entry point under a message: is there a discussion to open here?
		// Until threads it was answered by the channel type set alone.
		hasDiscussions(dialogId) {
			return ChannelManager.isChannel(dialogId) || ThreadManager.areThreadsAvailable(dialogId);
		},
		// LBS-84: the bell on the message plate and the follow toggle in the thread panel header must show
		// the same state, so both ask the parent chat - a thread of its own may not be in the store yet.
		canSubscribe(parentDialogId) {
			return im_v2_lib_permission.PermissionManager.getInstance().canPerformActionByRole(im_v2_const.ActionByRole.subscribeToComments, parentDialogId);
		},
		// Whether a thread can be started on a message of this chat (AC-045).
		canCreateThread(dialogId) {
			return canPerformThreadAction(im_v2_const.ActionByRole.createThread, dialogId);
		},
		// Whether the user can write into a discussion of this chat. Asked of the parent, as the server asks
		// it: a discussion keeps neither switch nor rules of its own (CommentChat::getThreadSettingsChat()).
		canPostInThread(parentDialogId) {
			return canPerformThreadAction(im_v2_const.ActionByRole.postInThread, parentDialogId);
		},
		// ERR-002: of everything that closes the reply field, only the switch of the parent can be explained
		// to the user - the thread itself stays readable and the reason takes the place of the field. A chat
		// that carries no threads at all has no switch to speak of and answers no.
		areThreadsTurnedOff(parentDialogId) {
			if (!ThreadManager.areThreadsAvailable(parentDialogId)) {
				return false;
			}

			// absent from the payload of a chat that keeps no thread settings, and then the default of the model
			// answers - the same answer the server gives for such a chat
			const {
				threadsEnabled
			} = im_v2_application_core.Core.getStore().getters['chats/get'](parentDialogId, true);
			return !threadsEnabled;
		}
	};

	exports.ChannelManager = ChannelManager;
	exports.ThreadManager = ThreadManager;

})(this.BX.Messenger.v2.Lib = this.BX.Messenger.v2.Lib || {}, BX.Messenger.v2.Application, BX.Messenger.v2.Const, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib);
//# sourceMappingURL=channel.bundle.js.map
