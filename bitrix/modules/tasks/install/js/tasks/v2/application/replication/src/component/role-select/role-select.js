import { Loc } from 'main.core';
import { ButtonManager, type Button } from 'ui.buttons';
import { Menu, type MenuItemOptions } from 'ui.system.menu';

import { RoleId, RoleLocMessage } from '../../lib/role';

export type Params = {
	button: HTMLElement,
	roleId: string,
	onSelect: (roleId: string) => void,
};

/**
 * Role-slice switch button for the section: a server-rendered DS toolbar button +
 * a role dropdown menu (ui.system.menu). Modeled on the task list's "All roles"
 * button, but without the task.list wiring (counters, PULL, analytics, main.filter).
 */
export class RoleSelect
{
	#current: string;
	#onSelect: (roleId: string) => void;

	#button: Button;
	#menu: Menu;

	constructor(params: Params)
	{
		this.#current = params.roleId || RoleId.All;
		this.#onSelect = params.onSelect;

		this.#menu = new Menu({
			items: this.#menuItems,
			offsetTop: 6,
		});

		this.#button = ButtonManager.createFromNode(params.button);
		this.setRole(this.#current);
		this.#button.bindEvent('click', (): void => {
			this.#menu.show(this.#button.getContainer());
		});
	}

	destroy(): void
	{
		if (this.#menu.getPopup())
		{
			this.#menu.destroy();
		}
	}

	setRole(roleId: string): void
	{
		this.#current = Object.values(RoleId).includes(roleId) ? roleId : RoleId.All;
		this.#button.setText(Loc.getMessage(RoleLocMessage[this.#current]));
		this.#menu.updateItems(this.#menuItems);
	}

	get #menuItems(): MenuItemOptions[]
	{
		return Object.values(RoleId).map((roleId: string): MenuItemOptions => ({
			title: Loc.getMessage(RoleLocMessage[roleId]),
			isSelected: roleId === this.#current,
			onClick: (): void => this.#select(roleId),
		}));
	}

	#select(roleId: string): void
	{
		if (roleId === this.#current)
		{
			this.#menu.close();

			return;
		}

		this.setRole(roleId);
		this.#onSelect(roleId);
		this.#menu.close();
	}
}
