import { Loc } from 'main.core';
import { type MenuItemOptions, type MenuOptions } from 'ui.system.menu';

import { BaseMenu } from 'im.v2.lib.menu';

import { type QuickAction } from '../types/quick-action';

export class QuickActionMenu extends BaseMenu
{
	context: { actions: QuickAction[] };

	// opening a menu closes whatever stands under the same id, and the base menu gives one id to every
	// menu that names none, so the bar names its own
	constructor(id: string)
	{
		super();

		this.id = id;
	}

	// the base menu asks for room below by default and lands above only when there is none
	getMenuOptions(): MenuOptions
	{
		return {
			...super.getMenuOptions(),
			bindOptions: { position: 'top' },
		};
	}

	getMenuItems(): MenuItemOptions[]
	{
		return this.context.actions.map((action: QuickAction) => this.getActionItem(action));
	}

	getActionItem(action: QuickAction): MenuItemOptions
	{
		return {
			title: Loc.getMessage(action.labelCode),
			icon: action.icon,
			dataset: { testid: action.testId },
			// the menu of the design system calls onClick with nothing, so the pressed item cannot be
			// handed over - the button the menu stands on goes over instead
			onClick: () => action.clickHandler(this.target),
		};
	}
}
