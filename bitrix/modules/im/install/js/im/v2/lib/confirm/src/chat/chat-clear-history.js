import { Loc } from 'main.core';
import { ActionByRole } from 'im.v2.const';

import { showTwoButtonConfirm } from '../base/base';

type ClearHistoryAction = typeof ActionByRole.deleteHistoryForSelf | typeof ActionByRole.deleteHistoryForAll;

const TEST_ID = 'im-confirm-clear-chat-history';

// Both actions are listed on purpose: an unknown one must not fall through to the text of the
// most destructive variant.
const TEXT_PHRASE_CODE_BY_ACTION = {
	[ActionByRole.deleteHistoryForSelf]: 'IM_LIB_CONFIRM_CLEAR_CHAT_HISTORY_FOR_ME_TEXT',
	[ActionByRole.deleteHistoryForAll]: 'IM_LIB_CONFIRM_CLEAR_CHAT_HISTORY_FOR_ALL_TEXT',
};

export const showClearChatHistoryConfirm = (action: ClearHistoryAction): Promise<boolean> => {
	const textPhraseCode = TEXT_PHRASE_CODE_BY_ACTION[action];
	if (!textPhraseCode)
	{
		return Promise.resolve(false);
	}

	return showTwoButtonConfirm({
		title: Loc.getMessage('IM_LIB_CONFIRM_CLEAR_CHAT_HISTORY_TITLE'),
		text: Loc.getMessage(textPhraseCode),
		firstButtonCaption: Loc.getMessage('IM_LIB_CONFIRM_CLEAR_CHAT_HISTORY_TITLE_CONFIRM'),
		testId: TEST_ID,
	});
};
