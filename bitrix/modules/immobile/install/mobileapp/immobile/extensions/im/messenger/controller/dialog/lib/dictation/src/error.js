/**
 * @module im/messenger/controller/dialog/lib/dictation/src/error
 */
jn.define('im/messenger/controller/dialog/lib/dictation/src/error', (require, exports, module) => {
	const { isAiLimitError } = require('im/messenger/controller/dialog/lib/transcript-manager');

	const DictationErrorCode = Object.freeze({
		microphone: 'microphone',
		recorder: 'recorder',
		empty: 'empty',
		unavailable: 'unavailable',
		connectionLost: 'connectionLost',
		timeout: 'timeout',
		limit: 'limit',
	});

	// same table as im.v2.component.textarea dictation-session.js
	const ERROR_BY_SERVER_CODE = Object.freeze({
		TRANSCRIPTION_TEXT_ERROR: DictationErrorCode.empty,
		EMPTY_RECORD: DictationErrorCode.empty,
	});

	/**
	 * @param {?string} serverCode
	 * @return {string} one of DictationErrorCode
	 */
	const resolveDictationError = (serverCode) => {
		if (isAiLimitError(serverCode))
		{
			return DictationErrorCode.limit;
		}

		return ERROR_BY_SERVER_CODE[serverCode] ?? DictationErrorCode.unavailable;
	};

	module.exports = {
		DictationErrorCode,
		resolveDictationError,
	};
});
