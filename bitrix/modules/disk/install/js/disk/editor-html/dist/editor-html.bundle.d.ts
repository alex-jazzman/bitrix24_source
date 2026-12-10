/* eslint-disable */
type HtmlEditorPageOptions = {
	busyUrl?: string;
	lang?: string;
	hasFileChat?: boolean;
	getFileChatEntry?: () => FileChatEntry | null;
};

type FileChatEntry = {
	getChatIdForOpen?(): Promise<number>;
	isFileChat?(chatId: number): boolean;
	prepareForSend?(): boolean | Promise<boolean>;
	isFileChatActive?(): boolean;
	subscribeToState?(listener: (shown: boolean) => void): () => void;
};

type HtmlEditorSource = {
	fileId: number;
	attachedObjectId: number | null;
	uniqueCode?: string;
};

type HtmlEditorStartupResult = {
	status: 'ready' | 'failed' | 'cancelled';
};

type PreviewEditor = {
	setMode(mode: 'preview' | 'edit'): Promise<unknown>;
};

type Startup = (container: HTMLElement, source: HtmlEditorSource, signal: AbortSignal) => Promise<void | false | (() => void | Promise<void>)>;

type HtmlEditorState = 'loading' | 'ready' | 'saving' | 'expired' | 'conflict' | 'fatal';

type EntryOptions = {
	mode: 'viewer' | 'editor';
	sourceContext?: SourceContext;
	fileId: number;
	editUrl?: string;
	startupResult?: Promise<HtmlEditorStartupResult>;
	isEditorReady?: () => boolean;
	startEdit?: (url: string, isStillWanted: () => boolean) => Promise<string>;
	hasIntent?: boolean;
	existingChatId?: number;
};

type SourceContext = {
	attachedObjectId?: number | null;
	uniqueCode?: string | null;
};

type Coordinator = {
	prepare?(options?: {
		preload?: boolean;
	}): Promise<boolean>;
	open(options: ChatOptions): Promise<unknown>;
	toggle(options: ChatOptions): Promise<unknown>;
	cancelPendingOpen(): void;
	isFileChatShown?(fileId: number): boolean;
	getConfirmedDialogId?(fileId: number): string | null;
	registerExistingFileChat?(fileId: number, chatId: number): void;
	resolveFileChatForSend?(fileId: number, surface: string, sourceContext?: SourceContext): string | null;
	observeNextMessageSend?(dialogId: string, text: string): Promise<'confirmed' | 'rejected' | 'unknown'>;
	subscribeToState?(listener: () => void): () => void;
};

type ChatOptions = {
	entryPoint: string;
	fileId: number;
	surface: string;
	sourceContext?: SourceContext;
};

declare namespace BX.Disk {
	class HtmlEditorApplication {
		static mount(root: HTMLElement, source: HtmlEditorSource, options?: HtmlEditorPageOptions): EditorApplication;
	}

	class EditorApplication {
		readonly startupResult: Promise<HtmlEditorStartupResult>;
		get presentationAdapter(): Preview;
		static mount(root: HTMLElement, source: HtmlEditorSource, startup: Startup, retryAiLock?: (() => Promise<boolean>) | null): EditorApplication;
		private constructor();
		get state(): HtmlEditorState;
		get isReady(): boolean;
		blockAi(code: 'ai_lock_error' | 'ai_unavailable' | 'ai_reopen' | null): void;
		releaseAi(): void;
		refuse(code: string): void;
		unmount(): void;
	}

	class Preview implements BX.Disk.PresentationAdapter {
		attach(editor: PreviewEditor | null): void;
		onMode: ({ mode }: {
			mode: string;
		}) => void;
		enter(): void;
		exit(): void;
		isActive(): boolean;
		subscribeToState(listener: (active: boolean) => void): () => void;
		dispose(): void;
	}

	function createHtmlChatIntent(editUrl: string, fileId: number): {
		url: string;
		cancel(): void;
	};

	function consumeHtmlChatIntent(fileId: number): boolean;

	function mountFileChatHeaderButton(header: HTMLElement, run: () => Promise<void>): void;

	function createHtmlFileChatEntry(options: EntryOptions): ReturnType<typeof createEntryAdapter>;

	function createEntryAdapter(mode: EntryOptions['mode'], run: () => Promise<void>, dispose: () => void, chatState: ReturnType<typeof createChatState>, getChatIdForOpen: () => Promise<number>, isFileChat: (chatId: number) => boolean, prepareForSend: () => Promise<boolean>, isFileChatActive: () => boolean): {
		run(): Promise<void>;
		dispose(): void;
		isExpanded?(): boolean;
		subscribeToState?: typeof chatState.subscribe;
		getChatIdForOpen?: () => Promise<number>;
		isFileChat?: (chatId: number) => boolean;
		prepareForSend?: () => Promise<boolean>;
		isFileChatActive?: () => boolean;
	};

	function createChatState(fileId: number): {
		connect(coordinator: Coordinator): void;
		isExpanded(): boolean;
		subscribe(listener: (isExpanded: boolean) => void): () => void;
		cleanup(): void;
	};
}
