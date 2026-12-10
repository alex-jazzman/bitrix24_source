/* eslint-disable */
(function (main_core, main_core_events, main_popup) {
	'use strict';

	const MENU_ID = 'biconnector_superset_menu';
	// The top bar keeps its submenu under this id and exposes no public getter for it.
	const CHILD_MENU_ID = `main_buttons_popup_child_${MENU_ID}`;

	// An item of a menu of the top bar («Еще» or a submenu) opens a slider while the keyboard focus is on the item.
	// The menu is gone by the time the slider closes, and the slider would return the focus to nothing:
	// it goes back to the button that opened the menu instead.
	function onSliderOpenStart(event) {
		const [sliderEvent] = event.getCompatData();
		const slider = sliderEvent?.getSlider?.();
		const menuButton = slider ? getButtonOfFocusedMenu() : null;
		if (!menuButton) {
			return;
		}
		slider.getFocusTrap?.()?.setRestoreFocus(() => menuButton);
	}
	function getButtonOfFocusedMenu() {
		const buttons = BX.Main?.interfaceButtonsManager?.getById(MENU_ID);
		const focused = document.activeElement;
		if (!buttons || !main_core.Type.isElementNode(focused)) {
			return null;
		}
		const moreMenu = buttons.getMoreMenu();
		if (moreMenu && menuContains(moreMenu, focused)) {
			return buttons.getMoreButton()?.firstElementChild ?? null;
		}
		const childMenu = main_popup.MenuManager.getMenuById(CHILD_MENU_ID);
		if (childMenu && menuContains(childMenu, focused)) {
			return childMenu.bindElement?.firstElementChild ?? null;
		}
		return null;
	}
	function menuContains(menu, element) {
		if (menu.getPopupWindow().getPopupContainer()?.contains(element)) {
			return true;
		}
		return menu.getMenuItems().some(item => {
			const subMenu = item.getSubMenu();
			return Boolean(subMenu) && menuContains(subMenu, element);
		});
	}
	main_core_events.EventEmitter.subscribe('SidePanel.Slider:onOpenStart', onSliderOpenStart);

})(BX, BX.Event, BX.Main);
//# sourceMappingURL=script.js.map
