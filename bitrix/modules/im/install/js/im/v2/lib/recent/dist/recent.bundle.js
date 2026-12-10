/* eslint-disable */
this.BX = this.BX || {};
this.BX.Messenger = this.BX.Messenger || {};
this.BX.Messenger.v2 = this.BX.Messenger.v2 || {};
(function (exports, main_core, im_v2_application_core, im_v2_const, im_v2_lib_feature, im_v2_lib_message, im_v2_lib_utils) {
	'use strict';

	const RecentManager = {
		getSortDate(dialogId) {
			const recentItem = im_v2_application_core.Core.getStore().getters['recent/get'](dialogId);
			if (!recentItem) {
				return null;
			}
			const {
				messageId,
				lastActivityDate
			} = recentItem;
			const messageDate = im_v2_application_core.Core.getStore().getters['messages/getById'](messageId)?.date;
			const fakeActivityDate = getFakeActivityDate(recentItem, messageDate);
			if (fakeActivityDate) {
				return fakeActivityDate;
			}
			const shouldUseActivityDate = main_core.Type.isDate(lastActivityDate) && lastActivityDate > messageDate;
			if (shouldUseActivityDate) {
				return lastActivityDate;
			}
			return messageDate ?? lastActivityDate;
		},
		// The row is high in the list, but nothing behind it moved on the server side.
		hasFakeActivityDate(dialogId) {
			const recentItem = im_v2_application_core.Core.getStore().getters['recent/get'](dialogId);
			if (!recentItem) {
				return false;
			}
			const messageDate = im_v2_application_core.Core.getStore().getters['messages/getById'](recentItem.messageId)?.date;
			return getFakeActivityDate(recentItem, messageDate) !== null;
		},
		needToShowItem(item) {
			if (item.isBirthdayPlaceholder && !isBirthdayOptionEnabled()) {
				return false;
			}
			if (item.isFakeElement) {
				return needToShowFakeItem(item);
			}
			return true;
		},
		// The single point of the pin reading rule, with two forks. A list without a folder is answered by
		// the flags of the very items the caller already holds. A list with a folder is answered by the set
		// of that folder only while the server writes pins per folder: with the feature off it fans a copy
		// of the pin out to every eligible folder, the set of a folder never learns about that copying, and
		// the flag of the item stays the only fact that holds true in a live session.
		getPinnedIds(collection, folderId = null) {
			const useFolderSet = main_core.Type.isNumber(folderId) && im_v2_lib_feature.FeatureManager.isFeatureAvailable(im_v2_lib_feature.Feature.isFolderScopedPinsAvailable);
			if (useFolderSet) {
				return im_v2_application_core.Core.getStore().getters['recent/pinned/getByFolder'](folderId);
			}
			const pinnedIds = collection.filter(item => item.pinned).map(item => String(item.dialogId));
			return new Set(pinnedIds);
		},
		needsBirthdayPlaceholder(dialogId) {
			if (!isBirthdayOptionEnabled()) {
				return false;
			}
			const hasBirthday = im_v2_application_core.Core.getStore().getters['users/hasBirthday'](dialogId);
			if (!hasBirthday) {
				return false;
			}
			return needsPlaceholder(dialogId);
		},
		needsVacationPlaceholder(dialogId) {
			const hasVacation = im_v2_application_core.Core.getStore().getters['users/hasVacation'](dialogId);
			if (!hasVacation) {
				return false;
			}
			return needsPlaceholder(dialogId);
		},
		// recent type includes not only root elements (parentChatId = 0) but children elements too (parentChatId > 0)
		isTypeWithNestedChats(type) {
			const RECENT_TYPES_WITH_NESTED_CHATS = [im_v2_const.RecentType.taskComments, im_v2_const.RecentType.calendar];
			return RECENT_TYPES_WITH_NESTED_CHATS.includes(type);
		}
	};

	// Client-side rules that raise a row: an unsent draft and the birthday placeholder.
	// Not to be confused with isFakeElement - that one marks the whole row, not its date.
	const getFakeActivityDate = (recentItem, messageDate) => {
		const {
			draft,
			dialogId
		} = recentItem;
		if (main_core.Type.isDate(draft.date) && draft.date > messageDate) {
			return draft.date;
		}
		if (RecentManager.needsBirthdayPlaceholder(dialogId)) {
			return im_v2_lib_utils.Utils.date.getStartOfTheDay();
		}
		return null;
	};
	const isBirthdayOptionEnabled = () => {
		return im_v2_application_core.Core.getStore().getters['application/settings/get'](im_v2_const.Settings.recent.showBirthday);
	};
	const isInvitedOptionEnabled = () => {
		return im_v2_application_core.Core.getStore().getters['application/settings/get'](im_v2_const.Settings.recent.showInvited);
	};
	const needsPlaceholder = dialogId => {
		const recentItem = im_v2_application_core.Core.getStore().getters['recent/get'](dialogId);
		if (!recentItem) {
			return false;
		}
		const dialog = im_v2_application_core.Core.getStore().getters['chats/get'](dialogId);
		if (!dialog || dialog.type !== im_v2_const.ChatType.user) {
			return false;
		}
		const isSelfChat = im_v2_application_core.Core.getStore().getters['chats/isSelfChat'](dialogId);
		if (isSelfChat) {
			return false;
		}
		const hasTodayMessage = im_v2_lib_message.MessageManager.isTodayMessage(recentItem.messageId);
		if (hasTodayMessage) {
			return false;
		}
		const chatCounter = im_v2_application_core.Core.getStore().getters['counters/getCounterByChatId'](dialog.chatId);
		return chatCounter === 0;
	};
	const needToShowFakeItem = item => {
		if (isInvitedOptionEnabled()) {
			return true;
		}

		// we show fake invited users only if it is their birthday
		if (!isBirthdayOptionEnabled()) {
			return false;
		}
		const isUser = im_v2_application_core.Core.getStore().getters['chats/isUser'](item.dialogId);
		if (!isUser) {
			return false;
		}
		return im_v2_application_core.Core.getStore().getters['users/hasBirthday'](item.dialogId);
	};

	exports.RecentManager = RecentManager;

})(this.BX.Messenger.v2.Lib = this.BX.Messenger.v2.Lib || {}, BX, BX.Messenger.v2.Application, BX.Messenger.v2.Const, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib);
//# sourceMappingURL=recent.bundle.js.map
