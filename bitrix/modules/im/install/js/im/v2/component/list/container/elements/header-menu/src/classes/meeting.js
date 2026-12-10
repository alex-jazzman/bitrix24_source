import { Core } from 'im.v2.application.core';
import { ParentChatScope, RecentType } from 'im.v2.const';
import { Analytics } from 'im.v2.lib.analytics';
import { ReadAllOperation } from 'im.v2.lib.menu';

import { BaseRecentHeaderMenu } from './base';

// The meetings tab of the folder strip. It cannot share the menu registered under the calendar section:
// that one belongs to the calendar tab of a project and is scoped to the parent chat of that project,
// while this tab gathers the meetings of the whole portal.
export class MeetingHeaderMenu extends BaseRecentHeaderMenu
{
	onReadAllClick()
	{
		Analytics.getInstance().recentHeaderMenu.onReadAllMeetingChats();

		ReadAllOperation.runBySection(RecentType.calendar, ParentChatScope.all);
	}

	getUnreadCounter(): number
	{
		return Core.getStore().getters['counters/getCounterByRecentType'](RecentType.calendar);
	}
}
