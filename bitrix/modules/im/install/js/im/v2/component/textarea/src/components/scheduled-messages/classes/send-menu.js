import { Loc } from 'main.core';
import { Outline as OutlineIcons } from 'ui.icon-set.api.core';
import { type MenuItemOptions, type MenuOptions } from 'ui.system.menu';

import { PopupType } from 'im.v2.const';
import { BaseMenu } from 'im.v2.lib.menu';

export const SEND_LATER_ITEM_ID = 'im-elements-send-later-item';

export class SendMenu extends BaseMenu
{
	static events = {
		...BaseMenu.events,
		scheduleLater: 'scheduleLater',
	};

	context: { dialogId: string };

	constructor()
	{
		super();

		this.id = PopupType.sendButtonMenu;
	}

	getMenuOptions(): MenuOptions
	{
		return {
			...super.getMenuOptions(),
			angle: false,
		};
	}

	getMenuItems(): MenuItemOptions[]
	{
		return [this.getScheduleLaterItem()];
	}

	getScheduleLaterItem(): MenuItemOptions
	{
		return {
			id: SEND_LATER_ITEM_ID,
			title: Loc.getMessage('IM_TEXTAREA_SEND_LATER'),
			icon: OutlineIcons.CLOCK,
			onClick: () => {
				this.emit(SendMenu.events.scheduleLater, { dialogId: this.context.dialogId });
				this.close();
			},
		};
	}
}
