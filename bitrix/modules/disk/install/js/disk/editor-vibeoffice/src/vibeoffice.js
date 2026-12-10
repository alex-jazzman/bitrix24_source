import { Type, Loc, Tag, Text, Uri, Event, Page, Runtime, Dom, Reflection, ajax as Ajax } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { Loader } from 'main.loader';
import { LiveAnnouncer } from 'ui.a11y';
import { AirButtonStyle, Button } from 'ui.buttons';
import 'ui.design-tokens.air';

import { PullClient } from 'pull.client';

import {
	BeforeStartEditEvent,
	HeaderElement,
	ServerChosenEditor,
	documentHeaderService,
	mapCompositionDtoToModel,
	openAccess,
	startEdit,
	type CompositionModel,
	type StartEditOutcome,
} from 'disk.document-header';

import { initializeHelpdesk } from './feature/initialize-helpdesk';
import { readViewContentVersion } from './infrastructure/service/view-content-version';
import { EditorFailureReporter } from './editor-failure-reporter';
import { RecoveryNotice, placeRecoveryNotice } from './recovery-notice';
import type { NoticeOutcome } from './recovery-notice';
import {
	type EditorOptions,
	type VibeOfficeEditor,
	type CreateEditor,
	type ContentUpdatedMessage,
	type ConflictMessage,
	type EditorUser,
	type CurrentUserAvatar,
	type NativeEditorInstance,
	type ViewFreshnessCheck,
	type ShortLink,
	type SessionEventsState,
	type SessionEventsControl,
} from './types';

import './ended-recovery-notice.css';

type SavedRecoveryBudget = { key: string, value: string, startedAt: number };
type SavedRecoveryResponse = {
	status?: string,
	data?: { ready?: boolean, reason?: ?string, state?: 'applied' | 'pending' | 'refused' | 'unknown' },
	errors?: Array<{ code?: string }>,
};
type SavedRecoveryCycle = {
	generation: number,
	lifecycleToken: number,
	id: number,
	hash: string,
	objectId: number,
	userId: number,
	attachedId: number,
	target: ?string,
	externalLinkMode: boolean,
	startedAt: number,
	state: 'idle' | 'confirming' | 'navigating' | 'stopped' | 'cancelled',
	pollInterval: number,
	pollTimer: ?number,
	deadlineTimer: ?number,
	cancelRequest: ?() => void,
	budget: ?SavedRecoveryBudget,
	ended?: boolean,
	manual?: boolean,
	unsavedChanges?: boolean,
	transportRecovery?: boolean,
	platformSessionId?: ?string,
	editorKey?: ?string,
};

const SECONDS_TO_MARK_AS_STILL_WORKING = 60;
const OPERATION_TOTAL_MS = 150_000;

/** The component serving the actions of this shell. */
const COMPONENT_NAME = 'bitrix:disk.file.editor-vibeoffice';

// The end-session action is shared with BX.Disk.endEditSession in c_disk.js.
// The shell also calls it directly through an unload beacon or AJAX.
const AJAX_ENDPOINT = '/bitrix/services/main/ajax.php';
const END_SESSION_ACTION = 'disk.api.onlyoffice.endSession';
const SAVE_REFUSAL_REASON_ACTION = 'disk.api.vibeoffice.getSavedRefusalReason';
const EXTERNAL_SAVE_REFUSAL_REASON_ACTION = 'disk.api.vibeoffice.getSavedRefusalReasonForExternalLink';
const RECOVERY_SAVE_STATE_ACTION = 'disk.api.vibeoffice.getRecoverySaveState';
const PLATFORM_SESSION_ID = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i;

const ACCESS_CONTROL_TYPES = Object.freeze([
	'with-change-rights',
	'with-sharing',
	'without-edit',
	'blocked-by-feature',
]);

// The shape of a path of this very portal: one leading slash, no host of its own and no backslash
// (@see isSamePortalPath).
const PORTAL_PATH_SHAPE = /^\/(?!\/)[^\\]*$/;

// The helper facade events the wrapper reacts to (HelperEvents, types.ts:178-186). Recovery
// itself is fully owned by the helper; the helper has no loading UI before the editor HTML arrives,
// so the wrapper provides it (#showFirstLoadLoader). The wrapper subscribes only to what it turns
// into Disk-side UI, so `stateChange` and `documentReady` are not among them.
const HELPER_EVENTS = ['failover', 'sessionClosed', 'error', 'waiting', 'editingUnavailable', 'editingRestored'];

// The persistent banner of editing unavailability. One id: `ui.notification` reuses the balloon
// registered under it instead of stacking a second one, and the e2e checks address it by test id.
const EDITING_UNAVAILABLE_BALLOON_ID = 'disk-vibeoffice-editing-unavailable';
const SESSION_EVENTS_BALLOON_ID = 'disk-vibeoffice-session-events';
const SESSION_EVENTS_ACTION_ID = 'disk-vibeoffice-session-events-retry';

// Session-close reasons the helper relays from the SSE channel (SseSessionClosed,
// types.ts:116-119).
const SESSION_CLOSED_SAVED = 'saved';
const SESSION_CLOSED_REVOKED = 'revoked';
const SESSION_CLOSED_EXPIRED = 'expired';

// A session-close reaction that has to navigate the page (expired → reload, revoked/saved on a
// standalone page → downgrade to view) is deferred by this long so the accompanying message is
// actually painted before the navigation happens — an immediate `document.location` change would
// swap the page before the toast is seen (parity with the OnlyOffice force-reload UX).
const SESSION_CLOSE_NAVIGATION_DELAY_MS = 3000;

// `document.saved` is delivered asynchronously after the editor reports `sessionClosed('saved')`.
// Poll the host-side content version before opening the view, with a bounded fallback for a save
// that does not produce a new version or a temporarily unavailable AJAX endpoint.
const SAVED_CONFIRMATION_INITIAL_POLL_INTERVAL_MS = 1000;
const SAVED_CONFIRMATION_MAX_POLL_INTERVAL_MS = 5000;
const SAVED_CONFIRMATION_POLL_BACKOFF_FACTOR = 1.5;
const SAVED_CONFIRMATION_POLL_JITTER_RATIO = 0.2;
const SAVED_CONFIRMATION_TIMEOUT_MS = 30000;
const SAVED_CONFIRMATION_REQUEST_TIMEOUT_MS = 8000;
const SAVED_REFUSAL_REQUEST_TIMEOUT_MS = 5000;
const SAVED_RECOVERY_WINDOW_MS = 120_000;
const SAVED_RECOVERY_REFUSAL_REASONS = new Set([
	'validation', 'ssrf_blocked', 'vibeoffice_file_too_large', 'vibeoffice_lock_order',
	'vibeoffice_registry_failed', 'session_missing', 'file_missing', 'file_too_large',
	'format_restricted', 'stale_snapshot', 'foreign_scope',
]);

// The helper emits error(...) and failover({recovered:false}) synchronously for one recovery
// failure; a failover within this window of the last surfaced error is that same event and its
// toast is suppressed (see handleFailover).
const FAILOVER_ERROR_DEDUP_WINDOW_MS = 1000;

// VibeOfficeError.code → user-facing reaction (helper types.ts:199-207). Every code maps to a
// localized message so the editor never fails silently. Default reactions use a blocking
// messagebox for terminal codes and a toast otherwise; capacity errors also depend on first loading.
// Exported for the test that keeps every code covered by a phrase of the extension; the entry
// point does not re-export it, so the public surface stays `BX.Disk.Editor.Vibeoffice`.
export const ERROR_REACTIONS = {
	'api-js-load-failed': { messageId: 'DISK_EDITOR_VIBEOFFICE_ERR_API_JS_LOAD_FAILED', terminal: true },
	'editor-create-failed': { messageId: 'DISK_EDITOR_VIBEOFFICE_ERR_EDITOR_CREATE_FAILED', terminal: true },
	'invalid-open-config': { messageId: 'DISK_EDITOR_VIBEOFFICE_ERR_INVALID_OPEN_CONFIG', terminal: true },
	'refresh-fetch-failed': { messageId: 'DISK_EDITOR_VIBEOFFICE_ERR_REFRESH_FETCH_FAILED', terminal: false },
	'session-dead': { messageId: 'DISK_EDITOR_VIBEOFFICE_ERR_SESSION_DEAD', terminal: true },
	'sse-degraded': { messageId: 'DISK_EDITOR_VIBEOFFICE_ERR_SSE_DEGRADED', terminal: false },
	'recovery-failed': { messageId: 'DISK_EDITOR_VIBEOFFICE_ERR_RECOVERY_FAILED', terminal: true },
	'ds-error': { messageId: 'DISK_EDITOR_VIBEOFFICE_ERR_DS_ERROR', terminal: true },
	'save-refused': { messageId: 'DISK_EDITOR_VIBEOFFICE_ERR_SAVE_REFUSED', terminal: true },
	'no-capacity': { messageId: 'DISK_EDITOR_VIBEOFFICE_ERR_NO_CAPACITY', terminal: false },
};

// Fallback for an unknown / missing code: still surfaced (never silent), and treated as terminal.
export const ERROR_FALLBACK = { messageId: 'DISK_EDITOR_VIBEOFFICE_ERR_GENERIC', terminal: true };

/**
 * Disk wrapper around `@vibeoffice/helper`.
 *
 * Additive sibling of {@see OnlyOffice}, but the engine boundary is different: the native
 * `DocsAPI.DocEditor` is NEVER created here — the helper's `createEditor` owns api.js
 * loading, the SSE session channel and seamless failover/recreate. This class only:
 *   - feeds the platform-signed `openConfig` to `createEditor` as-is,
 *   - subscribes to the facade events and maps them onto Disk UI/channels,
 *   - reuses the engine-orthogonal OnlyOffice behaviours (SidePanel close, endEditSession,
 *     markAsStillWorking, onSaved/onClosed emits),
 *   - tears the editor (SSE + native) down via `editor.destroy()` on unmount.
 *
 * `#documentServerEvents` is the pass-through seam for api.js handlers not reserved by the
 * helper (e.g. `onRequestHistory*` for history, driven via `historyEnabled`).
 */
export class Vibeoffice
{
	// `@vibeoffice/helper` API, injected by index.js after the vendored UMD runs. Static so a
	// single capture serves every instance; tests can override it.
	static #helper: ?{ createEditor: CreateEditor } = null;

	static setHelper(helper: ?{ createEditor: CreateEditor }): void
	{
		Vibeoffice.#helper = helper;
	}

	static getHelper(): ?{ createEditor: CreateEditor }
	{
		return Vibeoffice.#helper;
	}

	openConfig: Object = null;
	documentSession: Object = null;
	object: Object = null;
	attachedObject: Object = null;
	context: Object = null;
	targetNode: HTMLElement = null;
	editorNode: HTMLElement = null;
	elementId: string = null;
	linkToView: string = null;
	linkToDownload: string = null;
	linkToEdit: string = null;
	historyEnabled: boolean = false;
	externalLinkMode: boolean = false;
	texts: Object = {};
	pullConfig: any = null;
	publicChannel: ?string = null;

	editor: ?VibeOfficeEditor = null;
	documentWasChanged: boolean = false;
	#unsubscribers: Array<() => void> = [];
	#conflictNotified: boolean = false;
	#trackWorkTimer: ?number = null;
	#editingUnavailable: boolean = false;
	#editingUnavailableBalloon: ?{ close: () => void } = null;
	#editRefusalMessage: string = '';
	// The pull of the `disk` extension of the host window started in the constructor
	// (@see loadDiskExtensionInTopWindow), awaited by the session end of the first load.
	#diskExtensionInTopWindow: ?Promise<mixed> = null;
	#documentServerEvents: Object = {};
	// Only a real server answer resets this; cache hits issue no request and leave it untouched.
	#badUserInfoAttempts: number = 0;
	// Author display names resolved through getUserInfo, keyed by userId (the response depends on
	// the user alone - infoToken only authorizes the call). The promise is cached, not the value,
	// so events arriving while a request is in flight join it instead of firing their own.
	#userNameCache: Map<number, Promise<?string>> = new Map();
	#currentUserAvatarPromise: ?Promise<?CurrentUserAvatar> = null;
	#avatarRecipients: WeakSet<NativeEditorInstance> = new WeakSet();
	// Timestamps of the native "editor settled" events, used to gate document-change tracking
	// (see #handleDocumentStateChange). Parity with the OnlyOffice sibling.
	#caughtDocumentReady: ?number = null;
	#firstLoadLoader: ?Loader = null;
	#firstLoadAttempt: number = 0;
	#caughtInfoEvent: ?number = null;
	#viewPullReady: boolean = false;
	#pullWasDisconnected: boolean = false;
	#viewFreshness: ?ViewFreshnessCheck = null;
	#helpdeskState: ?{
		id: number, hash: string, initialized: boolean, promise: ?Promise<void>,
	} = null;

	#desktopInitialized: boolean = false;
	#desktopPromise: ?Promise<void> = null;
	#desktopPendingSession: ?{ id: number, hash: string } = null;
	#desktopRetryRequested: boolean = false;
	#optionalFailuresNotified: Set<string> = new Set();
	// When #handleError last surfaced a reaction to the user. The helper emits error(...) THEN
	// failover({recovered:false}) for the same recovery failure (helper.umd.cjs), so handleFailover
	// uses this to suppress its duplicate toast.
	#lastErrorNotifiedAt: ?number = null;
	#notifiedUnsavedReopens: Set<string> = new Set();
	// Pending deferred session-close navigation (expired / standalone downgrade-to-view),
	// cleared on destroy so it never navigates a torn-down editor.
	#pendingNavigationTimer: ?number = null;
	#lifecycleGeneration: number = 0;
	#terminalOutcome: boolean = false;
	#navigationIssued: boolean = false;
	#savedRecovery: ?SavedRecoveryCycle = null;
	#savedRecoveryGeneration: number = 0;
	#endedRecoveryNotice: ?HTMLElement = null;
	#endedRecoveryLayout: ?Object = null;
	#endedRecoveryRetryFocused: boolean = false;
	#savedRecoveryCancelled: boolean = false;
	#savedClosePending: boolean = false;
	#savedCloseGeneration: number = 0;
	#savedCloseTimer: ?number = null;
	#firstLoadController: AbortController = new AbortController();
	#operationDeadline: number = OPERATION_TOTAL_MS;
	#restartTarget: ?string = null;
	#earlyTransportReconciliation: boolean;
	#completeRecoveryNotice: ?((NoticeOutcome) => void) = null;
	#nativeViewMode: boolean = false;
	// The short public address the opening stays on: editing is asked for by a form posted to it.
	#shortLink: ?ShortLink = null;
	#manualRestartBox: ?Object = null;
	#manualRestartPending: boolean = false;
	#manualRestartClosePromise: ?Promise<void> = null;
	#waitingBox: ?Object = null;
	#waitingFallback: ?HTMLDialogElement = null;
	#waitingCode: ?string = null;
	#waitingUnsavedChanges: boolean = false;
	#saveRefusedShown: boolean = false;
	#saveRefusedBox: ?Object = null;
	#destroyed: boolean = false;
	// The rename asked for last: the engine can ask again while the previous request is in flight
	// (a repeated Enter), and the answers resolve in any order, so only the last one is applied.
	#renameGeneration: number = 0;
	// A transition to editing being made right now. The button of the engine draws no waiting of its
	// own and the shell cannot disable it from outside the frame, so a repeated press is ignored: the
	// press already under way answers the engine itself, with a refusal or with leaving the page.
	#reopening: boolean = false;
	#viewReloadPending: boolean = false;
	// Idempotency guard for handleClose(): SidePanel.Slider:onClose,
	// pagehide and postMessage 'closeIframe' can all fire it, but the teardown /
	// endEditSession must run once. Never reset (a new wrapper is a new instance).
	#closed: boolean = false;
	#failureReporter: EditorFailureReporter;
	#createSummaryReceived: boolean = false;
	#summaryRevision: number = 0;
	#summaryBeforeFailover: boolean = false;
	#pendingFacadeError: ?Object = null;
	#sessionEventsState: ?SessionEventsState = null;
	#sessionEventsControl: ?SessionEventsControl = null;
	#sessionEventsRetryPending: boolean = false;
	#sessionEventsTerminated: boolean = false;
	#sessionEventsBalloon: ?Object = null;
	#sessionEventsMessage: ?HTMLElement = null;
	#sessionEventsContainer: ?HTMLElement = null;
	#sessionEventsEscapeHandler: ?Function = null;
	#sessionEventsVisibleStatus: ?string = null;

	constructor(editorOptions: EditorOptions)
	{
		const options = Type.isPlainObject(editorOptions) ? editorOptions : {};
		this.#operationDeadline = operationDeadline(
			options.openingOperation,
			performance.getEntriesByType('navigation')[0]?.responseStart,
		);
		this.#restartTarget = isSamePortalPath(options.restartTarget) ? options.restartTarget : null;
		this.#shortLink = isShortLink(options.shortLink) ? options.shortLink : null;
		const headerComposition: ?CompositionModel = mapCompositionDtoToModel(options.headerComposition);
		this.#editRefusalMessage = headerComposition?.editRefusal?.message ?? '';

		this.openConfig = options.openConfig;
		this.documentSession = options.documentSession;
		this.#failureReporter = new EditorFailureReporter({
			documentSessionId: this.documentSession?.id,
			loadAttemptId: options.diagnosticContext?.load_attempt_id,
			reportAttemptId: options.diagnosticContext?.report_attempt_id,
			attemptIdSource: options.diagnosticContext?.attempt_id_source,
			failureDiagnosticsVersion: options.diagnosticContext?.failure_diagnostics_version,
			ajax: Ajax,
		});
		this.object = options.object || {};
		this.attachedObject = options.attachedObject || { id: null };
		this.targetNode = options.targetNode;
		this.editorNode = options.editorNode;
		this.linkToView = options.linkToView;
		this.linkToDownload = options.linkToDownload;
		this.linkToEdit = options.linkToEdit;
		this.historyEnabled = options.historyEnabled === true;
		this.externalLinkMode = options.externalLinkMode === true;
		this.texts = options.texts || {};
		this.pullConfig = options.pullConfig || null;
		this.publicChannel = Type.isStringFilled(options.publicChannel) ? options.publicChannel : null;

		this.context = {
			currentUser: options.currentUser,
			documentSession: this.documentSession,
			object: this.object,
			attachedObject: this.attachedObject,
		};
		this.#earlyTransportReconciliation = options.earlyTransportReconciliation === true
			&& this.isEditMode() && Number(this.context.currentUser?.id) > 0 && this.#restartTarget !== null;

		// The api.js contract works with an element id. The template passes the node; resolve
		// it to its id (helper passes `element` straight into `new DocsAPI.DocEditor(id, ...)`).
		this.elementId = this.#resolveElementId(options.element, this.editorNode);

		// api.js handlers flow through here to the native DocsAPI editor: the helper (vendor
		// helper.umd.cjs) passes them straight through, except onAppReady/onDocumentReady/onError/
		// onRequestRefreshFile, which it wraps and calls ours after its own handling.
		// We wire the same document-change signal the OnlyOffice sibling uses:
		// onDocumentStateChange marks the document as changed once the editor has settled, so
		// endEditSession/emitEventOnClosed report a truthful `documentWasChanged` (it drives the
		// c_disk.js "document is being saved" balloon and its `vibeoffice` pull "saved" toast).
		// P4 history wiring (onRequestHistory*, gated by `historyEnabled`) lands here later.
		this.#documentServerEvents = {
			onAppReady: this.#handleNativeAppReady.bind(this),
			onDocumentReady: this.#handleNativeDocumentReady.bind(this),
			onInfo: this.#handleNativeInfo.bind(this),
			onDocumentStateChange: this.#handleDocumentStateChange.bind(this),
		};
		if (
			headerComposition !== null
			&& headerComposition.elements.includes(HeaderElement.Access)
			&& Number.isInteger(headerComposition.object.id)
			&& headerComposition.object.id > 0
			&& ACCESS_CONTROL_TYPES.includes(headerComposition.access.controlType)
		)
		{
			this.#documentServerEvents.onRequestSharingSettings = () => openAccess(headerComposition);
		}

		if (headerComposition !== null && headerComposition.elements.includes(HeaderElement.Rename))
		{
			this.#documentServerEvents.onRequestRename = (event) => {
				void this.#handleRequestRename(event, headerComposition);
			};
		}

		// The declaration itself is what offers the transition: the engine draws the button of editing
		// in a viewing by the sole fact the handler is there, so the address the server gave for this
		// opening is the whole condition - no right of its own is decided here.
		if (Type.isStringFilled(this.linkToEdit))
		{
			this.#documentServerEvents.onRequestEditRights = () => {
				void this.#handleRequestEditRights(headerComposition);
			};
		}

		this.loadDiskExtensionInTopWindow();
		if (this.isEditMode())
		{
			this.#closeParentViewer();
		}
		this.bindEvents();
		this.#initPull();
		if (options.initialNotice === true)
		{
			this.#notify(this.#text('openingNotice', ''));
		}

		this.#openAfterRecoveryNotice();
	}

	#openAfterRecoveryNotice(): void
	{
		const recoveryNotice = RecoveryNotice.mount({
			container: this.targetNode?.parentElement || document.body,
			context: this.#recoveryNoticeContext(),
			mode: this.isEditMode() ? 'loading' : 'view',
			allowBootstrap: false,
		});
		this.#unsubscribers.push(recoveryNotice.dispose);
		this.#completeRecoveryNotice = recoveryNotice.complete;
		if (recoveryNotice.blocked)
		{
			this.#terminalOutcome = true;

			return;
		}

		this.#showFirstLoadLoader();
		void this.#createEditor();
	}

	#showFirstLoadLoader(): void
	{
		if (
			this.#destroyed || this.#closed || this.#terminalOutcome || this.#caughtDocumentReady !== null
			|| !this.targetNode
		)
		{
			return;
		}

		if (this.#firstLoadLoader === null)
		{
			this.#firstLoadLoader = new Loader({ target: this.targetNode });
			this.#firstLoadLoader.layout.dataset.testid = 'disk-vibeoffice-first-load-loader';
			this.#firstLoadLoader.layout.setAttribute('aria-hidden', 'true');
		}

		const wasHidden = !this.#firstLoadLoader.isShown();
		this.targetNode.setAttribute('aria-busy', 'true');
		void this.#firstLoadLoader.show().catch(() => {
			if (!this.#firstLoadLoader?.isShown())
			{
				this.targetNode?.removeAttribute('aria-busy');
			}
		});
		if (wasHidden)
		{
			LiveAnnouncer.announce(Loc.getMessage('JS_CORE_LOADING'));
		}
	}

	#hideFirstLoadLoader(): void
	{
		if (this.#firstLoadLoader === null)
		{
			return;
		}

		void this.#firstLoadLoader.hide().catch(() => {});
		this.targetNode?.removeAttribute('aria-busy');
	}

	#handleNativeAppReady(): void
	{
		if (this.#isActive())
		{
			this.#hideFirstLoadLoader();
		}
	}

	async #createEditor(): Promise<void>
	{
		const apiJsFailed = this.#observeApiJsFallback();
		const lifecycleToken = this.#lifecycleGeneration;
		const context = firstLoadContext(this.#operationDeadline, performance.now());
		if (context === null)
		{
			const expired = expiredOperationError();
			this.#reportCreateFailure(expired);
			this.#handleError(expired);

			return;
		}

		const createEditor: ?CreateEditor = Vibeoffice.#helper?.createEditor;
		if (!Type.isFunction(createEditor))
		{
			// The vendored helper UMD must have run (index.js side-effect import). If it did not,
			// the editor can never be created — surface the terminal reaction rather than only
			// logging, so the class keeps its "never fails silently" contract.
			if (this.#isCurrent(lifecycleToken))
			{
				this.#reportCreateFailure({ code: 'editor-create-failed' });
				this.#handleError({ code: 'editor-create-failed' });
			}

			return;
		}

		let sessionEventsEditor: ?VibeOfficeEditor = null;
		const diagnosticHandlers = this.#createFirstLoadDiagnosticHandlers(lifecycleToken);

		try
		{
			const creation = createEditor({
				element: this.elementId,
				openConfig: this.openConfig,
				earlyTransportReconciliation: this.#earlyTransportReconciliation,
				documentServerEvents: this.#documentServerEvents,
				onSessionEventsState: (snapshot, control) => {
					this.#handleSessionEventsState(snapshot, control, lifecycleToken, sessionEventsEditor);
				},
				onDiagnosticSummary: (summary) => {
					if (this.#isCurrent(lifecycleToken))
					{
						this.#reportDiagnosticSummary(summary);
					}
				},
				onFirstLoadDiagnostic: diagnosticHandlers.onDiagnostic,
				onFirstLoadProgress: (progress) => {
					if (this.#isCurrent(lifecycleToken))
					{
						diagnosticHandlers.onProgress(progress);

						if (Number.isInteger(progress?.attempt) && progress.attempt > this.#firstLoadAttempt)
						{
							this.#firstLoadAttempt = progress.attempt;
							if (progress.attempt > 1)
							{
								this.#showFirstLoadLoader();
							}
						}

						if (this.#waitingCode === 'loading_no_signal'
							&& (progress?.userActionRequired === true || progress?.waitCode !== 'loading_no_signal'))
						{
							this.#closeWaiting();
						}

						this.#handleWaiting({
							code: progress?.waitCode,
							stage: progress?.stage,
							attempt: progress?.attempt,
						});
					}
				},
				signal: this.#firstLoadController.signal,
				firstLoadContext: context,
			});
			// Help metadata can load while the helper creates the editor.
			void this.#initializeHelpdesk();
			const editor = await creation;

			if (!this.#isCurrent(lifecycleToken))
			{
				editor.destroy();

				return;
			}

			this.editor = editor;
			sessionEventsEditor = editor;
			this.#handleSessionEventsState(editor.sessionEvents, null, lifecycleToken, editor);
			void this.#initializeDesktop();
			// Initial onDocumentReady may precede the resolution of createEditor.
			this.#applyEditRefusal();
			void this.#applyCurrentUserAvatar();
		}
		catch (error)
		{
			if (!this.#isCurrent(lifecycleToken))
			{
				return;
			}

			// Initial creation failed; surface the reaction without masking diagnostics.
			console.error('[vibeoffice] createEditor failed', error);
			const observedError = apiJsFailed() && !Type.isStringFilled(error?.code)
				? { ...error, code: 'api-js-load-failed' }
				: error;
			this.#reportCreateFailure(observedError);
			this.#handleError(observedError);

			return;
		}

		this.#subscribeFacadeEvents(lifecycleToken);

		if (this.isEditMode())
		{
			this.registerTimerToTrackWork();
		}
	}

	#createFirstLoadDiagnosticHandlers(lifecycleToken: number)
	{
		const diagnosticStartedAt = performance.now();
		let diagnosticProgress = null;
		let pendingNoSignalDiagnostic = null;
		const reportObservation = (snapshot) => {
			void this.#failureReporter.report({
				failureSource: 'create',
				outcome: 'observed',
				diagnostics: snapshot,
				stage: diagnosticProgress?.stage ?? snapshot?.lastFailure?.stage ?? 'unknown',
				attempt: diagnosticProgress?.attempt,
				elapsedMs: performance.now() - diagnosticStartedAt,
			});
		};

		return {
			onDiagnostic: (snapshot) => {
				if (this.#isCurrent(lifecycleToken))
				{
					if (snapshot?.trigger === 'no_signal')
					{
						pendingNoSignalDiagnostic = snapshot;
					}
					else
					{
						reportObservation(snapshot);
					}
				}
			},
			onProgress: (progress) => {
				diagnosticProgress = progress;
				if (pendingNoSignalDiagnostic !== null && progress?.waitCode === 'loading_no_signal')
				{
					reportObservation(pendingNoSignalDiagnostic);
					pendingNoSignalDiagnostic = null;
				}
			},
		};
	}

	#handleSessionEventsState(
		snapshot: ?SessionEventsState,
		control: ?SessionEventsControl,
		lifecycleToken: number,
		editor: ?VibeOfficeEditor,
	): void
	{
		if (
			!this.#isCurrent(lifecycleToken) || this.#terminalOutcome || this.#closed || this.#sessionEventsTerminated
			|| this.editor !== editor
			|| !isSessionEventsState(snapshot)
			|| (!Type.isFunction(control?.retry) && !Type.isFunction(editor?.retrySessionEvents))
			|| (this.#sessionEventsState !== null && snapshot.revision <= this.#sessionEventsState.revision)
		)
		{
			return;
		}

		this.#sessionEventsState = snapshot;
		if (Type.isFunction(control?.retry))
		{
			this.#sessionEventsControl = control;
		}
		if (['stopped', 'connected', 'closed'].includes(snapshot.status))
		{
			this.#sessionEventsRetryPending = false;
		}
		if (snapshot.status === 'closed')
		{
			this.#clearSessionEvents();
		}
		else
		{
			this.#updateSessionEventsNotice(lifecycleToken);
		}
	}

	#retrySessionEvents(lifecycleToken: number): void
	{
		if (
			!this.#isCurrent(lifecycleToken) || this.#terminalOutcome || this.#closed
			|| this.#sessionEventsState?.status !== 'stopped' || this.#sessionEventsRetryPending
		)
		{
			return;
		}

		const editor = this.editor;
		const control = this.#sessionEventsControl;
		if (!Type.isFunction(editor?.retrySessionEvents) && !(editor === null && Type.isFunction(control?.retry)))
		{
			return;
		}

		this.#sessionEventsRetryPending = true;
		this.#updateSessionEventsNotice(lifecycleToken);
		const finish = () => {
			if (this.#isCurrent(lifecycleToken) && this.editor === editor)
			{
				this.#sessionEventsRetryPending = false;
				this.#updateSessionEventsNotice(lifecycleToken);
			}
		};
		try
		{
			const retry = editor === null ? control.retry() : editor.retrySessionEvents();
			Promise.resolve(retry).then(finish, finish);
		}
		catch
		{
			finish();
		}
	}

	#updateSessionEventsNotice(lifecycleToken: number): void
	{
		if (!this.#isCurrent(lifecycleToken) || this.#terminalOutcome || this.#closed || this.#sessionEventsTerminated)
		{
			return;
		}
		const status = this.#sessionEventsState?.status;
		if (status === 'connected')
		{
			const wasVisible = this.#sessionEventsBalloon !== null;
			this.#closeSessionEventsNotice();
			if (wasVisible)
			{
				LiveAnnouncer.announce(Loc.getMessage('DISK_EDITOR_VIBEOFFICE_EVENTS_RESTORED_ARIA') || '', 'polite');
			}

			return;
		}
		if (status === 'closed' || (status !== 'stopped' && this.#sessionEventsBalloon === null))
		{
			return;
		}

		const busy = status !== 'stopped' || this.#sessionEventsRetryPending;
		const visibleStatus = busy ? 'busy' : 'stopped';
		if (this.#sessionEventsBalloon === null)
		{
			const center = BX.UI?.Notification?.Center;
			if (!Type.isFunction(center?.notify))
			{
				return;
			}
			this.#sessionEventsMessage = Tag.render`<span></span>`;
			this.#sessionEventsBalloon = center.notify({
				id: SESSION_EVENTS_BALLOON_ID,
				testId: SESSION_EVENTS_BALLOON_ID,
				content: this.#sessionEventsMessage,
				autoHide: false,
				closeButton: false,
				autofocus: false,
				announce: false,
				actions: [{
					id: SESSION_EVENTS_ACTION_ID,
					testId: SESSION_EVENTS_ACTION_ID,
					title: Loc.getMessage('DISK_EDITOR_VIBEOFFICE_EVENTS_RETRY') || '',
					events: { click: () => this.#retrySessionEvents(lifecycleToken) },
				}],
			}) ?? center.getBalloonById?.(SESSION_EVENTS_BALLOON_ID) ?? null;
		}

		const container = this.#sessionEventsBalloon?.getContainer?.();
		const action = this.#sessionEventsBalloon?.getAction?.(SESSION_EVENTS_ACTION_ID)?.getContainer?.();
		if (!container || !action)
		{
			return;
		}
		this.#sessionEventsMessage.textContent = Loc.getMessage(busy
			? 'DISK_EDITOR_VIBEOFFICE_EVENTS_RETRYING' : 'DISK_EDITOR_VIBEOFFICE_EVENTS_STOPPED') || '';
		action.setAttribute('aria-label', Loc.getMessage('DISK_EDITOR_VIBEOFFICE_EVENTS_RETRY_ARIA') || '');
		action.setAttribute('aria-disabled', String(busy));
		this.#bindSessionEventsEscape(container);
		if (visibleStatus !== this.#sessionEventsVisibleStatus)
		{
			this.#sessionEventsVisibleStatus = visibleStatus;
			LiveAnnouncer.announce(Loc.getMessage(busy
				? 'DISK_EDITOR_VIBEOFFICE_EVENTS_BUSY_ARIA' : 'DISK_EDITOR_VIBEOFFICE_EVENTS_STOPPED_ARIA') || '', 'polite');
		}
	}

	#bindSessionEventsEscape(container: HTMLElement): void
	{
		if (container === this.#sessionEventsContainer)
		{
			return;
		}
		this.#unbindSessionEventsEscape();
		this.#sessionEventsContainer = container;
		this.#sessionEventsEscapeHandler = (event) => {
			if (event.key === 'Escape')
			{
				event.preventDefault();
				event.stopPropagation();
				this.#focusSessionEventsEditor();
			}
		};
		container.addEventListener('keydown', this.#sessionEventsEscapeHandler, true);
	}

	#unbindSessionEventsEscape(): void
	{
		if (this.#sessionEventsContainer !== null && this.#sessionEventsEscapeHandler !== null)
		{
			this.#sessionEventsContainer.removeEventListener('keydown', this.#sessionEventsEscapeHandler, true);
		}
		this.#sessionEventsContainer = null;
		this.#sessionEventsEscapeHandler = null;
	}

	#focusSessionEventsEditor(): void
	{
		const frame = this.targetNode?.querySelector('iframe');
		const node = frame?.isConnected ? frame : this.editorNode;
		if (node?.isConnected)
		{
			if (!node.hasAttribute('tabindex') && node.tabIndex < 0)
			{
				node.setAttribute('tabindex', '-1');
			}
			node.focus({ preventScroll: true });
		}
	}

	#closeSessionEventsNotice(): void
	{
		const container = this.#sessionEventsContainer;
		if (container?.contains(container.ownerDocument.activeElement))
		{
			this.#focusSessionEventsEditor();
		}
		this.#unbindSessionEventsEscape();
		this.#sessionEventsBalloon?.close();
		this.#sessionEventsBalloon = null;
		this.#sessionEventsMessage = null;
		this.#sessionEventsVisibleStatus = null;
	}

	#clearSessionEvents(): void
	{
		this.#sessionEventsTerminated = true;
		this.#sessionEventsControl = null;
		this.#sessionEventsRetryPending = false;
		this.#closeSessionEventsNotice();
	}

	#initializeHelpdesk(): Promise<void>
	{
		if (!this.#isActive())
		{
			return Promise.resolve();
		}

		if (this.#helpdeskState?.id !== this.documentSession.id || this.#helpdeskState?.hash !== this.documentSession.hash)
		{
			this.#helpdeskState = {
				id: this.documentSession.id, hash: this.documentSession.hash, initialized: false, promise: null,
			};
		}

		const state = this.#helpdeskState;
		if (state.initialized || state.promise)
		{
			return state.promise ?? Promise.resolve();
		}

		const lifecycleToken = this.#lifecycleGeneration;
		const isCurrent = () => this.#isCurrent(lifecycleToken)
			&& this.#helpdeskState === state
			&& this.documentSession.id === state.id && this.documentSession.hash === state.hash;
		state.promise = initializeHelpdesk({ id: state.id, hash: state.hash }, isCurrent)
			.then((initialized) => {
				if (isCurrent())
				{
					state.initialized = initialized;
				}
			})
			.catch(() => {
				if (isCurrent())
				{
					this.#notifyOptionalFailure('helpdesk');
				}
			})
			.finally(() => {
				state.promise = null;
			});

		return state.promise;
	}

	#initializeDesktop(): Promise<void>
	{
		if (!this.#isActive() || this.editor === null || this.#desktopInitialized)
		{
			return Promise.resolve();
		}

		if (this.#desktopPromise)
		{
			if (
				this.#desktopPendingSession?.id !== this.documentSession.id
				|| this.#desktopPendingSession?.hash !== this.documentSession.hash
			)
			{
				this.#desktopRetryRequested = true;
			}

			return this.#desktopPromise;
		}

		const lifecycleToken = this.#lifecycleGeneration;
		this.#desktopPendingSession = { id: this.documentSession.id, hash: this.documentSession.hash };
		this.#desktopRetryRequested = false;
		this.#desktopPromise = this.#loadDesktopExtension()
			.then(() => {
				if (this.#isCurrent(lifecycleToken))
				{
					this.#desktopInitialized = true;
				}
			})
			.catch(() => {
				if (this.#isCurrent(lifecycleToken))
				{
					this.#notifyOptionalFailure('desktop');
				}
			})
			.finally(() => {
				this.#desktopPromise = null;
				const retry = this.#desktopRetryRequested && !this.#desktopInitialized;
				this.#desktopPendingSession = null;
				this.#desktopRetryRequested = false;
				if (retry && this.#isActive())
				{
					// Preserve the new session's ready trigger when its shared pending attempt failed.
					void this.#initializeDesktop();
				}
			});

		return this.#desktopPromise;
	}

	async #loadDesktopExtension(): Promise<void>
	{
		let ownerBx = null;
		try
		{
			ownerBx = window.top?.BX;
		}
		catch
		{
			// A standalone shell or an inaccessible parent can load the resources in its own window.
		}

		if (Type.isFunction(ownerBx?.loadExt))
		{
			await ownerBx.loadExt('disk.document');
		}
		else
		{
			await Runtime.loadExtension('disk.document');
		}
	}

	#notifyOptionalFailure(feature: string): void
	{
		if (!this.#optionalFailuresNotified.has(feature))
		{
			this.#optionalFailuresNotified.add(feature);
			this.#notify(Loc.getMessage('DISK_JS_STATUS_ACTION_ERROR') || '');
		}
	}

	#observeApiJsFallback(): () => boolean
	{
		const script = document.getElementById('vibeoffice-ds-api-js');
		if (!(script instanceof HTMLScriptElement) || !Type.isStringFilled(this.openConfig?.urls?.api_js))
		{
			return () => false;
		}

		try
		{
			if (script.src !== new URL(this.openConfig.urls.api_js, document.baseURI).href)
			{
				return () => false;
			}
		}
		catch
		{
			return () => false;
		}

		let failed = script.dataset.vibeofficeApiJsError === 'true';
		const onError = () => {
			failed = true;
		};
		Event.bind(script, 'error', onError);
		this.#unsubscribers.push(() => Event.unbind(script, 'error', onError));
		if (failed)
		{
			// A failed early tag has no pending error for the helper to observe.
			script.remove();
		}

		return () => failed;
	}

	#reportCreateFailure(error: ?Object): void
	{
		const diagnostic = error?.diagnostic;
		const diagnostics = error?.diagnostics;
		if (
			this.#createSummaryReceived || this.#firstLoadController.signal.aborted
			|| error?.name === 'AbortError' || error?.code === 'cancelled'
			|| diagnostic?.terminal === false || diagnostics?.terminal === false
			|| diagnostic?.finalReason === 'cancelled' || diagnostic?.refreshOutcome === 'cancelled'
		)
		{
			return;
		}

		const code = error?.code ?? 'editor-create-failed';
		const finalReason = diagnostic?.finalReason ?? code;
		const details = diagnostics?.recoveryFailure ?? diagnostics?.initialFailure;
		void this.#failureReporter.report({
			failureSource: 'create',
			outcome: 'failed',
			retryCount: null,
			code,
			stage: diagnostic?.stage ?? diagnostics?.stage,
			attempt: diagnostic?.attempt ?? diagnostics?.attempt,
			engineCode: diagnostic?.engineCode ?? details?.engineCode,
			engineErrorOrigin: diagnostic?.engineErrorOrigin,
			loadAttemptId: diagnostic?.loadAttemptId,
			httpStatus: details?.code === finalReason ? details?.httpStatus : null,
			responseCode: details?.code === finalReason ? details?.responseCode : undefined,
			retryAfterPresent: details?.code === finalReason ? details?.retryAfterPresent : undefined,
			requestTraceId: details?.code === finalReason ? details?.requestTraceId : undefined,
			requestSpanId: details?.code === finalReason ? details?.requestSpanId : undefined,
			lastHttpStatus: details?.code === finalReason ? details?.lastHttpStatus : undefined,
			elapsedMs: diagnostic?.elapsedMs,
			diagnostics: diagnostics?.firstLoad,
			finalReason,
			refreshOutcome: diagnostic?.refreshOutcome,
		});
	}

	#reportDiagnosticSummary(summary: ?Object): void
	{
		const { source, outcome, reasons } = summary ?? {};
		if (
			!['create', 'recovery'].includes(source)
			|| !['failed', 'recovered', 'data-loss', 'data-loss-risk'].includes(outcome)
			|| !Array.isArray(reasons) || reasons.length === 0
		)
		{
			return;
		}

		this.#summaryRevision += 1;
		if (source === 'create')
		{
			this.#createSummaryReceived = true;
		}
		else
		{
			this.#summaryBeforeFailover = true;
			queueMicrotask(() => {
				this.#summaryBeforeFailover = false;
			});
		}

		const completedReasons = outcome === 'recovered' ? reasons.slice(0, 10) : reasons.slice(0, 1);
		for (const reason of completedReasons)
		{
			void this.#failureReporter.report({
				failureSource: source,
				outcome,
				retryCount: summary.retry_count,
				diagnostics: summary.firstLoad,
				code: reason?.code,
				stage: reason?.stage,
				attempt: reason?.attempt,
				engineCode: reason?.engineCode,
				engineErrorOrigin: reason?.engineErrorOrigin,
				loadAttemptId: reason?.loadAttemptId,
				httpStatus: reason?.httpStatus,
				responseCode: reason?.responseCode,
				retryAfterPresent: reason?.retryAfterPresent,
				requestTraceId: reason?.requestTraceId,
				requestSpanId: reason?.requestSpanId,
				lastHttpStatus: reason?.lastHttpStatus,
				helperVersion: summary.helperVersion,
				platformDocId: summary.docId,
				platformSessionId: summary.sessionId,
				elapsedMs: reason?.elapsedMs,
				finalReason: reason?.finalReason,
				refreshOutcome: reason?.refreshOutcome,
				riskReason: summary.reopenRisk?.riskReason,
				recoveryTrigger: summary.reopenRisk?.trigger,
				reopenReason: summary.reopenRisk?.reason,
				previousEditorKey: summary.reopenRisk?.previousEditorKey,
				editorKey: summary.reopenRisk?.editorKey,
				unsavedChanges: summary.reopenRisk?.unsavedChanges,
				disconnected: summary.reopenRisk?.disconnected,
				offline: summary.reopenRisk?.offline,
			});
		}
	}

	#observeFacadeError(error: ?Object, editor: VibeOfficeEditor, lifecycleToken: number): void
	{
		const pending = { error, paired: false };
		this.#pendingFacadeError = pending;
		queueMicrotask(() => {
			if (this.#pendingFacadeError !== pending || !this.#isCurrentEditor(editor, lifecycleToken))
			{
				return;
			}

			this.#pendingFacadeError = null;
			if (
				!pending.paired && this.#caughtDocumentReady !== null
				&& error?.code === 'ds-error' && this.#engineCode(error) !== -18
			)
			{
				void this.#failureReporter.report({
					failureSource: 'runtime',
					outcome: 'failed',
					code: 'ds-error',
					stage: 'runtime',
					engineCode: this.#engineCode(error),
					finalReason: 'ds-error',
				});
			}
		});
	}

	#observeFailover(event: ?Object, editor: VibeOfficeEditor, lifecycleToken: number): void
	{
		const pending = this.#pendingFacadeError;
		if (
			pending !== null
			&& (
				event?.trigger === 'engine-disconnect'
				|| (event?.recovered === false
					&& ['session-refresh', 'hello-mismatch', 'ds-request'].includes(event?.trigger))
			)
		)
		{
			pending.paired = true;
		}

		if (event?.trigger !== 'engine-disconnect')
		{
			return;
		}

		const summaryRevision = this.#summaryRevision;
		const hasSummary = this.#summaryBeforeFailover;
		queueMicrotask(() => {
			if (
				!this.#isCurrentEditor(editor, lifecycleToken)
				|| hasSummary || this.#summaryRevision !== summaryRevision
			)
			{
				return;
			}

			if (event.recovered === true && event.outcome === 'reopened_unsaved_lost')
			{
				void this.#failureReporter.report({
					failureSource: 'recovery',
					outcome: 'data-loss',
					code: 'reopened-unsaved-lost',
					stage: 'recovery',
					engineCode: event?.diagnostic?.engineCode,
					finalReason: 'reopened-unsaved-lost',
				});
			}
			else if (event.recovered === true)
			{
				void this.#failureReporter.report({
					failureSource: 'recovery',
					outcome: 'recovered',
					code: 'ds-error',
					stage: 'recovery',
					engineCode: -18,
					finalReason: 'ds-error',
				});
			}
			else if (pending?.error?.code)
			{
				void this.#failureReporter.report({
					failureSource: 'recovery',
					outcome: 'failed',
					code: pending.error.code,
					stage: 'recovery',
					engineCode: -18,
					httpStatus: pending.error?.cause?.httpStatus,
					finalReason: pending.error.code,
				});
			}
		});
	}

	#engineCode(error: ?Object): ?number
	{
		const candidates = [error?.cause?.engineCode, error?.cause?.data?.errorCode, error?.cause?.errorCode];

		return candidates.find((candidate) => Number.isInteger(candidate)) ?? null;
	}

	#subscribeFacadeEvents(lifecycleToken: number): void
	{
		const editor = this.editor;
		if (!editor || !this.#isCurrent(lifecycleToken))
		{
			return;
		}

		const handlers = {
			failover: (event) => {
				if (this.#isCurrentEditor(editor, lifecycleToken))
				{
					this.#observeFailover(event, editor, lifecycleToken);
					this.handleFailover(event);
				}
			},
			sessionClosed: (reason, details) => {
				if (this.#isCurrentEditor(editor, lifecycleToken))
				{
					this.handleSessionClosed(reason, details);
				}
			},
			error: (error) => {
				if (this.#isCurrentEditor(editor, lifecycleToken))
				{
					this.#observeFacadeError(error, editor, lifecycleToken);
					this.#handleError(error);
				}
			},
			waiting: (event) => {
				if (this.#isCurrentEditor(editor, lifecycleToken))
				{
					this.#handleWaiting(event);
				}
			},
			editingUnavailable: (event) => {
				if (this.#isCurrentEditor(editor, lifecycleToken))
				{
					this.#handleEditingUnavailable(event);
				}
			},
			editingRestored: (event) => {
				if (this.#isCurrentEditor(editor, lifecycleToken))
				{
					this.#handleEditingRestored(event);
				}
			},
		};

		HELPER_EVENTS.forEach((event) => {
			const off = editor.on(event, handlers[event]);
			if (Type.isFunction(off))
			{
				this.#unsubscribers.push(off);
			}
		});
	}

	#handleUnsavedReopen(
		event: ?Object,
		messageKey: string = 'DISK_EDITOR_VIBEOFFICE_REOPENED_UNSAVED_LOST',
	): void
	{
		const transitionId = Type.isStringFilled(event?.editorKey)
			? `${this.documentSession?.id}:${event.editorKey}`
			: null
		;
		if (transitionId !== null && this.#notifiedUnsavedReopens.has(transitionId))
		{
			return;
		}

		if (transitionId !== null)
		{
			this.#notifiedUnsavedReopens.add(transitionId);
			if (this.#notifiedUnsavedReopens.size > 64)
			{
				this.#notifiedUnsavedReopens.delete(this.#notifiedUnsavedReopens.values().next().value);
			}
		}
		this.#notify(Loc.getMessage(messageKey));
	}

	#handleWaiting(event: ?Object): void
	{
		if (event?.code !== 'saving' && event?.code !== 'loading_no_signal')
		{
			return;
		}

		const unsavedChanges = event.code === 'saving' && event.unsavedChanges === true;
		const messageId = event.code === 'saving'
			? 'DISK_EDITOR_VIBEOFFICE_WAITING_SAVING'
			: 'DISK_EDITOR_VIBEOFFICE_WAITING_LOADING_NO_SIGNAL'
		;
		const message = [
			Loc.getMessage(messageId),
			unsavedChanges ? Loc.getMessage('DISK_EDITOR_VIBEOFFICE_WAITING_UNSAVED_CHANGES') : null,
		].filter(Boolean).join(' ');
		if (this.#waitingCode === event.code)
		{
			if (this.#waitingUnsavedChanges !== unsavedChanges)
			{
				this.#waitingUnsavedChanges = unsavedChanges;
				this.#waitingBox?.setMessage(message);
				if (this.#waitingFallback)
				{
					this.#waitingFallback.querySelector('p').textContent = message;
				}
			}

			return;
		}

		this.#closeWaiting();
		this.#waitingCode = event.code;
		this.#waitingUnsavedChanges = unsavedChanges;
		const MessageBox = BX.UI?.Dialogs?.MessageBox;
		if (!Type.isFunction(MessageBox?.create))
		{
			const dialog = document.createElement('dialog');
			const description = document.createElement('p');
			const cancel = document.createElement('button');
			description.textContent = message;
			cancel.type = 'button';
			cancel.textContent = Loc.getMessage('DISK_EDITOR_VIBEOFFICE_WAITING_CANCEL') || '';
			dialog.append(description, cancel);
			document.body.append(dialog);
			Event.bind(cancel, 'click', () => this.handleClose());
			Event.bind(dialog, 'cancel', (cancelEvent) => {
				cancelEvent.preventDefault();
				this.handleClose();
			});
			dialog.showModal();
			this.#waitingFallback = dialog;

			return;
		}

		this.#waitingBox = MessageBox.create({
			message,
			buttons: BX.UI.Dialogs.MessageBoxButtons.OK,
			okCaption: Loc.getMessage('DISK_EDITOR_VIBEOFFICE_WAITING_CANCEL'),
			onOk: () => {
				this.#closeWaiting();
				this.handleClose();
			},
			popupOptions: {
				events: {
					onPopupClose: () => {
						if (this.#waitingBox !== null)
						{
							this.handleClose();
						}
					},
				},
			},
		});
		this.#waitingBox.show();
	}

	#closeWaiting(): void
	{
		this.#waitingCode = null;
		this.#waitingUnsavedChanges = false;
		const waitingBox = this.#waitingBox;
		this.#waitingBox = null;
		waitingBox?.close();
		this.#waitingFallback?.remove();
		this.#waitingFallback = null;
	}

	// region [P2.T2] facade event reactions ----------------------------------------------

	#handleEditingUnavailable(event: ?{ reason: string, source?: string, warningCode?: string }): void
	{
		if (event?.reason === 'no_capacity')
		{
			this.#enterEditingUnavailable(Loc.getMessage('DISK_EDITOR_VIBEOFFICE_ERR_NO_CAPACITY') || '');
		}
	}

	#enterEditingUnavailable(message: string): void
	{
		if (this.#editingUnavailable)
		{
			return;
		}

		this.#editingUnavailable = true;
		this.#completeRecoveryNotice?.('view');
		this.#showEditingUnavailableBalloon(message);
		this.#stopTrackWorkTimer();
		this.#releaseEditSlotInPlace();
	}

	// `Center.notify()` answers with a balloon only when it creates one: a balloon registered under
	// the same id is reused and the answer is `undefined`, and the registration is dropped only by
	// `onClose`, at the end of the closing animation. A new unavailability arriving inside that
	// window would otherwise lose the handle and leave the banner of `autoHide: false` on the page
	// for good, so the handle of the reused balloon is taken from the manager.
	// An empty phrase shows nothing at all (parity with `#notify`): a blank banner nothing ever
	// hides is worse than no banner.
	#showEditingUnavailableBalloon(message: string): void
	{
		if (!Type.isStringFilled(message))
		{
			return;
		}

		const center = BX.UI?.Notification?.Center;
		const content = Tag.render`
			<span data-testid="${EDITING_UNAVAILABLE_BALLOON_ID}">${Text.encode(message)}</span>
		`;
		this.#editingUnavailableBalloon = center?.notify({
			content,
			autoHide: false,
			id: EDITING_UNAVAILABLE_BALLOON_ID,
		}) ?? center?.getBalloonById?.(EDITING_UNAVAILABLE_BALLOON_ID) ?? null;
		LiveAnnouncer.announce(Text.decode(message), 'assertive');
	}

	#releaseEditSlotInPlace(): void
	{
		if (!this.isEditMode())
		{
			return;
		}

		try
		{
			// The call answers with a promise: a refused ajax (403, no network, a session already
			// finished) arrives as a rejection, and only a handler of its own keeps it from
			// escaping as an unhandled one with nothing logged.
			this.#endEditSession(false).catch((error) => {
				console.error('[vibeoffice] endEditSession failed', error);
			});
		}
		catch (error)
		{
			console.error('[vibeoffice] endEditSession failed', error);
		}
	}

	/**
	 * Ends the server session through the host window — the path shared with the OnlyOffice shell
	 * (@see BX.Disk.endEditSession in c_disk.js).
	 *
	 * On the first load that extension may still be on its way: `loadDiskExtensionInTopWindow()`
	 * pulls it asynchronously from the constructor, and the capacity reactions now run that early.
	 * A call lost to the missing facade would leave the slot busy until its TTL — exactly what is
	 * being fixed here — so it waits for the extension and, if it never arrives, addresses the
	 * action of this very page instead.
	 */
	#endEditSession(documentWasChanged: boolean): Promise<mixed>
	{
		const session = {
			id: this.documentSession.id,
			hash: this.documentSession.hash,
			documentWasChanged,
		};

		if (Type.isFunction(Reflection.getClass('window.top.BX.Disk.endEditSession')))
		{
			return Promise.resolve(top.BX.Disk.endEditSession(session));
		}

		return Promise.resolve(this.#diskExtensionInTopWindow)
			.then(() => {
				if (Type.isFunction(Reflection.getClass('window.top.BX.Disk.endEditSession')))
				{
					return top.BX.Disk.endEditSession(session);
				}

				return Ajax.runAction(END_SESSION_ACTION, {
					json: {
						sessionId: session.id,
						documentSessionHash: session.hash,
					},
				});
			});
	}

	#handleEditingRestored(event: ?{ reason: string, source?: string }): void
	{
		if (event?.reason === 'no_capacity' && this.#editingUnavailable)
		{
			this.#exitEditingUnavailable();
		}
	}

	#exitEditingUnavailable(): void
	{
		this.#editingUnavailableBalloon?.close();
		this.#editingUnavailableBalloon = null;
		this.#editingUnavailable = false;
		if (this.isEditMode())
		{
			this.#trackWork();
			this.registerTimerToTrackWork();
		}
	}

	handleFailover(event: { recovered: boolean, outcome?: string, editorKey?: string }): void
	{
		if (!this.#isActive())
		{
			return;
		}

		// The helper already attempted (and possibly completed) recovery on its own. The
		// wrapper only reflects the outcome in the UI — it never touches the platform session.
		if (event && event.recovered === true)
		{
			this.#closeWaiting();
			if (event.outcome === 'reopened_ds_session_lost')
			{
				this.#handleUnsavedReopen(event, 'DISK_EDITOR_VIBEOFFICE_REOPENED_DS_SESSION_LOST');

				return;
			}

			if (event.outcome === 'reopened_unsaved_lost')
			{
				this.#handleUnsavedReopen(event);

				return;
			}

			this.#notify(this.#text('failoverRecovered', 'DISK_EDITOR_VIBEOFFICE_FAILOVER_RECOVERED'), 'success');

			return;
		}
		this.#closeWaiting();

		// A failed recovery is emitted by the helper as error(...) immediately followed by
		// failover({recovered:false}) for the SAME event (helper.umd.cjs cycle()), so #handleError
		// has already surfaced it (terminal messagebox or transient toast). Skip this toast when an
		// error was just shown so the user sees one message, not two. With no preceding error we
		// still notify — never fail silently.
		if (this.#lastErrorNotifiedAt !== null
			&& Date.now() - this.#lastErrorNotifiedAt < FAILOVER_ERROR_DEDUP_WINDOW_MS)
		{
			return;
		}

		this.#notify(this.#text('failoverFailed', 'DISK_EDITOR_VIBEOFFICE_FAILOVER_FAILED'));
	}

	handleSessionClosed(reason: string, details: ?Object = null): void
	{
		if (!this.#isActive() || (this.#savedRecovery?.transportRecovery
			&& (reason === 'ended' || reason === SESSION_CLOSED_SAVED)))
		{
			return;
		}
		this.#clearSessionEvents();
		this.#closeWaiting();

		const isGuestUser = Number(this.context.currentUser?.id) < 0;
		switch (reason)
		{
			case 'ended':
				if (this.#earlyTransportReconciliation && details?.recoverySource === 'editor-transport')
				{
					this.#handleEndedSession(details.localChanges !== 'confirmed', true);
				}
				else
				{
					this.#handleEndedSession(details?.unsavedChanges !== false);
				}
				break;

			case SESSION_CLOSED_SAVED:
				// DS also uses "saved" to close a placement after a refused save.
				if (this.documentSession?.isStableView === true)
				{
					this.#viewReloadPending = true;
					this.#reloadViewAfterSave();

					return;
				}

				if (this.#terminalOutcome || this.#savedRecovery !== null || this.#savedRecoveryCancelled)
				{
					return;
				}

				if (
					!this.#closed && this.isEditMode() && this.#caughtDocumentReady !== null
					&& !isGuestUser
					&& !this.#manualRestartPending && this.#manualRestartClosePromise === null
					&& !this.#reopening && !this.#navigationIssued
				)
				{
					this.#startSavedRecovery();

					return;
				}

				this.emitEventOnSaved();
				this.#waitForSavedThenClose();
				break;

			case SESSION_CLOSED_REVOKED:
				this.#completeRecoveryNotice?.('error');
				this.#terminalOutcome = true;
				this.#cancelSavedRecovery();
				// SDD-frontend: revoked → message + downgrade to view / close.
				this.#notify(this.#text('sessionRevoked', 'DISK_EDITOR_VIBEOFFICE_SESSION_REVOKED'));
				this.#closeSliderOrDowngradeToView();
				break;

			case SESSION_CLOSED_EXPIRED:
				this.#completeRecoveryNotice?.('error');
				this.#terminalOutcome = true;
				this.#cancelSavedRecovery();
				// 401/403 from refresh is folded into 'expired' by the helper; no HTTP-code
				// handling needed on the front. Downgrade like 'revoked' does instead of reloading:
				// the current address may open editing again and take a fresh session slot, while
				// `linkToView` is pinned to viewing. Delayed so the message is seen first.
				this.#notify(this.#text('sessionExpired', 'DISK_EDITOR_VIBEOFFICE_SESSION_EXPIRED'));
				this.#scheduleNavigation(() => this.#downgradeToView());
				break;

			default:
				break;
		}
	}

	/**
	 * Single point for error reactions. Maps a `VibeOfficeError.code` (helper types.ts:199-207)
	 * onto a localized, user-facing reaction — never a silent failure. Terminal codes raise a
	 * blocking `ui.dialogs.messagebox`; other codes raise a toast. Capacity errors distinguish
	 * first loading from temporary editing unavailability. Unknown codes use a generic terminal message.
	 *
	 * Only the standard UI surfaces (`ui.notification` / `ui.dialogs.messagebox`) are used; no
	 * custom popup class is introduced.
	 */
	#handleError(error: ?Object): void
	{
		if (this.#ignoreHelperError(error))
		{
			return;
		}
		this.#hideFirstLoadLoader();
		this.#closeWaiting();

		const reaction = this.#resolveErrorReaction(error);
		if (reaction.terminal || hasManualHandoff(error))
		{
			this.#clearSessionEvents();
			this.#completeRecoveryNotice?.(error?.code === 'no-capacity' ? 'view' : 'error');
		}
		this.#cancelSavedRecoveryOnError(error, reaction);
		const message = Loc.getMessage(reaction.messageId) || '';

		// Mark that an error was just surfaced so a failover({recovered:false}) fired in the same
		// helper cycle does not double-notify the user (see handleFailover).
		this.#lastErrorNotifiedAt = Date.now();
		if (error?.code === 'save-refused')
		{
			if (!this.#saveRefusedShown)
			{
				this.#saveRefusedShown = true;
				this.#showSaveRefused(message);
			}

			return;
		}

		if (error?.code === 'no-capacity')
		{
			this.#completeRecoveryNotice?.('view');
			if (this.#caughtDocumentReady === null)
			{
				this.#releaseEditSlotInPlace();
				const messageFirstLoad = Loc.getMessage('DISK_EDITOR_VIBEOFFICE_NO_CAPACITY_FIRST_LOAD') || '';
				if (!this.#showManualRestart(messageFirstLoad, error))
				{
					this.#showErrorMessageBox(messageFirstLoad);
				}

				return;
			}

			this.#enterEditingUnavailable(message);

			return;
		}

		if (reaction.terminal || hasManualHandoff(error))
		{
			if (!this.#showManualRestart(message, error))
			{
				this.#showErrorMessageBox(message);
			}
		}
		else
		{
			this.#notify(message);
		}
	}

	#ignoreHelperError(error: ?Object): boolean
	{
		return !this.#isActive() || (error?.code === 'sse-degraded' && this.#sessionEventsState !== null)
			|| (this.#caughtDocumentReady !== null && error?.code === 'ds-error' && this.#engineCode(error) === -18);
	}

	#cancelSavedRecoveryOnError(error: ?{ code?: string, handoff?: mixed }, reaction: { terminal: boolean }): void
	{
		if (reaction.terminal || hasManualHandoff(error))
		{
			this.#terminalOutcome = true;
			this.#cancelSavedRecovery();
		}
	}

	#showSaveRefused(message: string, reason: ?string = null): void
	{
		let refusalMessage = message;
		if (reason !== null)
		{
			const reasonMessage = Loc.getMessage('DISK_EDITOR_VIBEOFFICE_SAVE_REFUSED_REASON', {
				'#CODE#': Text.encode(reason),
			});
			if (Type.isStringFilled(reasonMessage))
			{
				refusalMessage = `${message}<br>${reasonMessage}`;
			}
		}
		const MessageBox = BX.UI?.Dialogs?.MessageBox;
		if (!Type.isFunction(MessageBox?.create))
		{
			this.#showErrorMessageBox(refusalMessage);

			return;
		}

		const lifecycleToken = this.#lifecycleGeneration;
		const box = MessageBox.create({
			message: refusalMessage,
			buttons: BX.UI.Dialogs.MessageBoxButtons.OK,
			popupOptions: {
				events: {
					onPopupClose: () => {
						if (this.#saveRefusedBox === box)
						{
							this.#saveRefusedBox = null;
						}
					},
				},
			},
		});
		this.#saveRefusedBox = box;
		box.show();
		if (reason === null)
		{
			void this.#loadSaveRefusalReason(box, message, lifecycleToken);
		}
	}

	async #loadSaveRefusalReason(box: Object, message: string, lifecycleToken: number): Promise<void>
	{
		try
		{
			const action = this.externalLinkMode
				? EXTERNAL_SAVE_REFUSAL_REASON_ACTION
				: SAVE_REFUSAL_REASON_ACTION
			;
			const response = await Ajax.runAction(action, {
				data: {
					documentSessionId: this.documentSession.id,
					documentSessionHash: this.documentSession.hash,
				},
			});
			const reason = response?.data?.reason;
			if (
				!this.#isCurrent(lifecycleToken)
				|| this.#saveRefusedBox !== box
				|| !Type.isStringFilled(reason)
				|| !/^[\d_a-z]+$/.test(reason)
			)
			{
				return;
			}

			const reasonMessage = Loc.getMessage('DISK_EDITOR_VIBEOFFICE_SAVE_REFUSED_REASON', {
				'#CODE#': Text.encode(reason),
			});
			if (Type.isStringFilled(reasonMessage) && Type.isFunction(box.setMessage))
			{
				box.setMessage(`${message}<br>${reasonMessage}`);
			}
		}
		catch
		{
			// The refusal remains visible when the diagnostic lookup is unavailable.
		}
	}

	// Resolve a `VibeOfficeError` onto its reaction descriptor (code → message + terminal flag).
	// Before the editor exists, verification failures use the first-load launch message.
	#resolveErrorReaction(error: ?Object): { messageId: string, terminal: boolean }
	{
		const code = error && Type.isStringFilled(error.code) ? error.code : null;
		if (
			this.#caughtDocumentReady === null
			&& this.editor === null
			&& (code === 'session-dead' || code === 'refresh-fetch-failed')
		)
		{
			return ERROR_REACTIONS['editor-create-failed'];
		}

		return (code && ERROR_REACTIONS[code]) ? ERROR_REACTIONS[code] : ERROR_FALLBACK;
	}

	#showManualRestart(message: string, error: ?Object): boolean
	{
		const MessageBox = BX.UI?.Dialogs?.MessageBox;
		if (
			!(hasManualHandoff(error) || error?.code === 'no-capacity')
			|| this.#caughtDocumentReady !== null
			|| this.#restartTarget === null
			|| this.#firstLoadController.signal.aborted
			|| !Type.isFunction(MessageBox?.create)
		)
		{
			return false;
		}

		if (this.#manualRestartBox !== null)
		{
			return true;
		}

		this.#hideFirstLoadLoader();
		const lifecycleToken = this.#lifecycleGeneration;
		const target = this.#restartTarget;
		this.#manualRestartPending = true;
		this.#manualRestartBox = MessageBox.create({
			message,
			buttons: BX.UI.Dialogs.MessageBoxButtons.OK_CANCEL,
			okCaption: Loc.getMessage('DISK_EDITOR_VIBEOFFICE_OPEN_AGAIN'),
			onOk: (_messageBox, button) => {
				if (!this.#manualRestartPending || !this.#isCurrent(lifecycleToken) || this.#caughtDocumentReady !== null)
				{
					return false;
				}

				this.#manualRestartPending = false;
				const closeSession = !this.isEditMode()
					? Promise.resolve()
					: (error?.code === 'session-dead'
						? this.#endEditSession(this.documentWasChanged).catch(() => {})
						: this.#endEditSession(this.documentWasChanged));
				this.#manualRestartClosePromise = closeSession.then(() => {
					if (!this.#isCurrent(lifecycleToken))
					{
						return;
					}

					const editForm = this.#getShortLinkRestartEditForm();
					this.#navigationIssued = true;
					this.#closed = true;
					this.emitEventOnClosed();
					this.destroy();
					this.#navigateRestart(target, editForm, false);
				}, () => {
					if (!this.#isCurrent(lifecycleToken))
					{
						return;
					}

					this.#manualRestartPending = true;
					this.#manualRestartClosePromise = null;
					button?.setDisabled?.(false);
				});

				return false;
			},
			popupOptions: {
				...(error?.code === 'no-capacity' ? { ariaLabel: message, closeByEsc: true } : {}),
				events: {
					onPopupClose: () => {
						this.#manualRestartPending = false;
					},
				},
			},
		});
		this.#manualRestartBox.show();

		return true;
	}

	#closeManualRestart(): void
	{
		this.#manualRestartPending = false;
		this.#manualRestartBox?.close();
		this.#manualRestartBox = null;
	}

	#showErrorMessageBox(message: ?string): void
	{
		if (!Type.isStringFilled(message))
		{
			return;
		}

		// The page shell (template.php) loads `ui.dialogs.messagebox`; access it via the global,
		// mirroring the `BX.UI.Notification` usage in `#notify`. No custom popup is created.
		const MessageBox = BX.UI?.Dialogs?.MessageBox;
		if (MessageBox && Type.isFunction(MessageBox.alert))
		{
			MessageBox.alert(message);

			return;
		}

		// Last-resort fallback so the failure is never swallowed if the extension is missing.
		this.#notify(message);
	}

	// endregion

	// region [FF-V1] document-change tracking (parity with OnlyOffice handleDocumentStateChange) --

	// Native api.js `onDocumentReady` / `onInfo`: `onInfo` passes through the helper untouched,
	// `onDocumentReady` is wrapped by it and called here after its own handling. They timestamp
	// the moment the editor settled so the load-time / co-editing state changes below are not
	// mistaken for a genuine user edit.
	#handleNativeDocumentReady(event: ?{ sourceVerified?: boolean }): void
	{
		if (!this.#isActive() || event?.sourceVerified === false)
		{
			return;
		}

		this.#caughtDocumentReady = Date.now();
		this.#hideFirstLoadLoader();
		if (event && this.isEditMode() && !this.#editingUnavailable)
		{
			if (event.sourceVerified === true)
			{
				this.#completeRecoveryNotice?.(this.#nativeViewMode ? 'view' : 'ready');
			}
			else
			{
				this.#completeRecoveryNotice?.('legacy-ready');
			}
		}
		this.#closeWaiting();
		this.#closeManualRestart();
		this.#showDocumentName();
		this.#applyEditRefusal();
		void this.#applyCurrentUserAvatar();
		this.#checkViewFreshness();
		void this.#initializeHelpdesk();
		void this.#initializeDesktop();
	}

	#getCurrentEditorUser(): ?EditorUser
	{
		const user = this.openConfig?.config?.editorConfig?.user;
		if (
			!Type.isStringFilled(user?.id)
			|| !/^[1-9]\d*$/.test(user.id)
			|| user.id !== String(this.context.currentUser?.id)
			|| !Type.isString(user.name)
		)
		{
			return null;
		}

		return { id: user.id, name: user.name };
	}

	async #loadCurrentUserAvatar(): Promise<?CurrentUserAvatar>
	{
		try
		{
			const response = await Ajax.runComponentAction(COMPONENT_NAME, 'getCurrentUserAvatar', {
				mode: 'ajax',
				json: {},
			});

			return response.data;
		}
		catch
		{
			return null;
		}
	}

	async #applyCurrentUserAvatar(): Promise<void>
	{
		const lifecycleToken = this.#lifecycleGeneration;
		const editor = this.editor;
		const nativeEditor = editor?.instance;
		const user = this.#getCurrentEditorUser();
		if (
			!this.#isCurrent(lifecycleToken)
			|| !nativeEditor
			|| !user
			|| !Type.isFunction(nativeEditor.setUsers)
			|| this.#avatarRecipients.has(nativeEditor)
		)
		{
			return;
		}

		this.#currentUserAvatarPromise ??= this.#loadCurrentUserAvatar();
		const avatar = await this.#currentUserAvatarPromise;
		const currentUser = this.#getCurrentEditorUser();
		if (
			!this.#isCurrentEditor(editor, lifecycleToken)
			|| editor.instance !== nativeEditor
			|| this.#avatarRecipients.has(nativeEditor)
			|| currentUser?.id !== user.id
			|| currentUser?.name !== user.name
			|| avatar?.id !== user.id
			|| !Type.isStringFilled(avatar.image)
			|| !/^data:image\/(?:png|jpeg|gif|webp);base64,/.test(avatar.image)
		)
		{
			return;
		}

		this.#avatarRecipients.add(nativeEditor);
		try
		{
			nativeEditor.setUsers({ c: 'info', users: [{ ...user, image: avatar.image }] });
		}
		catch
		{
			// An optional avatar must not interrupt the document session.
		}
	}

	// The two places the page shows the name of the document, named from one owner so a rename
	// reaches both. The engine builds the iframe itself and leaves it without an accessible name,
	// and the page around it carries no header any more; it REPLACES the placeholder node with that
	// frame, so the search starts at the container around it - the only node of ours that survives
	// the drawing. The title of the page is written by the server once, while the shell is rendered
	// (`SetTitle` with the same stored name), and nothing else refreshes the tab afterwards.
	// Called when the document is ready (again after a failover recreate, which builds a new frame)
	// and after a rename, which is the other moment the name of the document changes.
	#showDocumentName(): void
	{
		if (!Type.isStringFilled(this.object.name))
		{
			return;
		}

		const frame: ?HTMLIFrameElement = this.targetNode?.querySelector('iframe');
		if (frame)
		{
			frame.title = this.object.name;
		}

		document.title = this.object.name;
	}

	#handleNativeInfo(event: ?{ sourceVerified?: boolean, data?: { mode?: string, b24TransportState?: string } }): void
	{
		if (!this.#isActive())
		{
			return;
		}

		if (event?.data?.b24TransportState === undefined)
		{
			this.#caughtInfoEvent = Date.now();
		}
		const mode = event?.data?.mode;
		if (event?.sourceVerified === true && (mode === 'view' || mode === 'edit'))
		{
			this.#nativeViewMode = mode === 'view';
		}
	}

	// Native api.js `onDocumentStateChange`. Same guard as the OnlyOffice sibling: ignore changes
	// fired before the editor settled or within 500ms of it (load-time echoes, incoming co-editing
	// deltas), then treat any change as a real edit. Once set, `documentWasChanged` makes
	// handleClose → endEditSession create the "document is being saved" balloon in c_disk.js, which
	// the `vibeoffice` pull command later turns into the "saved" toast; emitEventOnClosed also
	// reports the truthful flag to the hosts.
	#handleDocumentStateChange(): void
	{
		if (!this.#isActive())
		{
			return;
		}

		if (this.#caughtDocumentReady === null || this.#caughtInfoEvent === null)
		{
			return;
		}

		if (Date.now() - Math.max(this.#caughtDocumentReady, this.#caughtInfoEvent) < 500)
		{
			return;
		}

		this.documentWasChanged = true;
	}

	// endregion

	/**
	 * The rename the editor asks for. The name is sent without the extension - it is appended by the
	 * server, so the entered one is stripped of it here; the server also makes an occupied name unique,
	 * so the name the object carries afterwards is not always the entered one and the person is told
	 * when it differs.
	 *
	 * The server also carries the stored name to the platform, which is what makes the header of the
	 * engine keep it. `editorSynchronized: false` says it did not get there - the engine will fall
	 * back to the name it was opened with on its next redraw - but the object is renamed either way,
	 * so that is not a refusal and nothing is said about it.
	 */
	async #handleRequestRename(event: { data: string }, composition: CompositionModel): Promise<void>
	{
		if (!this.#isActive())
		{
			return;
		}

		this.#renameGeneration += 1;
		const renameToken = this.#renameGeneration;
		const enteredName = Type.isStringFilled(event?.data) ? event.data.trim() : '';
		const newName = toEditableName(enteredName, composition.object.extension);
		const result = await documentHeaderService.rename(this.documentSession.hash, newName);
		if (!this.#isLastRename(renameToken))
		{
			return;
		}

		if (!result.success)
		{
			// The codes of the action are localized by the server; the two codes of the service itself
			// (UNEXPECTED, INVALID_RESPONSE) carry no message and are told with our own.
			const refusal = Type.isStringFilled(result.error.message)
				? result.error.message
				: this.#text('renameFailed', 'DISK_EDITOR_VIBEOFFICE_RENAME_FAILED')
			;

			this.#notify(refusal);

			return;
		}

		// Our own view of the name feeds everything the page names after the document - the frame and
		// the tab (`this.context.object` is the same object, so it follows along).
		if (Type.isStringFilled(result.data.name))
		{
			this.object.name = result.data.name;
			this.#showDocumentName();
		}

		const actualName = toEditableName(result.data.name, composition.object.extension);
		if (actualName === newName)
		{
			return;
		}

		this.#notify(
			Loc.getMessage('DISK_EDITOR_VIBEOFFICE_RENAMED_TO', { '#NAME#': Text.encode(actualName) }),
			'success',
		);
	}

	/**
	 * Reopens the document by the edit address, where the server checks the rights again.
	 */
	async #handleRequestEditRights(composition: ?CompositionModel): Promise<void>
	{
		if (!this.#isActive() || this.#reopening)
		{
			return;
		}

		this.#cancelSavedRecovery();
		this.#reopening = true;
		try
		{
			const outcome = isSamePortalPath(this.linkToEdit)
				? await this.#reopenInEditing(composition)
				: 'unavailable'
			;

			this.#answerTransition(outcome);
		}
		finally
		{
			this.#reopening = false;
			this.#reloadViewAfterSave();
		}
	}

	/**
	 * The button of the engine waits until it hears an answer, so every outcome but the leaving of the
	 * page is answered. A refusal of the gate of the limit shows the scenario of the restriction itself,
	 * and repeating the rights over it would name a reason the person does not have.
	 */
	#answerTransition(outcome: StartEditOutcome): void
	{
		if (outcome === 'opened')
		{
			return;
		}

		const refusal = outcome === 'refused'
			? this.#text('editTransitionUnavailable', 'DISK_EDITOR_VIBEOFFICE_EDIT_TRANSITION_UNAVAILABLE')
			: this.#text('editRightsDenied', 'DISK_EDITOR_VIBEOFFICE_EDIT_RIGHTS_DENIED')
		;

		this.#denyEditingRights(refusal);
	}

	/**
	 * The transition of a short opening: the code once more, the operation and the mode, with the CSRF token
	 * the server asks the transition of an employee for. None for any other opening.
	 */
	#getShortLinkEditForm(): ?{ [string]: string }
	{
		if (this.#shortLink === null)
		{
			return undefined;
		}

		return {
			shortLinkCode: this.#shortLink.code,
			operation: 'modeTransition',
			requestedMode: 'edit',
			sessid: this.#shortLink.sessid,
		};
	}

	#getShortLinkRestartEditForm(): ?{ [string]: string }
	{
		if (
			!this.isEditMode() || this.externalLinkMode !== false
			|| !(Number(this.context.currentUser?.id) > 0)
			|| this.#shortLink === null || this.#restartTarget !== this.#shortLink.url
		)
		{
			return null;
		}

		return this.#getShortLinkEditForm();
	}

	#navigateRestart(target: string, editForm: ?{ [string]: string }, replace: boolean = true): void
	{
		if (editForm === null)
		{
			if (replace)
			{
				window.location.replace(target);
			}
			else
			{
				Page.redirect(target);
			}

			return;
		}

		if (!isSamePortalPath(target))
		{
			return;
		}

		const form = document.createElement('form');
		form.method = 'post';
		form.action = target;
		Object.entries(editForm).forEach(([name, value]) => {
			const input = document.createElement('input');
			input.type = 'hidden';
			input.name = name;
			input.value = value;
			form.append(input);
		});
		document.body.append(form);
		try
		{
			form.submit();
		}
		finally
		{
			form.remove();
		}
	}

	/**
	 * Reports how the transition ended. The leaving of the page is announced by the header, and the answer
	 * of the transition tells the scenario of the restriction of the limit - which speaks to the person on
	 * its own - apart from a transition which was never made at all.
	 */
	async #reopenInEditing(composition: ?CompositionModel): Promise<StartEditOutcome>
	{
		let leaving = false;
		const onLeaving = () => {
			this.#navigationIssued = true;
			this.#cancelSavedRecovery();
			leaving = true;
		};

		// The wait can outlive the shell, so the teardown owns the release of the subscription as well;
		// whichever of the two comes first, the other one finds nothing left to release.
		let released = false;
		const release = () => {
			if (released)
			{
				return;
			}

			released = true;
			this.#unsubscribers = this.#unsubscribers.filter((off) => off !== release);
			EventEmitter.unsubscribe(BeforeStartEditEvent, onLeaving);
		};

		EventEmitter.subscribe(BeforeStartEditEvent, onLeaving);
		this.#unsubscribers.push(release);

		let outcome: StartEditOutcome = 'unavailable';
		try
		{
			outcome = await startEdit({
				editorCode: ServerChosenEditor,
				editUrl: this.linkToEdit,
				editForm: this.#getShortLinkEditForm(),
				composition,
				// The button of the transition lives inside the engine, so the scenario of the restriction
				// has no control of ours to bind itself to.
				trigger: null,
				// The press is waited out by the gate, and the shell can be taken down in the meantime -
				// a document the person has just closed is not reopened in editing behind their back.
				isStillWanted: () => this.#isActive(),
			});
		}
		catch (error)
		{
			// A transition broken on its way is a transition not made; the refusal is the answer to it,
			// but the breakage itself never disappears silently.
			console.error('[vibeoffice] startEdit failed', error);

			return 'unavailable';
		}
		finally
		{
			release();
		}

		return leaving ? 'opened' : outcome;
	}

	#applyEditRefusal(): void
	{
		if (this.#caughtDocumentReady !== null && Type.isStringFilled(this.#editRefusalMessage))
		{
			this.#denyEditingRights(this.#editRefusalMessage);
		}
	}

	// The answer of a refusal belongs to the native editor: the facade of the helper carries its own
	// methods only, and the rest of the api.js surface is reached through the index signature of its type.
	#denyEditingRights(message: string): void
	{
		const instance = this.editor?.instance;
		const deny = instance?.denyEditingRights;
		if (Type.isFunction(deny))
		{
			deny.call(instance, message);
		}
	}

	// region engine-orthogonal behaviours reused from the OnlyOffice wrapper ---------------

	registerTimerToTrackWork(): void
	{
		if (!this.#isActive() || this.#editingUnavailable || this.#trackWorkTimer !== null)
		{
			return;
		}

		this.#trackWorkTimer = setInterval(
			this.#trackWork.bind(this),
			SECONDS_TO_MARK_AS_STILL_WORKING * 1000,
		);
	}

	#stopTrackWorkTimer(): void
	{
		if (this.#trackWorkTimer !== null)
		{
			clearInterval(this.#trackWorkTimer);
			this.#trackWorkTimer = null;
		}
	}

	#trackWork(): void
	{
		if (!this.#isActive())
		{
			return;
		}

		// Mirrors the OnlyOffice wrapper's keep-alive: ping the component so the document
		// session is not garbage-collected while the user keeps editing. Requires the
		// `markAsStillWorkingSession` action on the vibeoffice component (backend).
		Ajax.runComponentAction(COMPONENT_NAME, 'markAsStillWorkingSession', {
			mode: 'ajax',
			json: {
				documentSessionId: this.documentSession.id,
				documentSessionHash: this.documentSession.hash,
			},
		}).catch(() => {});
	}

	bindEvents(): void
	{
		const onSliderClose = this.handleSliderClose.bind(this);
		EventEmitter.subscribe('SidePanel.Slider:onClose', onSliderClose);
		this.#unsubscribers.push(() => EventEmitter.unsubscribe('SidePanel.Slider:onClose', onSliderClose));

		// beforeunload cannot distinguish navigation from a page entering the back/forward cache.
		let savedRecoverySuspended = false;
		const onPageHide = (event: PageTransitionEvent) => {
			savedRecoverySuspended = event?.persisted === true;
			this.#cancelSavedRecovery();
			// A page put into the back/forward cache is not closed: it can be shown again with the
			// editor alive, so its session stays open.
			if (event?.persisted === true)
			{
				return;
			}

			this.handleClose(true);
		};
		Event.bind(window, 'pagehide', onPageHide);
		this.#unsubscribers.push(() => Event.unbind(window, 'pagehide', onPageHide));

		const onPageShow = (event: PageTransitionEvent) => {
			if (event?.persisted !== true || !savedRecoverySuspended)
			{
				return;
			}
			savedRecoverySuspended = false;
			if (
				!this.#isActive() || this.#closed || this.#terminalOutcome || this.#navigationIssued
				|| this.#reopening || this.#manualRestartPending || this.#manualRestartClosePromise !== null
			)
			{
				return;
			}

			this.#savedRecovery = null;
			this.#savedRecoveryCancelled = false;
		};
		Event.bind(window, 'pageshow', onPageShow);
		this.#unsubscribers.push(() => Event.unbind(window, 'pageshow', onPageShow));

		// Native window events reach the page only through Event.bind: EventEmitter keeps a registry
		// of its own and never calls addEventListener.
		const onMessage = (event: MessageEvent) => {
			// 'closeIframe' is posted by the portal page embedding this editor in an iframe
			// (disk.onlyoffice-im-integration/create-document.js sends it with targetOrigin '*'). Both
			// pages are served by this portal, so a trusted message carries our own origin; anything
			// from another origin, or of another shape, is not ours and must not close the editor.
			if (event.origin !== window.location.origin || event.data !== 'closeIframe')
			{
				return;
			}

			this.handleClose(false);
		};
		Event.bind(window, 'message', onMessage);
		this.#unsubscribers.push(() => Event.unbind(window, 'message', onMessage));
	}

	loadDiskExtensionInTopWindow(): void
	{
		if (window.top !== window && !Reflection.getClass('window.top.BX.Disk.endEditSession'))
		{
			// The pull is kept so a session end happening before it finishes can wait for it
			// instead of being swallowed by the missing facade (@see #endEditSession). A failed
			// load is not an error of its own here: the waiting side has its own fallback, and
			// nobody else awaits this promise.
			this.#diskExtensionInTopWindow = Promise.resolve(top.BX.loadExt('disk')).catch(() => {});
		}
	}

	// The 'Disk.OnlyOffice:*' event names below are the engine-agnostic contract of the hosts
	// (disk/document/editprocess.js, disk.folder.list, disk.documents, c_disk.js): they finalize
	// create/edit flows by listening to these exact names, whichever editor engine rendered the page.
	emitEventOnSaved(): void
	{
		const payload = {
			documentSession: this.documentSession,
			object: this.object,
		};

		const sliderByWindow = BX.SidePanel?.Instance?.getSliderByWindow(window);
		if (sliderByWindow)
		{
			BX.SidePanel.Instance.postMessageAll(window, 'Disk.OnlyOffice:onSaved', payload);
		}

		EventEmitter.emit('Disk.OnlyOffice:onSaved', payload);
	}

	emitEventOnClosed(): void
	{
		let process = 'edit';
		const sliderByWindow = BX.SidePanel?.Instance?.getSliderByWindow(window);
		if (sliderByWindow)
		{
			process = sliderByWindow.getData().get('process') || 'edit';

			BX.SidePanel.Instance.postMessageAll(window, 'Disk.OnlyOffice:onClosed', {
				documentSession: this.documentSession,
				object: this.object,
				process,
				documentWasChanged: this.documentWasChanged,
			});
		}

		EventEmitter.emit('Disk.OnlyOffice:onClosed', {
			documentSession: this.documentSession,
			object: this.object,
			process,
			documentWasChanged: this.documentWasChanged,
		});
	}

	handleSliderClose(event): void
	{
		if (!this.#isActive())
		{
			return;
		}

		const currentSlider = BX.SidePanel?.Instance?.getSliderByWindow(window);
		if (!currentSlider)
		{
			return;
		}

		const uid = currentSlider.getData().get('uid');
		const [sliderEvent] = event.getData();
		if (sliderEvent.getSlider().getData().get('uid') !== uid)
		{
			return;
		}

		this.handleClose();
	}

	// `viaBeacon` tells the two ways out apart. Closing the slider and the 'closeIframe' message of
	// the embedding page leave the page alive: the answer of the server is what draws the "document
	// is being saved" balloon, so they keep the ordinary call. Leaving the page has nobody left to
	// read an answer, so it hands the same action to the browser as a beacon.
	handleClose(viaBeacon: boolean = false): void
	{
		if (this.#closed || !this.#isActive())
		{
			return;
		}
		const manualClosePending = this.#manualRestartClosePromise !== null;
		if (manualClosePending && !viaBeacon)
		{
			this.#closed = true;
			this.destroy();
			this.emitEventOnClosed();

			return;
		}
		this.#closed = true;
		// A close listener can detach this iframe before the session request is sent.
		const hostWindow = window.top;
		this.#hideFirstLoadLoader();

		// Tear down SSE + native editor (helper destroy(); index.ts:183).
		this.destroy();

		this.emitEventOnClosed();

		if (viaBeacon && (this.#sendEndSessionBeacon() || manualClosePending))
		{
			return;
		}

		this.#endEditSessionOnClose(hostWindow);
	}

	#endEditSessionOnClose(hostWindow: ?Window): void
	{
		const onError = (error) => {
			console.error('[vibeoffice] endEditSession failed', error);
		};

		try
		{
			const host = hostWindow?.BX;
			const { id, hash } = this.documentSession;
			let result = null;
			if (Type.isFunction(host?.Disk?.endEditSession))
			{
				result = host.Disk.endEditSession({ id, hash, documentWasChanged: this.documentWasChanged });
			}
			else if (Type.isFunction(host?.ajax?.runAction))
			{
				result = host.ajax.runAction(END_SESSION_ACTION, {
					json: { sessionId: id, documentSessionHash: hash },
				});
			}
			else
			{
				throw new TypeError('Host endEditSession transport is unavailable');
			}

			// Attach the rejection handler before the detached frame can stop processing microtasks.
			if (Type.isFunction(result?.then))
			{
				this.#attachCloseRejectionHandler(result, onError);
			}
		}
		catch (error)
		{
			onError(error);
		}
	}

	#attachCloseRejectionHandler(result: { then: Function }, onError: (error: mixed) => void): mixed
	{
		return result.then(undefined, onError);
	}

	// Returns whether the browser took the beacon over; the delivery itself is never guaranteed, and
	// a browser without sendBeacon returns false so the caller falls back to the ordinary call.
	// A repeated end of an already finished session is not an error on the server side.
	#sendEndSessionBeacon(): boolean
	{
		if (!Type.isFunction(navigator?.sendBeacon))
		{
			return false;
		}

		return navigator.sendBeacon(
			Uri.addParam(AJAX_ENDPOINT, {
				action: END_SESSION_ACTION,
				sessid: Loc.getMessage('bitrix_sessid') ?? '',
			}),
			this.#buildEndSessionPayload(),
		);
	}

	// `documentWasChanged` is left out on purpose: the action does not ask for it, and the balloon
	// it drives needs a page that is still there to show it.
	#buildEndSessionPayload(): Blob
	{
		return new Blob([JSON.stringify({
			sessionId: this.documentSession.id,
			documentSessionHash: this.documentSession.hash,
		})], { type: 'application/json' });
	}

	// endregion

	// The object channel carries viewer updates and conflict facts for exact editor sessions.
	#initPull(): void
	{
		if (!this.#isActive())
		{
			return;
		}

		if (!this.pullConfig || !this.publicChannel)
		{
			this.#viewPullReady = true;
			this.#checkViewFreshness();

			return;
		}

		// Always start a fresh public-channel client with this object's pull config, exactly like
		// the OnlyOffice editor shell. A login session almost always already has a `BX.PULL`
		// (im/notifications) that is NOT listening on this object's public channel (object_{id}),
		// so reusing it would never deliver the `contentUpdated` command. The editor page owns the
		// channel, so replacing `BX.PULL` with a client started from `this.pullConfig` is safe.
		BX.PULL = new PullClient({ skipStorageInit: true });
		BX.PULL.start(this.pullConfig);
		if (!this.isViewMode())
		{
			this.#unsubscribers.push(BX.PULL.subscribe({
				type: PullClient.SubscriptionType.Server,
				moduleId: 'disk',
				command: 'vibeoffice',
				callback: this.#handleConflict.bind(this),
			}));

			return;
		}

		this.#unsubscribers.push(BX.PULL.subscribe({
			type: PullClient.SubscriptionType.Status,
			callback: ({ status }) => {
				if (status === PullClient.PullStatus.Offline || status === PullClient.PullStatus.Connecting)
				{
					this.#pullWasDisconnected = true;
				}
				else if (status === PullClient.PullStatus.Online && this.#pullWasDisconnected)
				{
					this.#pullWasDisconnected = false;
					this.#checkViewFreshness();
				}
			},
		}));

		// params-form subscription on the object client we just started. A handler-literal
		// (getModuleId/getSubscriptionType/getMap) is a plain object, so `subscribe()` skips the
		// `attachCommandHandler` branch (emitter.js:95) and falls into the flat params branch with
		// every field undefined — the callback would never fire. The params-form registers the
		// callback under `disk`/`contentUpdated` directly; on emit it receives `data.params`
		// (the `{object, updatedBy}` payload) as its first argument (emitter.js:246-251), which is
		// exactly what `#handleContentUpdated(data)` expects.
		const unsubscribe = BX.PULL.subscribe({
			type: PullClient.SubscriptionType.Server,
			moduleId: 'disk',
			command: 'contentUpdated',
			callback: this.#handleContentUpdated.bind(this),
		});
		this.#unsubscribers.push(unsubscribe);
		this.#viewPullReady = true;
		this.#checkViewFreshness();
	}

	#handleConflict(data: ConflictMessage): void
	{
		const sessionId = Number(this.documentSession?.id);
		if (
			!this.#isActive() || this.#conflictNotified || data?.event !== 'conflict'
			|| Number(data.object?.id) !== Number(this.object?.id)
			|| !Number.isInteger(sessionId) || sessionId <= 0
			|| !Array.isArray(data.documentSessionIds) || !data.documentSessionIds.includes(sessionId)
		)
		{
			return;
		}

		this.#conflictNotified = true;
		this.#notify(
			Loc.getMessage('DISK_EDITOR_VIBEOFFICE_CONFLICT'),
			null,
			'disk-vibeoffice-conflict-notification',
		);
	}

	#handleContentUpdated(data: ContentUpdatedMessage): void
	{
		if (!this.#isActive() || !this.isViewMode() || !data?.object || Number(data.object.id) !== Number(this.object?.id))
		{
			return;
		}

		const check = this.#getViewFreshness();
		if (!check)
		{
			return;
		}

		const eventVersion = data.object.globalContentVersion;
		if (this.#canCompareViewVersionLocally(check) && this.#isValidContentVersion(eventVersion))
		{
			if (eventVersion <= check.snapshotVersion || eventVersion <= check.notifiedVersion)
			{
				return;
			}

			if (this.#caughtDocumentReady === null || !this.#viewPullReady)
			{
				if (eventVersion > check.pendingEventVersion)
				{
					check.pendingEventVersion = eventVersion;
					check.pendingEventAuthorHint = data;
					check.authorHint = null;
				}

				return;
			}

			if (check.pendingEventVersion <= eventVersion)
			{
				check.pendingEventVersion = -1;
				check.pendingEventAuthorHint = null;
			}
			check.authorHint = null;
			check.notifiedVersion = eventVersion;
			this.#notifyConfirmedViewVersion(check, data);

			return;
		}

		this.#checkViewFreshness(data);
	}

	#isValidContentVersion(value: mixed): boolean
	{
		return Number.isSafeInteger(value) && value >= 0;
	}

	#canCompareViewVersionLocally(check: ViewFreshnessCheck): boolean
	{
		return check.isHistoricalVersion === false && check.snapshotVersion !== null;
	}

	#shouldUpdateServerAuthorHint(currentHint: ?ContentUpdatedMessage, nextHint: ContentUpdatedMessage): boolean
	{
		const nextVersion = nextHint.object?.globalContentVersion;
		if (nextVersion !== undefined && !this.#isValidContentVersion(nextVersion))
		{
			return false;
		}

		if (!currentHint)
		{
			return true;
		}

		const currentVersion = currentHint.object?.globalContentVersion;
		if (this.#isValidContentVersion(currentVersion))
		{
			return this.#isValidContentVersion(nextVersion) && nextVersion > currentVersion;
		}

		return true;
	}

	#matchServerAuthorHint(authorHint: ?ContentUpdatedMessage, serverVersion: number): ?ContentUpdatedMessage
	{
		if (!authorHint)
		{
			return null;
		}

		const rawEventVersion = authorHint.object?.globalContentVersion;
		if (rawEventVersion !== undefined)
		{
			return this.#isValidContentVersion(rawEventVersion) && rawEventVersion === serverVersion
				? authorHint
				: null;
		}

		return authorHint;
	}

	#getViewFreshness(): ?ViewFreshnessCheck
	{
		if (!this.#isActive() || !this.isViewMode())
		{
			return null;
		}

		if (!this.#viewFreshness || !this.#isCurrentViewCheck(this.#viewFreshness))
		{
			const rawSnapshot = this.documentSession?.contentVersionSnapshot;
			const rawIsHistorical = this.documentSession?.isHistoricalVersion;

			this.#viewFreshness = {
				id: this.documentSession.id,
				hash: this.documentSession.hash,
				objectId: this.object.id,
				lifecycleToken: this.#lifecycleGeneration,
				snapshotVersion: this.#isValidContentVersion(rawSnapshot) ? rawSnapshot : null,
				isHistoricalVersion: typeof rawIsHistorical === 'boolean' ? rawIsHistorical : null,
				pending: false,
				requested: false,
				authorHint: null,
				notifiedVersion: -1,
				pendingEventVersion: -1,
				pendingEventAuthorHint: null,
			};
		}

		return this.#viewFreshness;
	}

	#isCurrentViewCheck(check: ViewFreshnessCheck): boolean
	{
		return this.#isCurrent(check.lifecycleToken)
			&& this.isViewMode()
			&& this.#viewFreshness === check
			&& this.documentSession?.id === check.id
			&& this.documentSession?.hash === check.hash
			&& this.object?.id === check.objectId;
	}

	#checkViewFreshness(authorHint: ?ContentUpdatedMessage = null): void
	{
		const check = this.#getViewFreshness();
		if (!check)
		{
			return;
		}

		if (authorHint && this.#shouldUpdateServerAuthorHint(check.authorHint, authorHint))
		{
			check.authorHint = authorHint;
		}

		if (this.#caughtDocumentReady === null || !this.#viewPullReady)
		{
			return;
		}

		if (
			this.#canCompareViewVersionLocally(check)
			&& check.pendingEventVersion > check.snapshotVersion
			&& check.pendingEventVersion > check.notifiedVersion
		)
		{
			const pendingVersion = check.pendingEventVersion;
			const pendingAuthorHint = check.pendingEventAuthorHint;
			check.pendingEventVersion = -1;
			check.pendingEventAuthorHint = null;
			check.notifiedVersion = pendingVersion;
			this.#notifyConfirmedViewVersion(check, pendingAuthorHint);
		}
		else if (check.pendingEventVersion !== -1)
		{
			check.pendingEventVersion = -1;
			check.pendingEventAuthorHint = null;
		}

		if (check.pending)
		{
			check.requested = true;

			return;
		}

		check.pending = true;
		void this.#readViewFreshness();
	}

	async #readViewFreshness(): Promise<void>
	{
		const check = this.#viewFreshness;
		if (!check)
		{
			return;
		}

		check.requested = false;
		try
		{
			const contentVersion = await readViewContentVersion({ id: check.id, hash: check.hash });
			if (!this.#isCurrentViewCheck(check) || check.requested)
			{
				// A save during this request may be newer than its answer. The finally path
				// reads again, with the latest hint, before showing a notification.
				return;
			}

			const authorHint = check.authorHint;
			check.authorHint = null;
			if (
				contentVersion.isNewerThanSnapshot
				&& this.#isValidContentVersion(contentVersion.globalContentVersion)
				&& contentVersion.globalContentVersion > check.notifiedVersion
				&& (!this.#canCompareViewVersionLocally(check) || contentVersion.globalContentVersion > check.snapshotVersion)
			)
			{
				check.notifiedVersion = contentVersion.globalContentVersion;
				const matchedAuthorHint = this.#matchServerAuthorHint(
					authorHint,
					contentVersion.globalContentVersion,
				);
				this.#notifyConfirmedViewVersion(check, matchedAuthorHint);
			}
		}
		catch
		{
			if (!check.requested)
			{
				check.authorHint = null;
			}
		}
		finally
		{
			check.pending = false;
			if (check.requested && this.#isCurrentViewCheck(check))
			{
				this.#checkViewFreshness();
			}
		}
	}

	#notifyConfirmedViewVersion(check: ViewFreshnessCheck, authorHint: ?ContentUpdatedMessage): void
	{
		const version = check.notifiedVersion;
		const notify = (userName) => {
			if (this.#isCurrentViewCheck(check) && check.notifiedVersion === version)
			{
				this.#notifyNonActualVersion(this.object.name, userName);
			}
		};
		const userId = authorHint?.object?.updatedBy;
		if (!userId || this.#isCurrentUser(userId))
		{
			notify(null);

			return;
		}

		this.#resolveUserName(userId, authorHint.updatedBy?.infoToken).then(notify).catch(() => notify(null));
	}

	#isCurrentUser(userId: number): boolean
	{
		return Number(this.context.currentUser?.id) === Number(userId);
	}

	// Resolve the author's display name for parity with OnlyOffice (token-gated component
	// action). Rejects instead of throwing (the caller renders a name-less toast), so name
	// resolution never blocks the notification. The cache is read before the guards: they gate
	// issuing a NEW request, not a name already resolved under a token valid at that time.
	#resolveUserName(userId: ?number, infoToken: ?string): Promise<?string>
	{
		const cacheKey = this.#resolveNameCacheKey(userId);
		const cached = this.#userNameCache.get(cacheKey);
		if (cached)
		{
			return cached;
		}

		if (!Type.isStringFilled(infoToken) || this.#badUserInfoAttempts >= 3)
		{
			return Promise.reject();
		}

		const request = new Promise((resolve, reject) => {
			// A failed attempt counts toward the breaker (a stably failing backend stops being
			// re-asked) and drops its cache entry, so a transient failure does not lock the name
			// out for the rest of the viewing session.
			const fail = () => {
				this.#badUserInfoAttempts += 1;
				this.#userNameCache.delete(cacheKey);
				reject();
			};

			Ajax.runComponentAction(COMPONENT_NAME, 'getUserInfo', {
				mode: 'ajax',
				json: {
					documentSessionId: this.documentSession.id,
					documentSessionHash: this.documentSession.hash,
					userId,
					infoToken,
				},
			}).then((response) => {
				if (!this.#isActive())
				{
					reject();

					return;
				}

				if (response.status === 'success' && response.data?.user?.name)
				{
					this.#badUserInfoAttempts = 0;
					resolve(response.data.user.name);

					return;
				}

				// A success response with no usable name is still a failed attempt: count it
				// toward the breaker threshold so a backend stably returning success-without-name
				// stops re-requesting getUserInfo on every contentUpdated.
				fail();
			}).catch(() => {
				if (!this.#isActive())
				{
					reject();

					return;
				}

				fail();
			});
		});

		// Cached before the request settles: that is what deduplicates concurrent lookups.
		if (cacheKey !== null)
		{
			this.#userNameCache.set(cacheKey, request);
		}

		return request;
	}

	// Cache slot for an author id, or null when the id is not a positive int: `updatedBy` comes
	// from a pull message, and Number() would collapse every non-numeric value onto one NaN slot
	// shared by unrelated authors. A slot-less id is still requested from the backend.
	#resolveNameCacheKey(userId: ?number): ?number
	{
		const cacheKey = Number(userId);

		return (Number.isInteger(cacheKey) && cacheKey > 0) ? cacheKey : null;
	}

	// Toast with a clickable "Refresh" anchor (matches the OnlyOffice `[data-refresh-btn]`
	// pattern). With an author name → the `#USER_NAME#` variant; without → the no-name variant
	// so the user is still notified when name resolution fails.
	#notifyNonActualVersion(objectName: ?string, userName: ?string): void
	{
		if (!this.#isActive())
		{
			return;
		}

		const messageId = Type.isStringFilled(userName)
			? 'DISK_EDITOR_VIBEOFFICE_VIEW_NON_ACTUAL_VERSION'
			: 'DISK_EDITOR_VIBEOFFICE_VIEW_NON_ACTUAL_VERSION_NO_NAME';

		const replacements = { '#NAME#': Text.encode(objectName || '') };
		if (Type.isStringFilled(userName))
		{
			replacements['#USER_NAME#'] = Text.encode(userName);
		}

		const message = Loc.getMessage(messageId, replacements);
		if (!Type.isStringFilled(message))
		{
			return;
		}

		const content = Tag.render`<span data-testid="disk-vibeoffice-outdated-notification">${message}</span>`;
		const refreshButton = content.querySelector('[data-refresh-btn]');
		if (refreshButton)
		{
			refreshButton.setAttribute('data-testid', 'disk-vibeoffice-outdated-refresh-btn');
			Dom.style(refreshButton, 'cursor', 'pointer');
			Event.bind(refreshButton, 'click', this.#reloadView.bind(this));
		}

		BX.UI?.Notification?.Center?.notify({ content });
	}

	// endregion

	// Prefer the text the template handed in `texts`; fall back to the extension's own
	// localization. No user-facing string is ever hardcoded here.
	#text(textKey: string, messageId: string): string
	{
		if (Type.isStringFilled(this.texts[textKey]))
		{
			return this.texts[textKey];
		}

		return Loc.getMessage(messageId) || '';
	}

	#notify(message: ?string, type: ?string = null, testId: ?string = null): void
	{
		if (!this.#isActive() || !Type.isStringFilled(message))
		{
			return;
		}

		const content = testId === null
			? message
			: Tag.render`<span data-testid="${testId}">${Text.encode(message)}</span>`
		;
		BX.UI?.Notification?.Center?.notify({ content, autoHideDelay: type === 'success' ? 3000 : 5000 });

		// The balloon carries no live region, so a screen reader gets nothing from it. The toast
		// renders the message as HTML; the live region speaks plain text.
		LiveAnnouncer.announce(Text.decode(message), type === 'success' ? 'polite' : 'assertive');
	}

	// Reaction to a closed session. Inside a slider we just close it (the host list / caller is
	// behind it). On a standalone page (external link / "open in new window") there is no slider to
	// close, so `#closeSlider`'s old `BX.SidePanel.Instance.close()` was a no-op that left a dead
	// editor on screen — downgrade to the document view instead. This satisfies the SDD requirement
	// (revoked → downgrade to view/close) and keeps `saved` from stranding the user on a finished
	// session.
	//
	// `deferNavigation` gates only the standalone navigation timing: revoked shows a message first,
	// so the navigation is delayed until it paints; saved shows no message, so it navigates at once
	// rather than leaving the user on the finished editor for the (message-only) delay.
	#closeSliderOrDowngradeToView(deferNavigation: boolean = true): void
	{
		const currentSlider = BX.SidePanel?.Instance?.getSliderByWindow(window);
		if (currentSlider)
		{
			currentSlider.close();

			return;
		}

		if (!deferNavigation)
		{
			this.#downgradeToView();

			return;
		}

		// Deferred so a just-shown message (e.g. "access revoked") paints before we navigate.
		this.#scheduleNavigation(() => this.#downgradeToView());
	}

	#handleEndedSession(unsavedChanges: boolean, transportRecovery: boolean = false): void
	{
		if (this.#terminalOutcome || this.#closed || this.#savedRecoveryCancelled
			|| this.#savedRecovery !== null || this.#navigationIssued || this.#reopening
			|| this.#manualRestartPending || this.#manualRestartClosePromise !== null)
		{
			return;
		}

		this.#hideFirstLoadLoader();
		if (this.isEditMode() && this.#caughtDocumentReady !== null
			&& Number(this.context.currentUser?.id) > 0 && isSamePortalPath(this.#restartTarget))
		{
			this.#startEndedRecovery(unsavedChanges, false, transportRecovery);

			return;
		}

		this.#cancelSavedRecovery();
		this.#showEndedRecoveryRetry(null, true);
	}

	#startEndedRecovery(
		unsavedChanges: boolean,
		manual: boolean = false,
		transportRecovery: boolean = false,
	): void
	{
		this.#startSavedRecovery(true, unsavedChanges, manual, transportRecovery);
	}

	#recoveryNoticeContext(): ?Object
	{
		if (!isSamePortalPath(this.#restartTarget))
		{
			return null;
		}

		return {
			userId: Number(this.context.currentUser?.id),
			objectId: this.object?.id,
			attachedId: this.attachedObject?.id ?? 0,
			externalLinkMode: this.externalLinkMode,
			destination: this.#restartTarget,
		};
	}

	#showEndedRecoveryRetry(cycle: ?SavedRecoveryCycle, allowClose: boolean = false): void
	{
		const restoreFocus = this.#endedRecoveryRetryFocused
			&& (document.activeElement === document.body || this.#endedRecoveryNotice?.contains(document.activeElement));
		this.#clearEndedRecoveryNotice();
		if (!this.#isActive() || this.#terminalOutcome || this.#closed)
		{
			return;
		}
		const message = Loc.getMessage('DISK_EDITOR_VIBEOFFICE_REOPEN_STOPPED_NOTICE_ARIA') || '';
		const notice = Tag.render`
			<div class="disk-vibeoffice-ended-notice" role="note" data-testid="disk-vibeoffice-ended-notice">
				<div>${message}</div>
			</div>
		`;
		if (cycle !== null)
		{
			const button = new Button({
				text: Loc.getMessage('DISK_EDITOR_VIBEOFFICE_OPEN_AGAIN') || '',
				useAirDesign: true,
				style: AirButtonStyle.FILLED,
				dataset: { testid: 'disk-vibeoffice-ended-retry' },
			});
			button.bindEvent('click', () => {
				if (this.#savedRecovery !== cycle || cycle.state !== 'stopped' || this.#terminalOutcome
					|| !this.#isCurrent(cycle.lifecycleToken) || this.#closed || this.#savedRecoveryCancelled
					|| this.#navigationIssued || this.#reopening || !this.isEditMode()
					|| this.documentSession?.id !== cycle.id || this.documentSession?.hash !== cycle.hash
					|| this.object?.id !== cycle.objectId || this.#restartTarget !== cycle.target
					|| Number(this.context.currentUser?.id) !== cycle.userId
					|| (this.attachedObject?.id ?? 0) !== cycle.attachedId
					|| this.externalLinkMode !== cycle.externalLinkMode)
				{
					return;
				}
				this.#endedRecoveryRetryFocused = document.activeElement === button.getContainer();
				button.setDisabled();
				this.#startEndedRecovery(cycle.transportRecovery || cycle.unsavedChanges, true, cycle.transportRecovery);
			});
			notice.append(button.render());
		}
		else if (allowClose)
		{
			const slider = BX.SidePanel?.Instance?.getSliderByWindow(window);
			const target = this.linkToView;
			const lifecycleToken = this.#lifecycleGeneration;

			if (slider || isSamePortalPath(target))
			{
				const button = new Button({
					text: Loc.getMessage('DISK_EDITOR_VIBEOFFICE_WAITING_CANCEL') || '',
					useAirDesign: true,
					style: AirButtonStyle.FILLED,
					dataset: { testid: 'disk-vibeoffice-ended-close' },
				});
				button.bindEvent('click', () => {
					if (!this.#isCurrent(lifecycleToken) || this.#terminalOutcome || this.#closed
						|| this.#navigationIssued || this.#reopening || !notice.isConnected)
					{
						return;
					}

					if (slider && BX.SidePanel?.Instance?.getSliderByWindow(window) === slider)
					{
						this.#navigationIssued = true;
						button.setDisabled();
						slider.close();
					}
					else if (!slider && this.linkToView === target && isSamePortalPath(target))
					{
						this.#navigationIssued = true;
						button.setDisabled();
						window.location.replace(target);
					}
				});
				notice.append(button.render());
			}
		}
		const container = this.targetNode?.parentElement || document.body;
		this.#endedRecoveryLayout = placeRecoveryNotice(container, notice, this.targetNode);
		this.#endedRecoveryNotice = notice;
		if (restoreFocus)
		{
			notice.querySelector('button')?.focus();
		}
		LiveAnnouncer.announce(message, 'assertive');
	}

	#clearEndedRecoveryNotice(): void
	{
		this.#endedRecoveryRetryFocused = false;
		this.#endedRecoveryLayout?.release();
		this.#endedRecoveryLayout = null;
		this.#endedRecoveryNotice?.remove();
		this.#endedRecoveryNotice = null;
	}

	#navigateEndedRecovery(expectedCycle: SavedRecoveryCycle): void
	{
		const cycle = this.#savedRecovery;
		if (cycle !== expectedCycle)
		{
			return;
		}

		if (!this.#isCurrentSavedRecovery(cycle) || this.#savedRecoveryRemaining(cycle) <= 0
			|| cycle.target !== this.#restartTarget || !isSamePortalPath(cycle.target)
			|| (!cycle.manual && !this.#hasSavedRecoveryBudget(cycle)))
		{
			this.#stopSavedRecovery(cycle);

			return;
		}
		const context = this.#recoveryNoticeContext();
		const prepared = RecoveryNotice.prepare(
			context,
			cycle.unsavedChanges,
			cycle.transportRecovery ? 'editor-transport' : undefined,
		);
		const target = prepared.status === 'prepared'
			? RecoveryNotice.navigationTarget(context, prepared.notice.attemptId)
			: (prepared.status === 'unavailable' && cycle.manual && this.#endedRecoveryNotice?.isConnected
				? cycle.target : null)
		;
		if (target === null || !this.#isCurrentSavedRecovery(cycle)
			|| (!cycle.manual && !this.#hasSavedRecoveryBudget(cycle)))
		{
			this.#stopSavedRecovery(cycle);

			return;
		}
		this.#clearSavedRecoveryTimers();
		this.#closeWaiting();
		cycle.state = 'navigating';
		this.#navigationIssued = true;
		try
		{
			this.#navigateRestart(target, this.#getShortLinkRestartEditForm());
		}
		catch
		{
			this.#navigationIssued = false;
			cycle.state = 'confirming';
			this.#stopSavedRecovery(cycle);
		}
	}

	#startSavedRecovery(
		ended: boolean = false,
		unsavedChanges: boolean = true,
		manual: boolean = false,
		transportRecovery: boolean = false,
	): void
	{
		const cycle = {
			generation: ++this.#savedRecoveryGeneration,
			lifecycleToken: this.#lifecycleGeneration,
			id: this.documentSession?.id,
			hash: this.documentSession?.hash,
			objectId: this.object?.id,
			userId: Number(this.context.currentUser?.id),
			attachedId: this.attachedObject?.id ?? 0,
			target: this.#restartTarget,
			externalLinkMode: this.externalLinkMode,
			startedAt: performance.now(),
			state: 'idle',
			pollInterval: SAVED_CONFIRMATION_INITIAL_POLL_INTERVAL_MS,
			pollTimer: null,
			deadlineTimer: null,
			cancelRequest: null,
			budget: null,
			ended,
			unsavedChanges,
			manual,
			transportRecovery,
			platformSessionId: this.openConfig?.session_id,
			editorKey: this.editor?.editorKey,
		};
		this.#savedRecovery = cycle;
		if (
			!Number.isSafeInteger(cycle.objectId) || cycle.objectId <= 0
			|| !Number.isSafeInteger(cycle.id) || cycle.id <= 0
			|| !Type.isStringFilled(cycle.hash) || !isSamePortalPath(cycle.target)
		)
		{
			this.#stopSavedRecovery(cycle);

			return;
		}

		cycle.state = 'confirming';
		cycle.budget = manual ? null : this.#reserveSavedRecoveryBudget();
		if (!manual && cycle.budget === null)
		{
			this.#stopSavedRecovery(cycle);

			return;
		}
		if (transportRecovery && (!Type.isString(cycle.platformSessionId)
			|| !PLATFORM_SESSION_ID.test(cycle.platformSessionId)))
		{
			this.#stopSavedRecovery(cycle);

			return;
		}

		cycle.deadlineTimer = setTimeout(() => {
			this.#stopSavedRecovery(cycle);
		}, Math.max(0, this.#savedRecoveryRemaining(cycle)));
		if (ended && !transportRecovery)
		{
			void this.#verifySavedRecovery(cycle);
		}
		else
		{
			if (transportRecovery)
			{
				this.#handleWaiting({ code: 'saving', unsavedChanges });
			}
			void this.#confirmSavedRecovery(cycle);
		}
	}

	#isCurrentSavedRecovery(cycle: SavedRecoveryCycle): boolean
	{
		return this.#isCurrent(cycle.lifecycleToken) && this.#savedRecovery === cycle
			&& cycle.generation === this.#savedRecoveryGeneration
			&& (cycle.state === 'idle' || cycle.state === 'confirming')
			&& !this.#closed && !this.#savedRecoveryCancelled && !this.#terminalOutcome
			&& !this.#navigationIssued && !this.#reopening && !this.#manualRestartPending
			&& this.#manualRestartClosePromise === null
			&& this.documentSession?.id === cycle.id && this.documentSession?.hash === cycle.hash
			&& this.object?.id === cycle.objectId && this.externalLinkMode === cycle.externalLinkMode
			&& (!cycle.ended || this.isEditMode())
			&& Number(this.context.currentUser?.id) === cycle.userId
			&& (this.attachedObject?.id ?? 0) === cycle.attachedId;
	}

	#savedRecoveryRemaining(cycle: SavedRecoveryCycle): number
	{
		return SAVED_CONFIRMATION_TIMEOUT_MS - (performance.now() - cycle.startedAt);
	}

	async #confirmSavedRecovery(expectedCycle: SavedRecoveryCycle): Promise<void>
	{
		const cycle = this.#savedRecovery;
		if (cycle !== expectedCycle)
		{
			return;
		}
		if (!this.#isCurrentSavedRecovery(cycle))
		{
			this.#cancelInactiveTransportRecovery(cycle);

			return;
		}

		if (this.#savedRecoveryRemaining(cycle) <= 0)
		{
			this.#stopSavedRecovery(cycle);

			return;
		}

		const response = await this.#requestSavedRecovery(
			cycle,
			cycle.transportRecovery ? RECOVERY_SAVE_STATE_ACTION : 'disk.api.vibeoffice.waitForSaved',
			SAVED_CONFIRMATION_REQUEST_TIMEOUT_MS,
		);
		if (!this.#isCurrentSavedRecovery(cycle))
		{
			this.#cancelInactiveTransportRecovery(cycle);

			return;
		}

		if (this.#savedRecoveryRemaining(cycle) <= 0)
		{
			this.#stopSavedRecovery(cycle);

			return;
		}

		if (cycle.transportRecovery)
		{
			if (response?.status === 'denied' || (Array.isArray(response?.errors)
				&& response.errors.some((error) => ['not_found', 'invalid_authentication'].includes(error?.code))))
			{
				this.#stopSavedRecovery(cycle, 'access_denied');

				return;
			}
			if (response?.status === 'success')
			{
				const state = response.data?.state;
				if (state === 'applied' || (cycle.manual && (state === 'pending' || state === 'unknown')))
				{
					this.#navigateEndedRecovery(cycle);

					return;
				}
				if (state === 'refused')
				{
					this.#stopSavedRecovery(cycle, response.data?.reason ?? 'save_refused');

					return;
				}
				if (state !== 'pending')
				{
					this.#stopSavedRecovery(cycle);

					return;
				}
			}
		}
		else if (response?.status === 'success' && response?.data?.ready === true)
		{
			void this.#verifySavedRecovery(cycle);

			return;
		}

		const jitter = 1 + (Math.random() * 2 - 1) * SAVED_CONFIRMATION_POLL_JITTER_RATIO;
		const delay = Math.min(
			cycle.pollInterval * jitter,
			SAVED_CONFIRMATION_MAX_POLL_INTERVAL_MS,
			this.#savedRecoveryRemaining(cycle),
		);
		cycle.pollInterval = Math.min(
			cycle.pollInterval * SAVED_CONFIRMATION_POLL_BACKOFF_FACTOR,
			SAVED_CONFIRMATION_MAX_POLL_INTERVAL_MS,
		);
		cycle.pollTimer = setTimeout(() => {
			cycle.pollTimer = null;
			void this.#confirmSavedRecovery(cycle);
		}, delay);
	}

	async #verifySavedRecovery(cycle: SavedRecoveryCycle): Promise<void>
	{
		const action = cycle.externalLinkMode
			? EXTERNAL_SAVE_REFUSAL_REASON_ACTION
			: SAVE_REFUSAL_REASON_ACTION
		;
		const diagnostic = await this.#requestSavedRecovery(cycle, action, SAVED_REFUSAL_REQUEST_TIMEOUT_MS);
		if (!this.#isCurrentSavedRecovery(cycle))
		{
			return;
		}

		const reason = diagnostic?.data?.reason;
		if (this.#savedRecoveryRemaining(cycle) <= 0 || diagnostic?.status !== 'success')
		{
			this.#stopSavedRecovery(cycle);
		}
		else if (SAVED_RECOVERY_REFUSAL_REASONS.has(reason))
		{
			this.#stopSavedRecovery(cycle, reason);
		}
		else if (reason === null && Type.isPlainObject(diagnostic.data)
			&& Object.prototype.hasOwnProperty.call(diagnostic.data, 'reason'))
		{
			if (cycle.ended)
			{
				this.#navigateEndedRecovery(cycle);
			}
			else
			{
				this.#navigateSavedRecovery(cycle);
			}
		}
		else
		{
			this.#stopSavedRecovery(cycle);
		}
	}

	#requestSavedRecovery(
		expectedCycle: SavedRecoveryCycle,
		action: string,
		maximumMs: number,
	): Promise<?SavedRecoveryResponse>
	{
		const cycle = this.#savedRecovery;
		if (cycle !== expectedCycle || !this.#isCurrentSavedRecovery(cycle))
		{
			return Promise.resolve(null);
		}

		const timeoutMs = Math.min(maximumMs, this.#savedRecoveryRemaining(cycle));
		if (timeoutMs <= 0)
		{
			return Promise.resolve(null);
		}

		return new Promise((resolve) => {
			let settled = false;
			let request = null;
			const finish = (response = null) => {
				if (settled)
				{
					return;
				}
				settled = true;
				clearTimeout(timer);
				cycle.cancelRequest = null;
				resolve(response);
			};

			const cancel = () => {
				finish();
				request?.abort();
			};
			const timer = setTimeout(cancel, timeoutMs);
			cycle.cancelRequest = cancel;
			try
			{
				const data = {
					documentSessionId: cycle.id,
					documentSessionHash: cycle.hash,
					...(action === RECOVERY_SAVE_STATE_ACTION ? {
						platformSessionId: cycle.platformSessionId,
						editorKey: cycle.editorKey,
					} : {}),
				};
				const payload = action === 'disk.api.vibeoffice.waitForSaved' ? { json: data } : { data };
				Ajax.runAction(action, {
					...payload,
					timeout: timeoutMs / 1000,
					onrequeststart: (xhr) => {
						request = xhr;
						if (settled || !this.#isCurrentSavedRecovery(cycle))
						{
							xhr.abort();
						}
					},
				}).then(finish).catch((response) => finish(action === RECOVERY_SAVE_STATE_ACTION ? response : null));
			}
			catch
			{
				finish();
			}
		});
	}

	#savedRecoveryBudgetKey(): ?string
	{
		const userId = Number(this.context.currentUser?.id);
		const attachedId = this.attachedObject?.id ?? 0;
		if (
			!Number.isSafeInteger(userId) || userId < 0
			|| !Number.isSafeInteger(attachedId) || attachedId < 0
		)
		{
			return null;
		}

		return `disk.vibeoffice.saved-recovery:v1:${userId}:${this.object.id}:${attachedId}`
			+ `:${this.externalLinkMode ? 1 : 0}`;
	}

	#isValidSavedRecoveryBudget(record: mixed, now: number): boolean
	{
		return Type.isPlainObject(record) && Object.keys(record).length === 3
			&& record.version === 1 && record.count === 1
			&& Number.isSafeInteger(record.startedAt) && record.startedAt > 0
			&& Number.isSafeInteger(now) && now >= record.startedAt;
	}

	#reserveSavedRecoveryBudget(): ?SavedRecoveryBudget
	{
		try
		{
			const key = this.#savedRecoveryBudgetKey();
			const now = Date.now();
			if (key === null || !Number.isSafeInteger(now) || now <= 0)
			{
				return null;
			}
			const previous = sessionStorage.getItem(key);
			if (previous !== null)
			{
				const record = JSON.parse(previous);
				if (!this.#isValidSavedRecoveryBudget(record, now) || now - record.startedAt < SAVED_RECOVERY_WINDOW_MS)
				{
					return null;
				}
			}

			const value = JSON.stringify({ version: 1, startedAt: now, count: 1 });
			sessionStorage.setItem(key, value);

			return sessionStorage.getItem(key) === value ? { key, value, startedAt: now } : null;
		}
		catch
		{
			return null;
		}
	}

	#hasSavedRecoveryBudget(cycle: SavedRecoveryCycle): boolean
	{
		try
		{
			const budget = cycle.budget;
			const value = sessionStorage.getItem(budget.key);
			const now = Date.now();

			return this.#savedRecoveryBudgetKey() === budget.key && value === budget.value
				&& this.#isValidSavedRecoveryBudget(JSON.parse(value), now)
				&& now - budget.startedAt < SAVED_RECOVERY_WINDOW_MS;
		}
		catch
		{
			return false;
		}
	}

	#navigateSavedRecovery(expectedCycle: SavedRecoveryCycle): void
	{
		const cycle = this.#savedRecovery;
		if (cycle !== expectedCycle || !this.#isCurrentSavedRecovery(cycle))
		{
			return;
		}

		if (
			this.#savedRecoveryRemaining(cycle) <= 0 || !this.#hasSavedRecoveryBudget(cycle)
			|| cycle.target !== this.#restartTarget || !isSamePortalPath(cycle.target)
		)
		{
			this.#stopSavedRecovery(cycle);

			return;
		}

		if (!this.#isCurrentSavedRecovery(cycle))
		{
			return;
		}

		this.#clearSavedRecoveryTimers();
		cycle.state = 'navigating';
		this.#navigationIssued = true;
		try
		{
			this.#navigateRestart(cycle.target, this.#getShortLinkRestartEditForm());
		}
		catch
		{
			this.#navigationIssued = false;
			cycle.state = 'confirming';
			this.#stopSavedRecovery(cycle);
		}
	}

	#stopSavedRecovery(expectedCycle: SavedRecoveryCycle, reason: ?string = null): void
	{
		const cycle = this.#savedRecovery;
		if (cycle !== expectedCycle)
		{
			return;
		}
		if (!this.#isCurrentSavedRecovery(cycle))
		{
			this.#cancelInactiveTransportRecovery(cycle);

			return;
		}
		cycle.state = 'stopped';
		this.#clearSavedRecoveryTimers();
		this.#closeWaiting();
		if (cycle.ended && reason === null)
		{
			this.#showEndedRecoveryRetry(cycle);

			return;
		}
		this.#clearEndedRecoveryNotice();
		this.#terminalOutcome = true;
		this.#lastErrorNotifiedAt = Date.now();
		if (reason === null)
		{
			this.#showErrorMessageBox(Loc.getMessage('DISK_EDITOR_VIBEOFFICE_ERR_RECOVERY_FAILED'));
		}
		else if (reason === 'access_denied')
		{
			this.editor?.destroy();
			this.#showErrorMessageBox(Loc.getMessage('DISK_EDITOR_VIBEOFFICE_EDIT_RIGHTS_DENIED'));
		}
		else
		{
			this.#saveRefusedShown = true;
			this.#showSaveRefused(
				Loc.getMessage('DISK_EDITOR_VIBEOFFICE_ERR_SAVE_REFUSED') || '',
				reason === 'save_refused' ? null : reason,
			);
		}
	}

	#clearSavedRecoveryTimers(): void
	{
		const cycle = this.#savedRecovery;
		if (cycle === null)
		{
			return;
		}

		clearTimeout(cycle.pollTimer);
		clearTimeout(cycle.deadlineTimer);
		cycle.pollTimer = null;
		cycle.deadlineTimer = null;
		cycle.cancelRequest?.();
	}

	#cancelSavedRecovery(): void
	{
		this.#clearEndedRecoveryNotice();
		this.#savedRecoveryCancelled = true;
		this.#savedRecoveryGeneration += 1;
		this.#savedClosePending = false;
		this.#savedCloseGeneration += 1;
		clearTimeout(this.#savedCloseTimer);
		this.#savedCloseTimer = null;
		if (this.#savedRecovery !== null)
		{
			if (this.#savedRecovery.transportRecovery)
			{
				this.#closeWaiting();
			}
			this.#savedRecovery.state = 'cancelled';
			this.#clearSavedRecoveryTimers();
		}
	}

	#cancelInactiveTransportRecovery(cycle: SavedRecoveryCycle): void
	{
		if (this.#savedRecovery === cycle && cycle.transportRecovery && cycle.state === 'confirming')
		{
			this.#cancelSavedRecovery();
		}
	}

	#waitForSavedThenClose(): void
	{
		if (this.#savedClosePending)
		{
			return;
		}
		this.#savedClosePending = true;
		const lifecycleToken = this.#lifecycleGeneration;
		const savedCloseGeneration = ++this.#savedCloseGeneration;
		const isCurrent = () => this.#isCurrent(lifecycleToken)
			&& savedCloseGeneration === this.#savedCloseGeneration && this.#savedClosePending
			&& !this.#closed && !this.#terminalOutcome && !this.#navigationIssued && !this.#savedRecoveryCancelled;
		const startedAt = Date.now();
		let pollInterval = SAVED_CONFIRMATION_INITIAL_POLL_INTERVAL_MS;
		const scheduleNextCheck = (check: () => void): void => {
			if (!isCurrent())
			{
				return;
			}
			const elapsed = Date.now() - startedAt;
			if (elapsed >= SAVED_CONFIRMATION_TIMEOUT_MS)
			{
				this.#closeSliderOrDowngradeToView(false);

				return;
			}

			const jitterMultiplier = 1 + ((Math.random() * 2 - 1) * SAVED_CONFIRMATION_POLL_JITTER_RATIO);
			const delay = Math.min(
				Math.max(
					SAVED_CONFIRMATION_INITIAL_POLL_INTERVAL_MS,
					Math.round(pollInterval * jitterMultiplier),
				),
				SAVED_CONFIRMATION_MAX_POLL_INTERVAL_MS,
				SAVED_CONFIRMATION_TIMEOUT_MS - elapsed,
			);

			pollInterval = Math.min(
				pollInterval * SAVED_CONFIRMATION_POLL_BACKOFF_FACTOR,
				SAVED_CONFIRMATION_MAX_POLL_INTERVAL_MS,
			);
			this.#savedCloseTimer = setTimeout(check, delay);
		};

		const check = (): void => {
			if (!isCurrent())
			{
				return;
			}
			this.#savedCloseTimer = null;

			Ajax.runAction('disk.api.vibeoffice.waitForSaved', {
				json: {
					documentSessionId: this.documentSession?.id,
					documentSessionHash: this.documentSession?.hash,
				},
			})
				.then((response) => {
					if (!isCurrent())
					{
						return;
					}
					const ready = response?.status === 'success' && response?.data?.ready === true;
					if (ready || Date.now() - startedAt >= SAVED_CONFIRMATION_TIMEOUT_MS)
					{
						this.#closeSliderOrDowngradeToView(false);

						return;
					}

					scheduleNextCheck(check);
				})
				.catch(() => {
					if (!isCurrent())
					{
						return;
					}

					if (Date.now() - startedAt >= SAVED_CONFIRMATION_TIMEOUT_MS)
					{
						this.#closeSliderOrDowngradeToView(false);

						return;
					}

					scheduleNextCheck(check);
				});
		};

		check();
	}

	#closeParentViewer(): void
	{
		const viewer = window.top?.BX?.UI?.Viewer?.Instance;
		if (viewer?.isOpen?.() && viewer?.getCurrentItem?.())
		{
			viewer.close();
		}
	}

	// Leave the (now closed) editor for the plain document view. Prefer the server-built view URL;
	// fall back to a reload when it is absent so the stale editor is never left in place.
	#downgradeToView(): void
	{
		this.#navigationIssued = true;
		if (this.#shortLink !== null)
		{
			this.#continueShortLinkInView();

			return;
		}

		if (Type.isStringFilled(this.linkToView))
		{
			document.location = this.linkToView;

			return;
		}

		document.location.reload();
	}

	// Run a page-navigating session-close reaction after a short delay so its message is seen
	// first. Single-shot: a second close reason cannot stack another navigation. Cleared on destroy
	// so a torn-down editor never navigates.
	#scheduleNavigation(navigate: () => void): void
	{
		if (!this.#isActive() || this.#pendingNavigationTimer !== null)
		{
			return;
		}

		this.#navigationIssued = true;
		this.#pendingNavigationTimer = setTimeout(() => {
			this.#pendingNavigationTimer = null;
			if (this.#isActive())
			{
				navigate();
			}
		}, SESSION_CLOSE_NAVIGATION_DELAY_MS);
	}

	#reloadViewAfterSave(): void
	{
		if (!this.#viewReloadPending || this.#reopening)
		{
			return;
		}

		this.#viewReloadPending = false;
		if (!this.#closed && !this.#terminalOutcome && !this.#navigationIssued)
		{
			this.#reloadView();
		}
	}

	#reloadView(): void
	{
		if (!this.#isActive())
		{
			return;
		}

		this.#navigationIssued = true;
		this.#cancelSavedRecovery();
		if (this.isViewMode() && this.#shortLink !== null)
		{
			this.#continueShortLinkInView();

			return;
		}

		if (this.isViewMode() && Type.isStringFilled(this.linkToView))
		{
			document.location = this.linkToView;

			return;
		}

		document.location.reload();
	}

	/**
	 * A short opening is shown again by a continuation posted to its address: a GET there would choose the mode
	 * of the source anew, and an edit link would reopen the very editor that has just been closed. The mode is
	 * only lowered, so no CSRF token is sent.
	 */
	#continueShortLinkInView(): void
	{
		const form = document.createElement('form');
		form.method = 'post';
		form.action = this.#shortLink.url;
		Object.entries({
			shortLinkCode: this.#shortLink.code,
			operation: 'continue',
			requestedMode: 'view',
		}).forEach(([name, value]) => {
			const input = document.createElement('input');
			input.type = 'hidden';
			input.name = name;
			input.value = value;
			form.append(input);
		});
		document.body.append(form);
		form.submit();
	}

	#resolveElementId(element: HTMLElement | string, fallbackNode: ?HTMLElement): ?string
	{
		if (Type.isStringFilled(element))
		{
			return element;
		}

		if (Type.isDomNode(element) && element.id)
		{
			return element.id;
		}

		if (fallbackNode && fallbackNode.id)
		{
			return fallbackNode.id;
		}

		return null;
	}

	isEditMode(): boolean
	{
		return this.openConfig?.config?.editorConfig?.mode === 'edit';
	}

	isViewMode(): boolean
	{
		return !this.isEditMode();
	}

	getEditor(): ?VibeOfficeEditor
	{
		return this.editor;
	}

	#isActive(): boolean
	{
		return !this.#destroyed;
	}

	#isCurrent(lifecycleToken: number): boolean
	{
		return this.#isActive() && lifecycleToken === this.#lifecycleGeneration;
	}

	#isCurrentEditor(editor: VibeOfficeEditor, lifecycleToken: number): boolean
	{
		return this.#isCurrent(lifecycleToken) && this.editor === editor;
	}

	#isLastRename(renameToken: number): boolean
	{
		return this.#isActive() && renameToken === this.#renameGeneration;
	}

	destroy(): void
	{
		if (!this.#isActive())
		{
			return;
		}

		this.#cancelSavedRecovery();
		this.#destroyed = true;
		this.#lifecycleGeneration += 1;
		this.#firstLoadController.abort();
		this.#clearSessionEvents();
		this.#closeManualRestart();
		this.#closeWaiting();
		this.#firstLoadLoader?.destroy();
		this.#firstLoadLoader = null;
		this.targetNode?.removeAttribute('aria-busy');
		this.#saveRefusedBox?.close();
		this.#saveRefusedBox = null;
		this.#editingUnavailableBalloon?.close();
		this.#editingUnavailableBalloon = null;
		this.#stopTrackWorkTimer();

		if (this.#pendingNavigationTimer !== null)
		{
			clearTimeout(this.#pendingNavigationTimer);
			this.#pendingNavigationTimer = null;
		}

		this.#unsubscribers.forEach((off) => {
			try
			{
				off();
			}
			catch
			{
				// best-effort teardown
			}
		});
		this.#unsubscribers = [];

		this.#helpdeskState = null;
		this.#viewFreshness = null;
		this.#userNameCache.clear();
		this.#currentUserAvatarPromise = null;
		this.#avatarRecipients = new WeakSet();

		if (this.editor)
		{
			this.editor.destroy();
			this.editor = null;
		}
	}
}

function isSessionEventsState(snapshot: ?SessionEventsState): boolean
{
	return Type.isPlainObject(snapshot)
		&& Number.isInteger(snapshot.revision) && snapshot.revision >= 0
		&& ['connecting', 'retrying', 'checking', 'connected', 'stopped', 'closed'].includes(snapshot.status)
		&& Number.isInteger(snapshot.attempts) && snapshot.attempts >= 0
		&& Number.isFinite(snapshot.remainingMs) && snapshot.remainingMs >= 0
	;
}

/**
 * Guards the transition against an open redirect. A control character is refused too, because a browser
 * drops it and follows what is left as `//host`.
 */
function isSamePortalPath(link: ?string): boolean
{
	return Type.isStringFilled(link)
		&& PORTAL_PATH_SHAPE.test(link)
		&& !carriesControlCharacter(link)
	;
}

/** A short opening named by the page: its own address of this portal, the code and the CSRF token. */
function isShortLink(value: any): boolean
{
	return Type.isPlainObject(value)
		&& isSamePortalPath(value.url)
		&& Type.isStringFilled(value.code)
		&& Type.isStringFilled(value.sessid)
	;
}

function carriesControlCharacter(value: string): boolean
{
	return [...value].some((character: string) => {
		const code = character.codePointAt(0);

		return code < 0x20 || code === 0x7F;
	});
}

/**
 * The name as the person edits it. The extension belongs to the object and is appended by the server,
 * so the name it answers with is compared with the entered one without the extension.
 */
function toEditableName(storedName: string, extension: string): string
{
	const suffix = `.${extension}`;

	return extension !== '' && storedName.endsWith(suffix) ? storedName.slice(0, -suffix.length) : storedName;
}

function hasManualHandoff(error: ?Object): boolean
{
	if (!Type.isObject(error))
	{
		return false;
	}

	const handoff = error.handoff;

	return handoff?.version === 1
		&& handoff.action === 'manual'
		&& handoff.automaticOpenAllowed === false
		&& handoff.readyReached === false
		&& handoff.terminal === true
		&& handoff.cleanupComplete === true;
}

function operationDeadline(operation: ?Object, navigationResponseStart: ?number): number
{
	const { version, ageMs } = Type.isPlainObject(operation) ? operation : {};
	if (version !== 1 || !Number.isSafeInteger(ageMs) || ageMs < 0 || !Number.isFinite(navigationResponseStart))
	{
		return OPERATION_TOTAL_MS;
	}

	return Math.min(OPERATION_TOTAL_MS, navigationResponseStart + OPERATION_TOTAL_MS - ageMs);
}

function firstLoadContext(deadline: number, now: number): ?{
	version: 1,
	remainingMs: number,
	helperRemainingMs: number,
}
{
	const remainingMs = Math.floor(deadline - now);
	if (remainingMs <= 0)
	{
		return null;
	}

	return { version: 1, remainingMs, helperRemainingMs: Math.min(OPERATION_TOTAL_MS, remainingMs) };
}

function expiredOperationError(): Object
{
	return {
		code: 'editor-create-failed',
		handoff: {
			version: 1,
			action: 'manual',
			automaticOpenAllowed: false,
			readyReached: false,
			terminal: true,
			cleanupComplete: true,
		},
		diagnostic: { finalReason: 'timeout' },
	};
}
