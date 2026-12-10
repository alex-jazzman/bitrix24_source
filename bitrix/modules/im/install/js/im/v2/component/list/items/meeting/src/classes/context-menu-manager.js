import { type MenuItemOptions } from 'ui.system.menu';

import { RecentMenu } from 'im.v2.lib.menu';

export class MeetingRecentMenu extends RecentMenu
{
	// No "leave": the membership of a meeting chat follows the calendar event, so leaving the chat
	// would diverge from the participants of the meeting itself.
	getMenuItems(): MenuItemOptions[]
	{
		return [
			this.getUnreadMessageItem(),
			this.getPinMessageItem(),
			this.getAddToFolderItem(),
			this.getMuteItem(),
			this.getHideItem(),
		];
	}
}
