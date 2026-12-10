declare type VoicePageContext = {
	system: { module: string; url?: string };
	custom: Record<string, Record<string, unknown>>;
};

declare type VoiceContext = Record<string, unknown> & {
	module?: string;
	url?: string;
	pageContext?: VoicePageContext;
};

declare type VoiceRequestError = {
	code?: string;
	message?: string;
	errors?: Array<{ code: string }>;
};

declare type VoiceRecordingState = {
	context: VoiceContext;
	visible: boolean;
	phase: 'idle' | 'recording' | 'paused' | 'thinking' | 'answer';
	busy: boolean;
	level: number | null;
	error: string | null;
	availabilityError: string | null;
	chatOnly: boolean;
	transcript: string;
	transcribing: boolean;
	transcriptionError: string | null;
	recognitionFallback: {
		attemptId: string;
		stage: 'delayed' | 'unavailable' | 'chatSelected';
		code: string | null;
	} | null;
	sending: boolean;
	sendError: boolean;
	answer: string;
	answerError: boolean;
	answerRevision: number;
	answerViewed: boolean;
	enabled: boolean;
	canTranscribe: boolean;
	canSend: boolean;
	canStop: boolean;
	dialogId: string | null;
};
