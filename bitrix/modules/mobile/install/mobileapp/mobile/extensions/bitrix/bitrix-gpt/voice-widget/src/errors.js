/**
 * @module bitrix-gpt/voice-widget/src/errors
 */
jn.define('bitrix-gpt/voice-widget/src/errors', (require, exports, module) => {
	/**
	 * @param {string|null} code
	 * @return {{ message: string, action: string }}
	 */
	function getTranscriptionErrorInfo(code)
	{
		if (code?.startsWith('LIMIT_IS_EXCEEDED'))
		{
			return { message: 'TRANSCRIPTION_LIMIT', action: 'close' };
		}

		if (code === 'MUST_AGREE_WITH_AGREEMENT')
		{
			return { message: 'TRANSCRIPTION_AGREEMENT', action: 'close' };
		}

		if (code === 'AI_UNAVAILABLE')
		{
			return { message: 'TRANSCRIPTION_UNAVAILABLE', action: 'close' };
		}

		if (['INVALID_AUDIO', 'EXPIRED'].includes(code))
		{
			return { message: 'TRANSCRIPTION_INVALID_AUDIO', action: 'record' };
		}

		return { message: 'TRANSCRIPTION_FAILED', action: 'retry' };
	}

	function getAvailabilityErrorMessage(code)
	{
		if (code?.startsWith('LIMIT_IS_EXCEEDED'))
		{
			return 'AVAILABILITY_LIMIT';
		}

		if (code === 'MUST_AGREE_WITH_AGREEMENT')
		{
			return 'AVAILABILITY_AGREEMENT';
		}

		if (code === 'SERVICE_IS_NOT_AVAILABLE_BY_TARIFF')
		{
			return 'AVAILABILITY_TARIFF';
		}

		if (['FEATURE_DISABLED', 'AI_UNAVAILABLE', 'CURRENT_PROVIDER_IS_EXPIRED'].includes(code))
		{
			return 'AVAILABILITY_UNAVAILABLE';
		}

		return 'AVAILABILITY_FAILED';
	}

	module.exports = { getTranscriptionErrorInfo, getAvailabilityErrorMessage };
});
