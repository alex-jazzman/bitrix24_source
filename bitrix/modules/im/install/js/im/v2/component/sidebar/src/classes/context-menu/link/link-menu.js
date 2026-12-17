import { Loc } from 'main.core';

import { SidebarMenu } from '../sidebar-base-menu';
import { LinkManager } from './link-manager';

import type { MenuItemOptions } from 'ui.system.menu';
import type { ApplicationContext } from 'im.v2.const';

export class LinkMenu extends SidebarMenu
{
	constructor(applicationContext: ApplicationContext)
	{
		super(applicationContext);

		this.linkManager = new LinkManager();
	}

	getMenuItems(): MenuItemOptions | null[]
	{
		return [
			this.getOpenContextMessageItem(),
			this.getCopyLinkItem(Loc.getMessage('IM_SIDEBAR_MENU_COPY_LINK')),
			this.getDeleteLinkItem(),
		];
	}

	getDeleteLinkItem(): ?MenuItemOptions
	{
		if (!this.canDeleteOwnItem(this.context.authorId))
		{
			return null;
		}

		return {
			title: Loc.getMessage('IM_SIDEBAR_MENU_DELETE_FROM_LINKS'),
			dataset: { testid: 'im-sidebar-menu-delete-link' },
			onClick: function() {
				this.linkManager.delete(this.context);
				this.menuInstance.close();
			}.bind(this),
		};
	}
}
