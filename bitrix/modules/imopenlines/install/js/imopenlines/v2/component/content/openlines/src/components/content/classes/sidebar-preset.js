import { ChatType, SidebarMainPanelBlock } from 'im.v2.const';
import { SidebarPreset } from 'im.v2.lib.sidebar';
import { type ImModelChat } from 'im.v2.model';

import { OpenLinesMainMenu } from './main-menu';
import { OpenLinesMembersMenu } from './members-menu';

export const isLinesChat = (chat: ImModelChat) => chat.type === ChatType.lines;

export const openLinesSidebarPreset = new SidebarPreset({
	blocks: [
		SidebarMainPanelBlock.chat,
		SidebarMainPanelBlock.info,
		SidebarMainPanelBlock.fileList,
		SidebarMainPanelBlock.taskList,
		SidebarMainPanelBlock.meetingList,
		SidebarMainPanelBlock.marketAppList,
	],
	isHeaderMenuEnabled: () => true,
	getHeaderMenu: () => OpenLinesMainMenu,
	getMembersMenu: () => OpenLinesMembersMenu,
});
