/**
 * @module bitrix-gpt/voice-runtime/src/availability
 */
jn.define('bitrix-gpt/voice-runtime/src/availability', (require, exports, module) => {
	const { runAction } = require('rest/transport');
	const { feature } = require('native/feature');

	function checkRecordingAvailability(request = runAction, nativeFeature = feature, timeoutMs = 15000)
	{
		if (nativeFeature?.isFeatureEnabled?.('media_voice_recorder') !== true)
		{
			return Promise.reject(new Error('FEATURE_DISABLED'));
		}

		let timer = null;
		let xhr = null;

		return new Promise((resolve, reject) => {
			timer = setTimeout(() => {
				reject(new Error('TIMEOUT'));
				xhr?.abort();
			}, timeoutMs);
			request('mobile.BitrixGptVoice.checkRecording', {
				onCreate: (transport) => {
					xhr = transport;
				},
			}).then(resolve).catch(reject);
		}).finally(() => clearTimeout(timer));
	}

	module.exports = { checkRecordingAvailability };
});
