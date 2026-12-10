import { Type } from 'main.core';
import { EventEmitter, type BaseEvent } from 'main.core.events';
import { MenuManager } from 'main.popup';

const MENU_ID = 'biconnector_superset_menu';
// The top bar keeps its submenu under this id and exposes no public getter for it.
const CHILD_MENU_ID = `main_buttons_popup_child_${MENU_ID}`;

// An item of a menu of the top bar («Еще» or a submenu) opens a slider while the keyboard focus is on the item.
// The menu is gone by the time the slider closes, and the slider would return the focus to nothing:
// it goes back to the button that opened the menu instead.
function onSliderOpenStart(event: BaseEvent): void
{
	const [sliderEvent] = event.getCompatData();
	const slider = sliderEvent?.getSlider?.();
	const menuButton = slider ? getButtonOfFocusedMenu() : null;
	if (!menuButton)
	{
		return;
	}

	slider.getFocusTrap?.()?.setRestoreFocus(() => menuButton);
}

function getButtonOfFocusedMenu(): ?HTMLElement
{
	const buttons = BX.Main?.interfaceButtonsManager?.getById(MENU_ID);
	const focused = document.activeElement;
	if (!buttons || !Type.isElementNode(focused))
	{
		return null;
	}

	const moreMenu = buttons.getMoreMenu();
	if (moreMenu && menuContains(moreMenu, focused))
	{
		return buttons.getMoreButton()?.firstElementChild ?? null;
	}

	const childMenu = MenuManager.getMenuById(CHILD_MENU_ID);
	if (childMenu && menuContains(childMenu, focused))
	{
		return childMenu.bindElement?.firstElementChild ?? null;
	}

	return null;
}

function menuContains(menu, element: HTMLElement): boolean
{
	if (menu.getPopupWindow().getPopupContainer()?.contains(element))
	{
		return true;
	}

	return menu.getMenuItems().some((item) => {
		const subMenu = item.getSubMenu();

		return Boolean(subMenu) && menuContains(subMenu, element);
	});
}

EventEmitter.subscribe('SidePanel.Slider:onOpenStart', onSliderOpenStart);
