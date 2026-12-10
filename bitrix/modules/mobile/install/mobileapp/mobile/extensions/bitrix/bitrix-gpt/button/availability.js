/**
 * @module bitrix-gpt/button/availability
 */
jn.define('bitrix-gpt/button/availability', (require, exports, module) => {
	const { VoicePreference } = require('bitrix-gpt/voice-preference');

	async function isVoiceWidgetAvailable(nativeFeature, checkFlag, isOrbSupported, checkAvailability)
	{
		if (!VoicePreference.isEnabled())
		{
			return false;
		}

		return await VoicePreference.isAvailable(nativeFeature, checkFlag, isOrbSupported, checkAvailability) && VoicePreference.isEnabled();
	}

	module.exports = { isVoiceWidgetAvailable };
});
