/* eslint-disable */
type BitrixGptIntegrationOptions = {
	getChatIdForOpen?: () => Promise<number> | number;
	contextKey?: ContextKey;
};

type ContextKey = {
	namespace: string;
	name: string;
};

declare namespace BX.VisualEditor.Integration.BitrixGpt {
	class BitrixGptIntegration {
		constructor(options?: BitrixGptIntegrationOptions);
		setEditor(editor: unknown): void;
		onSelection: (_payload: unknown) => void;
		onRequest: (payload: unknown) => Promise<void>;
		openChat(): Promise<number | null>;
		destroy: () => Promise<void>;
	}
}
