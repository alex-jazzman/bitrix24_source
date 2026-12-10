import { MenuItemDesign, type MenuItemOptions } from 'ui.system.menu';

import { Core } from 'im.v2.application.core';
import { MembersMenu, type MembersMenuContext } from 'im.v2.component.sidebar';

import { StatusGroup } from 'imopenlines.v2.const';
import { type ImolModelSession } from 'imopenlines.v2.model';

export class OpenLinesMembersMenu extends MembersMenu
{
	context: MembersMenuContext;

	getMenuItems(): MenuItemOptions[]
	{
		if (this.#isTargetUserLinesClient())
		{
			if (this.#isSessionNew())
			{
				return [{ ...this.getMentionItem(), design: MenuItemDesign.Disabled, onClick: () => {} }];
			}

			return [this.getMentionItem()];
		}

		return super.getMenuItems();
	}

	#isTargetUserLinesClient(): boolean
	{
		const connector = Core.getStore().getters['openLines/connector/getByDialogId'](this.context.dialog.dialogId);

		return this.context.user.id === connector?.connectorUserId;
	}

	#isSessionNew(): boolean
	{
		const session: ?ImolModelSession = Core.getStore().getters['openLines/sessions/getByChatId'](this.context.dialog.chatId);

		return session?.status === StatusGroup.new;
	}
}
