/**
 * @module settings-v2/controller/bitrix-gpt-voice
 */
jn.define('settings-v2/controller/bitrix-gpt-voice', (require, exports, module) => {
	const { BaseSettingController } = require('settings-v2/controller/base');
	const { VoicePreference } = require('bitrix-gpt/voice-preference');
	const { AnalyticsEvent } = require('analytics');

	/**
	 * The personal switch of the voice widget (ADR, 3.3): sent only when the value actually changes.
	 *
	 * @param {boolean} enabled
	 */
	const sendVisibilityEvent = (enabled) => {
		try
		{
			new AnalyticsEvent({
				tool: 'ai',
				category: 'voice_operations',
				event: enabled ? 'show_for_self' : 'hide_for_self',
				c_section: 'settings',
				c_sub_section: 'main_settings',
			}).send();
		}
		catch (error)
		{
			console.error('BitrixGptVoiceSettingController: event is not sent', error);
		}
	};

	class BitrixGptVoiceSettingController extends BaseSettingController
	{
		constructor()
		{
			super({ settingId: 'bitrixGptVoice', fallbackValue: true });
		}

		async get()
		{
			return VoicePreference.isEnabled();
		}

		async set(value)
		{
			const changed = VoicePreference.isEnabled() !== (value === true);
			VoicePreference.setEnabled(value);
			if (changed)
			{
				sendVisibilityEvent(value === true);
			}
			this.onChange?.(value);

			return value;
		}
	}

	module.exports = { BitrixGptVoiceSettingController };
});
