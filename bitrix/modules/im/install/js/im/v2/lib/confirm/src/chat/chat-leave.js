import { Loc } from 'main.core';

import { ChatType, type ChatTypeItem } from 'im.v2.const';
import { CollabManager } from 'im.v2.lib.collab';
import { Core } from 'im.v2.application.core';

import { showTwoButtonConfirm, type ConfirmParams } from '../base/base';

const TEST_ID = 'im-confirm-leave-chat';

const LeavePhrasesByChatType: Record<string, () => ConfirmParams> = {
	[ChatType.collab]: () => ({
		title: CollabManager.getLeaveConfirmTitleText(),
		text: CollabManager.getLeaveConfirmText(),
		firstButtonCaption: Loc.getMessage('IM_LIB_CONFIRM_LEAVE_CHAT_YES_MSGVER_1'),
	}),
	[ChatType.channel]: () => ({
		text: Loc.getMessage('IM_LIB_CONFIRM_LEAVE_CHANNEL_TEXT'),
		firstButtonCaption: Loc.getMessage('IM_LIB_CONFIRM_LEAVE_CHANNEL_YES'),
	}),
	[ChatType.openChannel]: () => ({
		text: Loc.getMessage('IM_LIB_CONFIRM_LEAVE_CHANNEL_TEXT'),
		firstButtonCaption: Loc.getMessage('IM_LIB_CONFIRM_LEAVE_CHANNEL_YES'),
	}),
	[ChatType.generalChannel]: () => ({
		text: Loc.getMessage('IM_LIB_CONFIRM_LEAVE_CHANNEL_TEXT'),
		firstButtonCaption: Loc.getMessage('IM_LIB_CONFIRM_LEAVE_CHANNEL_YES'),
	}),
	[ChatType.vibecodeApp]: () => ({
		text: Loc.getMessage('IM_LIB_CONFIRM_LEAVE_VIBECODE_APP_TEXT'),
		firstButtonCaption: Loc.getMessage('IM_LIB_CONFIRM_LEAVE_CHAT_YES_MSGVER_1'),
	}),
	default: () => ({
		text: Loc.getMessage('IM_LIB_CONFIRM_LEAVE_CHAT_MSGVER_1'),
		firstButtonCaption: Loc.getMessage('IM_LIB_CONFIRM_LEAVE_CHAT_YES_MSGVER_1'),
	}),
};

export const showLeaveChatConfirm = (dialogId: string): Promise<boolean> => {
	const { title, text, firstButtonCaption } = getPhrases(dialogId);

	return showTwoButtonConfirm({ text, title, firstButtonCaption, testId: TEST_ID });
};

const getPhrases = (dialogId: string): ConfirmParams => {
	const getPhrasesByType = LeavePhrasesByChatType[getChatType(dialogId)] ?? LeavePhrasesByChatType.default;

	return getPhrasesByType();
};

const getChatType = (dialogId: string): ChatTypeItem => {
	const chat = Core.getStore().getters['chats/get'](dialogId, true);

	return chat.type;
};
