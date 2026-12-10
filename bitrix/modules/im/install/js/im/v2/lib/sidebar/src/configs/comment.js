import { Loc } from 'main.core';

import { Core } from 'im.v2.application.core';
import { ChatType, SidebarMainPanelBlock } from 'im.v2.const';
import { ThreadManager } from 'im.v2.lib.channel';

import { SidebarPreset } from '../classes/preset';

import type { ImModelChat } from 'im.v2.model';

const isComment = (chatContext: ImModelChat) => chatContext.type === ChatType.comment;

// Q-2: the sidebar of a thread keeps the header menu for the sake of one action - the identifier of
// its chat (AC-031). Comments of a channel keep the menu off, as they are today (LBS 86).
const isHeaderMenuEnabled = (dialogId: string): boolean => {
	if (!ThreadManager.isThread(dialogId))
	{
		return false;
	}

	// The only item of the menu is hidden from a guest, and an empty menu would leave a dangling icon
	return !Core.getStore().getters['users/isGuest'](Core.getUserId());
};

const commentPreset = new SidebarPreset({
	blocks: [
		SidebarMainPanelBlock.post,
		// A thread outside a channel is weighed by the history rule of its parent, so the row has to be
		// reachable here; BlockFilter takes it away where the rule of the owner does not apply, and the
		// comments of a channel keep the exception of the channel.
		SidebarMainPanelBlock.tariffLimit,
		SidebarMainPanelBlock.info,
		SidebarMainPanelBlock.fileList,
		SidebarMainPanelBlock.taskList,
		SidebarMainPanelBlock.meetingList,
	],
	getHeaderTitle: () => Loc.getMessage('IM_SIDEBAR_COMMENTS_HEADER_TITLE'),
	isHeaderMenuEnabled,
});

export { isComment, commentPreset };
