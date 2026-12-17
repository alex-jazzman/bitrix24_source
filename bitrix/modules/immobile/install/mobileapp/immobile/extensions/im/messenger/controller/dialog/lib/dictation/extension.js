/**
 * @module im/messenger/controller/dialog/lib/dictation
 */
jn.define('im/messenger/controller/dialog/lib/dictation', (require, exports, module) => {
	const { appendDictationText } = require('im/messenger/controller/dialog/lib/dictation/src/draft');
	const {
		DictationErrorCode,
		resolveDictationError,
	} = require('im/messenger/controller/dialog/lib/dictation/src/error');
	const {
		MicrophoneAccess,
		requestMicrophoneAccess,
		resolveMicrophoneApi,
		findMicrophoneApi,
		createMicrophoneApiResolver,
	} = require('im/messenger/controller/dialog/lib/dictation/src/microphone-access');
	const {
		DictationSession,
		DictationSessionEvent,
		DictationState,
		MIN_RECORDING_MS,
		MAX_RECORD_SIZE,
		TRANSCRIBE_TIMEOUT_MS,
		UPLOAD_TIMEOUT_MS,
		RecordTooLargeError,
		readRecordAsBase64,
	} = require('im/messenger/controller/dialog/lib/dictation/src/session');

	module.exports = {
		appendDictationText,
		DictationErrorCode,
		resolveDictationError,
		MicrophoneAccess,
		requestMicrophoneAccess,
		resolveMicrophoneApi,
		findMicrophoneApi,
		createMicrophoneApiResolver,
		DictationSession,
		DictationSessionEvent,
		DictationState,
		MIN_RECORDING_MS,
		MAX_RECORD_SIZE,
		TRANSCRIBE_TIMEOUT_MS,
		UPLOAD_TIMEOUT_MS,
		RecordTooLargeError,
		readRecordAsBase64,
	};
});
