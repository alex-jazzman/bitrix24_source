import { createDocumentFeature } from '../../feature/create-document-feature';
import { createDocumentState } from '../../feature/create-document-state';
import { loadDocumentIo } from '../../feature/document-io-loader';
import { DocumentActionMenuService, buildDocumentMenuGroups } from '../../services/document-action-menu-service';
import {
	MORE_SHEET_TILE_FAVORITE,
	MORE_SHEET_TILE_HISTORY,
	MORE_SHEET_TILE_LINK,
	buildMoreSheet,
	createMoreSheetLabels,
} from '../../services/document-more-sheet';
import { buildTocMenuItems, buildTocSheet, createTocSheetLabels } from '../../services/document-toc-sheet';
import { DownloadService } from '../../application/download-service';
import { PrintSheet } from '../../application/print-sheet.ts';
import { DocumentHeaderComponent } from './document-header';
import { buildReadingHeaderButtons, canShowEditButton, canShowRestoreButton } from './reading-header-buttons';
import { resolveEditHistoryStepName } from '../../services/edit-history';
import { DocumentContentComponent } from './document-content';
import { DocumentStatePlateComponent } from './document-state-plate';
import { DocumentMobileBreadcrumbsComponent } from './document-mobile-breadcrumbs.ts';
import { askToRestoreVersion } from './restore-confirm-dialog';
import { askImportChoice } from './import-choice-dialog';
import { askImportChoiceSheet } from './import-choice-sheet';
import { importRefusalPhrase } from './import-refusal';
import { askImportSource } from './import-source-sheet';
import { type ImportSink, type ImportSource } from './import-to-article-dialog';
import { RESTORE_CONTENT_WAIT_MS, restoreLeavesPreview, runRestoreAttempt } from './restore-flow';
import { isSamePreviewPress } from './version-preview-press';
import { buildDiffOverlay } from './version-diff-overlay';
import { DocumentChildrenComponent } from './document-children';
import { DocumentTocComponent } from './document-toc.ts';
import { createMobileTocSource } from '../../feature/mobile-toc-source.ts';
import { StartBlockComponent } from './start-block';
import { InsertUndoSlot } from './insert-undo-slot';
import { createStartActions } from '../../feature/start/start-actions';
import { notifyIntoSlot } from '../../feature/template/apply-template';
import { createDocumentEmbedComponent } from './document-embed';
import {
	VersionTimelineComponent,
	createHistoryMessages,
	HistoryApi,
	toggleDocumentFavorite,
} from 'note.ui.document-history';
import { HotkeysPanelComponent } from 'note.ui.hotkeys';
import { Browser, Loc, Runtime, Text, Type } from 'main.core';
import { DateTimeFormat } from 'main.date';
import { BaseEvent, EventEmitter } from 'main.core.events';
import { ARTICLE_IMPORT_FORMATS, articleImportLabel } from 'note.core';
import { NoteEvent, NoteRailOwner, requestTemplates } from 'note.sidebar';
import { FocusNavigator } from 'ui.a11y';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';
import 'ui.notification';
import { markRaw, reactive } from 'ui.vue3';
import { NoteAnalytics } from 'note.analytics';
import { notify, notifyError, notifyWithAction } from 'note.ui.notify';
import {
	NoteBridgeEvent,
	NoteMobileBridge,
	NoteMobileBridgeContext,
	NoteNativeSheet,
	NoteShellFeatures,
	NoteShellHeader,
} from 'note.ui.mobile-bridge';
import { EmojiPicker } from 'note.ui.emoji-picker';
import { ActionMenuService } from 'note.ui.action-menu';
import { copyTextToClipboard } from '../../utils/clipboard';
import { openLinkNative } from '../../utils/open-link';
import { CollaborationStatus } from '../../collaboration/collaboration-status';
import { showErrorToast } from '../../utils/show-error-toast';
import { ImportMdErrorCode, PRINT_PREPARE_TIMEOUT_MS } from '../../const';
import { resolveDuplicateErrorMessage } from '../../feature/duplicate/duplicate-error-message';
import {
	DiskPickerService,
	isDiskPickerAvailable,
	resolveDiskPickerErrorMessage,
} from '../../services/disk-picker-service';
import { FileUploadService } from '../../services/file-upload-service';
import { PageContextPublisher } from '../../services/page-context-publisher';
import { INTERACTIVE_BLOCK_DEFAULTS } from '../../extensions/attachments/upload-asset';
import { NativeFileService } from '../../services/native-file-service';
import { buildInternalDocumentUrl } from '../../utils/internal-link';
import { Loader } from 'note.ui.loader';
import { TeleportTargetMixin } from '../../utils/teleport-target';

const HISTORY_PANEL_LAYER = 'document-history';
const HISTORY_PREVIEW_LAYER = 'document-history-preview';
const RESTORE_QUESTION_LAYER = 'document-history-restore-question';
const ICON_PICKER_LAYER = 'document-icon-picker';
const IMPORT_QUESTION_LAYER = 'document-import-question';
// An older app hands over the text of a `.md` only.
const MARKDOWN_IMPORT_FORMATS = ARTICLE_IMPORT_FORMATS.filter(({ extensions }) => extensions.includes('.md'));
const PRINT_PREPARING_BALLOON_ID = 'note-document-print-preparing';
const IMPORT_DEFAULT_LIMIT_BYTES = 1_048_576;
const BYTES_IN_MEGABYTE = 1_048_576;

// A template is not generated by BitrixGPT: the server refuses to launch it.
function resolveInteractiveBlockOptions(options: ?Object, isMobile: boolean, isTemplate: boolean): Object
{
	const source = { ...INTERACTIVE_BLOCK_DEFAULTS, ...options };

	return {
		...source,
		enabled: Boolean(source.enabled) && !isMobile,
		aiEnabled: Boolean(source.aiEnabled) && !isMobile && !isTemplate,
	};
}

function refreshInteractiveBlockOptions(page: Object, isMobile: boolean): void
{
	if (page.interactiveBlockOptions)
	{
		Object.assign(
			page.interactiveBlockOptions,
			resolveInteractiveBlockOptions(page.interactiveBlock, isMobile, Boolean(page.state?.isTemplate)),
		);
	}
}

// The chat panel of the page is on the wide layout only.
function canPublishPageContext(page: Object, isMobile: boolean): boolean
{
	return Boolean(page.aiChatEnabled) && !page.isPublicMode && !isMobile;
}

// A refusal of the app before the file is handed over is said in the words of the window of the browser.
function resolveImportPickErrorMessage(page: Object, error: Object, markdownOnly: boolean): string
{
	if (error?.refusal)
	{
		return importRefusalPhrase(error.refusal);
	}

	if (markdownOnly && error?.code === ImportMdErrorCode.INVALID_EXTENSION)
	{
		return importRefusalPhrase({ reason: 'format' }, MARKDOWN_IMPORT_FORMATS);
	}

	return page.resolveImportMarkdownErrorMessage(error);
}

function importLimitMegabytes(limitBytes: ?number): string
{
	return String(Math.round((limitBytes ?? IMPORT_DEFAULT_LIMIT_BYTES) / BYTES_IN_MEGABYTE * 10) / 10);
}

// A file of Disk for the article the window was opened over: the article changed meanwhile, nothing is handed. A
// refusal comes with the words the person reads in the zone.
export async function pickDiskForImport(page: Object, signal: ?AbortSignal): Promise<?Object>
{
	const documentId = page.documentId;
	let item = null;
	try
	{
		item = await DiskPickerService.pickForImport(documentId, { signal });
	}
	catch (error)
	{
		throw new Error(resolveDiskPickerErrorMessage(error, Loc.getMessage('NOTE_EDITOR_DISK_PICKER_ERROR')));
	}

	return page.documentId === documentId ? item : null;
}

// The menu item that opened the import window is gone once its menu closed: the button that opened the menu takes
// the focus back, or, when it is gone as well, the "⋯" of the header shown now or the text itself. Both headers
// live outside the page: the desktop one is teleported, the phone one belongs to the shell.
export function importFocusTarget(opener: ?HTMLElement, root: ?HTMLElement): ?HTMLElement
{
	return [
		opener,
		...document.querySelectorAll('[data-testid="note-doc-more"], [data-testid="note-shell-header-button-more"]'),
		root?.querySelector?.('.ProseMirror[contenteditable="true"]'),
	].find((node) => node?.isConnected && node.offsetParent !== null && !node.disabled) ?? null;
}

// A press from the native header carries no element: the menu then hangs under the head of the article.
function resolveMenuAnchor(target: ?HTMLElement, refs: ?Object): ?HTMLElement
{
	return target ?? refs?.readingHead ?? null;
}

// The items of the dots menu, one set for the web popup and the native sheet. The sheet has no
// element of the page to hang on, so `anchor` is null there.
export function buildMoreMenuContext(page: Object, anchor: ?HTMLElement): Object
{
	const actions = page.documentActions ?? {};
	// The shell has a picker of its own, a browser of any width takes the file in the window.
	const importInDialog = !NativeFileService.isDeclared();
	// Asked at the click: whether the editor is up is not reactive state of the page.
	const canDuplicate = !page.isPublicMode
		&& !page.isPreviewing
		&& Boolean(page.feature?.canDuplicate?.())
	;

	return {
		isMain: Boolean(page.state.isMain),
		isArchived: page.isArchived,
		isTrashed: page.isTrashed,
		isOrphan: page.isOrphan,
		canRestore: page.canRestore,
		canHardDelete: page.canHardDelete,
		canEditCollection: page.canEditCollection,
		canManagePermissions: page.canManagePermissions,
		canEdit: page.canEdit,
		collectionState: page.collectionState,
		// On mobile the standalone copy-link icon is dropped from the header row;
		// surface it inside the more menu instead. Desktop keeps its own button.
		onCopyLink: (page.isMobile || page.state.isTemplate) && !page.isPublicMode
			? () => page.copyDocumentLink()
			: null,
		onCopyMarkdown: () => page.copyDocumentMarkdown(),
		onDownload: () => {
			void DownloadService.download({
				feature: page.feature,
				documentId: page.documentId,
				documentTitle: page.headerDocumentTitle,
				isPublicMode: Boolean(page.isPublicMode),
			});
		},
		// Inside the app a press during the import is answered with the toast of the busy import.
		importBusy: importInDialog && Boolean(page.importBusy),
		onImportMarkdown: importInDialog ? () => page.openImportToArticle(anchor) : () => page.importDocumentMarkdown(),
		onDuplicate: canDuplicate ? () => page.duplicateDocument() : null,
		templatesEnabled: Boolean(page.templatesEnabled),
		isTemplate: Boolean(page.state.isTemplate),
		templateIsPublic: Boolean(page.state.templateIsPublic),
		// The phone only reads a template (ERR-010).
		onToggleTemplateVisibility: page.state.isTemplate && !page.isMobile
			? () => page.toggleTemplateVisibility()
			: null,
		onSaveTemplate: canDuplicate ? () => page.saveDocumentAsTemplate() : null,
		onPrint: page.isMobile || page.isReadingVersion ? null : () => page.printDocument(anchor),
		// Mobile has no width to spare, so the preference is desktop-only.
		isFullWidth: Boolean(page.documentWidthActions?.state?.fullWidth),
		onToggleFullWidth: (!page.isMobile && typeof page.documentWidthActions?.toggle === 'function')
			? () => page.documentWidthActions.toggle()
			: null,
		onArchive: typeof actions.archive === 'function' ? () => actions.archive(page.documentId) : null,
		onDelete: resolveDeleteAction(page, actions),
		// The window of the sidebar; the public circuit moves nothing, as the rows of its tree. The
		// "More" button goes with it: the focus comes back to it when the window closes.
		onMove: !page.isPublicMode && Type.isFunction(actions.move)
			? () => actions.move(page.documentId, anchor ? { opener: anchor } : {})
			: null,
		onHardDelete: typeof actions.hardDelete === 'function'
			? () => actions.hardDelete(page.documentId, {
				recycleBinId: Number(page.state.recycleBinId) || 0,
			})
			: null,
	};
}

// A template has no row in the tree to be deleted from: it asks and goes to the bin its own way (AC-027),
// and the phone only reads it.
function resolveDeleteAction(page: Object, actions: Object): ?Function
{
	if (page.state.isTemplate)
	{
		return page.isMobile ? null : () => page.deleteTemplate();
	}

	return Type.isFunction(actions.delete) ? () => actions.delete(page.documentId) : null;
}

// The header of the article in the shell, or the one of the window of templates over it: the back of the shell
// closes the window through the layers, and the article gets its header back as it stands by then.
function applyDocumentShellHeader(page: Object, buttons: ?Array<Object>): void
{
	if (page.templatesHeaderShown === true)
	{
		// The preview of a template has "Use" on the right; the cards have no buttons.
		const preview = page.templatesPreviewHeader;
		NoteShellHeader.set('document', {
			title: Loc.getMessage('NOTE_EDITOR_BREADCRUMB_TEMPLATES') ?? '',
			buttons: preview ? [{
				id: 'template-use',
				icon: '',
				label: preview.label,
				active: true,
				disabled: preview.busy === true,
				onPress: () => preview.press(),
			}] : [],
		});

		return;
	}

	if (buttons === null)
	{
		NoteShellHeader.clear('document');

		return;
	}

	NoteShellHeader.set('document', {
		title: '',
		buttons: buttons.map((button: Object) => ({
			...button,
			onPress: ({ target } = {}) => page.handleReadingHeaderPress(button.id, target),
		})),
		back: page.noteReadingBack ? () => page.handleReadingBack() : undefined,
	});
}

export const NoteDocumentPageComponent = {
	name: 'NoteDocumentPage',
	mixins: [TeleportTargetMixin],
	components: {
		DocumentHeaderComponent,
		DocumentContentComponent,
		DocumentStatePlateComponent,
		DocumentMobileBreadcrumbsComponent,
		DocumentChildrenComponent,
		DocumentTocComponent,
		StartBlockComponent,
		VersionTimelineComponent,
		HotkeysPanelComponent,
		BIcon,
		Loader,
	},
	props: {
		documentId: {
			type: Number,
			required: true,
		},
		routeDocumentContext: {
			type: Object,
			required: true,
		},
		children: {
			type: Array,
			default: () => [],
		},
		childrenLoading: {
			type: Boolean,
			default: false,
		},
		childrenHasMore: {
			type: Boolean,
			default: false,
		},
		// Reads the level of the open document. Called when its block is opened for the first time:
		// the page itself does not ask for a list that comes up collapsed.
		loadChildren: {
			type: Function,
			default: () => {},
		},
		loadMoreChildren: {
			type: Function,
			default: () => {},
		},
		documentActions: {
			type: Object,
			default: () => ({}),
		},
	},
	// One inject block per component: a second one silently replaces the first (plain object
	// literal semantics).
	inject: {
		sidebarState: {
			from: 'noteSidebarState',
			default: () => ({}),
		},
		// Personal "documents at full width" preference (provided by note.app): `{ state, toggle }`.
		// Absent when the page renders outside the app shell - the menu item is then dropped.
		documentWidthActions: {
			from: 'noteDocumentWidthActions',
			default: null,
		},
		// Gates the Disk source of the editor's file button. Injected here, in note.app's own app, and
		// handed to the editor as a prop below: the editor lives in a separate app where this provide
		// does not reach.
		diskAttachmentsEnabled: { default: false },
		// The largest HTML file, bytes, the Disk viewer shows in a frame; handed over the same way.
		htmlViewerMaxSize: { default: 0 },
		// Whether the author has seen the hint about the view of an HTML page; handed over the same way.
		htmlViewHintSeen: { default: true },
		// Gates the three ways to turn a video link into a player: the toolbar item, the paste of a
		// bare link and the source panel of a standing player. Reaches the editor the same way as the
		// flag above — injected here, handed over as a prop.
		videoEmbedLinkEnabled: { default: false },
		// Article templates (the Templates feature of the module): the "Save as template" item.
		templatesEnabled: { default: false },
		// ALG-02, provided by note.app: the registry of layers a back press of the native shell takes
		// off instead of stepping through the history. Null outside that app.
		navigationState: { from: 'noteNavigationState', default: null },
		// DTO-01: the server's verdict on AI in the editor, plus the region-aware product name and the
		// prompt categories. Handed to the editor app as props the same way diskAttachmentsEnabled is.
		aiEditorEnabled: { default: false },
		aiEditorImageEnabled: { default: false },
		aiEditorName: { default: '' },
		aiEditorCategory: { default: '' },
		aiEditorReadonlyCategory: { default: '' },
		// Whether the BitrixGPT chat panel is available: the open article is then told to it.
		aiChatEnabled: { default: false },
		// The interactive block of the "Insert" menu, provided by note.app; handed over as one reactive object.
		interactiveBlock: { default: () => ({ ...INTERACTIVE_BLOCK_DEFAULTS }) },
		// Hidden in the public circuit: the copy-link item of the mobile more-menu, the phone counterpart of the
		// header button hidden by DocumentHeaderComponent.
		isPublicMode: { default: false },
		// The base of the addresses of the circuit; handed to the editor as a prop below for
		// the same reason as the flag - note.app's provide() stops at the editor's own app.
		noteRouterBase: { default: '/note/' },
		// The step back of the reading header in a browser, provided by note.app; null where the shell
		// steps back itself.
		noteReadingBack: { default: null },
	},
	data()
	{
		return {
			state: createDocumentState(),
			feature: null,
			// The window of templates of the app holds the header of the shell: its title, and "Use" while
			// it previews a template.
			templatesHeaderShown: false,
			templatesPreviewHeader: null,
			// The table of contents broke on this document; the next one gets it back.
			tocFailed: false,
			// The sections of the article on the phone and the current one, for the contents of the header.
			mobileTocItems: [],
			mobileTocCurrent: -1,
			// The jump from the table of contents on its way to its hash: { hash, focus }.
			tocJump: null,
			// The app is reading the `.md` file chosen for this article (a file of a cloud storage is
			// downloaded first): the indicator stays until the file or its failure arrives.
			importReading: false,
			// Whether the edit has a step to undo and one to redo, for the buttons of the header.
			historyState: { canUndo: false, canRedo: false },
			// An import into this article is under way, from the pick of the file to the end of the apply.
			importBusy: false,
			// Bumped when the article changes: an import left over from the previous one no longer frees this one.
			importTurn: 0,
			actionMenuService: null,
			// The web menu of the contents in a mobile browser.
			tocMenuService: null,
			// AC-015: the "More" trigger in the header tells assistive technology whether its menu
			// is open; the menu itself lives here, so the flag does too.
			moreMenuOpen: false,
			// The last favorite flag of this document heard on the page bus; null until a change is heard.
			heardFavorite: null,
			Outline,
			// History sidebar open/closed - purely local UI state, not persisted.
			historyOpen: false,
			// Hotkeys help panel open/closed. Mutually exclusive with the history sidebar — both are
			// the single right-hand rail (see openHotkeys / openHistory). Purely local UI state.
			hotkeysOpen: false,
			// Last seen occupant of the right rail, including our own announcements. Two
			// jobs: deciding whether an `owner: null` of ours would clobber someone else's claim, and
			// driving the shift of the floating hotkeys button.
			railOwner: null,
			// [#11 rework] Which version (if any) the main editor currently shows a read-only
			// preview of - 0 means "no preview". Drives VersionTimelineComponent's active-row
			// highlight, the state strip above the document, and the actual preview content pushed
			// across the EditorMount boundary (see handleVersionPreview below).
			previewVersionId: 0,
			// When the previewed version was written - the strip above the document names it, and the
			// name is the only thing telling the reader which version they are looking at.
			previewCreatedAt: '',
			// Which ROW of the timeline the preview was opened from. Rows do not map one-to-one onto
			// versions: a rename and a permission change both open the state that stood before them,
			// so one version can answer for several rows. The key tells them apart - both for the mark
			// in the panel and for recognising a second press on the same row. Empty when no preview
			// is open, or when it was opened by something that named no row.
			previewRowKey: '',
			// The version the document stands on now, as the history panel reports it; 0 while unknown.
			currentVersionId: 0,
			// Author and time of the previewed version, as the timeline row gave them - the editor's
			// own chip is drawn from this while a version is on screen.
			previewMeta: null,
			previewRestoring: false,
			// Moves when the page leaves the document (or goes away): whatever a restore started before
			// that is still waiting for belongs to a document no longer on screen.
			restoreGeneration: 0,
			// The version the last restore of this session brought back, '' when there was none.
			// Drives the result plate. Session state: it does not survive a reload and is gone
			// on the reader's next move on the document.
			restoredLabel: '',
			// The pair being compared: version ids plus the names the panel gave them. Null when no
			// comparison is on screen. A comparison and a single-version preview are two ways of not
			// showing the live document, so only one of them is ever set.
			compare: null,
			// Timeline "highlight changes" toggle - when on, an opened version
			// preview overlays its diff against the PREVIOUS version N-1 (see handleVersionPreview /
			// handleToggleDiff). A UI preference, persisted across version switches, not per-open.
			highlightChanges: false,
			// Markdown of the previous version (N-1), delivered by getVersion alongside the opened
			// version's own body - the diff base. Kept so a highlight toggle re-overlays without a
			// second fetch. Empty when the opened version is the document's first.
			previewBaseMarkdown: '',
			// The body and the files behind what is on screen, kept so a past state can be painted again
			// into an editor that an overwrite tore down and rebuilt under it (see repaintReadState).
			previewMarkdown: '',
			previewFiles: null,
			compareMarkdown: '',
			compareBaseMarkdown: '',
		};
	},
	created()
	{
		// Plain instance field on purpose: a DOM node in data() would be wrapped in a reactive proxy,
		// and the proxy no longer compares equal to activeElement.
		this.hotkeysFocusOrigin = null;
		this.onRailOccupancyChanged = null;
		// The restore running on this page, null when there is none: the document and the version it
		// rolls back, the operation it named, the name the plate will call it by, and how far it got -
		// answered by the action, refreshed by its own rebuild. The result is announced by the
		// document, not by the answer to the action. A plain field: the restore is recognised by
		// identity, and a reactive proxy read back from data() never equals the object put there.
		this.pendingRestore = null;
		// Bounds the wait of a pending restore for the content update it hangs on.
		this.restoreWaitTimer = null;
		// Aborts the open restore question, null while none is asked.
		this.restoreQuestion = null;
		// Aborts the open question of what to do with a loaded `.md` file, null while none is asked.
		this.importQuestion = null;
		// The last insertion still offered to be taken back, by its notification and by the undo of the header;
		// the count tells one notification from the next.
		this.insertUndo = new InsertUndoSlot();
		this.importUndoCount = 0;
		// The undo of the notification of an inserted template is the one "↶" of the header takes too.
		this.templateNotify = notifyIntoSlot(this.insertUndo, () => {
			this.importUndoCount += 1;

			return `note-template-undo-${this.importUndoCount}`;
		});
		// The notification offering to load the same file again after the network failed, null while none
		// is shown.
		this.importRetry = null;
		// The message offering to send again the name the server did not take, null while none is shown.
		this.titleSaveRetry = null;
		// Non-reactive: the controller of a print being prepared, and the count that tells one print from
		// the next when a cancelled one finishes late.
		this.printOperation = null;
		this.printOperationCount = 0;
		this.printSheet = new PrintSheet({ getRoot: () => document.getElementById(this.state.editorMountId) });
		// Neither the phone layout nor the app of the phone shows the block; a switch of the layout updates it.
		this.interactiveBlockOptions = reactive(
			resolveInteractiveBlockOptions(this.interactiveBlock, this.isMobile, Boolean(this.state.isTemplate)),
		);
		this.pageContextPublisher = new PageContextPublisher({ enabled: canPublishPageContext(this, this.isMobile) });
		// The copy being made from this page: cancellable until its request leaves. The visit counter
		// tells whether the user is still on the original when the copy is ready to be opened.
		this.duplicateAbort = null;
		this.duplicateVisit = 0;
		// The import under way: abandoned when the reader leaves the article.
		this.importAbort = null;
		// The file asked of the app and not handed over yet: dropped on leaving and by the next press.
		this.importPick = null;
		// A template being saved from this page: a second press waits for the first to finish.
		this.templateSaving = false;
		this.feature = createDocumentFeature({
			state: this.state,
			getDocumentId: () => this.documentId,
			nextTick: () => this.$nextTick(),
			onOpenInternalLink: (payload) => this.handleOpenInternalLink(payload),
			onHardDelete: ({ mode }) => this.handleRemoteHardDelete(mode),
			onAccessRevoked: () => this.handleAccessRevoked(),
			// The editor was rebuilt under the page: the content changed, or an edit session kept its
			// own text through an overwrite. A pending restore has been waiting for the first, and a past
			// state on screen has to be painted again into the rebuilt editor either way.
			onContentRefreshed: (info) => this.handleContentRefreshed(info),
			// The activity line's chip now lives inside the editor's own
			// Vue app (see note-editor.js) — bridge its click back to this component's local
			// historyOpen state, same as it did when ActivityLineComponent was mounted here.
			// [#3] A repeat click toggles the sidebar closed instead of always (re-)opening it.
			onOpenHistory: () => this.toggleHistory(),
			// Bootstrap UI flag threaded to the isolated editor app for the subscription bell.
			notificationsEnabled: Boolean(this.sidebarState?.notificationsEnabled),
			diskAttachmentsEnabled: Boolean(this.diskAttachmentsEnabled),
			htmlViewerMaxSize: this.htmlViewerMaxSize,
			htmlViewHintSeen: this.htmlViewHintSeen !== false,
			navigationState: this.navigationState,
			videoEmbedLinkEnabled: Boolean(this.videoEmbedLinkEnabled),
			interactiveBlock: this.interactiveBlockOptions,
			// DTO-01: same channel again, for the AI entry point in the toolbar.
			aiEditorEnabled: Boolean(this.aiEditorEnabled),
			aiEditorImageEnabled: Boolean(this.aiEditorImageEnabled),
			aiEditorName: String(this.aiEditorName ?? ''),
			aiEditorCategory: String(this.aiEditorCategory ?? ''),
			aiEditorReadonlyCategory: String(this.aiEditorReadonlyCategory ?? ''),
			isPublicMode: Boolean(this.isPublicMode),
			routerBase: String(this.noteRouterBase || '/note/'),
			isTemplateReadOnly: () => this.isMobile,
			// The pull of a move made on this page is already applied; the sidebar knows its ids.
			isOwnMoveOperation: (operationId, initiatorUserId) => Boolean(
				this.documentActions?.isOwnMoveOperation?.(operationId, initiatorUserId),
			),
			onTitleSaveFailed: (failure) => this.offerTitleSaveRetry(failure),
			onTitleSaved: () => this.closeTitleSaveRetry(),
		});
		this.unsubscribeHistory = this.feature?.subscribeHistory?.({
			onState: (state) => {
				this.historyState = state;
			},
			onUndone: ({ step, source }) => this.handleHistoryUndone(step, source),
		}) ?? null;
		this.actionMenuService = markRaw(new DocumentActionMenuService(this.feature?.messages ?? {}));
		this.tocMenuService = markRaw(new ActionMenuService());
		this.startActionsApi = createStartActions({
			getContext: () => ({
				collectionId: this.collectionId,
				documentId: this.documentId,
				isMobile: this.isMobile,
				nativeHeader: this.isMobile && NoteShellFeatures.get().header === true,
			}),
			importOne: (file, sink) => this.importDocumentMarkdown({ file, answer: null, sink }),
			onImportDetach: () => this.importDetached?.(),
			importReturnFocus: () => importFocusTarget(this.importOpener, this.$el),
			importDisk: {
				isAvailable: () => isDiskPickerAvailable({
					diskAttachmentsEnabled: Boolean(this.diskAttachmentsEnabled),
					nativeShell: Boolean(NoteMobileBridgeContext.get()),
				}),
				pick: ({ signal }) => pickDiskForImport(this, signal),
			},
			created: (doc, options) => this.documentActions?.created?.(doc, options),
			onAccessLost: () => this.feature?.scheduleCapabilityRefresh({ immediate: true }),
			applyTemplate: (item, snapshot) => (
				this.feature?.applyTemplate({ item, snapshot, notify: this.templateNotify }) ?? Promise.resolve(false)
			),
			// The window of templates is an app of its own: the limit goes into the preview it shows.
			previewComponent: markRaw(createDocumentEmbedComponent({
				htmlViewerMaxSize: this.htmlViewerMaxSize,
			})),
			openTemplate: (item, options) => this.documentActions?.openTemplate?.(item, options),
			navigationState: this.navigationState,
			onTemplatesHeader: (shown) => {
				this.templatesHeaderShown = shown;
			},
			onTemplatesPreview: (preview) => {
				this.templatesPreviewHeader = preview ? markRaw(preview) : null;
			},
		});
		// Not an immediate watcher: that one fires before created(), while the feature does not exist
		// yet. A page opened by a link from outside a document gets its route context already ready
		// and never changing afterwards, so a skipped first sync would leave the loader up for good.
		void this.syncRouteDocumentContext();
	},
	computed: {
		// The article the chat panel is told about; null where there is none to tell: while loading,
		// on a template, in the bin, without an article.
		pageContextDocument(): Object | null
		{
			if (
				this.documentId <= 0
				|| this.state.isLoading
				|| this.state.isTemplate
				|| this.isTrashed
				|| this.isMobile
			)
			{
				return null;
			}

			return {
				id: this.documentId,
				title: this.headerDocumentTitle,
				collectionId: this.collectionId,
				collectionTitle: this.collectionLabel,
				canEdit: this.canEdit,
			};
		},
		// Whether the previewed version is the one the document stands on now - restoring it would
		// change nothing, so the strip offers only the way back. Follows the panel: a newer version
		// saved while this one is open makes it restorable at once.
		previewIsCurrent(): boolean
		{
			return this.previewVersionId > 0 && this.previewVersionId === this.currentVersionId;
		},
		routeContextSyncKey(): Object
		{
			const context = this.routeDocumentContext ?? {};

			return {
				status: String(context.status || ''),
				docId: Number(context.docId || 0),
				errorMessage: String(context.errorMessage || ''),
				document: Type.isPlainObject(context.document)
					? context.document
					: null,
			};
		},
		messages(): Object
		{
			return this.feature?.messages ?? {};
		},
		// note.ui.document-history owns its own lang now (see that extension's src/messages.js) —
		// VersionTimelineComponent no longer reads from this page's own `messages`.
		historyMessages(): Object
		{
			return createHistoryMessages();
		},
		// [#11 rework] Whether the main editor currently shows a read-only version preview —
		// gates VersionTimelineComponent's active-tile highlight and DocumentHeaderComponent's
		// Edit→Restore morph.
		isPreviewing(): boolean
		{
			return this.previewVersionId > 0;
		},
		isComparing(): boolean
		{
			return this.compare !== null;
		},
		// Either way what is on screen is a past state of the document, not the live one: the header
		// offers no editing and the strip explains what is being shown.
		isReadingVersion(): boolean
		{
			return this.isPreviewing || this.isComparing;
		},
		comparePlateText(): string
		{
			return String(this.historyMessages.historyPlateCompare || '')
				.replace('#FROM#', String(this.compare?.leftLabel || ''))
				.replace('#TO#', String(this.compare?.rightLabel || ''))
			;
		},
		// What the marks of the difference say when pointed at. Both sides name the same version: the
		// one that put the added text in and took the removed text out. In a comparison that is the
		// newer of the chosen two; in a single-version preview, the version being read.
		diffTitles(): Object
		{
			const version = this.isComparing ? String(this.compare?.rightLabel || '') : this.previewVersionLabel;

			return {
				added: String(this.historyMessages.historyDiffAddedIn || '').replace('#DATE#', version),
				removed: String(this.historyMessages.historyDiffRemovedIn || '').replace('#DATE#', version),
			};
		},
		// Everything buildDiffOverlay() needs to say what the editor should overlay: which kind of past
		// state is on screen, whether the switcher is on, and the two candidate diff bases.
		diffOverlayState(): Object
		{
			return {
				isComparing: this.isComparing,
				isPreviewing: this.isPreviewing,
				highlight: this.highlightChanges,
				compareBaseMarkdown: this.compareBaseMarkdown,
				previewBaseMarkdown: this.previewBaseMarkdown,
			};
		},
		// The result of a roll-back is told on the live document, so it waits for the reader to be
		// back on it: while a past version is still on screen, the strip belongs to that version.
		isRestoredShown(): boolean
		{
			return this.restoredLabel !== '' && !this.isReadingVersion;
		},
		hasStatePlate(): boolean
		{
			return this.isReadingVersion || this.isRestoredShown;
		},
		plateKind(): string
		{
			return this.isRestoredShown ? 'restored' : 'version';
		},
		restoredPlateText(): string
		{
			return String(this.historyMessages.historyRestoredFrom || '')
				.replace('#DATE#', this.restoredLabel)
			;
		},
		plateText(): string
		{
			if (this.isRestoredShown)
			{
				return this.restoredPlateText;
			}

			return this.isComparing ? this.comparePlateText : this.previewPlateText;
		},
		// Neither a comparison nor the result of a restore offers anything on the strip: the first is
		// left by unpicking a version in the panel that started it, the second is already the live
		// document and has nothing to leave.
		plateRestoreLabel(): string
		{
			return (this.isComparing || this.isRestoredShown) ? '' : this.previewRestoreLabel;
		},
		plateBackLabel(): string
		{
			return (this.isComparing || this.isRestoredShown)
				? ''
				: String(this.historyMessages.historyBackToCurrent || '')
			;
		},
		// The moment the previewed version was written. The strip and the confirmation dialog both
		// name it, and they must name it the same way.
		previewVersionLabel(): string
		{
			const stamp = Date.parse(this.previewCreatedAt);

			if (Number.isNaN(stamp))
			{
				return '';
			}

			const format = [
				DateTimeFormat.getFormat('LONG_DATE_FORMAT'),
				DateTimeFormat.getFormat('SHORT_TIME_FORMAT'),
			].join(', ');

			return DateTimeFormat.format(format, Math.floor(stamp / 1000));
		},
		previewPlateText(): string
		{
			return String(this.historyMessages.historyPlateVersion || '')
				.replace('#DATE#', this.previewVersionLabel)
			;
		},
		// A reader without the right to edit is offered no restore at all, rather than a dead button;
		// nor is anyone looking at the current version, which there is nothing to restore from.
		previewRestoreLabel(): string
		{
			if (!this.canEdit || this.previewIsCurrent)
			{
				return '';
			}

			return this.previewRestoring ? this.messages.restoringVersion : this.messages.restoreVersion;
		},
		isEditMode(): boolean
		{
			return this.feature?.isEditMode?.() ?? false;
		},
		canEdit(): boolean
		{
			return this.feature?.canEdit?.() ?? false;
		},
		// The mark of a template above its text (AC-028): what the reader is doing with it or that the phone
		// only reads it (ERR-012). In the bin the warning of the bin speaks for it, dates included (ERR-011).
		templateNotice(): string
		{
			if (!this.state.isTemplate || this.isTrashed)
			{
				return '';
			}

			if (this.isMobile)
			{
				return Loc.getMessage('NOTE_EDITOR_TEMPLATE_PHONE_READONLY');
			}

			return Loc.getMessage(this.canEdit ? 'NOTE_EDITOR_TEMPLATE_BANNER' : 'NOTE_EDITOR_TEMPLATE_BANNER_READ');
		},
		// Why finishing the edit session is unavailable while the right to edit is still there - null when
		// it is available. Editing stays open in that state; saving does not.
		saveBlockedReason(): ?string
		{
			return this.feature?.saveBlockedReason?.() ?? null;
		},
		isMobile(): boolean
		{
			return Boolean(this.sidebarState?.isMobile);
		},
		isMobileVersionScreen(): boolean
		{
			return this.isMobile && this.previewVersionId > 0 && !this.historyOpen;
		},
		// notifications_enabled bootstrap flag - gates the subscription bell.
		notificationsEnabled(): boolean
		{
			return Boolean(this.sidebarState?.notificationsEnabled);
		},
		// Which optional features the shortcuts panel may advertise (see its `features` prop).
		enabledHotkeyFeatures(): Array<string>
		{
			return this.diskAttachmentsEnabled ? ['diskAttachments'] : [];
		},
		canEditCollection(): boolean
		{
			return Boolean(this.state.canEditCollection);
		},
		canManagePermissions(): boolean
		{
			return Boolean(this.state.canManagePermissions);
		},
		collectionId(): number
		{
			return Number(this.state.collectionId || 0);
		},
		// The state of the base, not of the document: a live base is opened from the path even when
		// the document lying in it is archived or deleted.
		collectionState(): string
		{
			return String(this.state.collectionState || 'live');
		},
		sharedAccess(): boolean
		{
			return Boolean(this.state.sharedAccess);
		},
		isArchived(): boolean
		{
			return Boolean(this.state.isArchived);
		},
		isTrashed(): boolean
		{
			return Boolean(this.state.isTrashed);
		},
		trashedAt(): string | null
		{
			return this.state.trashedAt ?? null;
		},
		isOrphan(): boolean
		{
			return Boolean(this.state.isOrphan);
		},
		canRestore(): boolean
		{
			return Boolean(this.state.canRestore);
		},
		canHardDelete(): boolean
		{
			return Boolean(this.state.canHardDelete);
		},
		headerDocumentTitle(): string
		{
			return this.feature?.headerDocumentTitle?.() ?? '';
		},
		collectionLabel(): string
		{
			// The public answer of a document names no knowledge base (the only one it can be is the base
			// of the link), so its name is read from the panel, which knows the base of the scope. In the
			// combat circuit the answer carries the name and the panel is not asked.
			if (this.isPublicMode)
			{
				return this.publicCollectionLabel;
			}

			return this.feature?.collectionLabel?.() ?? '';
		},
		// The panel holds what a change of the base in this tab wrote; the answer of the document is the
		// fallback for a base the panel does not list (a document opened through a personal grant).
		collectionEmoji(): string | null
		{
			const collection = this.panelCollection;
			if (collection && 'emoji' in collection)
			{
				return Type.isStringFilled(collection.emoji) ? collection.emoji : null;
			}

			if (this.isPublicMode)
			{
				return null;
			}

			return Type.isStringFilled(this.state.collectionEmoji) ? this.state.collectionEmoji : null;
		},
		panelCollection(): Object | null
		{
			const collections = this.sidebarState?.collections;
			if (!Array.isArray(collections) || collections.length === 0)
			{
				return null;
			}

			const collectionId = Number(this.state.collectionId) || 0;
			const found = collections.find((item) => Number(item?.id) === collectionId) ?? null;

			return this.isPublicMode ? (found ?? collections[0]) : found;
		},
		documentEmoji(): string | null
		{
			return Type.isStringFilled(this.state.emoji) ? this.state.emoji : null;
		},
		publicCollectionLabel(): string
		{
			const collections = this.sidebarState?.collections;
			if (!Array.isArray(collections) || collections.length === 0)
			{
				return '';
			}

			const collectionId = Number(this.state.collectionId) || 0;
			const collection = collections.find((item) => Number(item?.id) === collectionId) ?? collections[0];

			return String(collection?.name ?? '');
		},
		ancestors(): Array
		{
			return Array.isArray(this.state.ancestors) ? this.state.ancestors : [];
		},
		viewMode(): string
		{
			const mode = String(this.routeDocumentContext?.viewMode || '');

			return mode === '' ? 'normal' : mode;
		},
		collaborationParticipants(): Array
		{
			// While disconnected (idle timeout, offline) presence goes stale — we no longer receive
			// updates, so peers may have left without us knowing. Collapse to just self until we
			// reconnect; sync() re-broadcasts join and active peers repopulate the list.
			const remote = (
				Array.isArray(this.state.participants)
				&& this.state.collaborationStatus !== CollaborationStatus.DISCONNECTED
			)
				? this.state.participants
				: [];

			const self = this.state.currentUser || {};
			const selfId = Number(self.id) || 0;

			// Show the current user's own avatar as soon as the document is loaded — even alone,
			// so presence is visible from entry. Without a resolved self, fall back to remote peers.
			if (selfId <= 0)
			{
				return remote;
			}

			// Self is listed first, but rendered beneath peers in the stack (see header z-index).
			return [
				{
					id: selfId,
					name: String(self.name || ''),
					color: String(self.color || '#999999'),
					avatar: (typeof self.avatar === 'string' && self.avatar !== '') ? self.avatar : null,
					mode: this.state.mode === 'edit' ? 'edit' : 'view',
					hasCursor: false,
					isSelf: true,
				},
				...remote,
			];
		},
		// The colleagues reading the document now, for the activity line: the reader is not one of them,
		// a user open in two tabs counts once, and a disconnected page knows nobody.
		presentUsers(): Array<{ id: number, name: string, color: string, avatar: ?string, mode: string }>
		{
			if (
				!Array.isArray(this.state.participants)
				|| this.state.collaborationStatus === CollaborationStatus.DISCONNECTED
			)
			{
				return [];
			}

			const selfId = Number(this.state.currentUser?.id) || 0;
			const seen = new Set();
			const users = [];
			for (const participant of this.state.participants)
			{
				const id = Number(participant?.id) || 0;
				if (id <= 0 || id === selfId || seen.has(id))
				{
					continue;
				}

				seen.add(id);
				users.push({
					id,
					name: String(participant?.name ?? ''),
					color: String(participant?.color || '#999999'),
					avatar: (typeof participant?.avatar === 'string' && participant.avatar !== '') ? participant.avatar : null,
					mode: participant?.mode === 'edit' ? 'edit' : 'view',
				});
			}

			return users;
		},
		// Only the phone draws the presence line, and it changes with who is here, not with every move of
		// their cursors.
		presenceKey(): string
		{
			if (!this.isMobile)
			{
				return '';
			}

			return this.presentUsers.map((user) => `${user.id}:${user.mode}:${user.avatar ?? ''}:${user.name}`).join('\n');
		},
		// Whether the page holds the block at all - the same answer the block gives itself. It is
		// known before any level is read, from the counter of the open context: the text stops
		// stretching to the bottom of the screen right away, and the block does not jump up from
		// the footer once the list arrives.
		hasChildrenBlock(): boolean
		{
			return this.childCount > 0 || this.children.length > 0;
		},
		// The phone keeps only the hint in the text: the file import stays in its "More" menu there.
		startBlockShown(): boolean
		{
			return this.canEdit
				&& this.isEditMode
				&& Boolean(this.state.isTextEmpty)
				&& this.state.isTextOneLine !== false
				&& !this.isMobile
				&& !this.isReadingVersion
				&& !this.isArchived
				&& !this.isTrashed
				&& !this.state.isLoading
				&& !this.state.isTemplate
			;
		},
		// The phone draws the same block as a strip over its edit panel, by the same rule.
		startStripShown(): boolean
		{
			return this.canEdit
				&& this.isEditMode
				&& Boolean(this.state.isTextEmpty)
				&& this.state.isTextOneLine !== false
				&& this.isMobile
				&& !this.isReadingVersion
				&& !this.isArchived
				&& !this.isTrashed
				&& !this.state.isLoading
			;
		},
		startStripActions(): Array<Object>
		{
			return this.startStripShown ? this.startActions : [];
		},
		// Only what the user may do. A nested article needs the right to create in the base and the
		// app to show it in the tree. The import is the one of the dots menu: the window in a browser, the
		// picker of the app inside it.
		startActions(): Array<Object>
		{
			const importInDialog = !NativeFileService.isDeclared();
			const actions = [];
			if (this.templatesEnabled && !this.state.isTemplate)
			{
				actions.push({
					id: 'template',
					icon: Outline.TEMPLATE_PLUS,
					title: Loc.getMessage('NOTE_EDITOR_START_TEMPLATE'),
					run: () => this.startActionsApi.pickTemplate(),
				});
			}

			actions.push({
				id: 'import',
				icon: Outline.IMPORT,
				title: Loc.getMessage('NOTE_EDITOR_START_IMPORT_MSGVER_1'),
				run: importInDialog ? () => this.openImportToArticle() : () => this.importDocumentMarkdown(),
				// Inside the app it stays pressable: the press is told that the previous file is still on its way.
				disabled: importInDialog && Boolean(this.importBusy),
			});

			if (this.canEditCollection && Type.isFunction(this.documentActions?.created))
			{
				actions.push({
					id: 'child',
					icon: Outline.CREATE_FILE,
					title: Loc.getMessage('NOTE_EDITOR_START_CHILD'),
					run: () => this.startActionsApi.createChild(),
				});
			}

			return actions;
		},
		// The state the nested documents are looked for in: a deleted node holds deleted documents,
		// an archived one archived.
		documentState(): string
		{
			if (this.isTrashed)
			{
				return 'trashed';
			}

			return this.isArchived ? 'archived' : 'live';
		},
		childCount(): number
		{
			return Number(this.state.childCount) || 0;
		},
		trashExpiresAt(): string | null
		{
			return this.state.trashExpiresAt ?? null;
		},
		trashedWithCollection(): boolean
		{
			return Boolean(this.state.trashedWithCollection);
		},
		hotkeysButtonLabel(): string
		{
			return Loc.getMessage('NOTE_HOTKEYS_ACTION_HELP_OPEN') || '';
		},
		// A panel of keyboard shortcuts has nothing to offer a phone, and mounting it there costs
		// the page its height: the panel keeps itself collapsed with height:100% + overflow:hidden,
		// and the mobile layout is built on min-height, so the percentage never resolves and the
		// closed panel contributes its full intrinsic height below the document.
		hotkeysAvailable(): boolean
		{
			return !this.isMobile;
		},
		// The way through the document, whatever the mode, the access or the circuit; a past version on
		// screen is not the document the headings come from.
		tocShown(): boolean
		{
			return !this.isMobile && !this.isReadingVersion && !this.tocFailed && Boolean(this.feature);
		},
		// On the phone the contents is a button of the header, not a column: same rule, nothing drawn.
		mobileTocActive(): boolean
		{
			return this.isMobile && !this.isReadingVersion && !this.tocFailed && Boolean(this.feature);
		},
		hasToc(): boolean
		{
			return this.isMobile && this.mobileTocItems.length > 0;
		},
		readingHeaderMessages(): Object
		{
			return {
				...this.messages,
				toc: Loc.getMessage('NOTE_EDITOR_MOBILE_HEADER_TOC'),
				undo: Loc.getMessage('NOTE_EDITOR_TOOLBAR_UNDO'),
				redo: Loc.getMessage('NOTE_EDITOR_TOOLBAR_REDO'),
			};
		},
		// On the phone the buttons of the article go to the header of the shell (or to its row in a
		// browser); null on the wide layout, where the page draws its own header.
		readingHeaderButtons(): ?Array<Object>
		{
			if (!this.isMobile)
			{
				return null;
			}

			const isLoading = Boolean(this.state.isLoading);

			return buildReadingHeaderButtons({
				isLoading,
				isPreviewing: this.isReadingVersion,
				isEditMode: this.isEditMode,
				isArchived: this.isArchived,
				isTrashed: this.isTrashed,
				isPublic: Boolean(this.isPublicMode),
				canShowEdit: canShowEditButton({
					canEdit: this.canEdit,
					isEditMode: this.isEditMode,
					isArchived: this.isArchived,
					isTrashed: this.isTrashed,
				}),
				canShowRestore: canShowRestoreButton({
					isLoading,
					isPreviewing: this.isReadingVersion,
					isArchived: this.isArchived,
					isTrashed: this.isTrashed,
					canRestore: this.canRestore,
					canEditCollection: this.canEditCollection,
				}),
				isSaving: Boolean(this.state.isSaving),
				hasToc: this.hasToc,
				canUndo: Boolean(this.historyState?.canUndo),
				canRedo: Boolean(this.historyState?.canRedo),
			}, this.readingHeaderMessages);
		},
	},
	watch: {
		isMobile(isMobile: boolean): void
		{
			refreshInteractiveBlockOptions(this, isMobile);

			this.pageContextPublisher?.setEnabled(canPublishPageContext(this, isMobile));
			if (this.pageContextDocument)
			{
				this.pageContextPublisher?.publish(this.pageContextDocument);
			}
		},
		// The same page goes from an article to a template and back.
		'state.isTemplate': function(): void
		{
			refreshInteractiveBlockOptions(this, this.isMobile);
		},
		pageContextDocument(doc: Object | null): void
		{
			if (doc)
			{
				this.pageContextPublisher?.publish(doc);
			}
			else
			{
				this.pageContextPublisher?.clear();
			}
		},
		mobileTocActive: {
			immediate: true,
			handler(isActive: boolean): void
			{
				if (isActive)
				{
					this.startMobileToc();
				}
				else
				{
					this.stopMobileToc();
				}
			},
		},
		readingHeaderButtons: {
			immediate: true,
			handler(buttons: ?Array<Object>): void
			{
				applyDocumentShellHeader(this, buttons);
			},
		},
		templatesHeaderShown(): void
		{
			applyDocumentShellHeader(this, this.readingHeaderButtons);
		},
		templatesPreviewHeader(): void
		{
			applyDocumentShellHeader(this, this.readingHeaderButtons);
		},
		presenceKey(): void
		{
			this.feature?.setPresence?.(this.isMobile ? this.presentUsers : []);
		},
		// The editor lives in an app of its own: the strip follows the text there without the article drawn again.
		startStripActions(actions: Array<Object>): void
		{
			this.feature?.setStartActions?.(actions);
		},
		routeContextSyncKey(): void
		{
			// The page outlives the document: the editor host stays in the DOM, so a print being
			// prepared for the previous document is called off here, not by the host leaving.
			this.cancelPrint();
			void this.syncRouteDocumentContext();
		},
		isEditMode(isEditMode: boolean): void
		{
			if (!isEditMode)
			{
				this.dismissImportUndo();
			}
		},
		isReadingVersion(isReadingVersion: boolean): void
		{
			if (isReadingVersion)
			{
				this.cancelPrint();
			}
		},
		// The restore question names the version it was asked about. Another one opened behind it - from
		// the panel, which the keyboard still reaches wherever dialogs do not keep the focus, by the way
		// back or by a comparison - is not what the answer was given for.
		previewVersionId(): void
		{
			this.dismissRestoreQuestion();
		},
		// On the phone a version picked from the list is a screen of its own, and back returns to the list.
		isMobileVersionScreen(isOpen: boolean): void
		{
			if (isOpen)
			{
				this.navigationState?.openLayer(HISTORY_PREVIEW_LAYER, () => this.handleExitPreview());

				return;
			}

			this.navigationState?.closeLayer(HISTORY_PREVIEW_LAYER);
		},
		// The panel is set and unset from half a dozen places (the chip, the X, a rival for the rail,
		// the two-screen swap on mobile), so the registry is reported to from the field itself.
		historyOpen(isOpen)
		{
			if (isOpen)
			{
				this.navigationState?.openLayer(HISTORY_PANEL_LAYER, () => this.closeHistory());

				return;
			}

			this.navigationState?.closeLayer(HISTORY_PANEL_LAYER);
		},
		documentId()
		{
			this.leaveDuplicateSource();
			this.dismissImportQuestion();
			this.dismissImportUndo();
			this.dismissImportRetry();
			this.startActionsApi?.closeImportToArticle();
			this.startActionsApi?.closeTemplates();
			this.importAbort?.abort();
			this.importAbort = null;
			this.importPick?.abort();
			this.importPick = null;
			this.importReading = false;
			this.importBusy = false;
			this.importTurn += 1;
			this.tocFailed = false;
			this.heardFavorite = null;
		},
		'$route.hash'(nextHash)
		{
			const tocJump = this.tocJump?.hash === nextHash ? this.tocJump : null;
			this.tocJump = null;
			if (this.feature && !this.state.isLoading && Type.isStringFilled(nextHash))
			{
				void this.feature.scrollToAnchor(nextHash, { focus: Boolean(tocJump?.focus) });
			}
		},
	},
	mounted()
	{
		// Global hotkey listener lives with the panel's owning component (the panel is editor-only),
		// so it binds/unbinds with the document page. Capture phase mirrors the toolbar's own combo
		// handling and lets the input/popup guard run before the editor consumes the key.
		if (this.hotkeysAvailable)
		{
			document.addEventListener('keydown', this.handleHelpKeydown, true);
		}

		// The event only carries CHANGES, and the chat can already be open before this page
		// exists: opened on the workspace root, then a document is opened from the tree. Without this
		// initial read the floating button would come up unshifted, right on top of the open panel.
		this.railOwner = this.sidebarState?.aiChatOpen === true ? NoteRailOwner.AI_CHAT : null;
		this.onRailOccupancyChanged = (event) => this.handleRailOccupancyChanged(event);
		EventEmitter.subscribe(NoteEvent.RAIL_OCCUPANCY_CHANGED, this.onRailOccupancyChanged);
		this.onFavoriteChanged = (event) => this.handleFavoriteChanged(event);
		EventEmitter.subscribe(NoteEvent.FAVORITE_CHANGED, this.onFavoriteChanged);
		this.unsubscribeIconPicker = EmojiPicker.subscribe((open: boolean) => this.handleIconPickerOpen(open));
		this.printSheet.start();
	},
	beforeUnmount()
	{
		this.isPageUnmounted = true;
		this.pageContextPublisher?.clear();
		if (this.openSheet)
		{
			NoteNativeSheet.close();
		}

		// The page leaves with the panel still open when the route changes: the entry of the registry
		// has to go with it, or the back press would be spent closing a layer that is no longer there.
		this.navigationState?.closeLayer(HISTORY_PANEL_LAYER);
		this.navigationState?.closeLayer(HISTORY_PREVIEW_LAYER);
		this.unsubscribeIconPicker?.();
		this.unsubscribeIconPicker = null;
		this.navigationState?.closeLayer(ICON_PICKER_LAYER);
		this.cancelPrint();
		this.printSheet.stop();
		document.removeEventListener('keydown', this.handleHelpKeydown, true);
		if (this.onRailOccupancyChanged)
		{
			EventEmitter.unsubscribe(NoteEvent.RAIL_OCCUPANCY_CHANGED, this.onRailOccupancyChanged);
			this.onRailOccupancyChanged = null;
		}

		if (this.onFavoriteChanged)
		{
			EventEmitter.unsubscribe(NoteEvent.FAVORITE_CHANGED, this.onFavoriteChanged);
			this.onFavoriteChanged = null;
		}
		this.restoreGeneration += 1;
		this.pendingRestore = null;
		this.clearRestoreWait();
		this.dismissRestoreQuestion();
		this.dismissImportQuestion();
		this.dismissImportUndo();
		this.dismissImportRetry();
		this.startActionsApi?.closeImportToArticle();
		this.startActionsApi?.closeTemplates();
		this.importAbort?.abort();
		this.importAbort = null;
		this.importPick?.abort();
		this.importPick = null;
		this.leaveDuplicateSource();
		this.actionMenuService?.destroy?.();
		this.actionMenuService = null;
		this.tocMenuService?.destroy();
		this.tocMenuService = null;
		this.mobileTocSource?.destroy();
		this.mobileTocSource = null;
		this.unsubscribeHistory?.();
		this.unsubscribeHistory = null;
		this.feature?.destroy?.();
		NoteShellHeader.clear('document');
	},
	methods: {
		async syncRouteDocumentContext(): Promise<void>
		{
			if (!this.feature)
			{
				return;
			}

			// [#11 rework] This component instance persists across document-to-document
			// navigation (the router reuses it for the same route, only `documentId` changes)
			// — local preview state from the PREVIOUS document must not leak into the next
			// one. The editor's own preview state is destroyed for free (applyRouteDocumentContext
			// unmounts/remounts EditorMount), but this page's own bookkeeping needs an explicit reset.
			this.previewVersionId = 0;
			this.previewRowKey = '';
			this.previewMeta = null;
			this.previewRestoring = false;
			// A comparison read on the previous document is not a state of this one either.
			this.compare = null;
			this.compareMarkdown = '';
			this.compareBaseMarkdown = '';
			this.restoreGeneration += 1;
			this.pendingRestore = null;
			this.clearRestoreWait();
			this.dismissRestoreQuestion();
			// The result of a restore belongs to the document it happened on.
			this.restoredLabel = '';
			this.previewBaseMarkdown = '';
			this.previewMarkdown = '';

			await this.feature.applyRouteDocumentContext(this.routeDocumentContext);

			if (String(this.routeDocumentContext?.status || '') === 'ready' && this.$route?.hash)
			{
				void this.feature.scrollToAnchor(this.$route.hash);
			}
		},
		enterEditMode(): void
		{
			// The plate lives until the reader's first move on the document, and editing is one.
			this.restoredLabel = '';
			if (this.feature)
			{
				void this.feature.enterEditMode();
			}
		},
		finishEdit(): void
		{
			if (this.feature)
			{
				void this.feature.finishEdit();
			}
		},
		scrollToParticipant(userId: number): void
		{
			this.feature?.scrollToParticipant?.(userId);
		},
		// Claim the rail for one of our two panels.
		announceRail(owner: string): void
		{
			EventEmitter.emit(NoteEvent.RAIL_OCCUPANCY_CHANGED, new BaseEvent({ data: { owner } }));
		},
		/**
		 * Announce the rail as free — but only if we are still its owner. A panel that closed because
		 * someone else walked in must stay silent: its `null` would erase the claim just made, and the
		 * new occupant would be left with the shift of the floating button reset under it.
		 */
		releaseRail(owner: string): void
		{
			if (this.railOwner !== owner)
			{
				return;
			}

			this.announceRail(null);
		},
		handleRailOccupancyChanged(event: Object): void
		{
			const owner = event?.getData()?.owner ?? null;
			this.railOwner = owner;

			if (owner !== NoteRailOwner.AI_CHAT)
			{
				return;
			}

			// Yield the rail without announcing anything: the chat has already claimed it. Closing
			// happens through the fields directly rather than through closeHistory/closeHotkeys — those
			// two also move focus, which belongs to an explicit close by the user, not to being
			// displaced.
			if (this.historyOpen)
			{
				this.historyOpen = false;
				this.exitPreview();
				this.exitCompare();
			}
			this.hotkeysOpen = false;
			this.hotkeysFocusOrigin = null;
		},
		openHistory(): void
		{
			// The history sidebar and the hotkeys panel share the single right-hand rail — opening
			// one closes the other.
			this.hotkeysOpen = false;
			this.historyOpen = true;
			// Claim the rail: the chat, the third resident, collapses on this.
			this.announceRail(NoteRailOwner.HISTORY);
		},
		// Reuses the mention-chip navigation contract (open-link.js): native user card in the
		// mobile app, a new tab on desktop. Handed down to the history sidebar's avatar stacks.
		openUserProfile(userId: number): void
		{
			const id = Number(userId);
			if (!Number.isInteger(id) || id <= 0)
			{
				return;
			}

			openLinkNative(`/company/personal/user/${id}/`);
		},
		closeHistory(): void
		{
			this.historyOpen = false;
			// Closing the sidebar leaves whichever
			// past state was on screen.
			this.exitPreview();
			this.exitCompare();
			this.releaseRail(NoteRailOwner.HISTORY);
		},
		// [#3] The chip's own toggle: open when closed, close (same as the X button) when already open.
		toggleHistory(): void
		{
			if (this.historyOpen)
			{
				this.closeHistory();

				return;
			}

			this.openHistory();
		},
		// SC-002/SC-003: the hotkeys help panel. Opening it closes the history sidebar (shared rail).
		openHotkeys(): void
		{
			this.historyOpen = false;
			this.exitPreview();
			this.exitCompare();
			this.hotkeysOpen = true;
			// The hotkeys panel is a rail resident too - without this claim it and the chat
			// could be expanded at the same time, squeezing the document with two columns.
			this.announceRail(NoteRailOwner.HOTKEYS);
			// Remember where focus came from: the global shortcut can fire from anywhere on the page, and
			// the FAB is not always the right place to come back to (it is absent on mobile entirely).
			const active = this.$el?.ownerDocument?.activeElement;
			this.hotkeysFocusOrigin = active?.closest?.('.note-hotkeys-panel') ? null : (active ?? null);
			// The FAB turns visibility:hidden while the panel is open, so keyboard focus would land on
			// body. Move it into the panel (the close button is the first stop) — a keyboard anchor from
			// which Escape and Tab work naturally. openHistory() clears hotkeysOpen directly, not via
			// closeHotkeys(), so this focus dance only runs on a genuine open of the hotkeys panel.
			this.$nextTick(() => {
				this.$el?.ownerDocument?.querySelector?.('.note-hotkeys-panel__close')?.focus?.();
			});
		},
		closeHotkeys(): void
		{
			this.hotkeysOpen = false;
			this.releaseRail(NoteRailOwner.HOTKEYS);
			// Give focus back so a keyboard user isn't dropped on body while the close button they were
			// standing on turns inert: the element that opened the panel first, the FAB as a fallback.
			// Only reached on an explicit close (Escape, the close button, or toggling the FAB), never
			// when history takes over the rail.
			const origin = this.hotkeysFocusOrigin;
			this.hotkeysFocusOrigin = null;
			this.$nextTick(() => {
				// An origin that the history panel took with it when it closed sits in an inert
				// subtree, and focus() on it is silently ignored - so ask the document where the
				// focus actually landed before settling for it.
				if (origin?.isConnected && Type.isFunction(origin.focus))
				{
					origin.focus();

					if (this.$el?.ownerDocument?.activeElement === origin)
					{
						return;
					}
				}

				this.$refs.hotkeysFab?.focus?.();
			});
		},
		toggleHotkeys(): void
		{
			if (this.hotkeysOpen)
			{
				this.closeHotkeys();

				return;
			}

			this.openHotkeys();
		},
		// Open the hotkeys panel on ?/Cmd+/ (Ctrl+/ off macOS), and close it (or the history
		// sidebar) on Escape. Skip while typing (input/textarea/contenteditable) or inside an open
		// popup so the combo never swallows a form/editor keystroke.
		handleHelpKeydown(event: KeyboardEvent): void
		{
			if (event.key === 'Escape' && this.hotkeysOpen)
			{
				event.preventDefault();
				this.closeHotkeys();

				return;
			}

			if (!this.isHelpCombo(event))
			{
				return;
			}

			const target = event.target;
			if (
				target
				&& (
					target.tagName === 'INPUT'
					|| target.tagName === 'TEXTAREA'
					|| target.isContentEditable === true
					|| (Type.isFunction(target.closest) && target.closest('.popup-window'))
				)
			)
			{
				return;
			}

			event.preventDefault();
			this.toggleHotkeys();
		},
		isHelpCombo(event: KeyboardEvent): boolean
		{
			const bare = event.key === '?' && !(event.ctrlKey || event.metaKey || event.altKey);
			const slash = event.key === '/'
				&& (Browser.isMac() ? event.metaKey : event.ctrlKey)
				&& !event.altKey;

			return bare || slash;
		},
		// [#11/#12/NEW-A rework] Clicking a restorable tile in VersionTimelineComponent lands
		// here (see version-timeline.js's `preview` emit). A second click on the SAME tile is the
		// explicit "exit preview" path handled by VersionTimelineComponent's own highlight — it
		// keeps emitting `preview` for that tile, so toggle off here when the id repeats.
		async handleVersionPreview({ versionId, item }: { versionId: number, item: Object }): Promise<void>
		{
			const id = Number(versionId);
			if (!Number.isInteger(id) || id <= 0)
			{
				return;
			}

			const rowKey = typeof item?.key === 'string' ? item.key : '';
			const isSamePress = isSamePreviewPress({
				previewVersionId: this.previewVersionId,
				previewRowKey: this.previewRowKey,
				versionId: id,
				rowKey,
			});

			// [mobile two-screen swap] The history overlay is full-screen on mobile, covering the
			// editor preview and the header Restore button. Tapping a version leaves the list for the
			// preview screen (hide overlay, keep preview alive → editor shows it, header shows
			// Restore). Re-tapping the currently-previewed tile just re-reveals it; NO toggle-off
			// here (that would strand the user with the preview gone and no way back to the tile).
			if (this.isMobile)
			{
				this.historyOpen = false;
				if (isSamePress)
				{
					return;
				}
			}
			else if (isSamePress)
			{
				this.exitPreview();

				return;
			}

			// One version on screen replaces two.
			this.exitCompare();
			// Opening a version is a move on the document, and the result of the last restore
			// stops being the news.
			this.restoredLabel = '';

			this.previewVersionId = id;
			this.previewRowKey = rowKey;
			this.previewCreatedAt = typeof item?.createdAt === 'string' ? item.createdAt : '';
			this.previewMarkdown = '';
			this.previewFiles = null;
			this.previewMeta = {
				authors: Array.isArray(item?.authors) ? item.authors : [],
				time: this.previewCreatedAt,
			};
			this.feature?.showVersionPreview({ loading: true, meta: this.previewMeta });

			try
			{
				const version = await HistoryApi.getVersion({ documentId: this.documentId, versionId: id });
				// Stale-response guard: the user may have exited or switched to another version
				// while this request was in flight.
				if (this.previewVersionId !== id)
				{
					return;
				}

				this.previewMarkdown = String(version?.markdown ?? '');
				// N-1 snapshot for the diff base, delivered with the version body.
				this.previewBaseMarkdown = String(version?.previousMarkdown ?? '');
				this.previewFiles = Type.isPlainObject(version?.files) ? version.files : null;
				this.feature?.showVersionPreview({
					loading: false,
					markdown: this.previewMarkdown,
					...buildDiffOverlay(this.diffOverlayState),
					diffTitles: this.diffTitles,
					files: this.previewFiles,
				});
			}
			catch (error)
			{
				if (this.previewVersionId !== id)
				{
					return;
				}

				this.feature?.showVersionPreview({ loading: false, error: true });
				showErrorToast(error?.message || this.historyMessages.historyPreviewLoadError);
			}
		},
		// Reading two versions against each other. The pair is read in one action so the two sides
		// cannot disagree, and it is drawn by the same pipeline a single version goes through - the
		// content of a version reaches the DOM only that way.
		async handleCompare(pair: Object): Promise<void>
		{
			const left = Number(pair?.left);
			const right = Number(pair?.right);
			if (!Number.isInteger(left) || left <= 0 || !Number.isInteger(right) || right <= 0)
			{
				return;
			}

			// A running restore keeps its version on screen until it is over, and then takes it away
			// together with whatever was drawn over it: a pair chosen meanwhile would be left chosen with
			// nothing shown. The panel is asked to drop it instead.
			if (this.previewRestoring)
			{
				this.$refs?.versionTimeline?.resetSelection?.();

				return;
			}

			this.exitPreview();
			// A comparison is a move on the document too.
			this.restoredLabel = '';
			this.compare = {
				left,
				right,
				leftLabel: String(pair?.leftLabel || ''),
				rightLabel: String(pair?.rightLabel || ''),
			};
			// A pair is chosen in order to see what differs, so the switcher goes on by itself rather
			// than making the reader ask twice. From here it governs the comparison like any other
			// read state - turning it off shows the newer version plainly.
			this.highlightChanges = true;
			this.feature?.showVersionPreview({ loading: true });

			try
			{
				const response = await HistoryApi.compareVersions({
					documentId: this.documentId,
					leftVersionId: left,
					rightVersionId: right,
				});

				// Stale-response guard: the choice may have changed while this request was in flight.
				if (this.compare?.left !== left || this.compare?.right !== right)
				{
					return;
				}

				this.compareMarkdown = String(response?.right?.markdown ?? '');
				this.compareBaseMarkdown = String(response?.left?.markdown ?? '');
				this.feature?.showVersionPreview({
					loading: false,
					markdown: this.compareMarkdown,
					...buildDiffOverlay(this.diffOverlayState),
					diffTitles: this.diffTitles,
				});
			}
			catch (error)
			{
				// A failure of a pair the reader has already left is not news about what is on screen.
				if (this.compare?.left !== left || this.compare?.right !== right)
				{
					return;
				}

				showErrorToast(error?.message || this.historyMessages.historyCompareLoadError);
				this.exitCompare();
			}
		},
		// The panel dropped the pair - or asked us to, after we told it the pair could not be read.
		handleCompareReset(): void
		{
			this.exitCompare();
		},
		exitCompare(): void
		{
			if (this.compare === null)
			{
				return;
			}

			this.compare = null;
			this.compareMarkdown = '';
			this.compareBaseMarkdown = '';
			this.feature?.hideVersionPreview();
		},
		// There is no way out of a version while its restore is running: the document is
		// about to change under the reader, and leaving now would hide the result they asked for. The
		// controls that offer the way out are disabled to match; this is the guard behind them.
		exitPreview(): void
		{
			if (this.previewVersionId === 0 || this.previewRestoring)
			{
				return;
			}

			this.previewVersionId = 0;
			this.previewRowKey = '';
			this.previewCreatedAt = '';
			this.previewMeta = null;
			this.previewBaseMarkdown = '';
			this.previewMarkdown = '';
			this.previewFiles = null;
			this.feature?.hideVersionPreview();
		},
		// The arrow of the header is one more way back: on the version screen it leaves the version first, as
		// the back of the system does through the layer of that screen; leaving it closes the layer itself.
		handleReadingBack(): void
		{
			if (this.isMobileVersionScreen)
			{
				this.handleExitPreview();

				return;
			}

			this.noteReadingBack?.();
		},
		// Back on the version screen of the phone returns to the list and keeps the version, so its row stays
		// marked; the article itself is reached by closing the list.
		handleExitPreview(): void
		{
			// Blocked while the restore runs, like every other way off this screen.
			if (this.previewRestoring)
			{
				this.navigationState?.openLayer(HISTORY_PREVIEW_LAYER, () => this.handleExitPreview());

				return;
			}

			this.openHistory();
		},
		// "Back to current" on the strip: the strip loses that button together with the state it belongs
		// to, so the focus is moved on before it falls onto <body>.
		backToCurrent(): void
		{
			const versionId = this.previewVersionId;
			const rowKey = this.previewRowKey;
			const movesFocus = this.holdsPlateFocus();

			this.exitPreview();

			if (movesFocus && this.previewVersionId === 0)
			{
				this.focusAfterPreview(versionId, rowKey);
			}
		},
		// Whether the focus stands on the strip, or has already fallen off it onto <body> - the cases in
		// which the page, not the reader, decides where it goes next. A focus the reader has taken
		// elsewhere meanwhile stays where it is.
		holdsPlateFocus(): boolean
		{
			if (FocusNavigator.isFocusLost(this.$el))
			{
				return true;
			}

			const plate = this.$refs?.statePlate?.$el;
			const active = FocusNavigator.getActiveElement(this.$el);

			return plate instanceof HTMLElement && active !== null && plate.contains(active);
		},
		// The restore failed and the version stays on screen: the focus goes back to the button that
		// started it, unless the reader has taken it elsewhere.
		refocusRestoreAfterFailure(): void
		{
			this.$nextTick(() => {
				if (FocusNavigator.isFocusLost(this.$el))
				{
					this.$refs?.statePlate?.focusRestore?.();
				}
			});
		},
		// After a version leaves the screen the focus goes to the row it was opened from in the open
		// panel - or another row of that version - and, without the panel (or the row), to the document.
		focusAfterPreview(versionId: number, rowKey: string = ''): void
		{
			this.$nextTick(() => {
				if (this.historyOpen && this.$refs?.versionTimeline?.focusVersion?.(versionId, rowKey) === true)
				{
					return;
				}

				const content = this.$el?.querySelector?.('.note-editor-document-content');
				if (content)
				{
					FocusNavigator.focusContainer(content, { preventScroll: true });
				}
			});
		},
		// [version-diff] Timeline checkbox flip. Re-pushes only the diff fields to the preview
		// (merge-updatable — the loaded body stays put); the N-1 base was already fetched with
		// the version, so no second request is needed.
		handleToggleDiff(value: boolean): void
		{
			this.highlightChanges = Boolean(value);

			const overlay = buildDiffOverlay(this.diffOverlayState);
			if (overlay === null)
			{
				return;
			}

			this.feature?.showVersionPreview({
				...overlay,
				diffTitles: this.diffTitles,
			});
		},
		// The shape of the attempt - compaction, one retry on a patch that landed in the gap - is in restore-flow.js;
		// what belongs here is which document and which version it is done on.
		// `operationId` is the claim this tab made before asking (restorePreviewedVersion): the same value
		// on the retry, because both attempts are the same operation as far as the tab is concerned - the
		// first one wrote nothing.
		async attemptRestore(versionId: number, operationId: ?string = null): Promise<Object>
		{
			const compactBeforeRestore = this.feature?.compactBeforeRestore;

			return runRestoreAttempt({
				compact: async () => {
					if (typeof compactBeforeRestore === 'function')
					{
						await compactBeforeRestore();
					}
				},
				restore: () => HistoryApi.restoreVersion({ documentId: this.documentId, versionId, operationId }),
			});
		},
		// Nothing is restored without an answer to the question: the roll-back rewrites what everyone
		// sees, and the dialog names the version so the reader confirms the one they meant. Saying no
		// leaves the preview exactly as it was.
		async confirmRestore(): Promise<void>
		{
			if (!this.canEdit || this.previewVersionId === 0 || this.previewRestoring)
			{
				return;
			}

			// The dialog does not promise to hand the focus back: whether it traps and returns the focus is
			// a portal-wide setting. Without that the focus would be left on <body> by a cancelled dialog.
			const opener = FocusNavigator.getActiveElement(this.$el);
			const generation = this.restoreGeneration;
			this.dismissRestoreQuestion();
			const question = new AbortController();
			this.restoreQuestion = question;
			// The question sits over the preview: a press of "back" answers it with a no, the preview stays.
			this.navigationState?.openLayer(RESTORE_QUESTION_LAYER, () => question.abort());
			const confirmed = await askToRestoreVersion({
				title: String(this.historyMessages.historyRestoreDialogTitle || '')
					.replace('#DATE#', this.previewVersionLabel),
				text: this.historyMessages.historyRestoreDialogText,
				cancel: this.historyMessages.historyRestoreDialogCancel,
				confirm: this.historyMessages.historyRestoreDialogConfirm,
				close: this.historyMessages.historyClose,
			}, question.signal);

			if (this.restoreQuestion === question)
			{
				this.restoreQuestion = null;
				this.navigationState?.closeLayer(RESTORE_QUESTION_LAYER);
			}

			// The page has moved on to another document, or left, while the question was open.
			if (generation !== this.restoreGeneration)
			{
				return;
			}

			if (confirmed)
			{
				await this.restorePreviewedVersion();

				return;
			}

			if (opener?.isConnected === true && FocusNavigator.isFocusLost(this.$el))
			{
				FocusNavigator.restoreFocus(opener, { preventScroll: true });
			}
		},
		// The question asked about one document is not an answer on another one, nor after the page is gone.
		dismissRestoreQuestion(): void
		{
			const question = this.restoreQuestion;
			this.restoreQuestion = null;
			this.navigationState?.closeLayer(RESTORE_QUESTION_LAYER);
			question?.abort();
		},
		async restorePreviewedVersion(): Promise<void>
		{
			if (!this.canEdit || this.previewVersionId === 0 || this.previewRestoring)
			{
				return;
			}

			this.previewRestoring = true;
			// The restore comes back as a documentContentOverwritten push, which an open edit session
			// otherwise treats as a rewrite from outside and refuses to apply over the local text. Here
			// the replacement is exactly what the user asked for, so the tab says so in advance - and
			// names the operation, so only the rebuild reporting THIS restore is taken for the answer.
			const pending = {
				generation: this.restoreGeneration,
				documentId: Number(this.documentId),
				versionId: this.previewVersionId,
				label: this.previewVersionLabel,
				operationId: this.feature?.expectContentOverwrite?.() ?? null,
				refreshed: false,
				answered: false,
			};
			this.pendingRestore = pending;

			let answer = null;
			try
			{
				answer = await this.attemptRestore(pending.versionId, pending.operationId);
			}
			catch (error)
			{
				if (!this.isRunningRestore(pending))
				{
					return;
				}

				this.pendingRestore = null;
				this.previewRestoring = false;
				// No push is coming, so the claim has to go - left behind it would let the next rewrite
				// from outside overwrite an open edit session's text.
				this.feature?.cancelExpectedContentOverwrite?.();
				showErrorToast(error?.message || this.historyMessages.historyRestoreError);
				this.refocusRestoreAfterFailure();

				return;
			}

			// The page left the document while the action ran: its answer is about a document no longer
			// on screen, and nothing is told or read on its behalf.
			if (!this.isRunningRestore(pending))
			{
				return;
			}

			pending.answered = true;
			if (answer?.contentPushed === true)
			{
				// The push can be faster than the answer to the request that caused it.
				if (pending.refreshed)
				{
					this.settleRestore(pending, true);

					return;
				}

				this.startRestoreWait(pending);

				return;
			}

			// Nothing is coming over pull - a document that was not collaborative is not demoted, and no
			// push is sent for it. The text is read back instead, and the claim goes: no push will spend it.
			this.feature?.cancelExpectedContentOverwrite?.();
			await this.rereadAfterRestore(pending);
		},
		isRunningRestore(pending: Object): boolean
		{
			return this.pendingRestore === pending && this.restoreGeneration === pending.generation;
		},
		// The content under the editor has actually changed - an overwrite landed and the editor was
		// rebuilt from the server's copy, or a claim was settled by newer text. Only the rebuild that
		// names this restore's operation on its document finishes it: a foreign one, landing during the
		// wait, has not brought back the version the reader asked for.
		handleContentRefreshed(info: ?Object = null): void
		{
			const pending = this.pendingRestore;
			if (
				pending !== null
				&& Number(info?.documentId) === pending.documentId
				&& Type.isStringFilled(info?.operationId)
				&& info.operationId === pending.operationId
			)
			{
				if (pending.answered)
				{
					this.settleRestore(pending, true);
				}
				else
				{
					pending.refreshed = true;
				}
			}

			this.repaintReadState();
		},
		// The push did not come, or none was sent: the document is read again. A late push and this read
		// cannot both rebuild the editor - the feature runs them one after the other, and whichever comes
		// second finds the operation handled.
		async rereadAfterRestore(pending: Object): Promise<void>
		{
			let shown = false;
			try
			{
				shown = (await this.feature?.reloadContentAfterRestore?.(pending.operationId)) === true;
			}
			catch
			{
				shown = false;
			}

			if (this.isRunningRestore(pending))
			{
				this.settleRestore(pending, shown);
			}
		},
		// The restore is over only here, once per restore: either what is on screen is the restored
		// document and the plate can say so, or the text could not be read back and the reader is told
		// the restore did not come through.
		settleRestore(pending: Object, shown: boolean): void
		{
			if (!this.isRunningRestore(pending))
			{
				return;
			}

			this.pendingRestore = null;
			this.clearRestoreWait();
			this.previewRestoring = false;

			if (!shown)
			{
				this.feature?.cancelExpectedContentOverwrite?.();
				showErrorToast(this.historyMessages.historyRestoreError);
				this.refocusRestoreAfterFailure();

				return;
			}

			if (!restoreLeavesPreview(pending.versionId, this.previewVersionId))
			{
				// The reader opened another version while the restore ran. That version is a later
				// choice than the restore and stays on screen; the result of the restore is not the news
				// any more, so it gets no plate either.
				return;
			}

			const movesFocus = this.holdsPlateFocus();
			const rowKey = this.previewRowKey;

			this.exitPreview();
			this.restoredLabel = pending.label;

			// The restore button the reader pressed is gone with the preview it belonged to.
			if (movesFocus)
			{
				this.focusAfterPreview(pending.versionId, rowKey);
			}
		},
		// A past state on screen lives in the editor's own Vue app, which an overwrite tears down and
		// builds again. Without painting it back, the strip would keep naming a version whose text is
		// gone from under it.
		repaintReadState(): void
		{
			if (this.isComparing)
			{
				this.feature?.showVersionPreview({
					loading: false,
					markdown: this.compareMarkdown,
					...buildDiffOverlay(this.diffOverlayState),
					diffTitles: this.diffTitles,
				});

				return;
			}

			if (this.isPreviewing && this.previewMarkdown !== '')
			{
				this.feature?.showVersionPreview({
					loading: false,
					markdown: this.previewMarkdown,
					meta: this.previewMeta,
					...buildDiffOverlay(this.diffOverlayState),
					diffTitles: this.diffTitles,
					files: this.previewFiles,
				});
			}
		},
		// A push that was sent can still be lost. When the wait runs out the document is read again
		// rather than the restore taken for done.
		startRestoreWait(pending: Object): void
		{
			this.clearRestoreWait();
			this.restoreWaitTimer = setTimeout(() => {
				this.restoreWaitTimer = null;
				if (this.isRunningRestore(pending))
				{
					void this.rereadAfterRestore(pending);
				}
			}, RESTORE_CONTENT_WAIT_MS);
		},
		clearRestoreWait(): void
		{
			if (this.restoreWaitTimer !== null)
			{
				clearTimeout(this.restoreWaitTimer);
				this.restoreWaitTimer = null;
			}
		},
		openChildDocument(child: Object): void
		{
			// Navigation to another document from within the editor.
			NoteAnalytics.documentViewed('document');
			this.$router.push({ name: 'document', params: { id: child.id } });
		},
		openAncestorDocument(documentId: number): void
		{
			const id = Number(documentId);
			if (!Number.isInteger(id) || id <= 0 || id === Number(this.documentId))
			{
				return;
			}

			// Breadcrumb navigation to another (ancestor) document from within the editor.
			NoteAnalytics.documentViewed('document');
			this.openCrumb({ name: 'document', params: { id } });
		},
		openCollection(collectionId: number): void
		{
			const id = Number(collectionId);
			if (!Number.isInteger(id) || id <= 0)
			{
				return;
			}

			NoteAnalytics.collectionViewed('context_menu');
			this.openCrumb({ name: 'workspace', params: { id } });
		},
		// The tree in place of the article: its row is highlighted, and the back leads to the article again.
		openTree(documentId: number): void
		{
			const id = Number(documentId);
			if (!Number.isInteger(id) || id <= 0)
			{
				return;
			}

			this.$router.push({ name: 'tree', query: { doc: String(id) } });
		},
		openRoot(routeName: string): void
		{
			if (typeof routeName !== 'string' || routeName === '')
			{
				return;
			}

			if (routeName === 'templates')
			{
				requestTemplates();

				return;
			}

			this.openCrumb({ name: routeName });
		},
		// A crumb opens its page the way it does in reading. Out of the edit inside the app, the shell opens it
		// as a screen of its own over this one: "←" comes back to the edit as it was, its history of undo with it.
		openCrumb(location: Object): void
		{
			if (this.isEditMode && NoteMobileBridgeContext.get())
			{
				const { path } = this.$router.resolve(location);
				NoteMobileBridge.send(NoteBridgeEvent.LINK_OPEN, { url: `/note${path}` });

				return;
			}

			this.$router.push(location);
		},
		handleRemoteHardDelete(mode: string): void
		{
			const allowedModes = ['recyclebin', 'archive', 'home'];
			const target = allowedModes.includes(mode) ? mode : 'home';
			this.$router.replace({ name: target });
		},
		handleAccessRevoked(): void
		{
			this.$router.replace({ name: 'home' });
		},
		subscribeTocHeadings(listener: Function): () => void
		{
			return this.feature?.subscribeHeadings?.(listener) ?? (() => {});
		},
		getTocEditorRoot(): ?HTMLElement
		{
			return this.feature?.getEditorRoot?.() ?? null;
		},
		startMobileToc(): void
		{
			if (this.mobileTocSource)
			{
				return;
			}

			this.mobileTocSource = createMobileTocSource({
				subscribeHeadings: (listener) => this.subscribeTocHeadings(listener),
				getEditorRoot: () => this.getTocEditorRoot(),
				onChange: (items, current) => {
					this.mobileTocItems = items;
					this.mobileTocCurrent = current;
				},
			});
		},
		stopMobileToc(): void
		{
			this.mobileTocSource?.destroy();
			this.mobileTocSource = null;
			this.mobileTocItems = [];
			this.mobileTocCurrent = -1;
		},
		getTocEditorState(): ?Object
		{
			return this.feature?.getEditorState?.() ?? null;
		},
		getTocNodeDom(pos: number): ?HTMLElement
		{
			return this.feature?.getEditorNodeDom?.(pos) ?? null;
		},
		// As a link to a section: the hash is replaced, not pushed, and a second press on the same section
		// scrolls to it again. Chosen from the keyboard, the section's heading takes the focus.
		openTocSection(slug: string, options: { focus?: boolean } = {}): void
		{
			const nextHash = `#${slug}`;
			const focus = Boolean(options?.focus);
			this.tocJump = { hash: nextHash, focus };
			this.$router.replace({ hash: nextHash }).catch(() => {});
			if (this.$route.hash === nextHash)
			{
				this.tocJump = null;
				void this.feature?.scrollToAnchor(slug, { focus });
			}
		},
		handleOpenInternalLink(payload: Object): mixed
		{
			if (!payload)
			{
				return;
			}

			if (payload.type === 'anchor')
			{
				const anchorHash = String(payload.hash || '').trim();
				if (anchorHash === '')
				{
					return;
				}

				// When the hash actually changes, the `$route.hash` watcher runs
				// scrollToAnchor - calling it here too would double every jump
				// (two DOM passes, two pinning sessions). Scroll directly only
				// when the hash is unchanged and the watcher won't fire.
				const nextHash = `#${anchorHash}`;
				this.$router.replace({ hash: nextHash }).catch(() => {});
				if (this.$route.hash === nextHash)
				{
					void this.feature?.scrollToAnchor(anchorHash);
				}

				return;
			}

			if (payload.type === 'collection')
			{
				// Same in-place navigation as openCollection() (child-document collection links):
				// workspace is a flat list page, no heading-anchor scroll semantics, so hash is ignored.
				const id = Number(payload.id);
				if (!Number.isInteger(id) || id <= 0)
				{
					return;
				}

				this.$router.push({ name: 'workspace', params: { id } });

				return;
			}

			if (payload.type !== 'document')
			{
				return;
			}

			const id = Number(payload.id);
			if (!Number.isInteger(id) || id <= 0)
			{
				return;
			}

			const rawHash = String(payload.hash || '').trim();
			const hash = rawHash.startsWith('#') ? rawHash.slice(1) : rawHash;

			if (Number(this.documentId) === id)
			{
				if (hash !== '')
				{
					const nextHash = `#${hash}`;
					this.$router.replace({ hash: nextHash }).catch(() => {});
					if (this.$route.hash === nextHash)
					{
						void this.feature?.scrollToAnchor(hash);
					}
				}

				return;
			}

			if (!Type.isFunction(this.documentActions?.openInternalDocument))
			{
				return 'rejected';
			}

			return this.documentActions.openInternalDocument({
				id,
				hash,
				origin: payload.origin === 'keyboard' ? 'keyboard' : 'pointer',
			});
		},
		buildDocumentLink(): string
		{
			const id = Number(this.documentId);
			if (!Number.isInteger(id) || id <= 0)
			{
				return '';
			}

			return buildInternalDocumentUrl(id, { absolute: true, base: String(this.noteRouterBase || '/note/') });
		},
		async copyDocumentLink(): Promise<void>
		{
			const url = this.buildDocumentLink();
			if (!url)
			{
				return;
			}

			const success = await copyTextToClipboard(url);
			NoteAnalytics.documentLinkCopied(Boolean(success));
			if (success)
			{
				notify({
					content: this.messages.copyLinkDone,
					position: 'top-right',
				});
			}
		},
		async copyDocumentMarkdown(): Promise<void>
		{
			const markdown = this.feature?.getEditorMarkdown?.();
			if (!Type.isString(markdown))
			{
				notifyError({
					content: this.messages.unavailable,
					position: 'top-right',
				});

				return;
			}

			if (await copyTextToClipboard(markdown))
			{
				notify({
					content: this.messages.copyMarkdownDone,
					position: 'top-right',
				});
			}
		},
		async printDocument(trigger: ?HTMLElement): Promise<void>
		{
			if (this.printOperation || this.isReadingVersion || this.isMobile)
			{
				return;
			}

			// Without the focus trap of the menu the item taken leaves the focus on the body for the whole preparation,
			// and the browser dialog takes it away; the reader stays on the button they started from.
			const returnFocus = () => {
				if (document.activeElement === document.body && trigger?.isConnected)
				{
					trigger.focus();
				}
			};
			returnFocus();

			this.printOperationCount += 1;
			const operation = { id: this.printOperationCount, controller: new AbortController() };
			const balloonId = `${PRINT_PREPARING_BALLOON_ID}-${operation.id}`;
			this.printOperation = operation;

			// A print code that failed to load leaves the page as it was; the next print asks for it again.
			const io = await loadDocumentIo().catch(() => null);
			await io?.print({
				root: document.getElementById(this.state.editorMountId),
				signal: operation.controller.signal,
				onPreparing: () => {
					notify({
						id: balloonId,
						content: this.messages.printPreparing,
						position: 'top-right',
						autoHideDelay: PRINT_PREPARE_TIMEOUT_MS,
					});
				},
				onPrepared: () => {
					BX.UI?.Notification?.Center?.getBalloonById(balloonId)?.close();
				},
				print: () => {
					this.printSheet.build();
					window.print();
				},
			});

			if (this.printOperation === operation)
			{
				this.printOperation = null;
			}

			// Whatever the outcome; leaving the article detaches the button.
			returnFocus();
		},
		cancelPrint(): void
		{
			this.printOperation?.controller.abort();
			this.printOperation = null;
		},
		resolveImportMarkdownErrorMessage(error: Object): string
		{
			switch (error?.code)
			{
				case ImportMdErrorCode.INVALID_EXTENSION:
					return Loc.getMessage('NOTE_EDITOR_DOCUMENT_IMPORT_MD_ERR_EXTENSION_MSGVER_1', {
						'#FORMAT#': articleImportLabel(),
					});
				case ImportMdErrorCode.FILE_TOO_LARGE:
					return Loc.getMessage('NOTE_EDITOR_DOCUMENT_IMPORT_MD_ERR_TOO_LARGE_MSGVER_1', {
						'#SIZE#': importLimitMegabytes(error.limitBytes),
					});
				case ImportMdErrorCode.TOO_MANY_ROWS:
					return Loc.getMessage('NOTE_EDITOR_IMPORT_ERR_TOO_MANY_ROWS', {
						'#MAX#': String(error.limitRows),
					});
				case ImportMdErrorCode.TOO_MANY_CELLS:
					return Loc.getMessage('NOTE_EDITOR_IMPORT_ERR_TOO_MANY_CELLS', {
						'#MAX#': String(error.limitCells),
					});
				case ImportMdErrorCode.RESULT_TOO_LARGE:
					return Loc.getMessage('NOTE_EDITOR_IMPORT_ERR_RESULT_TOO_LARGE', {
						'#SIZE#': importLimitMegabytes(error.limitBytes),
					});
				case ImportMdErrorCode.DAMAGED:
					return Loc.getMessage('NOTE_EDITOR_IMPORT_ERR_DAMAGED');
				case ImportMdErrorCode.PASSWORD:
					return Loc.getMessage('NOTE_EDITOR_IMPORT_ERR_PASSWORD');
				case ImportMdErrorCode.BUSY:
					return Loc.getMessage('NOTE_EDITOR_IMPORT_ERR_BUSY');
				case ImportMdErrorCode.RATE_LIMIT:
					return Loc.getMessage('NOTE_EDITOR_IMPORT_ERR_RATE_LIMIT');
				case ImportMdErrorCode.NO_TEXT:
					return Loc.getMessage('NOTE_EDITOR_IMPORT_ERR_NO_TEXT');
				case ImportMdErrorCode.TOO_MANY_PAGES:
					return Loc.getMessage('NOTE_EDITOR_IMPORT_ERR_TOO_MANY_PAGES', {
						'#MAX#': String(error.limitPages),
					});
				case ImportMdErrorCode.FORMAT_UNAVAILABLE:
					return Loc.getMessage('NOTE_EDITOR_IMPORT_ERR_FORMAT_UNAVAILABLE');
				case ImportMdErrorCode.SERVER_ERROR:
					return Loc.getMessage('NOTE_EDITOR_IMPORT_ERR_SERVER');
				case ImportMdErrorCode.DISK_ACCESS:
					return Loc.getMessage('NOTE_EDITOR_IMPORT_ERR_DISK_ACCESS');
				case ImportMdErrorCode.UNREADABLE:
					return this.messages.importMdErrUnreadable;
				case ImportMdErrorCode.EMPTY:
					return this.messages.importMdErrEmpty;
				case ImportMdErrorCode.ACCESS:
					return this.messages.importMdErrAccess;
				case ImportMdErrorCode.READ_ONLY:
					return this.messages.importMdErrReadOnly;
				default:
					return this.messages.importMdErrGeneric;
			}
		},
		// The page owns the toasts and the opening of the copy; the scenario itself lives in the feature
		// and outlives the page, so everything it calls back into here must work after the page is gone.
		duplicateDocument(): void
		{
			if (this.duplicateAbort || !this.feature)
			{
				return;
			}

			const abort = new AbortController();
			const visit = this.duplicateVisit;
			const actions = this.documentActions ?? {};
			const toastId = `note-document-duplicate-${this.documentId}-${Date.now()}`;
			const messages = this.messages;
			this.duplicateAbort = abort;

			notify({
				id: toastId,
				content: messages.duplicateProgress,
				autoHide: false,
				position: 'top-right',
			});

			const onSettled = (error: Error | null) => {
				if (this.duplicateAbort === abort)
				{
					this.duplicateAbort = null;
				}

				BX.UI?.Notification?.Center?.getBalloonById?.(toastId)?.close();
				if (error && error.message !== 'duplicate:aborted')
				{
					showErrorToast(resolveDuplicateErrorMessage(error, messages.duplicateError));
				}
			};

			this.feature.duplicate({
				onCreated: (doc) => actions.duplicated?.(doc, { open: false }),
				onGenesisDone: (doc) => {
					if (this.duplicateVisit === visit)
					{
						actions.openDuplicated?.(doc);
					}
				},
				onSettled,
				signal: abort.signal,
			}).catch(() => {
				// Reported through onSettled.
			});
		},
		saveDocumentAsTemplate(): void
		{
			if (this.templateSaving || !this.feature)
			{
				return;
			}

			const actions = this.documentActions ?? {};
			this.templateSaving = true;
			// The phone edits no template, so its toast offers no way into one (AC-012).
			const canOpen = !this.isMobile && Type.isFunction(actions.openTemplate);
			this.feature.saveAsTemplate({
				onOpen: canOpen ? (template) => actions.openTemplate(template) : null,
			}).catch((error) => {
				console.error('note.editor: saving a template failed', error);
			}).finally(() => {
				this.templateSaving = false;
			});
		},
		// note.templates says who sees the template now, as its window does.
		async toggleTemplateVisibility(): Promise<void>
		{
			const documentId = Number(this.documentId);
			let templates = null;
			try
			{
				templates = await Runtime.loadExtension('note.templates');
			}
			catch
			{
				showErrorToast(Loc.getMessage('NOTE_EDITOR_TEMPLATE_VISIBILITY_FAILED'));

				return;
			}

			const isPublic = await templates.setTemplateVisibility({
				item: { id: documentId, title: String(this.state.title ?? '') },
				isPublic: !this.state.templateIsPublic,
				reload: () => Promise.resolve(),
			});
			if (Type.isBoolean(isPublic) && Number(this.documentId) === documentId)
			{
				this.state.templateIsPublic = isPublic;
			}
		},
		// note.templates asks and tells about the deletion as its window does; the page then goes home -
		// the base of the templates has no page - and the message can still bring the template back.
		async deleteTemplate(): Promise<void>
		{
			const documentId = Number(this.documentId);
			let templates = null;
			try
			{
				templates = await Runtime.loadExtension('note.templates');
			}
			catch
			{
				showErrorToast(Loc.getMessage('NOTE_EDITOR_TEMPLATE_DELETE_FAILED'));

				return;
			}

			const deleted = await templates.deleteTemplate({
				item: { id: documentId, title: String(this.state.title ?? '') },
				confirm: templates.confirmTemplateDelete,
				reload: () => Promise.resolve(),
			});
			if (deleted && Number(this.documentId) === documentId)
			{
				this.openRoot('home');
			}
		},
		// Leaving the original cancels a copy whose request has not left yet; one already sent goes on.
		leaveDuplicateSource(): void
		{
			this.duplicateVisit++;
			this.duplicateAbort?.abort();
			this.duplicateAbort = null;
		},
		// A retry hands back the file that failed and what was chosen for it: no new pick, no new question.
		// A file of the window of the import comes with its sink: while the window is open, the reading is
		// shown and fails in it, not over the article.
		async importDocumentMarkdown(
			retry: ?{ file: ImportSource, answer: ?string, sink?: ?ImportSink } = null,
		): Promise<void>
		{
			const sink = retry?.sink ?? null;
			const inWindow = (): boolean => Boolean(sink) && !sink.detached;
			// Said before the file picker, and with the reason rather than the generic import error: an
			// import replaces the whole body at once, so on a document that no longer saves it would
			// destroy the very text the open session exists to let the user copy out.
			if (this.saveBlockedReason)
			{
				if (inWindow())
				{
					sink.fail(this.saveBlockedReason);

					return;
				}

				notifyError({
					content: this.saveBlockedReason,
					position: 'top-right',
				});

				return;
			}

			const native = NativeFileService.isDeclared();
			if (this.importBusy)
			{
				if (inWindow())
				{
					sink.fail(Loc.getMessage('NOTE_EDITOR_IMPORT_ERR_BUSY'));

					return;
				}

				// In the app the file may still be on its way, and a press that opens nothing is told why.
				if (native)
				{
					notifyError({
						content: Loc.getMessage('NOTE_EDITOR_IMPORT_ERR_BUSY'),
						position: 'top-right',
					});
				}

				return;
			}

			// Held from the pick of the file to the end of the apply or the refusal: the menu item and the row
			// of the start block wait, and a second import is not started over this one. The picker of the
			// app is not counted: a dismissed one never answers, and the import must not stay taken for good.
			// A file the app hands over in parts takes the import from the moment it is being read.
			const { importFile = false, importSources = false } = native ? NoteShellFeatures.get() : {};
			const turn = this.importTurn;
			let held = !native;
			let pick = null;
			if (held)
			{
				this.importBusy = true;
			}

			try
			{
				// Inside the shell the field of a file of a page opens nothing: the app has a picker of its
				// own and the choice comes back as the body of the file, already read.
				let file = retry?.file ?? null;
				const documentId = this.documentId;
				try
				{
					if (!file && native && importFile)
					{
						this.importPick?.abort();
						pick = new AbortController();
						this.importPick = pick;
						let source = null;
						if (importSources && NoteNativeSheet.isAvailable('menu'))
						{
							source = await askImportSource({ signal: pick.signal });
							if (source === null)
							{
								return;
							}
						}

						file = await NativeFileService.requestImportFile({
							source,
							formats: ARTICLE_IMPORT_FORMATS,
							onReading: () => {
								this.importReading = this.documentId === documentId;
								this.importBusy = true;
								held = true;
							},
							signal: pick.signal,
						});
					}
					else if (!file && native)
					{
						file = await NativeFileService.requestTextFile({
							type: 'text/markdown',
							onReading: () => {
								this.importReading = this.documentId === documentId;
							},
						});
					}
					else if (!file)
					{
						file = await FileUploadService.pickFile({ accept: '.md' });
					}
				}
				catch (error)
				{
					notifyError({
						content: resolveImportPickErrorMessage(this, error, native && !importFile),
						position: 'top-right',
					});

					return;
				}
				finally
				{
					this.importReading = false;
					if (pick && this.importPick === pick)
					{
						this.importPick = null;
					}
				}

				if (!file)
				{
					return;
				}

				if (native)
				{
					// The file was picked for an article the reader has already left.
					if (this.importTurn !== turn)
					{
						notifyError({
							content: Loc.getMessage('NOTE_EDITOR_IMPORT_NOT_APPLIED'),
							position: 'top-right',
						});

						return;
					}

					// Another pick of the app has already reached the article.
					if (!held && this.importBusy)
					{
						return;
					}

					this.importBusy = true;
					held = true;
				}

				let chosen = retry?.answer ?? null;
				const abort = new AbortController();
				this.importAbort = abort;
				let reading = false;
				// The window closed by the person while the file is read: the reading line takes over from here.
				const detached = (): void => {
					this.importReading = reading && this.documentId === documentId;
				};

				if (sink)
				{
					this.importDetached = detached;
				}

				try
				{
					this.importUndoCount += 1;
					const toastId = `note-import-md-undo-${this.importUndoCount}`;
					const { applied, mode, degraded, undo, reason, notices } = await this.feature.importMarkdown(file, {
						choose: async (fileName) => {
							chosen = chosen ?? await this.askImportChoice(fileName);

							return chosen;
						},
						onUndoExpire: () => this.dismissImportUndo(toastId),
						focusContent: !this.isMobile,
						onReading: (active) => {
							reading = active;
							this.importReading = active && !inWindow() && this.documentId === documentId;
						},
						onProgress: (step) => {
							if (inWindow())
							{
								sink.progress(step);
							}
						},
						onRead: () => (inWindow() ? sink.done() : undefined),
						signal: abort.signal,
					});
					// An abandoned import is not an error: nothing is said about it.
					if (abort.signal.aborted)
					{
						return;
					}

					if (applied)
					{
						this.showImportDone(toastId, mode, undo, String(file.name ?? ''), notices);
					}

					// The text goes nowhere else: the article it was picked for can no longer take it.
					if (reason === 'unavailable')
					{
						notifyError({
							content: Loc.getMessage('NOTE_EDITOR_IMPORT_NOT_APPLIED'),
							position: 'top-right',
						});
					}

					if (degraded)
					{
						notifyError({
							content: this.messages.importMdDegraded,
							position: 'top-right',
						});
					}
				}
				catch (error)
				{
					if (abort.signal.aborted)
					{
						return;
					}

					// The window is still open: the failure stays in the row of its file, which takes another one.
					if (inWindow())
					{
						sink.fail(this.resolveImportMarkdownErrorMessage(error));

						return;
					}

					if (error?.code === ImportMdErrorCode.NETWORK)
					{
						this.offerImportRetry(file, chosen);

						return;
					}

					notifyError({
						content: this.resolveImportMarkdownErrorMessage(error),
						position: 'top-right',
					});
				}
				finally
				{
					if (this.importAbort === abort)
					{
						this.importAbort = null;
					}

					if (this.importDetached === detached)
					{
						this.importDetached = null;
					}
				}
			}
			finally
			{
				if (held && this.importTurn === turn)
				{
					this.importBusy = false;
				}
			}
		},
		// The opener is the button of the menu the window was chosen in: the focus comes back to it.
		openImportToArticle(opener: ?HTMLElement = null): void
		{
			if (this.importBusy)
			{
				return;
			}

			this.importOpener = opener;
			this.startActionsApi.openImportToArticle();
		},
		// Nothing reached the article, so the same file can simply go in again, into the same article.
		offerImportRetry(file: ImportSource, answer: ?string): void
		{
			this.dismissImportRetry();
			this.importUndoCount += 1;
			const entry = { id: `note-import-md-retry-${this.importUndoCount}`, documentId: this.documentId };
			this.importRetry = entry;
			notifyError({
				id: entry.id,
				content: this.messages.importMdErrGeneric,
				position: 'top-right',
				actions: [{
					title: this.messages.importMdRetry,
					events: {
						click: () => {
							if (this.importRetry !== entry)
							{
								return;
							}

							this.dismissImportRetry();
							if (this.documentId === entry.documentId)
							{
								void this.importDocumentMarkdown({ file, answer });
							}
						},
					},
				}],
				events: {
					onClose: () => {
						if (this.importRetry === entry)
						{
							this.importRetry = null;
						}
					},
				},
			});
		},
		// An error of the edit is a toast over the article, never a reload: what was typed stays, and the
		// name the server refused - its rights, its rules - is sent again by «Повторить», as it was typed.
		// A name saved since, or another one tried, leaves nothing to send again.
		offerTitleSaveRetry(failure: { documentId: number, title: string, message: string }): void
		{
			this.closeTitleSaveRetry();
			const handle = notifyWithAction({
				content: Text.encode(failure.message || this.messages.saveError),
				action: 'retry',
				error: true,
				onAction: () => {
					if (Number(this.documentId) === Number(failure.documentId))
					{
						void this.feature?.retryTitleSave?.(failure);
					}
				},
				onClose: () => {
					if (this.titleSaveRetry === handle)
					{
						this.titleSaveRetry = null;
					}
				},
			});
			this.titleSaveRetry = handle;
		},
		closeTitleSaveRetry(): void
		{
			const handle = this.titleSaveRetry;
			this.titleSaveRetry = null;
			handle?.close();
		},
		dismissImportRetry(): void
		{
			const entry = this.importRetry;
			this.importRetry = null;
			if (entry)
			{
				BX.UI?.Notification?.Center?.getBalloonById?.(entry.id)?.close();
			}
		},
		async askImportChoice(fileName: string): Promise<'append' | 'replace' | null>
		{
			this.dismissImportQuestion();
			const question = new AbortController();
			this.importQuestion = question;
			const native = NoteNativeSheet.isAvailable('menu');
			if (!native)
			{
				// The native sheet answers "back" itself; over the dialog of the page a press of it is a no.
				this.navigationState?.openLayer(IMPORT_QUESTION_LAYER, () => question.abort());
			}

			try
			{
				const ask = native ? askImportChoiceSheet : askImportChoice;

				return await ask({
					fileName,
					labels: this.messages.importChoice,
				}, question.signal);
			}
			finally
			{
				if (this.importQuestion === question)
				{
					this.importQuestion = null;
					if (!native)
					{
						this.navigationState?.closeLayer(IMPORT_QUESTION_LAYER);
					}
				}
			}
		},
		// The question asked about one document is no answer on another one, nor after the page is gone.
		dismissImportQuestion(): void
		{
			const question = this.importQuestion;
			this.importQuestion = null;
			this.navigationState?.closeLayer(IMPORT_QUESTION_LAYER);
			question?.abort();
		},
		showImportDone(
			toastId: string,
			mode: 'empty' | 'append' | 'replace',
			undo: ?Object,
			fileName: string,
			notices: ?Array<Object> = null,
		): void
		{
			this.dismissImportUndo();
			const done = this.messages.importMdDone;
			const content = {
				empty: done.empty.replace('#NAME#', Text.encode(fileName)),
				append: done.append,
				replace: done.replace,
			}[mode];

			// The load is no longer the last own step by now: there is nothing left to take back.
			if (undo?.isAlive())
			{
				this.insertUndo.put({
					id: toastId,
					step: 'import-md',
					undo: () => this.revertImportMarkdown(toastId, undo),
					dispose: () => {
						undo.dispose();
						BX.UI?.Notification?.Center?.getBalloonById?.(toastId)?.close();
					},
				});
				notify({
					id: toastId,
					content,
					position: 'top-right',
					actions: [{
						title: this.messages.importMdUndo,
						events: {
							click: () => {
								void this.undoImportMarkdown(toastId);
							},
						},
					}],
					events: {
						onClose: () => this.dismissImportUndo(toastId),
					},
				});
			}
			else
			{
				undo?.dispose();
				notify({ content, position: 'top-right' });
			}

			// After «Done»: what of the file did not come along.
			const skipped = (notices ?? []).find((notice) => notice?.kind === 'images-skipped');
			if (skipped)
			{
				notify({
					content: Loc.getMessage('NOTE_EDITOR_IMPORT_IMAGES_SKIPPED', { '#COUNT#': String(skipped.count) }),
					position: 'top-right',
				});
			}

			if ((notices ?? []).some((notice) => notice?.kind === 'approximate'))
			{
				notify({ content: Loc.getMessage('NOTE_EDITOR_IMPORT_PDF_APPROXIMATE'), position: 'top-right' });
			}
		},
		async undoImportMarkdown(toastId: string): Promise<void>
		{
			await this.insertUndo?.take(toastId)?.undo();
		},
		// Taken out of the slot first, so that closing the notification leaves the undo to be done here.
		async revertImportMarkdown(toastId: string, handle: Object): Promise<void>
		{
			BX.UI?.Notification?.Center?.getBalloonById?.(toastId)?.close();

			const undone = await this.feature?.undoImport?.();
			handle.dispose();
			if (undone)
			{
				notify({
					content: this.messages.importMdUndone,
					position: 'top-right',
				});
			}
		},
		// The undo of a load ends with its notification: by the next own step, by leaving edit mode, by
		// another article, by leaving the page, by the notification being closed.
		dismissImportUndo(toastId: ?string = null): void
		{
			this.insertUndo?.drop(toastId);
		},
		// The one way back for a deleted or archived document: the header carries it, where the edit
		// button stands on an ordinary one, and the menu behind the dots keeps only what destroys.
		restoreDocument(): void
		{
			const actions = this.documentActions ?? {};
			if (this.isTrashed)
			{
				// The editor owns the freshest recycleBinId and isOrphan - they are synced through
				// getMyAccess after a push flips the mode, while the app-level handler shares no state
				// with it. So the values are handed over at click time instead of being read there
				// from a stale route context.
				actions.restoreFromTrash?.(this.documentId, {
					recycleBinId: Number(this.state.recycleBinId) || 0,
					isOrphan: this.isOrphan,
				});

				return;
			}

			if (this.isArchived)
			{
				actions.restore?.(this.documentId);
			}
		},
		// A press may come for a button already greyed out: from the native header, which keeps no state
		// of its own, or one that was in flight while the history changed.
		handleReadingHeaderPress(id: string, target: ?HTMLElement): void
		{
			const button = this.readingHeaderButtons?.find((item: Object) => item.id === id);
			if (button?.disabled === true)
			{
				return;
			}

			switch (id)
			{
				case 'toc':
					this.openTocMenu(target ?? null);
					break;
				case 'edit':
					this.enterEditMode();
					break;
				case 'done':
					this.finishEdit();
					break;
				case 'restore':
					this.restoreDocument();
					break;
				case 'more':
					this.openMoreMenu(target ?? null);
					break;
				case 'undo':
					this.undoFromHeader();
					break;
				case 'redo':
					this.feature?.redo?.('header');
					break;
				default:
					break;
			}
		},
		// While the notification of a `.md` load or of a template still offers its undo, the insertion is the
		// last own step: the header takes it back the same way, the name and the icon it gave included.
		undoFromHeader(): void
		{
			const entry = this.insertUndo?.take();
			if (entry)
			{
				void entry.undo();

				return;
			}

			this.feature?.undo?.('header');
		},
		// The notification of a load tells about its own undo itself.
		handleHistoryUndone(step: string, source: string): void
		{
			if (!this.isMobile || source === 'toast')
			{
				return;
			}

			const name = resolveEditHistoryStepName(step);
			if (name === '')
			{
				return;
			}

			notify({
				content: Text.encode(Loc.getMessage('NOTE_EDITOR_UNDONE_STEP', { '#STEP#': name }) ?? ''),
				position: 'top-right',
			});
		},
		// The sections are taken as they are at the press: the headings may have changed since the last one.
		openTocMenu(target: ?HTMLElement): void
		{
			const items = this.mobileTocItems ?? [];
			if (items.length === 0)
			{
				return;
			}

			const labels = createTocSheetLabels();
			const current = this.mobileTocCurrent;
			if (NoteNativeSheet.isAvailable())
			{
				void this.openTocSheet(buildTocSheet(items, current, labels));

				return;
			}

			const anchor = resolveMenuAnchor(target, this.$refs);
			if (!this.tocMenuService || !anchor)
			{
				return;
			}

			const menuItems = buildTocMenuItems(items, current, labels, (slug) => this.chooseTocSection(slug));
			this.tocMenuService.open(menuItems, anchor, { key: 'toc', ariaLabel: labels.title });
		},
		// The sheet is the one of the app, it outlives the page: the page leaving closes the sheet it opened,
		// and an answer that still comes after that is no answer.
		async openNativeSheet(descriptor: Object): Promise<?Object>
		{
			// A second sheet of the page replaces the first one, whose answer must not mark it closed.
			const sheet = {};
			this.openSheet = sheet;
			const choice = await NoteNativeSheet.open(descriptor);
			if (this.openSheet === sheet)
			{
				this.openSheet = null;
			}

			return this.isPageUnmounted ? null : choice;
		},
		async openTocSheet(descriptor: Object): Promise<void>
		{
			const documentId = Number(this.documentId);
			const choice = await this.openNativeSheet(descriptor);
			if (!choice || Number(this.documentId) !== documentId)
			{
				return;
			}

			this.chooseTocSection(String(choice.itemId));
		},
		// As in the column: the chosen section stays current until the reader scrolls himself. Editing, the
		// caret goes into the chosen heading.
		chooseTocSection(slug: string): void
		{
			this.mobileTocSource?.pin(slug);
			this.openTocSection(slug, { focus: this.isEditMode === true });
		},
		openMoreMenu(target: ?HTMLElement): void
		{
			if (NoteNativeSheet.isAvailable())
			{
				void this.openMoreSheet();

				return;
			}

			const anchor = resolveMenuAnchor(target, this.$refs);
			if (!this.actionMenuService || !anchor)
			{
				return;
			}

			this.actionMenuService.open(this.documentId, anchor, {
				...buildMoreMenuContext(this, anchor),
				onClose: () => {
					this.moreMenuOpen = false;
				},
			});

			// The same press can just as well have closed an open menu, so the flag is taken from
			// the menu that is there now, not from the intent of the click.
			this.moreMenuOpen = this.actionMenuService.isOpen();
		},
		async openMoreSheet(): Promise<void>
		{
			const documentId = Number(this.documentId);
			const isFavorite = this.readDocumentFavorite();
			const messages = this.feature?.messages ?? {};
			const { descriptor, handlers } = buildMoreSheet({
				groups: buildDocumentMenuGroups(documentId, buildMoreMenuContext(this, null), messages),
				isFavorite,
				iconItem: this.buildIconSheetItem(),
				labels: createMoreSheetLabels(),
				isTemplate: Boolean(this.state.isTemplate),
				tileHandlers: {
					[MORE_SHEET_TILE_FAVORITE]: () => this.toggleFavoriteFromSheet(documentId, isFavorite),
					[MORE_SHEET_TILE_LINK]: () => this.copyDocumentLink(),
					[MORE_SHEET_TILE_HISTORY]: () => this.openHistory(),
				},
			});

			// A second press replaces the open sheet, and the answer of the old one must not clear the flag.
			this.moreSheetPress = (this.moreSheetPress ?? 0) + 1;
			const press = this.moreSheetPress;
			this.moreMenuOpen = true;
			const choice = await this.openNativeSheet(descriptor);
			if (press !== this.moreSheetPress)
			{
				return;
			}

			this.moreMenuOpen = false;
			if (choice === null || Number(this.documentId) !== documentId)
			{
				return;
			}

			handlers.get(choice.itemId)?.();
		},
		buildIconSheetItem(): ?Object
		{
			if (!this.isEditMode || !this.canEdit)
			{
				return null;
			}

			return {
				id: 'icon',
				text: Loc.getMessage('NOTE_EDITOR_MORE_SHEET_ICON'),
				iconModifier: 'o-smile',
				onClick: () => this.feature?.openEmojiPicker?.(),
			};
		},
		handleIconPickerOpen(open: boolean): void
		{
			if (open)
			{
				this.navigationState?.openLayer(ICON_PICKER_LAYER, () => EmojiPicker.close());

				return;
			}

			this.navigationState?.closeLayer(ICON_PICKER_LAYER);
		},
		// The same order as the star of the activity line: what the page has heard, the bootstrap value,
		// then the sidebar's store.
		readDocumentFavorite(): boolean
		{
			const favorites = this.sidebarState?.favorites;
			const shared = Type.isFunction(favorites?.isFavorite)
				? favorites.isFavorite('document', Number(this.documentId))
				: null
			;

			return this.heardFavorite ?? this.state.initialFavorite ?? shared ?? false;
		},
		handleFavoriteChanged(event: BaseEvent): void
		{
			const data = event?.getData?.() ?? {};
			if (String(data.entityType) === 'document' && Number(data.entityId) === Number(this.documentId))
			{
				this.heardFavorite = data.isFavorite === true;
			}
		},
		toggleFavoriteFromSheet(documentId: number, isFavorite: boolean): void
		{
			const title = String(this.headerDocumentTitle ?? '').trim();
			void toggleDocumentFavorite({
				documentId,
				isFavorite,
				hint: title === '' ? null : { title, collectionId: Number(this.collectionId) || 0 },
				messages: this.historyMessages,
			});
		},
	},
	// language=Vue
	template: `
		<div class="note-editor-document-shell">
			<div class="note-editor-document-main" data-testid="note-document-main">
				<teleport v-if="hasTeleportTarget('#note-page-header-slot') && !isMobile" to="#note-page-header-slot">
					<DocumentHeaderComponent
						:collection-label="collectionLabel"
						:collection-emoji="collectionEmoji"
						:document-emoji="documentEmoji"
						:collection-id="collectionId"
						:collection-state="collectionState"
						:ancestors="ancestors"
						:header-document-title="headerDocumentTitle"
						:is-loading="state.isLoading"
						:is-archived="isArchived"
						:is-trashed="isTrashed"
						:is-template="Boolean(state.isTemplate)"
						:is-edit-mode="isEditMode"
						:is-previewing="isReadingVersion"
						:can-edit="canEdit"
						:can-restore="canRestore"
						:can-edit-collection="canEditCollection"
						:save-blocked-reason="saveBlockedReason"
						:is-saving="state.isSaving"
						:shared-access="sharedAccess"
						:view-mode="viewMode"
						:collaboration-status="state.collaborationStatus"
						:participants="collaborationParticipants"
						:messages="messages"
						@open-collection="openCollection"
						@open-root="openRoot"
						@open-document="openAncestorDocument"
						@enter-edit-mode="enterEditMode"
						@finish-edit="finishEdit"
						@copy-link="copyDocumentLink"
						:more-menu-open="moreMenuOpen"
						@open-more="openMoreMenu"
						@scroll-to-participant="scrollToParticipant"
						@restore-document="restoreDocument"
					/>
				</teleport>
				<div v-if="isMobile" ref="readingHead" class="note-editor-reading-head">
					<DocumentMobileBreadcrumbsComponent
						:document-id="documentId"
						:collection-label="collectionLabel"
						:collection-id="collectionId"
						:collection-emoji="collectionEmoji"
						:collection-state="collectionState"
						:ancestors="ancestors"
						@open-tree="openTree"
						@open-document="openAncestorDocument"
					/>
				</div>
				<!-- What is on screen is not the live document, or has just been changed by a
				     roll-back: the strip says so and carries the way out of that state. The header
				     stays the document's own and is not repurposed. -->
				<DocumentStatePlateComponent
					v-if="hasStatePlate"
					ref="statePlate"
					:kind="plateKind"
					:text="plateText"
					:restore-label="plateRestoreLabel"
					:back-label="plateBackLabel"
					:restoring="previewRestoring"
					@restore="confirmRestore"
					@back-to-current="backToCurrent"
				/>
				<DocumentContentComponent
					:is-loading="state.isLoading"
					:loading-label="messages.loading"
					:editor-mount-id="state.editorMountId"
					:has-children-block="hasChildrenBlock"
					:is-edit-mode="isEditMode"
					:can-edit="canEdit"
					:is-archived="isArchived"
					:is-trashed="isTrashed"
					:trashed-at="trashedAt"
					:trash-expires-at="trashExpiresAt"
					:trashed-with-collection="trashedWithCollection"
					:is-template="Boolean(state.isTemplate)"
					:is-orphan="isOrphan"
					:can-restore="canRestore"
					:is-saving="state.isSaving"
					:messages="messages"
					:template-notice="templateNotice"
					:template-notice-label="templateNotice === '' ? '' : messages.templateBannerAria"
				>
					<StartBlockComponent v-if="startBlockShown" :actions="startActions" />
					<DocumentChildrenComponent
						v-if="!state.isLoading"
						:children="children"
						:children-loading="childrenLoading"
						:children-has-more="childrenHasMore"
						:load-children="loadChildren"
						:load-more-children="loadMoreChildren"
						:documents-label="messages.documents"
						:collection-id="collectionId"
						:document-id="documentId"
						:document-state="documentState"
						:child-count="childCount"
						:shared-access="sharedAccess"
						@open-child="openChildDocument"
					/>
					<DocumentTocComponent
						v-if="tocShown"
						:subscribe-headings="subscribeTocHeadings"
						:get-editor-root="getTocEditorRoot"
						:get-editor-state="getTocEditorState"
						:get-node-dom="getTocNodeDom"
						@navigate="openTocSection"
						@failure="tocFailed = true"
					/>
				</DocumentContentComponent>
				<div v-if="importReading" class="note-editor-document-import-reading">
					<div class="note-editor-document-import-reading__plate">
						<Loader :label="messages.importMdReading" />
					</div>
				</div>
			</div>
			<button
				v-if="hotkeysAvailable"
				ref="hotkeysFab"
				type="button"
				class="note-hotkeys-fab"
				:class="{ 'is-hidden': hotkeysOpen, 'is-shifted': railOwner !== null }"
				:title="hotkeysButtonLabel"
				:aria-label="hotkeysButtonLabel"
				:aria-pressed="hotkeysOpen.toString()"
				@click="toggleHotkeys"
			>
				<BIcon class="note-hotkeys-fab__icon" :name="Outline.KEYBOARD" :size="24" />
			</button>
			<teleport v-if="hasTeleportTarget('#note-page-history-slot')" to="#note-page-history-slot">
				<VersionTimelineComponent
					ref="versionTimeline"
					:open="historyOpen"
					:document-id="documentId"
					:preview-version-id="previewVersionId"
					:preview-row-key="previewRowKey"
					:compare-active="isComparing"
					:highlight-changes="highlightChanges"
					:messages="historyMessages"
					:open-user-profile="openUserProfile"
					@close="closeHistory"
					@preview="handleVersionPreview"
					@toggle-diff="handleToggleDiff"
					@compare="handleCompare"
					@compare-reset="handleCompareReset"
					@current-version="currentVersionId = $event"
				/>
				<HotkeysPanelComponent
					v-if="hotkeysAvailable"
					:open="hotkeysOpen"
					:features="enabledHotkeyFeatures"
					@close="closeHotkeys"
				/>
			</teleport>
		</div>
	`,
};
