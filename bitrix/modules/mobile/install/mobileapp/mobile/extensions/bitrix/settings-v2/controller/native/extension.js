/**
 * @module settings-v2/controller/native
 */
jn.define('settings-v2/controller/native', (require, exports, module) => {
	const { BaseSettingController } = require('settings-v2/controller/base');
	const { SettingApplyStatus } = require('settings-v2/const');
	const { appConfig } = require('native/config');

	class NativeSettingController extends BaseSettingController
	{
		/**
		 * @public
		 */
		async get()
		{
			return this.readSettings((settingsList) => this.getValueOf(settingsList));
		}

		/**
		 * @public
		 * @param {*} value
		 * @return {Promise<SettingApplyResult>}
		 */
		async set(value)
		{
			try
			{
				const currentSetting = await this.getCurrentSetting();

				if (currentSetting.reloadOnChanged)
				{
					return await this.applyConfirmed(currentSetting, value);
				}

				return await this.apply(currentSetting, value);
			}
			catch (e)
			{
				console.error(e);

				return {
					status: SettingApplyStatus.ERROR,
					value,
				};
			}
		}

		/**
		 * @param {NativeSetting} currentSetting
		 * @param {*} value
		 * @return {Promise<SettingApplyResult>}
		 */
		async applyConfirmed(currentSetting, value)
		{
			return new Promise((resolve) => {
				this.showOnChangeAlert(
					async () => {
						resolve(await this.apply(currentSetting, value));
					},
					() => {
						resolve({
							status: SettingApplyStatus.CANCELLED,
							value,
						});
					},
				);
			});
		}

		/**
		 * The result waits for the onChange subscriber. The value is already written at that point,
		 * so a failing subscriber does not turn the result into an error.
		 *
		 * @param {NativeSetting} currentSetting
		 * @param {*} value
		 * @return {Promise<SettingApplyResult>}
		 */
		async apply(currentSetting, value)
		{
			try
			{
				await currentSetting.set(value);
			}
			catch (e)
			{
				console.error(e);

				return {
					status: SettingApplyStatus.ERROR,
					value,
				};
			}

			try
			{
				await this.onChange?.(value);
			}
			catch (e)
			{
				console.error(e);
			}

			return {
				status: SettingApplyStatus.SUCCESS,
				value,
			};
		}

		async getCurrentSetting()
		{
			return this.findSetting(await this.getSettingsList());
		}

		/**
		 * @protected
		 * @template T
		 * @param {function(Array<NativeSetting>): T} reader reads one snapshot of the native settings
		 * @return {Promise<?T>} null when the native settings cannot be read
		 */
		async readSettings(reader)
		{
			try
			{
				return reader(await this.getSettingsList());
			}
			catch (e)
			{
				console.warn(e);

				return null;
			}
		}

		/**
		 * @protected
		 * @param {Array<NativeSetting>} settingsList
		 * @return {*} null when the setting is absent
		 */
		getValueOf(settingsList)
		{
			const setting = this.findSetting(settingsList);

			return setting ? (setting.value ?? this.fallbackValue) : null;
		}

		/**
		 * @protected
		 * @param {Array<NativeSetting>} settingsList
		 * @param {string} [settingId]
		 * @return {NativeSetting|undefined}
		 */
		findSetting(settingsList, settingId = this.settingId)
		{
			return settingsList.find((setting) => setting.id === settingId);
		}

		/**
		 * @protected
		 * @return {Promise<Array<NativeSetting>>}
		 */
		async getSettingsList()
		{
			return await appConfig.getSettings() ?? [];
		}
	}

	module.exports = {
		NativeSettingController,
	};
});
