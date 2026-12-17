/* eslint-disable */
type MountOptions = {
	adapterId: string;
	context: Record<string, unknown>;
	editorOptions?: Record<string, unknown>;
	features?: MountFeatures;
	ai?: AiOptions;
};

type MountFeatures = {
	uploadMode?: 'inline' | 'file';
};

type AiOptions = {
	features?: {
		selectionContext?: boolean;
		requestTimeout?: boolean;
	};
	requestTimeoutMs?: number;
	onTimeout?: (event: {
		cycleId: string;
	}) => void | Promise<void>;
	initialAdmission?: Promise<'idle'>;
};

type AiCompleted = {
	ok: true;
	cycleId: string;
};

type AiDocument = {
	documentId: string;
	path: string;
	version: string;
};

type AiFailure = {
	ok: false;
	code: string;
	message: string;
	cycleId?: string;
};

type AiHistoryStep = {
	id: string;
	expectedVersion: string;
	label?: string;
};

type AiPrepared = {
	ok: true;
	cycleId: string;
	document: AiDocument;
	context: unknown | null;
	meta?: unknown;
};

type AiResumed = {
	ok: true;
	cycleId: string;
};

type EditorAi = {
	readonly activeCycleId: string | null;
	prepare(options?: {
		cycleId?: string;
	}): Promise<AiPrepared | AiFailure>;
	resume(options?: {
		requestTimeoutMs?: number;
	}): Promise<AiResumed | AiFailure>;
	finish(cycleId: string, options?: {
		historyStep?: AiHistoryStep;
	}): Promise<AiCompleted | AiFailure>;
	cancel(cycleId: string, options?: {
		finished?: true;
	}): Promise<AiCompleted | AiFailure>;
};

type MountedEditor = SdkEditor & {
	ai: EditorAi;
};

type SdkEditor = {
	ready?: Promise<unknown>;
	open?: (path: string) => Promise<SdkReply>;
	getState?: () => Promise<{
		path?: string | null;
		selection?: {
			selector: string;
		}[];
	}>;
	select?: (selectors: string[]) => Promise<{
		ok: boolean;
		code?: string;
		found?: number;
	}>;
	lockEditing?: (options: {
		mode: 'drain' | 'hold';
	}) => Promise<SdkReply>;
	prepareEditing?: (lockId: string) => Promise<SdkReply>;
	getSelection?: (options: {
		preparationId: string;
	}) => Promise<unknown>;
	beginEditingOperation?: (lockId: string, options: {
		preparationId: string;
	}) => Promise<SdkReply>;
	syncEditingLock?: (lockId: string, options: {
		operationId: string;
		finished: true;
		expectedVersion?: string;
		history?: {
			id: string;
			beforeVersion: string;
			label?: string;
		};
	}) => Promise<SdkReply>;
	unlockEditing?: (lockId: string, options: {
		syncId: string;
	} | {
		cancel: true;
	}) => Promise<SdkReply>;
	destroy?: (...args: unknown[]) => unknown;
};

type SdkReply = {
	ok: boolean;
	code?: string;
	message?: string;
	lockId?: string;
	operationId?: string | null;
	preparationId?: string;
	syncId?: string;
	document?: AiDocument;
};

declare namespace VisualEditor {
	function mount(container: HTMLElement, options: MountOptions): unknown;
}
