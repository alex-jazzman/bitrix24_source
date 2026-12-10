/**
 * @module more-menu/item-click/src/otp-code-menu-item
 */
jn.define('more-menu/item-click/src/otp-code-menu-item', (require, exports, module) => {
	const { security } = require('native/auth') ?? {};

	const SHOW_OTP_CODE_ITEM_ID = 'show_otp_code';
	const OTP_CODE_ALREADY_SHOWN_ERROR = 4;

	/**
	 * @return {Promise<void>}
	 */
	const showOtpCode = async () => {
		try
		{
			await security.showOtpCode();
		}
		catch (error)
		{
			if (error?.code !== OTP_CODE_ALREADY_SHOWN_ERROR)
			{
				console.warn('OtpCodeMenuItem: showOtpCode() failed', error?.code, error?.message);
			}
		}
	};

	module.exports = { SHOW_OTP_CODE_ITEM_ID, showOtpCode };
});
