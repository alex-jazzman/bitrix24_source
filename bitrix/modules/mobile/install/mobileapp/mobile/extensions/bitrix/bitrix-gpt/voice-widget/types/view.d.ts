declare type VoiceWidgetProps = {
	session: {
		getSnapshot(): VoiceRecordingState;
		getLevel(): number | null;
		subscribeLevel(listener: (level: number | null) => void): () => void;
		subscribe(listener: (snapshot: VoiceRecordingState) => void): () => void;
		record(): Promise<void>;
		pause(): Promise<void>;
		resume(): Promise<void>;
		transcribe(): Promise<void>;
		replaceFragment(): Promise<void>;
		send(): Promise<void>;
		sendSuggestion(text: string): Promise<void>;
		askAgain(): Promise<void>;
		stop(): Promise<void>;
		newChat(): Promise<void>;
		cancel(): Promise<void>;
		collapse(): Promise<void>;
		openChat(): Promise<void>;
		openRecognitionChat(options: { attemptId: string }): Promise<void>;
		markAnswerViewed(answerRevision: number): void;
	};
	suggestions?: Array<{ id: string; text: string }>;
	onChat?: () => void;
	onCollapse: () => void;
	onContentHeightChange?: (height: number, answerRevision: number) => void;
	isBottomSheet?: boolean;
};

declare type VoiceWidgetState = {
	snapshot: VoiceRecordingState;
	transcriptMeasurement: { text: string; width: number; height: number } | null;
	contentOverflows: boolean;
	contentViewportHeight: number;
};

declare type VoiceOrbProps = {
	session: Pick<VoiceWidgetProps['session'], 'getLevel' | 'subscribeLevel'>;
	phase: string;
	size: number;
	height: number;
	tone?: string;
	onClick?: () => void;
};

declare type VoiceOrbState = {
	hasLevel: boolean;
};
