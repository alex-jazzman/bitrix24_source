/**
 * @module more-menu/item-click/src/menu-item-click
 */
jn.define('more-menu/item-click/src/menu-item-click', (require, exports, module) => {
	const { handleItemClick } = require('more-menu/utils');
	const { SHOW_OTP_CODE_ITEM_ID, showOtpCode } = require('more-menu/item-click/src/otp-code-menu-item');

	/**
	 * @param {object} [item]
	 */
	const handleMenuItemClick = (item) => {
		if (item?.id === SHOW_OTP_CODE_ITEM_ID)
		{
			void showOtpCode();

			return;
		}

		handleItemClick(item);
	};

	module.exports = { handleMenuItemClick };
});
