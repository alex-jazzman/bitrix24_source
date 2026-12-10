/**
 * @module bitrix-gpt/voice-preference
 */
/* global GptOrb */
jn.define('bitrix-gpt/voice-preference', (require, exports, module) => {
	const { feature } = require('native/feature');
	const { runAction } = require('rest/transport');
	const VOICE_PREFERENCE_CHANGED_EVENT = 'BitrixGPT.VoicePreference:changed';
	const VOICE_PREFERENCE_STORAGE_KEY = 'bitrix-gpt.voice-preference.enabled';
	const AVAILABILITY_STORAGE_ID = 'bitrix-gpt.voice-availability';
	const AVAILABILITY_STORAGE_KEY = 'available';

	let availabilityRequest = null;

	function checkPortalFlag()
	{
		const { checkFeatureFlag, FeatureFlagType } = require('feature-flag');

		return checkFeatureFlag(FeatureFlagType.BITRIX_GPT_VOICE);
	}

	function getAvailabilityStorage()
	{
		return Application.sharedStorage(AVAILABILITY_STORAGE_ID);
	}

	async function requestPortalAvailability()
	{
		const response = await runAction('mobile.BitrixGptVoice.getAvailability');

		return response?.data?.available === true;
	}

	function hasNativeOrb()
	{
		// Older builds may enable media_voice_recorder before the native GptOrb element exists.
		return typeof GptOrb !== 'undefined';
	}

	class VoicePreference
	{
		static isEnabled(storage = Application.storage)
		{
			return storage.get(VOICE_PREFERENCE_STORAGE_KEY, true) !== false;
		}

		static setEnabled(enabled, storage = Application.storage, events = BX)
		{
			const value = enabled === true;
			storage.set(VOICE_PREFERENCE_STORAGE_KEY, value);
			events.postComponentEvent(VOICE_PREFERENCE_CHANGED_EVENT, [{ enabled: value }]);
		}

		static async isAvailable(
			nativeFeature = feature,
			checkFlag = checkPortalFlag,
			isOrbSupported = hasNativeOrb,
			checkAvailability = () => VoicePreference.getPortalAvailability(),
		)
		{
			try
			{
				return nativeFeature?.isFeatureEnabled?.('media_voice_recorder') === true
					&& isOrbSupported() === true
					&& await checkFlag() === true
					&& await checkAvailability() === true;
			}
			catch
			{
				return false;
			}
		}

		/**
		 * The feature flag is cached for a day, while availability follows portal settings,
		 * so it is requested once per app launch and shared between contexts.
		 */
		static async getPortalAvailability(storage = getAvailabilityStorage(), request = requestPortalAvailability)
		{
			const stored = storage.get(AVAILABILITY_STORAGE_KEY);
			if (stored === 'Y' || stored === 'N')
			{
				return stored === 'Y';
			}

			availabilityRequest ??= request()
				.then((available) => {
					storage.set(AVAILABILITY_STORAGE_KEY, available ? 'Y' : 'N');

					return available;
				})
				.finally(() => {
					availabilityRequest = null;
				})
			;

			return availabilityRequest;
		}

		static resetPortalAvailability(storage = getAvailabilityStorage())
		{
			storage.clear();
		}
	}

	module.exports = { VoicePreference, VOICE_PREFERENCE_CHANGED_EVENT };
});
