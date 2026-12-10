/**
 * @module bitrix-gpt/voice-runtime/src/state
 */
jn.define('bitrix-gpt/voice-runtime/src/state', (require, exports, module) => {
	const createInitialState = () => ({
		visible: false,
		phase: 'idle',
		busy: false,
		level: null,
		error: null,
		availabilityError: null,
		chatOnly: false,
		transcript: '',
		transcribing: false,
		transcriptionError: null,
		recognitionFallback: null,
		sending: false,
		sendError: false,
		answer: '',
		answerError: false,
		answerRevision: 0,
	});

	const createSnapshot = (state, properties = {}) => ({
		...state,
		context: {},
		answerViewed: false,
		enabled: true,
		canTranscribe: false,
		canSend: false,
		canStop: false,
		dialogId: null,
		...properties,
	});

	module.exports = { createInitialState, createSnapshot };
});
