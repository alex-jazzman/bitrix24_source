import { Dom, Event, Loc, Runtime, Tag, Type } from 'main.core';
import { AirButtonStyle, Button, ButtonSize } from 'ui.buttons';
import { Outline } from 'ui.icon-set.api.core';
import 'ui.icon-set.outline';
import {
	type EditModeAdapter,
	type EditModeState,
	type EditorAdapter,
	type SaveStatus as HeaderSaveStatus,
} from 'disk.document-header';

import { Autosave, type SavedRevision, type SaveStatus, type WriteOutcome } from '../../feature/autosave/autosave';
import { type EditorTheme, EditorThemePreference } from '../../feature/editor-theme/editor-theme';
import {
	EditSession,
	type EditSessionService,
	type ReleasedDocument,
} from '../../feature/edit-session/edit-session';
import { Heartbeat } from '../../feature/heartbeat/heartbeat';
import { pageNewVersionNotice } from '../../feature/new-version-notice/new-version-notice';
import { PageLeaveGuard } from '../../feature/page-leave/page-leave';
import { UnlockWait } from '../../feature/unlock-wait/unlock-wait';
import {
	forgetSession,
	markLeaving,
	rememberSession,
	takeReloadHash,
} from '../../feature/reload-release/reload-release';
import { markdownEditorService } from '../../infrastructure/service/markdown-editor/markdown-editor';
import {
	ContentChangedErrorCode,
	type EditTarget,
	NetworkErrorCode,
	type PreviewData,
	type ReadinessModel,
	type ServiceResult,
} from '../../infrastructure/service/markdown-editor/types';
import { browserScheduler, type Scheduler } from '../../lib/scheduler/scheduler';
import { type DecodedSource } from '../../lib/source-codec/source-codec';
import { type DocumentState, type EditOptions, type EditRefusal } from '../../model/page-state/types';
import { type LinePosition, type TopLevelBlocks } from '../../lib/block-map/block-map';
import { askLeaveWithUnsaved, type LeaveChoice } from '../leave-dialog/leave-dialog';
import {
	anchorForEditorLine,
	type DocumentAnchor,
	editorLineForAnchor,
} from '../../feature/edit-anchor/edit-anchor';
import { type Measurement } from '../../lib/measure-copy/measure-copy';
import { type DocumentArea } from '../document-area/document-area';
import { type TransitionLayout } from '../edit-transition/edit-transition';
import {
	SplitPreview,
	SplitPreviewMediaQuery,
	type SplitPreviewOptions,
	type SplitPreviewService,
} from '../split-preview/split-preview';

/**
 * EXT-03 as the page uses it. Described here rather than imported: the editor is loaded only on "Edit",
 * and an import would make it a static dependency of the page.
 */
type FailedWrite = Extract<WriteOutcome, { success: false }>;

export type MarkdownEditorInstance = {
	getText(): string,
	setTheme(theme: EditorTheme): void,
	setReadOnly(isReadOnly: boolean): void,
	focus(): void,
	destroy(): void,
	getTopLevelBlocks(): TopLevelBlocks,
	getFirstVisibleLine(): LinePosition,
	scrollToLine(position: LinePosition, offsetPx: number): void,
	// the line of the cursor (from 1) when it is on the screen, else null
	getVisibleCursorLine(): number | null,
	// the cursor at the start of the line: the scroll and the focus stay as they are
	placeCursorAtLine(line: number): void,
};

export type MarkdownEditorModule = {
	createMarkdownEditor(container: HTMLElement, options: {
		text: string,
		lineSeparator: DecodedSource['lineSeparator'],
		theme: EditorTheme,
		onChange(): void,
		onActivity(): void,
		onSaveShortcut(): void,
		onScroll?(): void,
		// given only with the preview: the editor then parses the whole text in the background
		onBlocksChanged?(): void,
	}): MarkdownEditorInstance,
};

/** The panel of the editor the page opened: the node the editor is drawn into and the end of its slide. */
export type EditorPanel = {
	host: HTMLElement,
	opened: Promise<void>,
};

/**
 * What the controller asks of the page (ADR §3): the area under the header is the page's own. The controller
 * orders the phases of the way in and out, the page moves the nodes.
 */
export type EditModeView = {
	// from the press of "Edit" to the ready editor: the area says it is busy, the document stays in it meanwhile
	setEditorLoading(isLoading: boolean): void,
	// the press of "Edit": the page gets ready to open the panel in the layout while the session is being taken
	prepareEditorPanel(layout: TransitionLayout): void,
	// the session is open: the panel slides in over or beside the document, which keeps its frame
	openEditorPanel(layout: TransitionLayout): EditorPanel,
	// the panel slides back; resolves once the layout of the view is back
	closeEditorPanel(): Promise<void>,
	// the formatted document of the revision at the address, loaded over the shown one
	showDocument(contentUrl: string): void,
	// the area shows the render taken at the entry, in the model it was taken for
	isInitialRenderShown(): boolean,
	// the place in the document the area is scrolled to; null - nothing measured
	readDocumentAnchor(): DocumentAnchor | null,
	applyDocumentAnchor(anchor: DocumentAnchor): void,
	getDocumentMeasurement(): Measurement | null,
	// the area of the document the page keeps for its whole life: the preview shows its renders there
	getDocumentArea(): DocumentArea | null,
	// the page owns the visibility of the area: the preview asks to hide it or to show it again
	setDocumentAreaVisible?(isVisible: boolean): void,
	// the split: the page gives the node of the column of the preview beside the editor, and takes it back
	mountPreview?(content: (host: HTMLElement) => void): void,
	// the field is ready, the focus is in it: the page shows it by a fade, not waited for (AC-015)
	revealEditor?(): void,
	unmountPreview?(): void,
	// the render of the server behind the document the view shows; null - none at hand
	getShownRender?(): PreviewData | null,
};

/** What the controller gives the split view: the area as the view has it. */
export type EditModePreviewOptions = Omit<SplitPreviewOptions, 'area'> & {
	area: DocumentArea | null,
};

/** The split view as the controller drives it (see SplitPreview). */
export type EditModePreview = {
	mount(host: HTMLElement): void,
	notifyChange(): void,
	onBlocksChanged(): void,
	onEditorScroll(): void,
	suspend(): void,
	resume(): void,
	stop(): void,
};

export type EditModeRecords = {
	takeReloadHash(fileId: number): string | null,
	rememberSession(fileId: number, hash: string): void,
	markLeaving(fileId: number): void,
	forgetSession(fileId: number): void,
};

export type EditModeNotice = {
	setEditing(isEditing: boolean): void,
	suppressOwnUntil(timestamp: number): void,
};

export type EditModeOptions = {
	edit: EditOptions,
	document: DocumentState,
	// the revision the page was opened with: shown after the editing when the server named no newer one
	contentUrl: string,
	// the name of the file: the title of the frame of the preview
	name?: string,
};

export type EditModeDeps = {
	view: EditModeView,
	service?: EditSessionService,
	scheduler?: Scheduler,
	loadEditor?: () => Promise<unknown>,
	askLeave?: () => Promise<LeaveChoice>,
	records?: EditModeRecords,
	notice?: EditModeNotice,
	win?: EventTarget,
	doc?: Document,
	// the server described the document anew (after a release)
	onDocument?: (document: DocumentState) => void,
	// the read-only question of a page waiting for the file to be let go of
	checkReadiness?: (target: EditTarget) => Promise<ServiceResult<ReadinessModel>>,
	createPreview?: (options: EditModePreviewOptions) => EditModePreview,
	previewService?: SplitPreviewService,
	// the theme of the code editor: the system scheme, else the choice saved in the browser
	themePreference?: EditorThemePreference,
};

export const EditorExtensionName = 'disk.markdown-editor';
export const EditorLoadRefusalCode = 'editor_unavailable';

// The own writes reach the tab by pull some time after its release: until then they are not news.
const OwnEventsAfterReleaseMs = 10000;
const PullTagPattern = /^disk_md_object_(\d+)$/;

/**
 * The editing mode of the page (EXT-04): "Edit" loads the editor and takes the exclusive session of the
 * file in parallel, the source replaces the document; "View" writes what is left and releases the
 * session, the saved revision is shown again. The header only asks and draws what it is told.
 */
export class EditModeController implements EditModeAdapter
{
	readonly editorAdapter: EditorAdapter;

	#options: EditModeOptions;
	#target: EditTarget;
	#view: EditModeView;
	#service: EditSessionService;
	#scheduler: Scheduler;
	#loadEditor: () => Promise<unknown>;
	#askLeave: () => Promise<LeaveChoice>;
	#records: EditModeRecords;
	#notice: EditModeNotice;
	#win: EventTarget;
	#doc: Document;
	#onDocument: (document: DocumentState) => void;
	#createPreview: (options: EditModePreviewOptions) => EditModePreview;
	#previewService: SplitPreviewService;
	#themePreference: EditorThemePreference;

	#state: EditModeState;
	#stateListeners: Set<(state: EditModeState) => void> = new Set();
	#saveStatus: HeaderSaveStatus = { state: 'neutral' };
	#saveStatusListeners: Set<(status: HeaderSaveStatus) => void> = new Set();

	#session: EditSession | null = null;
	#editor: MarkdownEditorInstance | null = null;
	#autosave: Autosave | null = null;
	#heartbeat: Heartbeat | null = null;
	#guard: PageLeaveGuard | null = null;
	#unsubscribeTheme: (() => void) | null = null;
	#themeToggle: { node: HTMLElement, button: Button } | null = null;
	#lastRevision: SavedRevision | null = null;
	#starting: Promise<void> | null = null;
	// the own session the release of which failed: it is given back before the next one is taken
	#unreleasedHash: string | null = null;
	// the reason "Edit" is unavailable, as the server told it, with its data
	#refusal: EditRefusal | null;
	#unlockWait: UnlockWait;
	#isStarted: boolean = false;
	// the beacon of the hidden page released the session: it is taken anew before the next write
	#isSessionReleased: boolean = false;
	#renewing: Promise<FailedWrite | null> | null = null;
	// the split view of this editing; null - none offered (DTO-02 `edit.preview`) or the editing is over
	#preview: EditModePreview | null = null;
	// the document as the server last described it: its revision is the one the view shows
	#document: DocumentState;
	// the revision the view showed when the editing began, and whether this editing wrote any
	#enteredVersionId: number | null = null;
	#hasWritten: boolean = false;
	// grows with each way in and out: the answers of a former one are dropped
	#transitionId: number = 0;
	// the editing began at a place of the measured document (the area model): the way out comes back to one
	#isAnchored: boolean = false;
	// the place of the view the editor is still brought to while its tree grows; null - the user took over
	#catchUpAnchor: DocumentAnchor | null = null;
	#editorScroll: OwnScrollMark = createOwnScrollMark();
	#isPlacingCursor: boolean = false;
	// the place the area keeps on its new measurements until the user scrolls it
	#anchorPin: { apply(): void, stop(): void } | null = null;

	constructor(options: EditModeOptions, deps: EditModeDeps)
	{
		this.#options = options;
		this.#target = {
			fileId: options.edit.fileId,
			uniqueCode: options.edit.uniqueCode,
			externalLinkHash: options.edit.externalLinkHash,
		};
		this.#view = deps.view;
		this.#service = deps.service ?? markdownEditorService;
		this.#scheduler = deps.scheduler ?? browserScheduler;
		this.#loadEditor = deps.loadEditor ?? ((): Promise<unknown> => Runtime.loadExtension(EditorExtensionName));
		this.#askLeave = deps.askLeave ?? askLeaveWithUnsaved;
		this.#records = deps.records ?? { takeReloadHash, rememberSession, markLeaving, forgetSession };
		this.#notice = deps.notice ?? pageNewVersionNotice;
		this.#win = deps.win ?? globalThis.window;
		this.#doc = deps.doc ?? globalThis.document;
		this.#onDocument = deps.onDocument ?? ((): void => {});
		this.#previewService = deps.previewService ?? markdownEditorService;
		this.#createPreview = deps.createPreview ?? createSplitPreview;
		this.#themePreference = deps.themePreference ?? new EditorThemePreference({ win: this.#win as Window });
		this.#refusal = options.document.editRefusal;
		this.#document = options.document;
		const checkReadiness = deps.checkReadiness ?? markdownEditorService.checkReadiness;
		this.#unlockWait = new UnlockWait({
			scheduler: this.#scheduler,
			objectId: parseObjectId(options.document.pullTag),
			check: (): Promise<ServiceResult<ReadinessModel>> => checkReadiness(this.#target),
			retryMs: options.edit.livenessSeconds * 1000,
			onReadiness: (answer: ReadinessModel): void => {
				this.#applyReadiness(answer);
			},
		});

		this.#state = {
			isActive: false,
			isBusy: false,
			...readiness(options.document),
			downloadUrl: null,
		};

		this.editorAdapter = {
			subscribeToSaveStatus: (listener: (status: HeaderSaveStatus) => void): (() => void) => {
				this.#saveStatusListeners.add(listener);

				return (): void => {
					this.#saveStatusListeners.delete(listener);
				};
			},
			retrySave: (): Promise<void> => {
				void this.#autosave?.flush();

				return Promise.resolve();
			},
			canRetrySave: (): boolean => true,
		};
	}

	/**
	 * A reload of the editing tab releases its own session first (AC-061); a duplicated tab does not.
	 * "Edit" stays pressable meanwhile: a press made during the release waits for it.
	 */
	start(): Promise<void>
	{
		if (!this.#isStarted)
		{
			this.#isStarted = true;
			Event.bind(this.#win, 'pagehide', this.#onPageHide);
			Event.bind(this.#win, 'pageshow', this.#onPageShow);
		}

		this.#starting ??= this.#releaseOwnSession().finally(() => {
			this.#starting = null;
			this.#waitForUnlock();
		});

		return this.#starting;
	}

	/**
	 * @internal For the tests of the page: whether the page waits for the file to be let go of.
	 */
	isWaitingForUnlock(): boolean
	{
		return this.#unlockWait.isWaiting();
	}

	/**
	 * A page left stops waiting; one brought back from the cache of the browser waits again, and in the edit
	 * mode takes anew the session its beacon released.
	 */
	#onPageHide = (): void => {
		this.#unlockWait.stop();
		this.#preview?.suspend();
	};

	#onPageShow = (event: PageTransitionEvent): void => {
		if (event.persisted)
		{
			// the preview needs no session: it goes on with the current text while the session is taken anew
			if (this.#state.isActive && !this.#state.isBusy)
			{
				this.#preview?.resume();
			}
			this.#resumeEditing();
			this.#waitForUnlock();
		}
	};

	#resumeEditing(): void
	{
		const autosave = this.#autosave;
		if (!this.#isSessionReleased || autosave === null || this.#state.isBusy)
		{
			return;
		}

		void this.#renewSession().then((refusal: FailedWrite | null) => {
			if (refusal !== null && this.#autosave === autosave)
			{
				autosave.stop(refusal.message, refusal.code);
			}
		});
	}

	/**
	 * The server never takes a released session back: a new one is acquired, the text of the editor stays as
	 * it is. null - the session is ready for writes; otherwise the refusal, and the next write tries again.
	 */
	#renewSession(): Promise<FailedWrite | null>
	{
		const session = this.#session;
		if (!this.#isSessionReleased || session === null)
		{
			return Promise.resolve(null);
		}

		this.#renewing ??= this.#acquireAnew(session).finally(() => {
			this.#renewing = null;
		});

		return this.#renewing;
	}

	async #acquireAnew(session: EditSession): Promise<FailedWrite | null>
	{
		this.#heartbeat?.stop();
		const acquired = await this.#service.acquire(this.#target);
		if (!acquired.success)
		{
			return { success: false, code: acquired.error.code, message: acquired.error.message };
		}

		if (session !== this.#session)
		{
			await this.#service.release(this.#target, acquired.data.state.sessionHash);

			return null;
		}

		session.resume(acquired.data.state);
		this.#isSessionReleased = false;
		this.#records.rememberSession(this.#target.fileId, session.hash);
		this.#heartbeat?.start();

		return null;
	}

	/** Only a file busy with an edit session frees by itself: any other reason is not waited out. */
	#waitForUnlock(): void
	{
		if (this.#state.isActive || this.#state.isBusy || this.#state.canEdit)
		{
			this.#unlockWait.stop();

			return;
		}

		this.#unlockWait.wait(this.#refusal);
	}

	/** The file was let go of, or the server told the reason anew: the header shows it, a busy file is waited. */
	#applyReadiness(answer: ReadinessModel): void
	{
		if (this.#state.isActive || this.#state.isBusy)
		{
			return;
		}

		this.#refusal = answer.refusal;
		this.#setState({ canEdit: answer.canEdit, refusal: toHeaderRefusal(answer.refusal) });
		this.#waitForUnlock();
	}

	async #releaseOwnSession(): Promise<void>
	{
		const hash = this.#records.takeReloadHash(this.#target.fileId);
		if (hash === null)
		{
			return;
		}

		const before = this.#state;
		this.#setState({ canEdit: true, refusal: null });

		const released = await this.#service.release(this.#target, hash);
		if (released.success)
		{
			this.#applyDocument(released.data.document);

			return;
		}

		this.#setState({ canEdit: before.canEdit, refusal: before.refusal });
	}

	enter(): void
	{
		void this.#enter();
	}

	exit(): void
	{
		void this.#exit();
	}

	getState(): EditModeState
	{
		return { ...this.#state };
	}

	subscribeToState(listener: (state: EditModeState) => void): () => void
	{
		this.#stateListeners.add(listener);

		return (): void => {
			this.#stateListeners.delete(listener);
		};
	}

	/**
	 * @internal For the tests of the page: the save status the header is told.
	 */
	getSaveStatus(): HeaderSaveStatus
	{
		return { ...this.#saveStatus };
	}

	/**
	 * The way in (ADR §3): the press makes the page busy and gets the panel ready; the session and the bundle of the
	 * editor are taken in parallel. A refusal of the session, or a failure of the bundle before the session opens,
	 * leaves the panel closed. The open session opens the panel at once; the editor is made once the panel is in its
	 * place and the bundle is there. A failure of the bundle after the panel began to slide releases the session once
	 * and turns the panel back from where it is.
	 */
	async #enter(): Promise<void>
	{
		if (this.#starting !== null)
		{
			await this.#starting;
		}

		if (this.#state.isActive || this.#state.isBusy || !this.#state.canEdit)
		{
			return;
		}

		this.#transitionId++;
		const transitionId = this.#transitionId;
		this.#unlockWait.stop();
		// a failure of the network told before is not a reason any more once the user tries again
		const hadNetworkFailure = this.#state.refusal?.code === NetworkErrorCode;
		this.#setState(hadNetworkFailure ? { isBusy: true, refusal: null } : { isBusy: true });
		this.#view.setEditorLoading(true);
		const layout = this.#chooseLayout();
		this.#view.prepareEditorPanel(layout);

		let hasBundleFailed = false;
		const loading = this.#loadEditorModule().then((module: MarkdownEditorModule | null) => {
			hasBundleFailed = module === null;

			return module;
		});
		const opened = await this.#releaseUnreleased().then(
			() => EditSession.open(this.#target, { service: this.#service, scheduler: this.#scheduler }),
		);
		if (transitionId !== this.#transitionId)
		{
			return;
		}

		if (!opened.success)
		{
			this.#view.setEditorLoading(false);
			this.#refuseSession(opened.refusal);

			return;
		}

		if (hasBundleFailed)
		{
			await opened.session.release();
			this.#view.setEditorLoading(false);
			this.#refuseEditor();

			return;
		}

		// read before the layout changes: in the split the column shows the same block
		const anchor = this.#view.readDocumentAnchor();
		this.#isAnchored = anchor !== null;
		if (anchor === null)
		{
			this.#unpinDocumentAnchor();
		}
		else
		{
			this.#pinDocumentAnchor(anchor);
		}

		const panel = this.#view.openEditorPanel(layout);
		const module = await loading;
		if (transitionId !== this.#transitionId)
		{
			return;
		}

		if (module === null)
		{
			await Promise.all([opened.session.release(), this.#view.closeEditorPanel()]);
			this.#view.setEditorLoading(false);
			this.#refuseEditor();

			return;
		}

		await panel.opened;
		if (transitionId !== this.#transitionId)
		{
			return;
		}

		if (anchor !== null)
		{
			this.#applyDocumentAnchor(anchor);
		}

		this.#view.setEditorLoading(false);
		this.#startEditing(module, opened.session, opened.source, panel.host, anchor);
	}

	/** The split, where the preview is offered, the page has a place for it and the window is wide enough. */
	#chooseLayout(): TransitionLayout
	{
		const win = this.#win as Partial<Window>;
		const isWide = Type.isFunction(win.matchMedia) && win.matchMedia(SplitPreviewMediaQuery).matches === true;

		return this.#options.edit.preview === true && Type.isFunction(this.#view.mountPreview) && isWide
			? 'split'
			: 'overlay';
	}

	#refuseSession(refusal: EditRefusal): void
	{
		this.#refusal = refusal;
		this.#setState({
			isBusy: false,
			// a lost connection says nothing about the file: "Edit" stays to be pressed again
			canEdit: refusal.code === NetworkErrorCode,
			refusal: {
				code: refusal.code,
				message: Type.isStringFilled(refusal.message)
					? refusal.message
					: getMessage('DISK_MARKDOWN_PAGE_EDIT_FAILED'),
			},
		});
		this.#waitForUnlock();
	}

	#refuseEditor(): void
	{
		this.#setState({
			isBusy: false,
			canEdit: false,
			refusal: { code: EditorLoadRefusalCode, message: getMessage('DISK_MARKDOWN_PAGE_EDIT_FAILED') },
		});
	}

	async #releaseUnreleased(): Promise<void>
	{
		const hash = this.#unreleasedHash;
		if (hash === null)
		{
			return;
		}

		// one more try is enough: a session the server does not know by now is gone anyway
		this.#unreleasedHash = null;
		await this.#service.release(this.#target, hash);
	}

	async #loadEditorModule(): Promise<MarkdownEditorModule | null>
	{
		try
		{
			const module = await this.#loadEditor() as Partial<MarkdownEditorModule> | null;

			return Type.isFunction(module?.createMarkdownEditor) ? module as MarkdownEditorModule : null;
		}
		catch
		{
			return null;
		}
	}

	#startEditing(
		module: MarkdownEditorModule,
		session: EditSession,
		source: DecodedSource,
		host: HTMLElement,
		anchor: DocumentAnchor | null,
	): void
	{
		// taken before the editor is drawn: the render and the revision the view showed
		const shownRender = this.#view.getShownRender?.() ?? null;
		this.#enteredVersionId = this.#document.versionId;
		this.#hasWritten = false;
		this.#session = session;
		this.#records.rememberSession(this.#target.fileId, session.hash);

		const autosave = new Autosave({
			getText: (): string => this.#editor?.getText() ?? '',
			write: (text: string): Promise<WriteOutcome> => this.#write(session, text),
			scheduler: this.#scheduler,
			onStatus: (status: SaveStatus): void => {
				this.#publishSaveStatus(status);
			},
		});
		this.#autosave = autosave;

		const hasPreview = this.#options.edit.preview === true && Type.isFunction(this.#view.mountPreview);
		this.#editor = module.createMarkdownEditor(host, {
			text: source.text,
			lineSeparator: source.lineSeparator,
			theme: this.#themePreference.current(),
			onChange: (): void => {
				this.#catchUpAnchor = null;
				autosave.notifyChange();
				this.#preview?.notifyChange();
			},
			onActivity: (): void => {
				// the cursor the code puts is neither an activity of the user nor his input
				if (this.#isPlacingCursor)
				{
					return;
				}

				this.#catchUpAnchor = null;
				session.noteActivity();
				this.#heartbeat?.resume();
			},
			onSaveShortcut: (): void => {
				void autosave.flush();
			},
			// without the preview the editor is the one of the editing without it: no background parsing
			...(hasPreview ? {
				onScroll: (): void => {
					if (!this.#editorScroll.isMarked())
					{
						this.#catchUpAnchor = null;
					}
					this.#preview?.onEditorScroll();
				},
				onBlocksChanged: (): void => {
					this.#preview?.onBlocksChanged();
					this.#placeEditorAtAnchor();
				},
			} : {}),
		});
		// the text as the editor gives it back is the saved one: nothing is written until it changes
		autosave.start(this.#editor.getText());

		// the editor opens at the block of the view; from now on the preview leads the area
		this.#unpinDocumentAnchor();
		this.#catchUpAnchor = anchor;
		this.#placeEditorAtAnchor();

		if (hasPreview)
		{
			this.#startPreview(this.#editor, source.hasBom, shownRender);
		}

		this.#heartbeat = new Heartbeat({
			scheduler: this.#scheduler,
			intervalMs: this.#options.edit.heartbeatSeconds * 1000,
			getLastWriteAt: (): number | null => session.lastWriteAt,
			getIdleSeconds: (): number => session.idleSeconds(),
			send: (idleSeconds: number) => session.pulse(idleSeconds),
			onRefused: (message: string, code: string): void => {
				autosave.stop(message, code);
			},
		});
		this.#heartbeat.start();

		this.#guard = new PageLeaveGuard({
			win: this.#win,
			hasUnsavedChanges: (): boolean => autosave.hasUnsavedChanges(),
			onPageHide: (): void => {
				if (session.releaseByBeacon())
				{
					this.#isSessionReleased = true;
				}
				this.#records.markLeaving(this.#target.fileId);
			},
		});
		this.#guard.bind();

		Event.bind(this.#doc, 'keydown', this.#onKeyDown);
		this.#watchTheme(this.#editor, host);
		this.#notice.setEditing(true);

		// the focus goes into the field before the header learns of the mode, so the header leaves it there
		this.#editor.focus();
		this.#view.revealEditor?.();
		this.#setState({ isActive: true, isBusy: false });
	}

	/**
	 * The preview lives while the editor is shown, read-only or not (AC-014). The render of the view is of the
	 * revision the editing most likely began with: it is shown at once, the render of the text confirms it.
	 */
	#startPreview(editor: MarkdownEditorInstance, hasBom: boolean, shownRender: PreviewData | null): void
	{
		const preview = this.#createPreview({
			win: this.#win as Window,
			editor,
			target: this.#target,
			edit: this.#options.edit,
			hasBom,
			service: this.#previewService,
			scheduler: this.#scheduler,
			initialRender: shownRender,
			area: this.#view.getDocumentArea(),
			onAreaVisibility: (isVisible: boolean): void => {
				this.#view.setDocumentAreaVisible?.(isVisible);
			},
		});
		this.#preview = preview;
		this.#view.mountPreview?.((previewHost: HTMLElement): void => {
			preview.mount(previewHost);
		});
	}

	async #write(session: EditSession, text: string): Promise<WriteOutcome>
	{
		const refusal = await this.#renewSession();
		if (refusal !== null)
		{
			return refusal;
		}

		const outcome = await session.write(text);
		if (outcome.success && session === this.#session)
		{
			// the write holds the session, taken again after an expiry or a refusal: the pulses keep it from now on
			this.#heartbeat?.start();
			this.#heartbeat?.resume();
			this.#lastRevision = outcome.revision;
			this.#hasWritten = true;
			// a guest downloads by the public link, which gives the current file without a revision
			if (this.#target.externalLinkHash === null && Type.isStringFilled(outcome.revision.downloadUrl))
			{
				this.#setState({ downloadUrl: outcome.revision.downloadUrl });
			}
		}

		return outcome;
	}

	async #exit(): Promise<void>
	{
		const autosave = this.#autosave;
		if (!this.#state.isActive || this.#state.isBusy || autosave === null)
		{
			return;
		}

		// what is typed after "View" would be neither written nor kept: the text is frozen for the last write
		this.#setState({ isBusy: true });
		this.#editor?.setReadOnly(true);
		// no render waits for the last write, and none comes after it
		this.#preview?.suspend();
		// a session being taken anew is released by the leave, not left to expire
		await this.#renewing;
		const result = await autosave.flush();
		if (result === 'failed')
		{
			this.#editor?.setReadOnly(false);
			this.#setState({ isBusy: false });
			const choice = await this.#askLeave();
			if (choice === 'stay' || !this.#state.isActive)
			{
				if (this.#state.isActive)
				{
					this.#preview?.resume();
				}
				this.#editor?.focus();

				return;
			}

			this.#setState({ isBusy: true });
			this.#editor?.setReadOnly(true);
		}

		await this.#leave();
	}

	/**
	 * The way out (ADR §3), after the editor was made read-only and the last write was done: the panel slides back
	 * while the session is released, then the preview and the editor go. The document stays as it is when nothing
	 * was written, no newer revision came and the area shows the initial render; else the newest revision is loaded
	 * over it (AC-004). The state goes inactive last: the header then takes the focus back to "Edit".
	 */
	async #leave(): Promise<void>
	{
		this.#transitionId++;
		const session = this.#session;
		const anchor = this.#readEditorAnchor();
		this.#catchUpAnchor = null;
		this.#stopEditing();

		const [released] = await Promise.all([
			session === null ? null : session.release(),
			this.#view.closeEditorPanel().then((): void => {
				// the region gets its width back: its new measurement, or that of a new revision, keeps the block
				if (anchor !== null)
				{
					this.#pinDocumentAnchor(anchor);
				}
			}),
		]);
		if (session !== null && released === null)
		{
			// the server may still hold the session: the beacon tries once more, the next "Edit" again
			this.#unreleasedHash = session.hash;
			session.releaseByBeacon();
		}
		else
		{
			this.#records.forgetSession(this.#target.fileId);
		}

		this.#stopPreview();
		this.#editor?.destroy();
		this.#editor = null;
		this.#themeToggle?.node.remove();
		this.#themeToggle = null;
		this.#session = null;
		this.#isSessionReleased = false;
		this.#notice.setEditing(false);
		this.#notice.suppressOwnUntil(this.#scheduler.now() + OwnEventsAfterReleaseMs);

		const isSameRevision = released === null || released.document?.versionId === this.#enteredVersionId;
		const keepsShown = !this.#hasWritten && isSameRevision && this.#view.isInitialRenderShown();
		if (released !== null)
		{
			this.#applyDocument(released.document);
		}

		this.#publishSaveStatus(null);
		if (!keepsShown)
		{
			// the newest revision: the one somebody else wrote before the editing began is what the editor showed
			this.#view.showDocument(
				released?.contentUrl || this.#lastRevision?.contentUrl || this.#options.contentUrl,
			);
		}

		if (anchor !== null)
		{
			this.#applyDocumentAnchor(anchor);
		}
		this.#setState({ isActive: false, isBusy: false });
	}

	/**
	 * The editor goes to the line of the place of the view and puts the cursor there. While its tree is not complete
	 * the line is approximate: it catches up with each growth until the user types or scrolls.
	 */
	#placeEditorAtAnchor(): void
	{
		const editor = this.#editor;
		const anchor = this.#catchUpAnchor;
		const measurement = this.#view.getDocumentMeasurement();
		if (editor === null || anchor === null || measurement === null)
		{
			return;
		}

		const line = editorLineForAnchor(editor.getTopLevelBlocks(), measurement, anchor);
		this.#editorScroll.mark();
		editor.scrollToLine(line, 0);
		if (Type.isFunction(editor.placeCursorAtLine))
		{
			this.#isPlacingCursor = true;
			try
			{
				editor.placeCursorAtLine(line.line);
			}
			finally
			{
				this.#isPlacingCursor = false;
			}
		}
	}

	/** The block of the cursor on the screen, else that of the first visible line; outside the area model none. */
	#readEditorAnchor(): DocumentAnchor | null
	{
		const editor = this.#editor;
		const measurement = this.#view.getDocumentMeasurement();
		if (!this.#isAnchored || editor === null || measurement === null)
		{
			return null;
		}

		const cursorLine = Type.isFunction(editor.getVisibleCursorLine) ? editor.getVisibleCursorLine() : null;
		const position = cursorLine === null ? editor.getFirstVisibleLine() : { line: cursorLine, fraction: 0 };

		return anchorForEditorLine(editor.getTopLevelBlocks(), measurement, position);
	}

	/**
	 * The area keeps the place on each new measurement - of another width, of a new revision - until the user
	 * scrolls it himself; the scroll the code makes comes back as an event in the next frames and is not his.
	 */
	#pinDocumentAnchor(anchor: DocumentAnchor): void
	{
		this.#unpinDocumentAnchor();
		const area = this.#view.getDocumentArea();
		if (area === null)
		{
			return;
		}

		const element = area.getElement();
		const mark = createOwnScrollMark();
		const apply = (): void => {
			mark.mark();
			this.#view.applyDocumentAnchor(anchor);
		};

		const onScroll = (): void => {
			if (!mark.isMarked())
			{
				this.#unpinDocumentAnchor();
			}
		};
		const stopListening = area.onMeasured(apply);
		Event.bind(element, 'scroll', onScroll);
		this.#anchorPin = {
			apply,
			stop: (): void => {
				stopListening();
				Event.unbind(element, 'scroll', onScroll);
			},
		};
	}

	#unpinDocumentAnchor(): void
	{
		this.#anchorPin?.stop();
		this.#anchorPin = null;
	}

	#applyDocumentAnchor(anchor: DocumentAnchor): void
	{
		if (this.#anchorPin === null)
		{
			this.#view.applyDocumentAnchor(anchor);

			return;
		}

		this.#anchorPin.apply();
	}

	#stopEditing(): void
	{
		this.#autosave?.dispose();
		this.#autosave = null;
		this.#heartbeat?.stop();
		this.#heartbeat = null;
		this.#guard?.unbind();
		this.#guard = null;
		Event.unbind(this.#doc, 'keydown', this.#onKeyDown);
		this.#unsubscribeTheme?.();
		this.#unsubscribeTheme = null;
	}

	/** The column goes once the panel is back: the area stays with its current frame. */
	#stopPreview(): void
	{
		if (this.#preview !== null)
		{
			this.#preview.stop();
			this.#preview = null;
			this.#view.unmountPreview?.();
		}
	}

	/** Ctrl/Cmd+S outside the field saves too; the field takes the keys of its own first. */
	#onKeyDown = (event: KeyboardEvent): void => {
		if (event.defaultPrevented || event.altKey || !(event.ctrlKey || event.metaKey))
		{
			return;
		}

		if (event.key?.toLowerCase() !== 's')
		{
			return;
		}

		event.preventDefault();
		void this.#autosave?.flush();
	};

	/** The theme the editor opened with follows the preference; the toggle in the corner of the field changes it. */
	#watchTheme(editor: MarkdownEditorInstance, host: HTMLElement): void
	{
		const label = getMessage('DISK_MARKDOWN_PAGE_EDITOR_DARK_THEME_ARIA');
		const button = new Button({
			useAirDesign: true,
			style: AirButtonStyle.PLAIN,
			size: ButtonSize.SMALL,
			icon: Outline.THEME,
			props: { title: label, 'aria-label': label },
			dataset: { testid: 'disk-md-editor-theme-toggle' },
			onclick: (): void => {
				this.#themePreference.choose(this.#themePreference.current() === 'dark' ? 'light' : 'dark');
			},
		});
		const node: HTMLElement = Tag.render`<div class="disk-md-viewer-page__editor-theme"></div>`;
		button.renderTo(node);
		// before the field in the order of Tab: inside it Tab indents, so a control after it would be out of reach
		Dom.prepend(node, host);
		this.#themeToggle = { node, button };
		this.#showTheme(this.#themePreference.current());

		this.#unsubscribeTheme = this.#themePreference.subscribe((theme: EditorTheme): void => {
			editor.setTheme(theme);
			this.#showTheme(theme);
		});
	}

	#showTheme(theme: EditorTheme): void
	{
		const container = this.#themeToggle?.button.getContainer();
		if (container)
		{
			Dom.attr(container, 'aria-pressed', theme === 'dark' ? 'true' : 'false');
		}
	}

	#applyDocument(document: DocumentState): void
	{
		this.#document = document;
		this.#refusal = document.editRefusal;
		this.#setState(readiness(document));
		this.#onDocument(document);
		this.#waitForUnlock();
	}

	/** null - the page is not in the edit mode: the header claims nothing about the saving. */
	#publishSaveStatus(status: SaveStatus | null): void
	{
		const next: HeaderSaveStatus = status === null ? { state: 'neutral' } : { state: status.state };
		if (status?.state === 'failed')
		{
			next.errorMessage = status.errorMessage ?? '';
			if (!Type.isStringFilled(next.errorMessage) && status.errorCode === NetworkErrorCode)
			{
				next.errorMessage = getMessage('DISK_MARKDOWN_PAGE_SAVE_NETWORK_ERROR');
			}

			// the reason which calls to reload is seen, not only heard: the user has to act upon it
			if (status.errorCode === ContentChangedErrorCode)
			{
				next.isReasonVisible = true;
			}
		}

		this.#saveStatus = next;
		this.#saveStatusListeners.forEach((listener) => {
			listener({ ...next });
		});
	}

	#setState(patch: Partial<EditModeState>): void
	{
		this.#state = { ...this.#state, ...patch };
		const state = this.getState();
		this.#stateListeners.forEach((listener) => {
			listener({ ...state });
		});
	}
}

/**
 * A scroll the code makes is told by its event at the latest in the scroll steps of the next frame: until the frame
 * after it, an event of the scroll is taken for the own one.
 */
type OwnScrollMark = {
	mark(): void,
	isMarked(): boolean,
};

function createOwnScrollMark(): OwnScrollMark
{
	let markId = 0;
	let isMarked = false;

	return {
		mark: (): void => {
			isMarked = true;
			markId++;
			const current = markId;
			afterNextFrame((): void => {
				if (markId === current)
				{
					isMarked = false;
				}
			});
		},
		isMarked: (): boolean => isMarked,
	};
}

function afterNextFrame(callback: () => void): void
{
	const raf = globalThis.requestAnimationFrame;
	if (!Type.isFunction(raf))
	{
		setTimeout(callback, 0);

		return;
	}

	raf((): void => {
		raf(callback);
	});
}

function readiness(document: DocumentState): Pick<EditModeState, 'canEdit' | 'refusal'>
{
	return {
		canEdit: document.canEdit,
		refusal: toHeaderRefusal(document.editRefusal),
	};
}

function toHeaderRefusal(refusal: EditRefusal | null): EditModeState['refusal']
{
	return refusal === null ? null : { code: refusal.code, message: refusal.message };
}

function parseObjectId(pullTag: string | null): number | null
{
	const match = Type.isStringFilled(pullTag) ? PullTagPattern.exec(pullTag) : null;

	return match === null ? null : Number(match[1]);
}

function getMessage(code: string): string
{
	const message = Loc.getMessage(code);

	return Type.isStringFilled(message) ? message : '';
}

/** The split view lives in the area of the document: a view offering the preview gives the area too. */
function createSplitPreview(options: EditModePreviewOptions): EditModePreview
{
	const { area } = options;
	if (area === null)
	{
		throw new TypeError('BX.Disk.Viewer.MarkdownPage: the view gives no area of the document for the preview');
	}

	return new SplitPreview({ ...options, area });
}
