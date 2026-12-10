/**
 * @module bitrix-gpt/voice-session/src/protocol
 */
jn.define('bitrix-gpt/voice-session/src/protocol', (require, exports, module) => {
	const COMMAND_EVENT = 'BitrixGPT.Voice:command';
	const STATE_EVENT = 'BitrixGPT.Voice:state';
	const LEVEL_EVENT = 'BitrixGPT.Voice:level';
	const CHAT_EVENT = 'BitrixGPT.Voice:chat';
	const CHAT_RESULT_EVENT = 'BitrixGPT.Voice:chatResult';
	const FALLBACK_NOTIFY_EVENT = 'BitrixGPT.Voice:fallbackNotify';
	const FALLBACK_NOTIFY_RESULT_EVENT = 'BitrixGPT.Voice:fallbackNotifyResult';
	const FALLBACK_REVOKE_EVENT = 'BitrixGPT.Voice:fallbackRevoke';
	const getIntentStorage = () => Application.sharedStorage('bitrix-gpt.voice-recognition');
	const getSelectionStorage = () => Application.sharedStorage('bitrix-gpt.voice-recognition-selection');
	const RecognitionChatIntent = {
		reset: () => {
			getIntentStorage().clear();
			getSelectionStorage().clear();
		},
		beginAttempt: () => getSelectionStorage().clear(),
		isAllowed: (attemptId) => Boolean(attemptId) && getIntentStorage().get('eligible') === attemptId,
		allow: (attemptId) => getIntentStorage().set('eligible', attemptId),
		revoke: (attemptId) => {
			if (getIntentStorage().get('eligible') === attemptId)
			{
				getIntentStorage().set('eligible', '');
			}
		},
		select: (attemptId) => {
			if (!attemptId)
			{
				return false;
			}
			getSelectionStorage().set(`selected:${attemptId}`, '1');

			return true;
		},
		has: (attemptId) => Boolean(attemptId) && getSelectionStorage().get(`selected:${attemptId}`) === '1',
	};
	const ACTIONS = new Set([
		'record', 'pause', 'resume', 'transcribe', 'replaceFragment', 'send',
		'sendSuggestion', 'askAgain', 'stop', 'newChat', 'cancel', 'openChat', 'collapse',
		'markAnswerViewed', 'trackElementOpen', 'openRecognitionChat',
	]);

	module.exports = {
		COMMAND_EVENT, STATE_EVENT, LEVEL_EVENT, CHAT_EVENT, CHAT_RESULT_EVENT, ACTIONS,
		FALLBACK_NOTIFY_EVENT, FALLBACK_NOTIFY_RESULT_EVENT, FALLBACK_REVOKE_EVENT, RecognitionChatIntent,
	};
});
