/* eslint-disable */
this.BX = this.BX || {};
this.BX.Messenger = this.BX.Messenger || {};
this.BX.Messenger.v2 = this.BX.Messenger.v2 || {};
(function (exports, im_v2_application_core, im_v2_lib_feature) {
	'use strict';

	// What the answer needs to know about the chat. A row of the counters carries all of it already.

	const MuteManager = {
		// For a caller holding nothing but the identifier of a chat it knows the models have: a row being
		// drawn, the flag of the unread mode. The fields are fetched here and the answer is the same.
		isMutedByChatId(chatId) {
			const store = im_v2_application_core.Core.getStore();
			const chat = store.getters['chats/getByChatId'](chatId);
			if (!chat) {
				return false;
			}
			return this.isMutedByChatFields({
				chatId,
				isMuted: chat.isMuted,
				parentChatId: chat.parentChatId,
				recentSections: store.getters['counters/getRecentSectionsByChatId'](chatId)
			});
		},
		// For a caller that holds the fields itself, and holds them where the models cannot be asked: the
		// pass over the counters, whose collection is fuller than the model of chats, and the handler of an
		// incoming message, which learns the sections of the chat before the counters do.
		// A portal with the feature off keeps the rules already written on its folders and none of them
		// silences a chat any more, so the folders are not asked at all.
		isMutedByChatFields(chat) {
			if (chat.isMuted === true) {
				return true;
			}
			if (!im_v2_lib_feature.FeatureManager.isFeatureAvailable(im_v2_lib_feature.Feature.isFolderMuteAvailable)) {
				return false;
			}
			return im_v2_application_core.Core.getStore().getters['recent/folders/isChatMutedByFolder'](chat.chatId, chat.parentChatId, chat.recentSections);
		}
	};

	exports.MuteManager = MuteManager;

})(this.BX.Messenger.v2.Lib = this.BX.Messenger.v2.Lib || {}, BX.Messenger.v2.Application, BX.Messenger.v2.Lib);
//# sourceMappingURL=mute.bundle.js.map
