import { Loc } from 'main.core';
import { type BaseEvent } from 'main.core.events';
import { Outline as OutlineIcons } from 'ui.icon-set.api.core';
import { MenuItemDesign, type MenuItemOptions, type MenuOptions } from 'ui.system.menu';

import { RolesDialog, RolesDialogEvents } from 'ai.roles-dialog';
import { type Role } from 'ai.engine';

import { Feature, FeatureManager } from 'im.v2.lib.feature';
import { BaseMenu } from 'im.v2.lib.menu';
import { runAction } from 'im.v2.lib.rest';
import { RestMethod } from 'im.v2.const';

type ModeMenuContext = {
	dialogId: string,
};

export class ModeMenu extends BaseMenu
{
	context: ModeMenuContext;
	#rolesDialog: ?RolesDialog = null;
	#researchContext: ?ModeMenuContext = null;

	constructor()
	{
		super();
		this.id = 'im-copilot-mode-menu';
		this.onSelectRoleHandler = (event: BaseEvent) => this.#onSelectRole(event);
	}

	getMenuOptions(): MenuOptions
	{
		return {
			...super.getMenuOptions(),
			bindOptions: { forceBindPosition: true, position: 'top' },
			offsetTop: 6,
			width: 280,
			closeTimeout: 700,
			closeOnItemClick: false,
		};
	}

	getMenuItems(): (MenuItemOptions | null)[]
	{
		return [
			this.getResearchItem(),
			this.getRoleItem(),
		];
	}

	getResearchItem(): MenuItemOptions | null
	{
		if (!FeatureManager.isFeatureAvailable(Feature.isBitrixGptResearchAvailable))
		{
			return null;
		}

		const context = this.context;
		const { dialogId } = context;
		this.#researchContext = context;
		const isTempChat = this.store.getters['copilot/chats/isTempChat'](dialogId);
		const isResearchEnabled = this.store.getters['copilot/chats/isResearchEnabled'](dialogId);

		return {
			title: Loc.getMessage('IM_CONTENT_COPILOT_MODE_MENU_RESEARCH'),
			icon: isResearchEnabled ? OutlineIcons.CIRCLE_CHECK : OutlineIcons.AI_STARS,
			design: this.#getResearchDesign(!isTempChat, isResearchEnabled),
			onClick: () => {
				if (this.#researchContext !== context || this.context !== context || this.context.dialogId !== dialogId)
				{
					return;
				}

				if (this.store.getters['copilot/chats/isTempChat'](dialogId)
					|| !FeatureManager.isFeatureAvailable(Feature.isBitrixGptResearchAvailable))
				{
					return;
				}

				this.store.dispatch('copilot/chats/toggleResearch', dialogId);
				this.close();
			},
		};
	}

	close(): void
	{
		this.#researchContext = null;
		super.close();
	}

	getRoleItem(): MenuItemOptions
	{
		return {
			title: Loc.getMessage('IM_CONTENT_COPILOT_MODE_MENU_ROLE'),
			icon: OutlineIcons.ROLES_LIBRARY,
			onClick: () => {
				this.#openRolesDialog();
				this.close();
			},
		};
	}

	#destroyRolesDialog(): void
	{
		if (!this.#rolesDialog)
		{
			return;
		}

		this.#rolesDialog.unsubscribe(RolesDialogEvents.SELECT_ROLE, this.onSelectRoleHandler);
		this.#rolesDialog.hide();
		this.#rolesDialog = null;
	}

	#getResearchDesign(isAvailable: boolean, isResearchEnabled: boolean)
	{
		const hasUpdatedDesign = FeatureManager.isFeatureAvailable(Feature.isBitrixGptV2Available);

		if (!isAvailable)
		{
			return MenuItemDesign.Disabled;
		}

		if (isResearchEnabled)
		{
			return hasUpdatedDesign ? MenuItemDesign.Accent2 : MenuItemDesign.Copilot;
		}

		return MenuItemDesign.Default;
	}

	#openRolesDialog(): void
	{
		const currentRoleCode = this.store.getters['copilot/chats/getRole'](this.context.dialogId)?.code;

		this.#rolesDialog = new RolesDialog({
			moduleId: 'im',
			contextId: 'im-copilot-mode-menu',
			title: Loc.getMessage('IM_CONTENT_COPILOT_MODE_MENU_ROLE'),
			selectedRoleCode: currentRoleCode,
		});

		this.#rolesDialog.subscribe(RolesDialogEvents.SELECT_ROLE, this.onSelectRoleHandler);

		void this.#rolesDialog.show();
	}

	#onSelectRole(event: BaseEvent): void
	{
		this.#destroyRolesDialog();

		const { role } = event.getData();
		if (!role)
		{
			return;
		}

		this.#updateRole(role);
	}

	#updateRole(newRole: Role): void
	{
		const { dialogId } = this.context;
		const currentRole = this.store.getters['copilot/chats/getRole'](dialogId);

		if (currentRole?.code === newRole.code)
		{
			return;
		}

		void this.store.dispatch('copilot/chats/set', { dialogId, role: newRole.code });
		void this.store.dispatch('copilot/roles/add', [newRole]);

		runAction(RestMethod.imV2ChatCopilotUpdateRole, {
			data: { dialogId, role: newRole.code },
		});
	}
}
