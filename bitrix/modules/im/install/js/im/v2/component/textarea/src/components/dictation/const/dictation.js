// the states the input panel goes through while a dictation runs. `starting` is the wait for the
// browser to hand the microphone over: the panel draws it as a recording that has not ticked yet
export const DictationState = {
	idle: 'idle',
	starting: 'starting',
	recording: 'recording',
	transcribing: 'transcribing',
};

// what the user is told about. The outcomes are kept apart because what to do next differs: a voice
// that was not made out is dictated again, an exhausted limit is answered by a subscription, and a
// recognition that never came back leaves the draft as it was
export const DictationError = {
	microphone: 'microphone',
	unavailable: 'unavailable',
	empty: 'empty',
	connectionLost: 'connectionLost',
	timeout: 'timeout',
	limit: 'limit',
};

// how long the answer of the engine is waited for. There is no manual way out of the wait, so this
// is the only thing that ends it: a result that arrives later belongs to a dictation nobody is
// waiting for any more and is dropped (AC-026, ERR-012)
export const TRANSCRIBE_TIMEOUT_MS = 90000;

// what the server puts into the data of a spent limit. The slider of the subscription differs by
// tariff and by zone, so which one to offer is named by the server and not by the messenger (ERR-005)
export type DictationLimitData = {
	sliderCode?: string,
	showSliderWithMsg?: boolean | string,
	vibePlusLimitState?: string,
};

// a refusal as the session tells it: `code` is the reason the line of the record reads, and the two
// others are the refusal of the server as it came - the notification of a spent limit needs them
export type DictationFailure = {
	code: string,
	serverCode: ?string,
	customData: ?DictationLimitData,
	recordingCode?: ?string,
};
