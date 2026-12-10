import { Type } from 'main.core';
import { BitrixVue } from 'ui.vue3';
import { NoteMobileBridgeContext } from 'note.ui.mobile-bridge';
import { DocumentEditorComponent } from '../components/note-editor';
import { normalizeHtmlViewerMaxSize } from '../extensions/media-extensions';
import { INTERACTIVE_BLOCK_DEFAULTS } from '../extensions/attachments/upload-asset';
import { cloneDocumentContent, createEmptyDocument } from './create-document-state';
import { showErrorToast } from '../utils/show-error-toast';
import { unmountVueApp } from '../utils/unmount-vue-app';
import { hasAttachments as detectAttachments } from '../utils/has-attachments';
import { loadDocumentIo } from './document-io-loader';
import { getHeadingEntries } from '../extensions/heading-anchor-plugin';
import { type HeadingEntry } from '../utils/heading-slug';

type HeadingsListener = (entries: HeadingEntry[]) => void;
type HistoryState = { canUndo: boolean, canRedo: boolean };
type HistoryListener = {
	onState?: (state: HistoryState) => void,
	onUndone?: (undone: { step: string, source: string }) => void,
};

const NO_HISTORY: HistoryState = Object.freeze({ canUndo: false, canRedo: false });

export class EditorMount
{
	#state: Object;
	#getDocumentId: () => mixed;
	#messages: Object;
	#editorApp: Object | null;
	#editorVm: Object | null;
	#bridgeUnsubscribe: (() => void) | null;
	#editorTarget: HTMLElement | null;
	// Listeners outlive a single mount: the page subscribes once and follows every editor mounted after.
	#headingsListeners: Set<HeadingsListener> = new Set();
	#headingEntries: HeadingEntry[] | null = null;
	#stopHeadingsWatch: (() => void) | null = null;
	#presence: Array<{ id: number, name: string }> = [];
	#startActions: Array<Object> = [];
	// Like the headings, the history listeners follow every editor mounted after they subscribed.
	#historyListeners: Set<HistoryListener> = new Set();
	#historyState: HistoryState = NO_HISTORY;

	constructor({ state, getDocumentId, messages }: {
		state: Object,
		getDocumentId: () => mixed,
		messages: Object,
	})
	{
		this.#state = state;
		this.#getDocumentId = getDocumentId;
		this.#messages = messages;
		this.#editorApp = null;
		this.#editorVm = null;
		this.#bridgeUnsubscribe = null;
		this.#editorTarget = null;
	}

	get vm(): Object | null
	{
		return this.#editorVm;
	}

	async mount(editable: boolean, {
		provider = null,
		currentUser = {},
		readOnly = false,
		title = '',
		titleIcon = '',
		emoji = null,
		initialViews = null,
		initialBacklinks = null,
		initialFiles = null,
		lastChange = null,
		createdAt = null,
		updatedAt = null,
		initialSubscription = null,
		initialFavorite = null,
		notificationsEnabled = false,
		diskAttachmentsEnabled = false,
		htmlViewerMaxSize = 0,
		htmlViewHintSeen = true,
		navigationState = null,
		videoEmbedLinkEnabled = false,
		interactiveBlock = INTERACTIVE_BLOCK_DEFAULTS,
		aiEditorEnabled = false,
		aiEditorImageEnabled = false,
		aiEditorName = '',
		aiEditorCategory = '',
		aiEditorReadonlyCategory = '',
		isPublicMode = false,
		routerBase = '/note/',
		showActivityLine = true,
		showDocumentActions = true,
		isTemplate = false,
		showEmptyTextHint = true,
		onRenameTitle = null,
		onEmojiChange = null,
		onOpenInternalLink = null,
		onMentionClick = null,
		onOpenHistory = null,
	}: {
		provider?: Object | null,
		currentUser?: Object,
		readOnly?: boolean,
		title?: string,
		titleIcon?: string,
		emoji?: string | null,
		initialViews?: Object | null,
		initialBacklinks?: Object | null,
		initialFiles?: Object | null,
		lastChange?: Object | null,
		createdAt?: string | null,
		updatedAt?: string | null,
		initialSubscription?: Object | null,
		initialFavorite?: boolean | null,
		notificationsEnabled?: boolean,
		diskAttachmentsEnabled?: boolean,
		htmlViewerMaxSize?: number,
		htmlViewHintSeen?: boolean,
		navigationState?: Object | null,
		videoEmbedLinkEnabled?: boolean,
		interactiveBlock?: Object,
		aiEditorEnabled?: boolean,
		aiEditorImageEnabled?: boolean,
		aiEditorName?: string,
		aiEditorCategory?: string,
		aiEditorReadonlyCategory?: string,
		isPublicMode?: boolean,
		routerBase?: string,
		showActivityLine?: boolean,
		showDocumentActions?: boolean,
		isTemplate?: boolean,
		showEmptyTextHint?: boolean,
		onRenameTitle?: Function | null,
		onEmojiChange?: Function | null,
		onOpenInternalLink?: Function | null,
		onMentionClick?: Function | null,
		onOpenHistory?: Function | null,
	} = {}): Promise<boolean>
	{
		const target = document.getElementById(this.#state.editorMountId);
		if (!(target instanceof HTMLElement))
		{
			return false;
		}

		try
		{
			this.#editorApp = BitrixVue.createApp(DocumentEditorComponent, {
				modelValue: null,
				content: this.#state.content ?? null,
				editable,
				showToolbar: editable,
				documentId: Number(this.#getDocumentId()),
				collectionId: Number(this.#state.collectionId || 0),
				provider,
				currentUser,
				readOnly,
				title,
				// Glyph of the state of the document - see NoteEditor's titleIcon prop.
				titleIcon,
				// Pushed by the page through setPresence, kept here for an editor mounted after it.
				presentUsers: this.#presence,
				emoji,
				// [#6] Base snapshot for the views widget — see create-document-feature.js's
				// applyLoadedDocument(); null falls back to the widget's own getViews call.
				initialViews,
				// Backlinks counter from the same bootstrap - see create-document-feature.js's
				// applyLoadedDocument(); null makes the chip read its own count.
				initialBacklinks,
				// The files map of the same bootstrap - see NoteEditor's initialFiles prop.
				initialFiles,
				// [#2] `{ authors, time } | null` for the activity-line chip's default (non-preview)
				// state — see create-document-feature.js's applyLoadedDocument()/state.lastChange.
				lastChange,
				// ISO creation timestamp for the chip's "Created ..." fallback.
				createdAt,
				// ISO timestamp of the last change - the date a visitor sees instead of the chip.
				updatedAt,
				// Bell state bundled with the bootstrap — the bell adopts it instead of its own getState.
				initialSubscription,
				// Star state from the same bootstrap - the star prefers it over the sidebar
				// store until the store reports a change of its own.
				initialFavorite,
				// UI feature flag for the subscription bell.
				notificationsEnabled,
				// Same channel for the Disk source of the file button: note.app's provide() does not
				// reach this app, so the flag arrives as a prop.
				diskAttachmentsEnabled,
				// Same channel: the largest HTML file the Disk viewer shows in a frame (0 - plaques only).
				htmlViewerMaxSize: normalizeHtmlViewerMaxSize(htmlViewerMaxSize),
				htmlViewHintSeen: htmlViewHintSeen !== false,
				// Same channel: the layers of the edit of the phone register in the registry of note.app.
				navigationState,
				// Same channel again: gates the video link entry points of the toolbar, of the paste
				// handler and of a standing player's source panel.
				videoEmbedLinkEnabled,
				// The reactive options of the page: the item of the "Insert" menu and the HTML field.
				interactiveBlock: interactiveBlock ?? INTERACTIVE_BLOCK_DEFAULTS,
			// DTO-01 verdict for the AI entry point in the toolbar, over the same boundary.
				aiEditorEnabled,
				aiEditorImageEnabled,
			aiEditorName,
			aiEditorCategory,
			aiEditorReadonlyCategory,
			isPublicMode,
			routerBase,
				showActivityLine,
				showDocumentActions,
				isTemplate,
				showEmptyTextHint,
				// Activity line renders inside DocumentEditorComponent (right
				// under the title) and builds its own lang via note.ui.document-history's
				// createHistoryMessages() — it no longer needs this bundle's own messages. The
				// open-history bridge still crosses this createApp() boundary.
				onRenameTitle,
				onEmojiChange,
				openInternalLink: onOpenInternalLink,
				onOpenInternalLink,
				onMentionClick,
				onOpenHistory,
				onHistoryState: (state: HistoryState) => this.#publishHistoryState(state),
				onHistoryUndone: (undone: Object) => this.#publishHistoryUndone(undone),
			});
			this.#editorTarget = target;
			this.#editorVm = this.#editorApp.mount(`#${this.#state.editorMountId}`);
			this.#editorVm?.setStartActions?.(this.#startActions);
			// The native shell announces its bridge after the first frame, and props of this app stop
			// flowing in once it is mounted (same boundary as diskAttachmentsEnabled above). So the flag
			// is not handed over as a value: the editor is redrawn when it changes and reads it itself.
			this.#bridgeUnsubscribe?.();
			this.#bridgeUnsubscribe = NoteMobileBridgeContext.subscribe(() => {
				this.#editorVm?.$forceUpdate?.();
			});
			this.#watchHeadings(this.#editorVm?.editor ?? null);

			return true;
		}
		catch (error)
		{
			showErrorToast(error?.message || this.#messages.loadError);

			return false;
		}
	}

	unmount(): void
	{
		this.#bridgeUnsubscribe?.();
		this.#bridgeUnsubscribe = null;
		this.#unwatchHeadings();

		if (this.#editorApp)
		{
			this.#editorVm?.editor?.off('update', this.handleEditorUpdate);
			unmountVueApp(this.#editorApp, this.#editorTarget);
			this.#editorApp = null;
			this.#editorVm = null;
			this.#editorTarget = null;
		}

		this.#publishHistoryState(NO_HISTORY);
	}

	subscribeHistory(listener: HistoryListener): () => void
	{
		this.#historyListeners.add(listener);
		listener.onState?.({ ...this.#historyState });

		return () => {
			this.#historyListeners.delete(listener);
		};
	}

	undo(source: string): ?string
	{
		return this.#editorVm?.undo?.(source) ?? null;
	}

	redo(source: string): ?string
	{
		return this.#editorVm?.redo?.(source) ?? null;
	}

	#publishHistoryState(state: HistoryState): void
	{
		const next = { canUndo: Boolean(state?.canUndo), canRedo: Boolean(state?.canRedo) };
		if (next.canUndo === this.#historyState.canUndo && next.canRedo === this.#historyState.canRedo)
		{
			return;
		}

		this.#historyState = next;
		[...this.#historyListeners].forEach((listener) => listener.onState?.({ ...next }));
	}

	#publishHistoryUndone(undone: Object): void
	{
		[...this.#historyListeners].forEach((listener) => listener.onUndone?.({ ...undone }));
	}

	// Delivers the headings of the mounted editor right away and again whenever the document changes them;
	// an editor going away delivers an empty list.
	subscribeHeadings(listener: HeadingsListener): () => void
	{
		this.#headingsListeners.add(listener);
		if (this.#headingEntries !== null)
		{
			this.#notifyHeadingsListener(listener, this.#headingEntries);
		}

		return () => {
			this.#headingsListeners.delete(listener);
		};
	}

	// The state of the mounted editor, read as it is now: the document of the table of contents takes the
	// text of a section from it.
	getEditorState(): Object | null
	{
		return this.#editorVm?.editor?.state ?? null;
	}

	getEditorRoot(): HTMLElement | null
	{
		const dom = this.#editorVm?.editor?.view?.dom;

		return dom instanceof HTMLElement ? dom : null;
	}

	// The element drawn for the node at `pos`: the table of contents takes the picture of a section from it.
	getNodeDom(pos: number): HTMLElement | null
	{
		const dom = this.#editorVm?.editor?.view?.nodeDOM?.(pos);

		return dom instanceof HTMLElement ? dom : null;
	}

	#watchHeadings(editor: Object | null): void
	{
		this.#unwatchHeadings();
		if (!editor || !Type.isFunction(editor.on))
		{
			return;
		}

		// The plugin replaces its list only when the document changes, so a new reference is the whole
		// test: selection moves and reveal-only transactions keep the old one.
		const handleTransaction = () => {
			const entries = getHeadingEntries(editor.state);
			if (entries !== this.#headingEntries)
			{
				this.#publishHeadings(entries);
			}
		};
		editor.on('transaction', handleTransaction);
		this.#stopHeadingsWatch = () => editor.off?.('transaction', handleTransaction);
		this.#publishHeadings(getHeadingEntries(editor.state));
	}

	#unwatchHeadings(): void
	{
		if (this.#stopHeadingsWatch === null)
		{
			return;
		}

		this.#stopHeadingsWatch();
		this.#stopHeadingsWatch = null;
		this.#publishHeadings([]);
		this.#headingEntries = null;
	}

	#publishHeadings(entries: HeadingEntry[]): void
	{
		this.#headingEntries = entries;
		[...this.#headingsListeners].forEach((listener) => this.#notifyHeadingsListener(listener, entries));
	}

	// A listener runs inside the editor's transaction dispatch: whatever it throws must not reach the editor.
	#notifyHeadingsListener(listener: HeadingsListener, entries: HeadingEntry[]): void
	{
		try
		{
			listener(entries);
		}
		catch (error)
		{
			globalThis.reportError?.(error);
		}
	}

	isMounted(): boolean
	{
		return this.#editorVm !== null;
	}

	setEditable(value: boolean): void
	{
		this.#editorVm?.setEditable?.(value);
	}

	setShowToolbar(value: boolean): void
	{
		this.#editorVm?.setShowToolbar?.(value);
	}

	// Rights rose or fell under an editor that is already mounted. Same bridge pattern as setEditable.
	setReadOnly(value: boolean): void
	{
		this.#editorVm?.setReadOnly?.(value);
	}

	// The state of the document changed under an editor that is already mounted - restored from
	// the bin, sent to the archive. Same bridge pattern as setEditable above.
	setTitleIcon(value: string): void
	{
		this.#editorVm?.setTitleIcon?.(value);
	}

	// Colleagues reading the document now, the reader excluded. Same bridge pattern as setTitleIcon.
	setPresence(users: Array<{ id: number, name: string, color: string, avatar: ?string, mode: string }>): void
	{
		this.#presence = Array.isArray(users) ? users : [];
		this.#editorVm?.setPresence?.(this.#presence);
	}

	// The chips of "Where to start" of the phone, kept for an editor mounted after them. Same bridge pattern.
	setStartActions(actions: Array<Object>): void
	{
		this.#startActions = Array.isArray(actions) ? actions : [];
		this.#editorVm?.setStartActions?.(this.#startActions);
	}

	// The empty title with the hint of an article under its default name. Same bridge pattern.
	setTitleHint(value: boolean): void
	{
		this.#editorVm?.setTitleHint?.(value);
	}

	// [#11/NEW-A rework] Bridges document-page.js's version-preview state across the
	// BitrixVue.createApp() boundary — same pattern as setEditable/setShowToolbar above.
	// See DocumentEditorComponent.setPreview() for the merge semantics.
	setPreview(payload: Object): void
	{
		this.#editorVm?.setPreview?.(payload);
	}

	clearPreview(): void
	{
		this.#editorVm?.clearPreview?.();
	}

	focusTitleAndSelectAll(options: { waitForTouch?: boolean } = {}): boolean
	{
		return this.#editorVm?.focusTitleAndSelectAll?.(options) === true;
	}

	readData(): Object | null
	{
		try
		{
			return cloneDocumentContent(this.#editorVm?.editor?.getJSON?.() || createEmptyDocument());
		}
		catch
		{
			return null;
		}
	}

	readMarkdown(): string | null
	{
		try
		{
			const markdown = this.#editorVm?.editor?.getMarkdown?.();

			return typeof markdown === 'string' ? markdown : null;
		}
		catch
		{
			return null;
		}
	}

	async exportMarkdown(mode: 'links' | 'zip'): Promise<string | null>
	{
		try
		{
			const editor = this.#editorVm?.editor;
			if (!editor)
			{
				return null;
			}

			// Taken with the editor, before the load: a switch to another document may land in between.
			const documentId = Number(this.#getDocumentId());
			const { exportMarkdown } = await loadDocumentIo();

			return await exportMarkdown(editor, documentId, mode);
		}
		catch
		{
			return null;
		}
	}

	hasAttachments(): boolean
	{
		try
		{
			const editor = this.#editorVm?.editor;

			return editor ? detectAttachments(editor) : false;
		}
		catch
		{
			return false;
		}
	}
}
