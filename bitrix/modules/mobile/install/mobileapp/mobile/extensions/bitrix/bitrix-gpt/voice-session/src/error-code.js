/**
 * @module bitrix-gpt/voice-session/src/error-code
 */
jn.define('bitrix-gpt/voice-session/src/error-code', (require, exports, module) => {
	/**
	 * @param {Error|VoiceRequestError} error
	 * @return {string}
	 */
	function getVoiceErrorCode(error)
	{
		const code = error?.errors?.[0]?.code || error?.code || error?.message;

		return typeof code === 'string' ? code : 'AI_ERROR';
	}

	function isVoiceServiceUnavailable(error)
	{
		return [
			'AI_UNAVAILABLE', 'AI_NOT_AVAILABLE', 'AI_NOT_ACTIVE', 'CURRENT_PROVIDER_IS_EXPIRED',
			'NETWORK_ERROR', 'TIMEOUT',
		].includes(getVoiceErrorCode(error));
	}

	module.exports = { getVoiceErrorCode, isVoiceServiceUnavailable };
});
