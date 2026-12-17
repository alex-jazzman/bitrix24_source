/**
 * @module actions/more-menu-highlight
 */
jn.define('actions/more-menu-highlight', (require, exports, module) => {
	const { NAVIGATION_EVENTS } = require('navigator/more-tab/meta');
	const { Type } = require('type');

	/**
	 * Asks the More menu to become the active tab, scroll to its item and highlight it. The menu lives in a
	 * context of its own, so the request goes there as a component event.
	 *
	 * @param {string} menuItemId the id of the item in the menu, e.g. `go_to_web`
	 * @return {boolean} whether the request was sent
	 */
	const highlightMoreMenuItem = (menuItemId) => {
		if (!Type.isStringFilled(menuItemId))
		{
			return false;
		}

		BX.postComponentEvent(NAVIGATION_EVENTS.SCROLL_TO_MENU_ITEM, [{ menuItemId, highlightItem: true }]);

		return true;
	};

	module.exports = { highlightMoreMenuItem };
});
