/**
 * @module more-menu/block/settings-list/src/otp-code-availability
 */
jn.define('more-menu/block/settings-list/src/otp-code-availability', (require, exports, module) => {
	const { feature } = require('native/feature') ?? {};
	const { security } = require('native/auth') ?? {};

	const SHOW_OTP_CODE_FEATURE_FLAG = 'auth_2fa_show_otp_code';

	/**
	 * @class OtpCodeAvailability
	 */
	class OtpCodeAvailability
	{
		static #isAvailable = false;
		static #resolving = null;

		/**
		 * @return {boolean}
		 */
		static isAvailable()
		{
			return OtpCodeAvailability.#isAvailable;
		}

		/**
		 * @return {Promise<boolean>}
		 */
		static refresh()
		{
			OtpCodeAvailability.#resolving ??= OtpCodeAvailability.#probe();

			return OtpCodeAvailability.#resolving;
		}

		/**
		 * @return {Promise<boolean>}
		 */
		static async #probe()
		{
			try
			{
				OtpCodeAvailability.#isAvailable = await OtpCodeAvailability.#detect();
			}
			catch (error)
			{
				OtpCodeAvailability.#isAvailable = false;
				console.warn('OtpCodeAvailability: isTrustedDevice() failed', error?.code, error?.message);
			}
			finally
			{
				OtpCodeAvailability.#resolving = null;
			}

			return OtpCodeAvailability.#isAvailable;
		}

		/**
		 * @return {Promise<boolean>}
		 */
		static async #detect()
		{
			const isSupported = typeof security?.showOtpCode === 'function'
				&& feature?.isFeatureEnabled?.(SHOW_OTP_CODE_FEATURE_FLAG) === true;

			if (!isSupported)
			{
				return false;
			}

			const isTrustedDevice = await security.isTrustedDevice();

			return isTrustedDevice === true;
		}
	}

	module.exports = { OtpCodeAvailability };
});
