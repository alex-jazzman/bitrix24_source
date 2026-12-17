/* eslint-disable */
declare global {
	namespace BX.Disk.Viewer {
		/** TPL-01: the options the template of `bitrix:disk.file.viewer-markdown` encodes for the page. */
		type MarkdownPageOptions = {
			name: string;
			contentUrl: string;
			downloadUrl: string;
			portalUrl: string;
			composition: unknown | null;
			document: DocumentState;
			mode: 'view';
		};

		/** The opened revision as the server described it (TPL-01, DTO-02 `DOCUMENT_STATE`). */
		type DocumentState = {
			versionId: number | null;
			canEdit: boolean;
			lock: DocumentLock;
			editRefusal: EditRefusal | null;
			edit: EditOptions | null;
			pullTag: string | null;
			watch: WatchOptions | null;
		};

		type PageState = {
			mode: PageMode;
			status: PageStatus;
			errorCode: string | null;
			document: DocumentState;
		};

		/**
		 * The page of a Markdown file opened in a tab of its own: the header of documents on top and, under
		 * it, the area which shows the loading, the document in its sandboxed frame or the failure with a way
		 * to download the same revision. The document itself never becomes a part of this page.
		 */
		class MarkdownPage {
			constructor(root: HTMLElement, options: MarkdownPageOptions, deps?: MarkdownPageDeps);
			mount(): void;
			/**
			 * @internal Not a part of the page contract; exposed for the tests of the extension.
			 */
			getState(): PageState;
			/**
			 * @internal Not a part of the page contract; exposed for the tests of the extension.
			 */
			getEditMode(): EditModeController | null;
		}
	}
}

type DocumentLock = {
	isLocked: boolean;
	lockedBy: number | null;
};

/** Why the server refuses the editing of the file to a user who has the right to it (DTO-02 `editRefusal`). */
type EditRefusal = {
	code: string;
	message: string;
	customData: Record<string, unknown> | null;
};

/** What the page needs to edit the file in place (DTO-02 `edit`): the target of API-01 and the timings. */
type EditOptions = {
	fileId: number;
	uniqueCode: string | null;
	externalLinkHash: string | null;
	maxSize: number;
	heartbeatSeconds: number;
	livenessSeconds: number;
	idleSeconds: number;
	preview?: boolean;
	previewMaxSize?: number;
};

/** The target of `disk.markdownEditor.watch` (DTO-02 `watch`). */
type WatchOptions = {
	fileId: number;
	uniqueCode: string | null;
};

/** @internal What the tests of the page replace in the editing mode; the page fills in the view itself. */
type MarkdownPageDeps = Omit<EditModeDeps, 'view' | 'onDocument'>;

type EditModeDeps = {
	view: EditModeView;
	service?: EditSessionService;
	scheduler?: Scheduler;
	loadEditor?: () => Promise<unknown>;
	askLeave?: () => Promise<LeaveChoice>;
	records?: EditModeRecords;
	notice?: EditModeNotice;
	win?: EventTarget;
	doc?: Document;
	onDocument?: (document: BX.Disk.Viewer.DocumentState) => void;
	checkReadiness?: (target: EditTarget) => Promise<ServiceResult<ReadinessModel>>;
	createPreview?: (options: EditModePreviewOptions) => EditModePreview;
	previewService?: SplitPreviewService;
	themePreference?: EditorThemePreference;
};

/**
 * What the controller asks of the page (ADR §3): the area under the header is the page's own. The controller
 * orders the phases of the way in and out, the page moves the nodes.
 */
type EditModeView = {
	setEditorLoading(isLoading: boolean): void;
	prepareEditorPanel(layout: TransitionLayout): void;
	openEditorPanel(layout: TransitionLayout): EditorPanel;
	closeEditorPanel(): Promise<void>;
	showDocument(contentUrl: string): void;
	isInitialRenderShown(): boolean;
	readDocumentAnchor(): DocumentAnchor | null;
	applyDocumentAnchor(anchor: DocumentAnchor): void;
	getDocumentMeasurement(): Measurement | null;
	getDocumentArea(): DocumentArea | null;
	setDocumentAreaVisible?(isVisible: boolean): void;
	mountPreview?(content: (host: HTMLElement) => void): void;
	revealEditor?(): void;
	unmountPreview?(): void;
	getShownRender?(): PreviewData | null;
};

/** The editor beside the document (split) or over it (overlay): what the width and the preview allow. */
type TransitionLayout = 'split' | 'overlay';

/** The panel of the editor the page opened: the node the editor is drawn into and the end of its slide. */
type EditorPanel = {
	host: HTMLElement;
	opened: Promise<void>;
};

/** A place in the measured document: the block of the measurement and the share of its height (0..1). */
type DocumentAnchor = {
	index: number;
	fraction: number;
};

type Measurement = {
	height: number;
	blocks: MeasuredBlock[];
};

/** A block of the measured document: a child of its body, in px from the top of the document. */
type MeasuredBlock = {
	type: MarkdownBlockType;
	top: number;
	bottom: number;
};

/**
 * The blocks of EXT-03 (disk.markdown-editor) as the page uses them. Described here rather than imported:
 * the editor is loaded only on "Edit", and an import would make it a static dependency of the page.
 */
type MarkdownBlockType = 'heading' | 'paragraph' | 'list' | 'blockquote' | 'code' | 'diagram' | 'table' | 'rule' | 'html';

type DocumentAreaOptions = {
	win: Window;
	name: string;
	label: string;
};

/** A render of the server ready for the frame: its html and the drawn blocks of its diagrams. */
type DocumentRender = {
	html: string;
	blocks: string[];
};

/**
 * How the document is laid out in its area. `area`: the frame is as high as the measured document and the region
 * scrolls it, as the preview does - the parent knows the position. `frame`: the frame is as high as the region and
 * scrolls itself, as the reader always had it.
 */
type DocumentModel = 'area' | 'frame';

/** The render of the unsaved text, in the form of the view: the html and the sources of its diagrams in order. */
type PreviewData = {
	html: string;
	diagrams: string[];
};

/** The actions of API-01 the session needs (`markdownEditorService`). */
type EditSessionService = {
	acquire(target: EditTarget): Promise<ServiceResult<AcquireData>>;
	heartbeat(target: EditTarget, sessionHash: string, idleSeconds: number): Promise<ServiceResult<HeartbeatData>>;
	save(target: EditTarget, sessionHash: string, baseVersion: number, contentBase64: string): Promise<ServiceResult<SaveData>>;
	release(target: EditTarget, sessionHash: string): Promise<ServiceResult<ReleaseData>>;
	sendReleaseBeacon(target: EditTarget, sessionHash: string): boolean;
};

/** What an action of API-01 acts upon: the file and the link it was opened by. */
type EditTarget = Pick<EditOptions, 'fileId' | 'uniqueCode' | 'externalLinkHash'>;

type ServiceResult<T> = {
	success: true;
	data: T;
} | {
	success: false;
	error: ServiceError;
};

type ServiceError = {
	code: string;
	message: string;
	customData: Record<string, unknown> | null;
};

type AcquireData = {
	state: SessionStateModel;
	contentBase64: string;
	sessid: string | null;
};

type SessionStateModel = {
	sessionHash: string;
	baseVersion: number;
	status: SessionStatus;
	expiresAt: string;
	idleExpiresAt: string;
};

type SessionStatus = 'active' | 'expired';

type HeartbeatData = {
	state: SessionStateModel;
};

type SaveData = {
	state: SessionStateModel;
	revision: SavedRevisionModel;
};

type SavedRevisionModel = {
	id: number;
	contentUrl: string;
	downloadUrl: string;
};

type ReleaseData = {
	released: boolean;
	document: BX.Disk.Viewer.DocumentState;
	contentUrl: string | null;
};

/**
 * The only source of time for the editing layer of the page: timers and the clock go through it,
 * so the tests replace it (or fake the timers of the browser) instead of waiting.
 */
type Scheduler = {
	now(): number;
	setTimeout(callback: () => void, ms: number): number;
	clearTimeout(id: number): void;
};

type LeaveChoice = 'stay' | 'discard';

type EditModeRecords = {
	takeReloadHash(fileId: number): string | null;
	rememberSession(fileId: number, hash: string): void;
	markLeaving(fileId: number): void;
	forgetSession(fileId: number): void;
};

type EditModeNotice = {
	setEditing(isEditing: boolean): void;
	suppressOwnUntil(timestamp: number): void;
};

/** Whether the viewer may enter editing now; the refusal is told only to one holding the right. */
type ReadinessModel = {
	canEdit: boolean;
	refusal: EditRefusal | null;
};

/** What the controller gives the split view: the area as the view has it. */
type EditModePreviewOptions = Omit<SplitPreviewOptions, 'area'> & {
	area: DocumentArea | null;
};

type SplitPreviewOptions = {
	win: Window;
	editor: SplitPreviewEditor;
	target: EditTarget;
	edit: EditOptions;
	hasBom: boolean;
	service: SplitPreviewService;
	scheduler: Scheduler;
	area: DocumentArea;
	onAreaVisibility: (isVisible: boolean) => void;
	mediaQuery?: string;
	initialRender?: PreviewData | null;
};

/** What the split view asks of the editor: its text and what the two-way scroll needs. */
type SplitPreviewEditor = ScrollSyncEditor & {
	getText(): string;
};

/** The part of EXT-03 (disk.markdown-editor) the sync uses: it never touches the selection or the focus. */
type ScrollSyncEditor = {
	getTopLevelBlocks(): TopLevelBlocks;
	getFirstVisibleLine(): LinePosition;
	scrollToLine(position: LinePosition, offsetPx: number): void;
};

type TopLevelBlocks = {
	blocks: MarkdownBlock[];
	complete: boolean;
	parsedTo: number;
	lineCount: number;
};

type MarkdownBlock = {
	type: MarkdownBlockType;
	from: number;
	to: number;
	fromLine: number;
	toLine: number;
};

type LinePosition = {
	line: number;
	fraction: number;
};

type SplitPreviewService = {
	preview(target: EditTarget, contentBase64: string): Promise<ServiceResult<PreviewData>>;
};

/** The split view as the controller drives it (see SplitPreview). */
type EditModePreview = {
	mount(host: HTMLElement): void;
	notifyChange(): void;
	onBlocksChanged(): void;
	onEditorScroll(): void;
	suspend(): void;
	resume(): void;
	stop(): void;
};

type EditorThemePreferenceOptions = {
	win: Window;
	storageKey?: string;
};

type EditorTheme = 'light' | 'dark';

type PageMode = 'view' | 'edit';

type PageStatus = 'loading' | 'ready' | 'error';

type EditModeOptions = {
	edit: EditOptions;
	document: BX.Disk.Viewer.DocumentState;
	contentUrl: string;
	name?: string;
};

/**
 * The area of the document: one region for the whole life of the page, which shows the document in the view and the
 * preview in the editing. A new render loads in a second frame behind the shown one and takes its place on `load`;
 * a frame is never moved in the tree, moved it would load once more. In the area model the frame is as high as the
 * document measured by an invisible copy and the region scrolls it.
 */
declare class DocumentArea {
	constructor(options: DocumentAreaOptions);
	getElement(): HTMLElement;
	setLabel(text: string): void;
	/**
	 * Resolves true once the render is shown, false if another render or a clear took its place first.
	 * In the area model the frame is shown on its `load` and the first measurement.
	 */
	show(render: DocumentRender, model: DocumentModel): Promise<boolean>;
	getFrame(): HTMLIFrameElement | null;
	getModel(): DocumentModel | null;
	getMeasurement(): Measurement | null;
	/** Returns the way to stop listening: the area outlives each preview that listens to it. */
	onMeasured(listener: (measurement: Measurement) => void): () => void;
	/** The shown render is measured at the current width of the region, or taken from the measurement made ahead. */
	remeasure(): Promise<void>;
	/** The copy measures the shown render at the width the region is about to get; the frame is not touched. */
	premeasure(width: number): Promise<void>;
	readAnchor(): DocumentAnchor | null;
	applyAnchor(anchor: DocumentAnchor): void;
	/** What scrolls the document: the region in the area model, the frame itself in the frame model. */
	getScroller(): HTMLElement;
	setHidden(isHidden: boolean): void;
	setInert(isInert: boolean): void;
	/** No render is shown and none is on its way. */
	clear(): void;
	destroy(): void;
}

/**
 * The theme of the code editor only (ADR "Тема редактора"): the choice the user saved in the browser, else the
 * scheme of the system. The theme of the portal is not read. Until a choice is made, a change of the system scheme
 * is applied at once; a storage that throws keeps the choice for the life of the page.
 */
declare class EditorThemePreference {
	constructor(options: EditorThemePreferenceOptions);
	current(): EditorTheme;
	hasChoice(): boolean;
	choose(theme: EditorTheme): void;
	subscribe(listener: (theme: EditorTheme) => void): () => void;
}

/**
 * The editing mode of the page (EXT-04): "Edit" loads the editor and takes the exclusive session of the
 * file in parallel, the source replaces the document; "View" writes what is left and releases the
 * session, the saved revision is shown again. The header only asks and draws what it is told.
 */
declare class EditModeController implements BX.Disk.EditModeAdapter {
	readonly editorAdapter: BX.Disk.EditorAdapter;
	constructor(options: EditModeOptions, deps: EditModeDeps);
	/**
	 * A reload of the editing tab releases its own session first (AC-061); a duplicated tab does not.
	 * "Edit" stays pressable meanwhile: a press made during the release waits for it.
	 */
	start(): Promise<void>;
	/**
	 * @internal For the tests of the page: whether the page waits for the file to be let go of.
	 */
	isWaitingForUnlock(): boolean;
	enter(): void;
	exit(): void;
	getState(): BX.Disk.EditModeState;
	subscribeToState(listener: (state: BX.Disk.EditModeState) => void): () => void;
	/**
	 * @internal For the tests of the page: the save status the header is told.
	 */
	getSaveStatus(): BX.Disk.SaveStatus;
}

export {};
