/**
 * @module settings-v2/controller/font-size
 */
jn.define('settings-v2/controller/font-size', (require, exports, module) => {
	const { NativeSettingController } = require('settings-v2/controller/native');
	const { NativeSettingsId } = require('settings-v2/const');
	const { Feature } = require('feature');

	/**
	 * @typedef {Object} FontSizeState
	 * @property {string} value the card to show
	 * @property {boolean} disabled whether the system text size mode locks the cards
	 */

	/**
	 * Font size cards. While the system text size mode is on, the native app_font_size holds the effective
	 * scale, so the cards show the user's own choice from app_font_size_system and stay locked.
	 *
	 * The page asks isDisabled() synchronously while rendering, so the controller keeps the lock of the last
	 * read state or of the last applied system mode.
	 */
	class FontSizeSettingController extends NativeSettingController
	{
		constructor(props)
		{
			super(props);

			this.systemModeEnabled = false;
		}

		/**
		 * @public
		 * @return {Promise<?string>}
		 */
		async get()
		{
			const state = await this.readState();

			this.systemModeEnabled = state?.disabled === true;

			return state?.value ?? null;
		}

		/**
		 * @public
		 * @returns {boolean}
		 */
		isDisabled()
		{
			return this.systemModeEnabled;
		}

		/**
		 * The lock follows the applied mode rather than a re-read, which may fail or lag behind the native setting.
		 *
		 * @public
		 * @param {boolean} systemModeEnabled
		 * @return {Promise<?string>} null when the native settings cannot be read
		 */
		async applySystemMode(systemModeEnabled)
		{
			this.systemModeEnabled = systemModeEnabled === true;

			const state = await this.readState(this.systemModeEnabled);

			return state?.value ?? null;
		}

		/**
		 * The card value and the lock from one snapshot of the native settings.
		 *
		 * @public
		 * @param {?boolean} [systemModeEnabled] the applied mode; when omitted, the mode of the snapshot
		 * @return {Promise<?FontSizeState>} null when the font size setting is unavailable
		 */
		readState(systemModeEnabled = null)
		{
			return this.readSettings((settingsList) => {
				const value = this.getValueOf(settingsList);

				if (value === null)
				{
					return null;
				}

				const systemSetting = this.findSetting(settingsList, NativeSettingsId.APP_FONT_SIZE_SYSTEM);

				// with the flag off the native may still expose a stored mode until the next session
				const disabled = systemModeEnabled ?? (
					Feature.isAppFontSizeSystemEnabled() && systemSetting?.value === true
				);

				return {
					value: disabled ? (systemSetting?.optionData?.userValue ?? value) : value,
					disabled,
				};
			});
		}
	}

	module.exports = {
		FontSizeSettingController,
	};
});
