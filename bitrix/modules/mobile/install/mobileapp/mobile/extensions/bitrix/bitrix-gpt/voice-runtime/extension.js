/**
 * @module bitrix-gpt/voice-runtime
 */
/* global nativeRequire */
jn.define('bitrix-gpt/voice-runtime', (require, exports, module) => {
	const { VoiceSessionService } = require('bitrix-gpt/voice-runtime/src/session-service');
	const { VoicePreference } = require('bitrix-gpt/voice-preference');

	let service = null;
	function startVoiceSession()
	{
		if (service)
		{
			return;
		}
		service = new VoiceSessionService((context, onSent) => {
			const { VoiceRecording } = require('bitrix-gpt/voice-runtime/src/recording');
			const { VoiceTranscription } = require('bitrix-gpt/voice-runtime/src/transcription');
			const { VoiceChat } = require('bitrix-gpt/voice-runtime/src/chat');
			const { checkRecordingAvailability } = require('bitrix-gpt/voice-runtime/src/availability');
			const { VoiceAnalytics } = require('bitrix-gpt/voice-runtime/src/analytics');

			return new VoiceRecording({
				recorder: nativeRequire('media')?.voiceRecorder,
				enabled: true,
				context,
				checkRecording: checkRecordingAvailability,
				createTranscription: (fragment) => new VoiceTranscription(fragment, { timeout: null }),
				createChat: (voiceContext) => new VoiceChat(voiceContext),
				onSent,
				analytics: new VoiceAnalytics(),
			});
		}, BX, VoicePreference);
		service.start();
	}

	module.exports = { startVoiceSession };
});
