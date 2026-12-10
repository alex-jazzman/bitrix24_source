/**
 * @module bitrix-gpt/voice-session
 */
jn.define('bitrix-gpt/voice-session', (require, exports, module) => {
	const { VoiceSessionClient } = require('bitrix-gpt/voice-session/src/client');
	const VoiceSessionProtocol = require('bitrix-gpt/voice-session/src/protocol');
	const { getVoiceErrorCode, isVoiceServiceUnavailable } = require('bitrix-gpt/voice-session/src/error-code');

	module.exports = { VoiceSessionClient, VoiceSessionProtocol, getVoiceErrorCode, isVoiceServiceUnavailable };
});
