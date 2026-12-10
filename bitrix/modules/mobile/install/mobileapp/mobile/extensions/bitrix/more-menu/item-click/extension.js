/**
 * @module more-menu/item-click
 */
jn.define('more-menu/item-click', (require, exports, module) => {
	const { handleMenuItemClick } = require('more-menu/item-click/src/menu-item-click');
	const { SHOW_OTP_CODE_ITEM_ID } = require('more-menu/item-click/src/otp-code-menu-item');

	module.exports = { handleMenuItemClick, SHOW_OTP_CODE_ITEM_ID };
});
