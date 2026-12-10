import { Loc } from 'main.core';

import { showTwoButtonConfirm } from '../base/base';

const DELETE_EMPTY_MESSAGE_POPUP_ID = 'im-confirm-delete-empty-message';

export const showDeleteChannelPostConfirm = (): Promise<boolean> => {
	return showTwoButtonConfirm({
		title: Loc.getMessage('IM_LIB_EXIT_DELETE_CHANNEL_POST_TITLE'),
		text: Loc.getMessage('IM_LIB_EXIT_DELETE_CHANNEL_POST_TEXT'),
		firstButtonCaption: Loc.getMessage('IM_LIB_EXIT_DELETE_CHANNEL_POST_TEXT_CONFIRM'),
	});
};

// AC-044: the message goes with its discussion, so the confirm names how many replies are lost.
// The count is the aggregate of the server (DTO-01) and reaches the text as it came.
export const showDeleteMessageWithThreadConfirm = (replyCount: number): Promise<boolean> => {
	return showTwoButtonConfirm({
		title: Loc.getMessage('IM_LIB_CONFIRM_DELETE_MESSAGE_WITH_THREAD_TITLE'),
		text: Loc.getMessagePlural('IM_LIB_CONFIRM_DELETE_MESSAGE_WITH_THREAD_TEXT', replyCount, {
			'#COUNT#': replyCount,
		}) ?? '',
		firstButtonCaption: Loc.getMessage('IM_LIB_CONFIRM_DELETE_MESSAGE_WITH_THREAD_CONFIRM'),
	});
};

export const showDeleteEmptyMessageConfirm = (): Promise<boolean> => {
	return showTwoButtonConfirm({
		title: Loc.getMessage('IM_LIB_CONFIRM_DELETE_EMPTY_MESSAGE_TITLE'),
		text: Loc.getMessage('IM_LIB_CONFIRM_DELETE_EMPTY_MESSAGE_TEXT'),
		firstButtonCaption: Loc.getMessage('IM_LIB_CONFIRM_DELETE_EMPTY_MESSAGE_CONFIRM'),
		popupId: DELETE_EMPTY_MESSAGE_POPUP_ID,
	});
};

export const showDeleteMessagesConfirm = (title: string): Promise<boolean> => {
	return showTwoButtonConfirm({
		title,
		firstButtonCaption: Loc.getMessage('IM_LIB_CONFIRM_DELETE_MESSAGES_TITLE'),
	});
};
