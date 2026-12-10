declare type VoiceActionRequest = (
	action: string,
	config?: {
		data?: Record<string, unknown>;
		onCreate?: (request: { abort(): void }) => void;
	},
) => Promise<{ data: Record<string, unknown> }>;

declare type VoiceRecordingOptions = {
	recorder: VoiceRecorder | null;
	context: VoiceContext;
	enabled: boolean;
	checkRecording?: () => Promise<unknown>;
	createTranscription?: (fragment: { filePath: string, chunkSize?: number }) => {
		transcribe(): Promise<string>;
		stopWaiting(): void;
		cancel(): Promise<void>;
	};
	createChat?: (context: VoiceContext) => VoiceChat;
	onSent?: (dialogId: string) => Promise<void>;
	analytics?: VoiceAnalytics;
};

declare interface VoiceAnalytics {
	show(params: { context?: object | null; snapshot: object; type?: string; dialogId?: string | null }): void;
	hide(): void;
	track(event: string, params?: {
		snapshot?: object;
		state?: string;
		dialogId?: string | null;
		status?: string;
		type?: string;
		suggestKey?: string | null;
		suggestSet?: string;
		recordLength?: number;
		pausesCount?: number;
		chatDetached?: boolean;
	}): void;
	trackElementOpen(url: string, params?: { snapshot?: object; dialogId?: string | null }): void;
	getRequestLabels(requestSource: 'voice' | 'suggest' | 'chat' | 'chatAfterError'): VoiceWidgetLabels;
	getChatOpenLabels(snapshot: object): VoiceWidgetLabels;
}

/** Labels of the voice widget for the analytics of the messenger and the server (ADR, 3.4). */
declare type VoiceWidgetLabels = {
	origin: 'voiceWidget';
	requestSource?: 'voice' | 'suggest' | 'chat' | 'chatAfterError';
	openSource?: 'drawer';
	state?: string;
	section?: string;
	subSection?: string;
};

declare type VoiceRecordingTurn = {
	started: boolean;
	suggestion: boolean;
	afterStop: boolean;
	cancelled: boolean;
	transcriptSent: boolean;
	pausesCount: number;
	length: number;
	runningSince: number | null;
};

declare type VoiceChat = {
	getChatId(): Promise<number>;
	send(text: string, context?: VoiceContext): Promise<string>;
	cancel(): void;
	waitForAnswer(): Promise<string>;
	prepareNextMessage(): void;
	createNextTurn(): VoiceChat;
	stop(): Promise<void>;
};

declare type VoiceRecorderEvent = { sessionId: string; level: number; reason?: string };

declare interface VoiceRecorder {
	Events: { Amplitude: string; Interrupted: string };
	on(event: string, listener: (event: VoiceRecorderEvent) => void): void;
	off(event: string, listener: (event: VoiceRecorderEvent) => void): void;
	getState(): { state: string; isOwner: boolean; sessionId?: string };
	start(): Promise<{ sessionId: string }>;
	pause(sessionId: string): Promise<{ filePath: string }>;
	resume(sessionId: string): Promise<unknown>;
	cancel(sessionId: string): Promise<unknown>;
	recover(): Promise<unknown>;
}


declare type VoiceTranscriptionAttempt = {
	queue: string | null;
	uploadToken: string | null;
	xhr: { abort(): void } | null;
	recognitionRequested: boolean;
	stoppedWaiting: boolean;
	requestWaiters: Set<() => void>;
	earlyResults: Map<string, { text: string | null; error: Error | null }>;
	promise: Promise<string>;
	resolve: (text: string) => void;
	reject: (error: Error | VoiceRequestError) => void;
	onPull: (command: string, params: VoicePullResult) => void;
	timer?: number;
};

declare type VoicePullResult = {
	hash: string;
	error?: { code: string } | null;
	data?: { result: unknown };
};


declare type VoiceTranscriptionOptions = {
	request?: VoiceActionRequest;
	getFile?: (path: string) => Promise<{
		getSize(): number;
		chunk: number;
		isEOF(): boolean;
		readNext(): Promise<{ start: number; end: number; content: string }>;
	}>;
	timeout?: number | null;
};
