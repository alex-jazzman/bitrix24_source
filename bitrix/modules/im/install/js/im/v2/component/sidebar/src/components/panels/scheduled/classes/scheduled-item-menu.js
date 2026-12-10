import { Loc } from 'main.core';
import { Outline as OutlineIcons } from 'ui.icon-set.api.core';
import { MenuItemDesign, type MenuItemOptions } from 'ui.system.menu';

import { BaseMenu } from 'im.v2.lib.menu';

export type ScheduledItemActions = {
	sendNow: () => void,
	reschedule: () => void,
	copy: () => void,
	delete: () => void,
};

export class ScheduledItemMenu extends BaseMenu
{
	#actions: ScheduledItemActions;

	constructor(actions: ScheduledItemActions)
	{
		super();

		this.id = 'im-sidebar-scheduled-item-menu';
		this.#actions = actions;
	}

	getMenuItems(): MenuItemOptions[]
	{
		return [
			this.getSendNowItem(),
			this.getRescheduleItem(),
			this.getCopyItem(),
			this.getDeleteItem(),
		];
	}

	getSendNowItem(): MenuItemOptions
	{
		return {
			id: 'im-sidebar-scheduled-item-menu-send-now',
			title: Loc.getMessage('IM_SIDEBAR_SCHEDULED_ITEM_MENU_SEND_NOW'),
			icon: OutlineIcons.SEND,
			onClick: () => this.#actions.sendNow(),
		};
	}

	getRescheduleItem(): MenuItemOptions
	{
		return {
			id: 'im-sidebar-scheduled-item-menu-reschedule',
			title: Loc.getMessage('IM_SIDEBAR_SCHEDULED_ITEM_MENU_RESCHEDULE'),
			icon: OutlineIcons.CALENDAR_EMPTY,
			onClick: () => this.#actions.reschedule(),
		};
	}

	getCopyItem(): MenuItemOptions
	{
		return {
			id: 'im-sidebar-scheduled-item-menu-copy',
			title: Loc.getMessage('IM_SIDEBAR_SCHEDULED_ITEM_MENU_COPY'),
			icon: OutlineIcons.COPY,
			onClick: () => this.#actions.copy(),
		};
	}

	getDeleteItem(): MenuItemOptions
	{
		return {
			id: 'im-sidebar-scheduled-item-menu-delete',
			title: Loc.getMessage('IM_SIDEBAR_SCHEDULED_ITEM_MENU_DELETE'),
			icon: OutlineIcons.TRASHCAN,
			design: MenuItemDesign.Alert,
			onClick: () => this.#actions.delete(),
		};
	}
}
