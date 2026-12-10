import { Loc } from 'main.core';
import { Outline as OutlineIcons } from 'ui.icon-set.api.core';
import { type MenuItemOptions } from 'ui.system.menu';

import { Analytics } from 'im.v2.lib.analytics';
import { type ImModelFolder } from 'im.v2.model';

import { BaseMenu } from '../base/base';
import { ReadAllOperation } from './read-all';

// Test label of every item of this menu is `{menu id}-{action}`, as in the folder menus.
const MENU_ID = 'im-list-read-all-menu';

export class ReadAllMenu extends BaseMenu
{
	context: { folder: ImModelFolder };

	constructor()
	{
		super();

		this.id = MENU_ID;
	}

	getMenuItems(): MenuItemOptions[]
	{
		return [this.getReadAllItem()];
	}

	getReadAllItem(): MenuItemOptions
	{
		return {
			title: Loc.getMessage('IM_LIB_MENU_READ_ALL_CHATS'),
			icon: OutlineIcons.CHATS_WITH_CHECK,
			dataset: { testid: `${MENU_ID}-read-all` },
			onClick: () => {
				Analytics.getInstance().recentHeaderMenu.onReadAllFolderFromButton(this.context.folder);

				ReadAllOperation.runByFolder(this.context.folder);
			},
		};
	}
}
