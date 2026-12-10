import { Dom, Event, Loc, Type } from 'main.core';
import { TextSelection } from '@tiptap/pm/state';
import { Outline } from 'ui.icon-set.api.vue';
import { BaseEvent, EventEmitter } from 'main.core.events';
import { findArticleImportFormat } from 'note.core';
import { NoteEvent } from 'note.sidebar';
import { notify } from 'note.ui.notify';
import { createDocumentMessages } from './messages';
import { createEmptyDocument, cloneDocumentContent } from './create-document-state';
import { normalizeCurrentUser } from '../utils/normalize';
import { getEditorSchema } from '../utils/build-schema';
import { crc32Utf8 } from '../utils/checksum';
import { createOperationId } from '../utils/operation-id';
import { resolveFileNodes } from '../utils/resolve-file-nodes';
import { showErrorToast } from '../utils/show-error-toast';
import { computeHeadingEntries } from '../utils/heading-slug';
import { headingAnchorPluginKey } from '../extensions/heading-anchor-plugin';
import { computeReservedTop, findScrollContainer, watchManualScroll } from '../utils/anchor-scroll-geometry.ts';
import { releaseOwnedVideoEmbedForms } from '../extensions/attachments/video-embed-form.ts';
import { normalizeHtmlViewerMaxSize } from '../extensions/media-extensions';
import { CollaborationStatus } from '../collaboration/collaboration-status';
import { ImportMdErrorCode } from '../const';
import { PatchPersistence } from '../collaboration/patch-persistence';
import { ProviderLifecycle } from './provider-lifecycle';
import { EditorMount } from './editor-mount';
import { saveDocument } from './document-persistence';
import { applyImportedContent } from './import/apply-imported-content';
import { ImportUndoHandle } from './import/import-undo-handle';
import { isDocumentTextEmpty, isDocumentTextOneLine } from '../utils/is-document-text-empty';
import {
	isDocumentIoLoaded,
	loadDocumentIo,
	type ImportedFile,
	type ImportNotice,
	type ImportProgress,
	type DiskImportSource,
} from './document-io-loader';
import { buildAncestorsFromTree } from './public-breadcrumbs';
import { parseInternalNoteLink } from '../utils/internal-link';
import { getDocumentService } from '../application/document-service';
import { isMobileLayout } from '../utils/open-link';
import { FileMetaStore } from '../services/file-meta-store';
import { duplicateDocument, takeDuplicateSnapshot } from './duplicate/duplicate-document';
import { saveAsTemplate } from './template/save-template';
import { applyTemplate } from './template/apply-template';
import { duplicateGenesisRegistry } from './duplicate/duplicate-genesis-registry';
import { getNoteClient } from 'note.client';
import { yUndoPluginKey } from '@tiptap/y-tiptap';
import { INTERACTIVE_BLOCK_DEFAULTS } from '../extensions/attachments/upload-asset';
import type { CollaborationContext, DocumentData } from '../type';

function extractCollaborationContext(documentData: DocumentData): CollaborationContext
{
	const collaboration = Type.isPlainObject(documentData?.collaboration)
		? documentData.collaboration
		: {};

	return {
		readOnly: Boolean(collaboration.readOnly),
		currentUser: normalizeCurrentUser(collaboration.currentUser),
	};
}

// The server's collaboration-eligibility hint: `false` means this document was overwritten out-of-band
// and will never be collaborative again, `true` means an attempt is allowed. An absent or malformed key
// means the rule is unknown - a server without it has to keep working - so it reads as null and the
// caller falls back to the ordinary single attempt.
function readCollaborationEligibility(value: mixed): boolean | null
{
	return Type.isBoolean(value) ? value : null;
}

function normalizeEmoji(value: mixed): ?string
{
	return Type.isStringFilled(value) ? value : null;
}

// Debounce window for ACL-driven capability refresh; jitter desynchronises
// reconnecting clients hitting REST after a burst of `documentCapabilities`.
const CAPABILITY_REFRESH_MIN_MS = 80;
const CAPABILITY_REFRESH_JITTER_MS = 220;

class DocumentFeatureController
{
	// The freshest overwrite whose text actually reached the screen, in server seconds. Moved only by a
	// rebuild or a re-read that succeeded: an overwrite that was received but not shown (the read
	// failed, an edit session kept its own text) says nothing about what the reader sees.
	#shownOverwriteTs: number = 0;
	// The overwrites this session has taken in, by the name each push carries, with their stamps. A
	// channel replays its backlog on reconnect and several overwrites can share one second, so the
	// name, not the stamp, tells a replay from a new write. Entries older than what is shown are
	// dropped as the watermark moves: the stamp alone already rejects them.
	#handledOperationIds: Map<string, number> = new Map();
	// Grows each time the title on screen actually changes. A rebuild reads the title together with
	// the text, and a rename landing during that read makes the title it brings back stale. Counted
	// against a title of its own rather than state.title: the documentUpdate push writes state.title
	// before it reaches applyRemoteTitle.
	#titleRevision: number = 0;
	#revisionTitle: string = '';
	// The pass holding the overwrite latch, so that a re-read asked for from outside can wait for it.
	#overwritePass: ?Promise = null;
	// Reset requests per document: one retry is allowed after the server saw a newer state.
	#brokenStateResets: Map<number, number> = new Map();
	// The document whose reset and reread are under way: edit mode stays closed until they end, since the
	// reread replaces whatever would be typed in the meantime.
	#brokenStateRecovery: ?{ documentId: number } = null;
	// Each request to rename from the title field; a refusal is sent again only while it is the last one.
	#titleAttempt: number = 0;
	// The new document whose title the phone still owes the focus to, until its editor mounts.
	#titleFocusRetry: ?{ documentId: number, waitForTouch: boolean } = null;
	// A load and the name it gave, tied together: a redo of that very step gives the name back, and an undo of the
	// step the redo made takes it away again, round after round.
	#undoneImport: ?{
		documentId: number,
		fileTitle: string,
		before: { title: string, isTitleDefault: boolean },
		attempt: number,
		reset: Promise<boolean>,
		redone: ?Promise<void>,
		manager: Object,
		stackItem: Object,
		listener: (event: Object) => void,
	} = null;
	// The last `.md` load into this document, the one undoImport() takes back, null when there is none.
	#lastImport: ?{
		documentId: number,
		undo: ImportUndoHandle,
		titleFilled: boolean,
		fileTitle: string,
		before: { title: string, isTitleDefault: boolean },
	} = null;
	// Running series of emoji requests by document id.
	#emojiSeries: Map<number, Object> = new Map();

	constructor({
		state,
		getDocumentId,
		nextTick,
		messages,
		client,
		onOpenInternalLink = null,
		onHardDelete = null,
		onAccessRevoked = null,
		onContentChange = null,
		onContentRefreshed = null,
		onOpenHistory = null,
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
		showEmptyTextHint = true,
		isOwnMoveOperation = null,
		isTemplateReadOnly = null,
		onTitleSaveFailed = null,
		onTitleSaved = null,
	})
	{
		this.state = state;
		this.client = client ?? getNoteClient();
		this.getDocumentId = getDocumentId;
		this.nextTick = nextTick;
		this.messages = messages;
		// Bootstrap-level UI flag for the subscription bell. Default off.
		this.notificationsEnabled = Boolean(notificationsEnabled);
		// Gates the Disk source of the file button. Travels as a prop through EditorMount for the same
		// reason the notification flag does: the editor is its own Vue app, and note.app's provide()
		// stops at its border — an inject there would silently read the default and the source would never
		// appear.
		this.diskAttachmentsEnabled = Boolean(diskAttachmentsEnabled);
		// The largest HTML file the Disk viewer shows in a frame, bytes; 0 - no viewer. Same boundary as above.
		this.htmlViewerMaxSize = normalizeHtmlViewerMaxSize(htmlViewerMaxSize);
		this.htmlViewHintSeen = htmlViewHintSeen !== false;
		// The registry of layers of note.app, for the menus of the edit of the phone; same boundary as above.
		this.navigationState = navigationState ?? null;
		// Travels the same way and for the same reason: gates the video link entry points of the
		// toolbar, of the paste handler and of a standing player's source panel.
		this.videoEmbedLinkEnabled = Boolean(videoEmbedLinkEnabled);
		// One reactive object of the page: a switch of the layout reaches the editor without a remount.
		this.interactiveBlock = interactiveBlock ?? INTERACTIVE_BLOCK_DEFAULTS;
		// DTO-01 verdict on AI in the editor. Travels the same way and for the same reason: the
		// toolbar that reads it lives in the editor's own Vue app, out of reach of note.app's provide.
		this.aiEditorEnabled = Boolean(aiEditorEnabled);
		this.aiEditorImageEnabled = Boolean(aiEditorImageEnabled);
		this.aiEditorName = String(aiEditorName ?? '');
		this.aiEditorCategory = String(aiEditorCategory ?? '');
		this.aiEditorReadonlyCategory = String(aiEditorReadonlyCategory ?? '');
		this.isPublicMode = Boolean(isPublicMode);
		// The base of the addresses of this circuit: the editor builds the address of a document
		// mention from it (see NoteMentionResolverExtension). Travels as a prop like the flag above.
		this.routerBase = typeof routerBase === 'string' && routerBase !== '' ? routerBase : '/note/';
		// The file-reading actions of the public circuit differ only in name, and the service is
		// where that name is chosen; the resolvers sitting deeper read the same single instance.
		getDocumentService().setPublicMode(this.isPublicMode);
		// Embedded surfaces (the collection description) render the editor without the activity line.
		this.showActivityLine = showActivityLine !== false;
		this.showEmptyTextHint = showEmptyTextHint !== false;
		// The phone reads a template and never edits it (ERR-012); the page says which screen it is.
		this.isTemplateReadOnly = Type.isFunction(isTemplateReadOnly) ? isTemplateReadOnly : () => false;
		this.onOpenInternalLink = typeof onOpenInternalLink === 'function' ? onOpenInternalLink : null;
		this.onHardDelete = typeof onHardDelete === 'function' ? onHardDelete : null;
		this.onAccessRevoked = typeof onAccessRevoked === 'function' ? onAccessRevoked : null;
		// Announced when an out-of-band overwrite has been taken in and the editor rebuilt from the
		// server's copy - the moment the content on screen really is the new one. A restore started
		// from this page waits for it rather than for the answer to its own action. Called with
		// {documentId, operationId, source}: the claim this rebuild settled (null for somebody else's
		// write) and how it got here - 'push', 'reread', or 'superseded' when newer text was already
		// on screen and nothing had to be rebuilt.
		this.onContentRefreshed = typeof onContentRefreshed === 'function' ? onContentRefreshed : null;
		// Optional reporter of the editor's live emptiness so an embedding surface can react to
		// content becoming (non-)empty -- including remote edits -- without a mode/save/ACL flip.
		this.notifyContentEmpty = typeof onContentChange === 'function' ? onContentChange : null;
		// Activity line chip lives inside DocumentEditorComponent now
		// (own createApp() instance) — bridge its "open history" click back to the page
		// component the same way onOpenInternalLink bridges mention clicks.
		this.onOpenHistory = typeof onOpenHistory === 'function' ? onOpenHistory : null;
		// Whether a move came from this page: its pull is already applied here and is not read again.
		this.isOwnMoveOperation = Type.isFunction(isOwnMoveOperation) ? isOwnMoveOperation : () => false;
		// The page owns the toasts: a name the server did not take is offered to it to send again.
		this.onTitleSaveFailed = Type.isFunction(onTitleSaveFailed) ? onTitleSaveFailed : null;
		this.onTitleSaved = Type.isFunction(onTitleSaved) ? onTitleSaved : null;

		// Handles internal-link mention clicks (document/collection) from NodeView dispatcher.
		// NodeView dispatches by navKind: slider types open SidePanel directly;
		// internal-link types call this callback so the feature can emit open-internal-link.
		this.onMentionClick = ({ type, id, url, origin = 'pointer' }) => {
			if (!this.onOpenInternalLink)
			{
				return null;
			}

			const entityId = Number(id);
			if (type === 'document' && Number.isInteger(entityId) && entityId > 0)
			{
				return this.onOpenInternalLink({ type, id: entityId, hash: '', origin });
			}

			if (!url)
			{
				return null;
			}

			const parsed = parseInternalNoteLink(url);
			if (parsed)
			{
				return this.onOpenInternalLink({ ...parsed, origin });
			}

			return null;
		};
		this.capabilityRefreshTimer = null;
		// Guards the overwrite handler against a parallel entry for the SAME document: the rebuild it
		// runs is a sequence of awaits, and a second signal landing mid-way would stand up a provider
		// next to the one the first pass is still building. Keyed by document rather than global: this
		// controller outlives SPA navigation, so a global latch held by a rebuild of the document the
		// user just left would silently drop the real overwrite of the one they just opened - and that
		// event is never sent twice.
		this.handledContentOverwriteDocumentId = 0;
		// The signal that arrived while the latch above was held. Held rather than dropped: a document
		// rebuilt back into the collaborative format can be overwritten again, so a second signal is a
		// second real change, and the server never repeats it. One slot is enough - the pass it queues
		// re-reads the document, so several signals waiting behind one rebuild describe the same state
		// by the time it runs.
		this.queuedContentOverwriteParams = null;
		// Set by the tab when it asks the server to replace the whole text itself (a version restore),
		// so the push that reports it is told apart from a rewrite that arrived from outside - see
		// expectContentOverwrite().
		this.expectedContentOverwriteOperationId = '';
		this.lastLifecycleToast = null;
		// When a lifecycle event (trash/archive) triggers the access re-check, its own toast
		// already explains the removal - suppress the redundant access-revoked toast.
		this.silentAccessRevoke = false;

		// Cleanup for the active anchor pinning session (see #keepTargetPinned).
		this.anchorPinCleanup = null;

		// Attached to the editor's `update` on every mount so local and remote content changes
		// report the current emptiness upward. Dropped automatically when the editor is destroyed.
		this.handleEditorContentChange = () => {
			this.notifyContentEmpty?.(this.#isEditorContentEmpty());
		};

		// Same lifetime as the handler above, but follows the text rule rather than TipTap's isEmpty.
		this.handleEditorTextChange = () => {
			this.#syncTextEmpty();
		};

		this.editorMount = new EditorMount({ state, getDocumentId, messages });
		this.providerLifecycle = new ProviderLifecycle({
			state,
			schema: getEditorSchema(),
			getEditorMarkdown: () => this.editorMount.readMarkdown(),
			messages,
			onHardDelete: this.onHardDelete,
			onRemoteRename: (title) => this.applyRemoteTitle(title),
			onCapabilities: (params) => {
				if (!this.#isOwnMove(params))
				{
					this.scheduleCapabilityRefresh();
				}
			},
			onLifecycleChange: (reason) => this.#handleLifecycleChange(reason),
			onRemoteContentOverwritten: (params) => { void this.#handleRemoteContentOverwritten(params); },
			onGenesisRefused: (params) => this.#handleGenesisRefused(params),
			onGenesisFailed: (documentId) => this.#handleGenesisFailed(documentId),
			onSaveRefused: (params) => { void this.#handleSaveRefused(params); },
			onDocumentCorrupted: (params) => {
				void this.#recoverBrokenDocument(params);
			},
			onConnectionSettled: (params) => this.#settleCollaborationOutcome(Number(params?.documentId) || 0),
			publicMode: this.isPublicMode,
			// The video-link card is a node of the collaborative document but not content, and only the
			// session that inserted one may take it back out. Every way out of a document ends in a
			// provider teardown - the tab leaving for another document, the editor being unmounted, a
			// remount after an overwrite - so the card leaves from there, while the patch still has a
			// transport to travel on.
			onBeforeTeardown: () => releaseOwnedVideoEmbedForms(this.editorMount.vm?.editor),
		});

		this.handleTitleRename = (newTitle) => {
			void this.renameTitleFromEditor(newTitle);
		};

		this.handleEmojiChange = (emoji) => {
			void this.setDocumentEmoji(emoji);
		};

		this.applyRemoteTitle = (title) => {
			if (typeof title !== 'string' || title === '')
			{
				return;
			}

			const changed = this.state.title !== title;
			this.#dropTitleDefault(title);
			this.state.title = title;
			this.state.titleDraft = title;
			this.editorMount.vm?.updateTitle?.(title);

			// Notify note-app/sidebar so the browser tab title (document.title) follows a push rename.
			// Guard against the twin push path (PULL_EVENT) re-emitting the same rename.
			this.#countTitleRevision(title);
			if (changed)
			{
				this.#emitDocumentRenamed(title);
			}
		};

		this.handleDocRenamed = (event) => {
			const { id, title } = event.getData();
			if (Number(this.getDocumentId()) === id)
			{
				this.#countTitleRevision(title);
				this.#dropTitleDefault(title);
				this.state.title = title;
				this.state.titleDraft = title;
				this.editorMount.vm?.updateTitle?.(title);
			}
			else if (Array.isArray(this.state.ancestors) && this.state.ancestors.some((item) => Number(item?.id) === id))
			{
				this.state.ancestors = this.state.ancestors.map((ancestor) => (
					Number(ancestor?.id) === id ? { ...ancestor, title } : ancestor
				));
			}
		};

		this.handleCollectionRenamed = (event) => {
			const { id, name } = event.getData();
			if (Number(this.state.collectionId) === id)
			{
				this.state.collectionTitle = name;
			}
		};

		// Cross-route bus: react to push payloads handled by the sidebar so the editor's
		// breadcrumb/header stay in sync without an extra BX.PULL subscription.
		this.handlePullEvent = (event) => {
			const { command, params } = event.getData() || {};
			if (!command || !params)
			{
				return;
			}

			if (command === 'documentUpdate')
			{
				this.#applyDocumentRenameFromPull(params);
				this.#applyDocumentEmojiFromPull(params);
			}
			else if (command === 'collectionUpdate')
			{
				this.#applyCollectionRenameFromPull(params);
				this.#applyCollectionEmojiFromPull(params);
			}
		};

		// The app tells the new path of this article after a move of it or of an ancestor.
		this.handleDocumentPathChanged = (event) => {
			const data = event.getData() || {};
			if (Number(data.documentId) === Number(this.getDocumentId()))
			{
				this.applyDocumentPath(data);
			}
		};

		// A move of the article or of an ancestor can change the base and with it the rights. A move made
		// on this page is read at once; one learned from pull for an ancestor waits out the spread. Pull for
		// the article itself reaches the editor through its own transport (onCapabilities).
		this.handleDocumentMoved = (event) => {
			const data = event.getData() || {};
			const documentId = Number(this.getDocumentId());
			const movedId = Number(data.documentId);
			if (documentId <= 0 || !Number.isInteger(movedId) || movedId <= 0)
			{
				return;
			}

			const isAncestor = movedId !== documentId && Array.isArray(this.state.ancestors)
				&& this.state.ancestors.some((ancestor) => Number(ancestor?.id) === movedId);
			if (data.source === 'local' && (movedId === documentId || isAncestor))
			{
				this.scheduleCapabilityRefresh({ immediate: true });
			}
			else if (data.source === 'pull' && isAncestor)
			{
				this.scheduleCapabilityRefresh();
			}
		};

		EventEmitter.subscribe(NoteEvent.DOCUMENT_RENAMED, this.handleDocRenamed);
		EventEmitter.subscribe(NoteEvent.COLLECTION_RENAMED, this.handleCollectionRenamed);
		EventEmitter.subscribe(NoteEvent.PULL_EVENT, this.handlePullEvent);
		EventEmitter.subscribe(NoteEvent.DOCUMENT_PATH_CHANGED, this.handleDocumentPathChanged);
		EventEmitter.subscribe(NoteEvent.DOCUMENT_MOVED, this.handleDocumentMoved);
	}

	#isOwnMove(params: mixed): boolean
	{
		const operationId = params?.operationId;

		return Type.isStringFilled(operationId)
			&& Boolean(this.isOwnMoveOperation(operationId, params?.initiatorUserId))
		;
	}

	// The path of the open article after a move (the fields of C3): only the path changes, the editor is
	// not remounted. A new base takes the pull watch along, as a refresh of the rights does.
	applyDocumentPath(path: Object): void
	{
		if (!Type.isPlainObject(path))
		{
			return;
		}

		this.state.collectionTitle = String(path.collectionTitle ?? '');
		this.state.collectionEmoji = normalizeEmoji(path.collectionEmoji);
		if (Type.isStringFilled(path.collectionState))
		{
			this.state.collectionState = path.collectionState;
		}

		this.state.ancestors = Array.isArray(path.ancestors) ? path.ancestors : [];
		this.#switchCollection(Number(path.collectionId) || 0);
	}

	// documentMove flips state.collectionId - re-extend pull watch on the new collection so cascade/ACL
	// pushes land on this tab.
	#switchCollection(nextCollectionId: number): void
	{
		const previousCollectionId = Number(this.state.collectionId) || 0;
		this.state.collectionId = nextCollectionId;
		if (nextCollectionId <= 0 || nextCollectionId === previousCollectionId)
		{
			return;
		}

		const provider = this.providerLifecycle.provider;
		if (provider && Type.isFunction(provider.refreshCollectionWatch))
		{
			provider.collectionId = nextCollectionId;
			provider.refreshCollectionWatch();
		}
	}

	#applyDocumentRenameFromPull(params: Object): void
	{
		const id = Number(params.documentId);
		const title = typeof params.title === 'string' ? params.title : '';
		if (!Number.isInteger(id) || id <= 0 || title === '')
		{
			return;
		}

		if (Number(this.getDocumentId()) === id)
		{
			const changed = this.state.title !== title;
			this.#dropTitleDefault(title);
			this.state.title = title;
			this.state.titleDraft = title;
			this.editorMount.vm?.updateTitle?.(title);

			// See applyRemoteTitle: keep document.title in sync; guard the twin provider path.
			this.#countTitleRevision(title);
			if (changed)
			{
				this.#emitDocumentRenamed(title);
			}
		}

		// Patch ancestors list - breadcrumb of a child document reflects parent renames.
		if (Array.isArray(this.state.ancestors) && this.state.ancestors.length > 0)
		{
			const next = this.state.ancestors.map((ancestor) => (
				Number(ancestor?.id) === id ? { ...ancestor, title } : ancestor
			));
			this.state.ancestors = next;
		}
	}

	// A push names only what changed: a payload without the key leaves the emoji alone, null removes it.
	#applyDocumentEmojiFromPull(params: Object): void
	{
		const id = Number(params.documentId);
		if (!Number.isInteger(id) || id <= 0 || !('emoji' in params))
		{
			return;
		}

		const emoji = normalizeEmoji(params.emoji);
		const series = this.#emojiSeries.get(id);
		if (series)
		{
			series.confirmed = emoji;
			series.pulled = true;
		}

		if (Number(this.getDocumentId()) === id)
		{
			this.state.emoji = emoji;
			this.editorMount.vm?.updateEmoji?.(emoji);
		}

		if (Array.isArray(this.state.ancestors) && this.state.ancestors.some((ancestor) => Number(ancestor?.id) === id))
		{
			this.state.ancestors = this.state.ancestors.map((ancestor) => (
				Number(ancestor?.id) === id ? { ...ancestor, emoji } : ancestor
			));
		}
	}

	#applyCollectionEmojiFromPull(params: Object): void
	{
		const id = Number(params.collectionId);
		if (!Number.isInteger(id) || id <= 0 || !('emoji' in params))
		{
			return;
		}

		if (Number(this.state.collectionId) === id)
		{
			this.state.collectionEmoji = normalizeEmoji(params.emoji);
		}
	}

	#countTitleRevision(title: string): void
	{
		if (title !== this.#revisionTitle)
		{
			this.#revisionTitle = title;
			this.#titleRevision += 1;
		}
	}

	#emitDocumentRenamed(title: string): void
	{
		EventEmitter.emit(NoteEvent.DOCUMENT_RENAMED, new BaseEvent({
			data: {
				id: Number(this.getDocumentId()),
				title,
				collectionId: Number(this.state.collectionId),
			},
		}));
	}

	#applyCollectionRenameFromPull(params: Object): void
	{
		const id = Number(params.collectionId);
		const name = typeof params.name === 'string' ? params.name : '';
		if (!Number.isInteger(id) || id <= 0 || name === '')
		{
			return;
		}

		if (Number(this.state.collectionId) === id)
		{
			this.state.collectionTitle = name;
		}
	}

	isEditMode(): boolean
	{
		return this.state.mode === 'edit';
	}

	canEdit(): boolean
	{
		return Boolean(this.state.canEdit);
	}

	// The same window as the slot above the title.
	openEmojiPicker(): void
	{
		this.editorMount.vm?.openEmojiPicker?.();
	}

	getDocumentTitle(): string
	{
		return String(this.state.title || '');
	}

	headerDocumentTitle(): string
	{
		if (Type.isStringFilled(this.state.title))
		{
			return this.state.title;
		}

		if (this.state.isLoading)
		{
			// Empty string signals the header to render its inline loader in the title slot.
			return '';
		}

		return `${this.messages.document} #${Number(this.getDocumentId())}`;
	}

	collectionLabel(): string
	{
		// A deleted or archived document names its base too - the lists it is read from are grouped
		// by base, and the path repeats that: "Archive > Knowledge base > Document". The name is not
		// a link there (see DocumentHeader.canOpenCollection); an orphan of the bin, whose base is
		// gone for good, carries no name and gets no segment.
		// Shared access has no collectionId (the workspace is closed to this user), but the
		// container name is still shown — as plain text, see DocumentHeader.pathCrumbs.
		if (!this.state.sharedAccess && !this.state.collectionId)
		{
			return '';
		}

		if (Type.isStringFilled(this.state.collectionTitle))
		{
			return this.state.collectionTitle;
		}

		return '';
	}

	applyCollaborationContext(context: CollaborationContext): void
	{
		const normalizedContext = Type.isPlainObject(context) ? context : {};

		this.state.readOnly = Boolean(normalizedContext.readOnly);
		this.state.currentUser = normalizeCurrentUser(normalizedContext.currentUser ?? this.state.currentUser);
	}

	resolveDocumentContent(documentData: Object): Object | string
	{
		const markdown = documentData.markdown ?? null;

		if (documentData.contentFormat === 'md' && Type.isString(markdown))
		{
			return markdown;
		}

		if (Type.isPlainObject(markdown) && markdown.type === 'doc')
		{
			return cloneDocumentContent(markdown);
		}

		return createEmptyDocument();
	}

	async convertAndStartCollaboration(documentData: Object): Promise<void>
	{
		if (documentData?.contentFormat !== 'md')
		{
			return;
		}

		// A visitor never converts a document into the collaborative format: this whole path exists to
		// write a baseline, and writing is what the public circuit has no right to. The markdown the
		// response carried is already mounted read-only, so there is nothing left to do here.
		if (this.isPublicMode)
		{
			this.state.collaborationStatus = CollaborationStatus.DISCONNECTED;

			return;
		}

		const editor = this.editorMount.vm?.editor;
		const documentId = Number(this.getDocumentId());
		if (!editor || documentId <= 0)
		{
			// Not "this document is not collaborative" but "the state is not ready yet" - the indicator
			// is left as it is, and the next open makes the attempt again.
			return;
		}

		// The local flag is read first and short-circuits the hint: it came from an authoritative
		// refusal, while the hint travels with a cached document and may still say `true` for a document
		// already demoted, so only its `false` adds anything. Both mean the same thing and share one
		// exit - which is what keeps every path out of here from stopping on the pre-connect status.
		const isCollaborationRefused = this.#isCollaborationUnavailable(documentId)
			|| readCollaborationEligibility(documentData?.collaboration?.canEnableCollaboration) === false;
		if (isCollaborationRefused)
		{
			this.state.collaborationUnavailableDocumentId = documentId;
			// Whatever is still queued for this document can never be sent: DocumentUpdateRepository::add
			// rejects a patch for a document that is not in a collaborative format, and the one thing that
			// brings it back - a baseline rebuilt from its own current text - is exactly what was refused
			// here. Left alone, the queue would stay in local storage forever.
			PatchPersistence.clear(documentId);
			this.state.collaborationStatus = CollaborationStatus.DISCONNECTED;
			this.#settleCollaborationOutcome(documentId);

			return;
		}

		try
		{
			await resolveFileNodes(editor, documentId);
			// Re-read after every wait: a refusal may have landed meanwhile, and the user may have left
			// and come back to a document already known not to be collaborative.
			if (this.#isCollaborationUnavailable(documentId))
			{
				return;
			}

			const json = this.editorMount.readData();
			if (!json)
			{
				// Reading the editor threw — the same dead end as the catch below, and the same reason not
				// to leave the indicator in the pre-connect status.
				this.state.collaborationStatus = CollaborationStatus.DISCONNECTED;

				return;
			}

			this.state.content = json;

			const collaboration = documentData?.collaboration ?? {};
			// This is the one place that rebuilds a baseline out of a text the server served: the markdown
			// above went through the editor and came back as the tree below. So the claim is made here, and
			// the checksum names the very string that produced it - the server weighs it against the
			// markdown it holds under the same lock it writes the baseline in, so a text replaced since the
			// response was served costs the claim nothing but its acceptance.
			const markdown = documentData?.markdown ?? null;
			const isRebuiltFromMarkdown = Type.isStringFilled(markdown);
			// The baseline is the markdown and nothing else. A document in the markdown format has an empty
			// journal by construction - the server refuses a patch for one - so a row that does arrive here
			// belongs to the text this rebuild replaces: the overwrite deleted the journal, and only the
			// narrow race in DocumentUpdateRepository::add can leave one behind it. Applying it would merge
			// the replaced text into the baseline built to replace it, which is the loop itself. Dropped for
			// the same reason the server drops them when it accepts the claim. The cursor still moves to the
			// journal head: everything below it is accounted for, exactly as the overwrite recorded.
			const genesisData = {
				patches: [],
				lastPatchId: collaboration.lastPatchId ?? null,
				// The lineage this session opens on. An accepted rebuild claim zeroes it on the server, and
				// the provider follows suit; carried here so a genesis that is not a rebuild keeps the
				// waterline the document actually has instead of reading as a lineage of unknown age.
				materializedUptoId: collaboration.materializedUptoId ?? null,
				markdown: json,
				rebuiltFromMarkdown: isRebuiltFromMarkdown,
				markdownChecksum: isRebuiltFromMarkdown ? crc32Utf8(markdown) : null,
			};
			await this.providerLifecycle.initialize(
				documentId,
				this.state.currentUser,
				genesisData,
			);
			// A provider is what everything below works on: idle tracking, the remount that binds the
			// editor to it, compaction. An attempt that ends without one - the server refused the
			// baseline, or writing it failed technically - is already torn down and reported by now, and
			// the editor mounted by the caller carries the converted content: still editable, but with
			// nowhere to save it (the finally below settles that). A half-built provider must never reach
			// the remount.
			if (!this.providerLifecycle.provider)
			{
				return;
			}
			this.providerLifecycle.startIdleTracking();
			this.#unmountForRemount();
			await this.nextTick();
			// Remount with the CURRENT mode, not a hardcoded false: genesis runs after isLoading is
			// cleared, so the user can enter edit mode while it is still in flight. Remounting
			// read-only then left state.mode = 'edit' with a read-only editor — header "Готово", no
			// toolbar, until the user toggled edit mode again.
			await this.#mountEditorWithContext(this.isEditMode());

			if (this.providerLifecycle.provider)
			{
				this.providerLifecycle.startCompaction();
			}
		}
		catch (error)
		{
			// Conversion failed — tear down without a teardown materialize (fire-and-forget).
			void this.providerLifecycle.destroy({ materialize: false });
			// The attempt is over, so the indicator has to end somewhere. The teardown leaves it in the
			// pre-connect status, which the header renders as "connecting", and nothing would move it
			// again. Unlike a refusal, a technical failure marks nothing: one lost attempt says nothing
			// about whether this document could be collaborative.
			this.state.collaborationStatus = CollaborationStatus.DISCONNECTED;
			if (!this.editorMount.vm)
			{
				await this.nextTick();
				await this.#mountEditorWithContext(false);
			}
			showErrorToast(error?.message || this.messages.loadError);
		}
		finally
		{
			// Convert always remounts read-only (#mountEditorWithContext(false) above), so reflect the
			// current state.mode once conversion settles: an edit session opened during the unawaited
			// reload path (applyRouteDocumentContext md branch, where `ready` -> enterEditMode races the
			// convert remount) -> editable editor, not a stuck read-only one. Idempotent for the awaited
			// caller (#handleRemoteContentOverwritten), which re-applies right after.
			this.#applyEditorState();
			this.#settleCollaborationOutcome(documentId);
		}
	}

	// The server broadcasts this event only for a document that WAS collaborative at the moment of the
	// overwrite (OverwriteDocumentContentCommand). A document rebuilt back into the collaborative format
	// can be overwritten again, so more than one event per document is possible - each one a real change,
	// and each handled. What is dropped is an event for a document this session knows cannot be
	// collaborative at all: that knowledge came from an authoritative refusal, and a document that cannot
	// hold a baseline cannot have been demoted from one.
	async #handleRemoteContentOverwritten(params: Object): Promise<void>
	{
		const documentId = Number(this.getDocumentId());
		if (documentId <= 0 || Number(params?.documentId) !== documentId)
		{
			return;
		}

		if (this.#isCollaborationUnavailable(documentId))
		{
			return;
		}

		if (this.#isStaleOverwrite(params))
		{
			this.#settleClaimOfDroppedOverwrite(params);

			return;
		}

		if (this.handledContentOverwriteDocumentId === documentId)
		{
			// Kept for after the rebuild in flight, not dropped: it reports a change of its own, and the
			// server sends it once. The pass it earns runs below, once the latch is free.
			this.queuedContentOverwriteParams = params;

			return;
		}

		await this.#runUnderOverwriteLatch(documentId, () => this.#rebuildAfterContentOverwritten(documentId, params));
		await this.#drainQueuedContentOverwrite();
	}

	// The latch is keyed by document, and the pass holding it is kept so that a re-read asked for from
	// outside (reloadContentAfterRestore) can wait for it instead of running next to it. Released only
	// by the pass that took it: a rebuild of the previous document finishing late must not free the
	// claim of the rebuild running now.
	async #runUnderOverwriteLatch(documentId: number, task: () => Promise<mixed>): Promise<mixed>
	{
		this.handledContentOverwriteDocumentId = documentId;
		const pass = task();
		this.#overwritePass = pass;
		try
		{
			return await pass;
		}
		finally
		{
			if (this.handledContentOverwriteDocumentId === documentId)
			{
				this.handledContentOverwriteDocumentId = 0;
			}

			if (this.#overwritePass === pass)
			{
				this.#overwritePass = null;
			}
		}
	}

	async #waitForOverwritePass(documentId: number): Promise<void>
	{
		while (this.handledContentOverwriteDocumentId === documentId && this.#overwritePass !== null)
		{
			try
			{
				// eslint-disable-next-line no-await-in-loop
				await this.#overwritePass;
			}
			catch
			{
				// The pass reports its own failure; here it only had to end.
			}
		}
	}

	// A push dropped as already shown may still be the one this tab's restore is waiting for. If newer
	// text than that operation's is on screen, the restore has nothing left to bring: its claim is
	// settled without a rebuild. Otherwise what is shown may be older than the restore - the stamp
	// that dropped the push came from the loaded snapshot, not from an overwrite that was shown - and
	// the document is read again rather than claimed done.
	#settleClaimOfDroppedOverwrite(params: Object): void
	{
		const operationId = String(params?.operationId ?? '');
		if (operationId === '' || operationId !== this.expectedContentOverwriteOperationId)
		{
			return;
		}

		const documentId = Number(this.getDocumentId());
		const ts = Number(params?.ts);
		if (this.#shownOverwriteTs > ts)
		{
			this.expectedContentOverwriteOperationId = '';
			this.#markOperationHandled(operationId, ts);
			this.onContentRefreshed?.({ documentId, operationId, source: 'superseded' });

			return;
		}

		void this.reloadContentAfterRestore(operationId);
	}

	// The document is read again on behalf of a restore whose push did not come (or is not coming: the
	// answer said so). Same path and same latch as a pushed overwrite, so a late push and this read
	// cannot both rebuild the editor: whichever runs second finds the operation handled.
	//
	// @return true when the text the restore wrote is on screen, false when the read failed or no
	//         longer belongs to the document on screen.
	async reloadContentAfterRestore(operationId: ?string): Promise<boolean>
	{
		const documentId = Number(this.getDocumentId());
		if (documentId <= 0)
		{
			return false;
		}

		const claimedId = String(operationId ?? '');
		await this.#waitForOverwritePass(documentId);
		if (Number(this.getDocumentId()) !== documentId)
		{
			return false;
		}

		if (claimedId !== '' && this.#handledOperationIds.has(claimedId))
		{
			return true;
		}

		if (claimedId !== '' && this.expectedContentOverwriteOperationId === claimedId)
		{
			this.expectedContentOverwriteOperationId = '';
		}

		const shown = await this.#runUnderOverwriteLatch(
			documentId,
			() => this.#rebuildAfterContentOverwritten(
				documentId,
				{ documentId, operationId: claimedId },
				{ source: 'reread', claimed: true },
			),
		);
		await this.#drainQueuedContentOverwrite();

		return shown === true;
	}

	// One pass for whatever arrived while the previous one was running. Not a loop of its own: the pass
	// goes through the handler above, so it takes the latch again and drains anything that lands during
	// it by the same route. The slot is emptied before the pass starts, so a signal it receives is a
	// signal about the state that pass reads - not the one it was waiting behind.
	async #drainQueuedContentOverwrite(): Promise<void>
	{
		const queued = this.queuedContentOverwriteParams;
		if (queued === null)
		{
			return;
		}

		this.queuedContentOverwriteParams = null;
		await this.#handleRemoteContentOverwritten(queued);
	}

	// @return true when the overwritten text is on screen now.
	async #rebuildAfterContentOverwritten(
		documentId: number,
		params: Object,
		{ source = 'push', claimed = false }: { source?: string, claimed?: boolean } = {},
	): Promise<boolean>
	{
		// [NEW-B] PushNotificationService::sendDocumentContentOverwritten deliberately does NOT
		// exclude the initiator (unlike documentArchive/documentDelete) — an out-of-band overwrite
		// must reach even the initiator's own open tab so it rebuilds too. That means MY OWN
		// restore/overwrite arrives back at me as this same push. The rebuild below still has to
		// run (server state genuinely changed), but the "someone else changed it" toast is wrong when
		// byUserId is me — and just as wrong when the push names no author at all.
		const byUserId = Number(params?.byUserId);
		const isAuthorKnown = Number.isInteger(byUserId) && byUserId > 0;
		const isOwnAction = isAuthorKnown && byUserId === Number(this.state.currentUser?.id);

		// A rebuild puts the server's text on screen. That is right for someone reading the document and
		// destructive for someone typing into it: the overwrite deleted the journal and demoted the
		// document, so everything this session typed is already gone from the server - the editor holds
		// the only copy left, and the rebuild would be the moment it disappears. An open edit session
		// therefore keeps what it has.
		//
		// Unless this tab is the one that asked for the replacement: a version restore goes through the
		// same command and comes back as this same push, and there the old text is exactly what the user
		// chose to bring back. Told apart by the tab's own claim rather than by the author, because a
		// REST rewrite by an integration running under this very account is not this user's doing.
		// Consumed either way: a restore made outside an edit session takes the ordinary path anyway, and a
		// claim left standing for an operation already reported would be a claim on the next push.
		const operationId = String(params?.operationId ?? '');
		const wasAskedForHere = this.#consumeExpectedContentOverwrite(operationId, params?.initiatorUserId) || claimed;
		if (this.isEditMode() && !wasAskedForHere)
		{
			await this.#keepLocalContentAfterOverwrite(documentId, isAuthorKnown && !isOwnAction);
			// Handled, so a replay does not take the edit session apart again - but not shown: the
			// watermark stays where the screen is.
			this.#markOperationHandled(operationId, Number(params?.ts));

			return false;
		}

		// The rebuild reads the document through the collaboration read, which the public circuit does not
		// have. A visitor keeps what is on screen until they reload the page themselves: stale text beats
		// a 401 in the console and beats a document that stops drawing halfway.
		if (this.isPublicMode)
		{
			return false;
		}

		// Read first, tear down second. A re-read that failed, was superseded by a newer load, or landed
		// after the user moved on leaves the editor exactly as it is, provider included: staying with the
		// current state beats dismantling the editor with nothing to put in its place.
		const read = await this.#readOverwrittenDocument(documentId, source !== 'reread');
		if (read === null)
		{
			return false;
		}

		const { data, titleOutdated } = read;
		// The title travels with the text: a restore brings back both. Unless the title on screen changed
		// while the document was being read, twice over - then the screen has the newer one.
		if (!titleOutdated && Type.isStringFilled(data.title))
		{
			this.applyRemoteTitle(data.title);
		}

		const contentFormat = String(data.contentFormat ?? 'md');
		const patches = Array.isArray(data.patches) ? data.patches : [];
		const lastPatchId = data.lastPatchId ?? null;
		// Authoritative on this path: loadForCollaboration reads the document uncached.
		const canEnableCollaboration = readCollaborationEligibility(data.canEnableCollaboration);

		const documentData = {
			markdown: data.markdown ?? null,
			contentFormat,
			collaboration: {
				patches,
				lastPatchId,
				canEnableCollaboration,
				materializedUptoId: data.materializedUptoId ?? null,
			},
		};

		// Content was overwritten out-of-band, so the local Y.Doc is stale — do NOT materialize it back
		// over the fresh server state. Fire-and-forget; the state above is already in hand.
		//
		// Whatever the flush manager still held goes with it rather than being saved and sent. The queue
		// describes the text the overwrite replaced on every path out of here, not only on the two that
		// clear local storage below: it is refused while the document is out of the collaborative format
		// and taken the moment somebody rebuilds it onto the new text, and being taken is the worse of the
		// two - that is the replaced text merging back in.
		void this.providerLifecycle.destroy({ materialize: false, discardPending: true });

		// The editor app (which hosts the activity-line chip) is unmounted+remounted below, so its
		// live `content_changed` update is lost — refresh the bootstrap prop from this reload's
		// fresh lastChange, or the chip would revert to the pre-overwrite time (same normalization
		// as applyLoadedDocument).
		this.state.lastChange = Type.isPlainObject(data.lastChange) ? data.lastChange : null;
		// createdAt is immutable; only adopt a fresh value if the reload actually carried one,
		// otherwise keep the bootstrap value so the remounted chip's fallback stays correct.
		if (typeof data.createdAt === 'string' && data.createdAt !== '')
		{
			this.state.createdAt = data.createdAt;
		}
		if (typeof data.updatedAt === 'string' && data.updatedAt !== '')
		{
			this.state.updatedAt = data.updatedAt;
		}
		this.state.content = this.resolveDocumentContent(documentData);
		this.#unmountForRemount();
		await this.nextTick();
		await this.#mountEditorWithContext(this.isEditMode());

		if (canEnableCollaboration === false)
		{
			this.state.collaborationUnavailableDocumentId = documentId;
			// Nothing still queued for this document can ever be sent: DocumentUpdateRepository::add
			// rejects a patch for a document that is no longer in a collaborative format. Left alone, the
			// queue would stay in local storage forever, unappliable at any future open.
			PatchPersistence.clear(documentId);
			this.state.collaborationStatus = CollaborationStatus.DISCONNECTED;
		}
		else if (contentFormat === 'md')
		{
			// The ordinary end of an overwrite for a session that was only reading: the document comes back
			// as plain markdown, and the genesis flow puts it back into the collaborative format on the new
			// text - PM JSON -> Y.Doc -> provider.connect with patches=[]. The baseline is a rebuild of the
			// text this very response carried, which is the claim the server accepts it under.
			await this.convertAndStartCollaboration(documentData);
		}
		else
		{
			// The document is collaborative again on a journal somebody has already rebuilt, and that is
			// the one state in which the queue left in local storage would be ACCEPTED - putting the
			// replaced text back into the text that replaced it. Emptied before the provider connects,
			// because connecting is what sends it.
			PatchPersistence.clear(documentId);
			const providerData = {
				yjsState: data.yjsState ?? null,
				markdown: data.markdown ?? null,
				patches,
				lastPatchId,
				materializedUptoId: data.materializedUptoId ?? null,
			};
			await this.providerLifecycle.initialize(documentId, this.state.currentUser, providerData);
			this.providerLifecycle.startIdleTracking();
			// The editor was mounted above with provider=null (just destroyed); remount so its
			// collaboration binding (ySync/flush/pull) attaches to the freshly created provider.
			this.#unmountForRemount();
			await this.nextTick();
			await this.#mountEditorWithContext(this.isEditMode());
			if (this.providerLifecycle.provider)
			{
				this.providerLifecycle.startCompaction();
			}
		}

		// The yjs branch mounts with isEditMode() but still needs readOnly/toolbar/provider synced here;
		// for the md branch convertAndStartCollaboration already restored state from state.mode -> this is
		// an idempotent re-apply. All three branches above end an attempt, so the outcome is settled here
		// once instead of in each of them.
		this.#applyEditorState();
		this.#settleCollaborationOutcome(documentId);

		// One toast per handled event, and only when the overwrite has a named author who is not me: a
		// push without an author says nothing about who to point at.
		if (isAuthorKnown && !isOwnAction)
		{
			this.#notifyContentOverwritten();
		}

		this.#markOverwriteShown(operationId, Number(params?.ts));
		this.onContentRefreshed?.({
			documentId,
			operationId: wasAskedForHere && operationId !== '' ? operationId : null,
			source,
		});

		return true;
	}

	// The read behind a rebuild. A rename that lands on the screen while the read is in the air makes
	// the title it brings back stale, so the document is read once more; a second rename during that
	// read leaves the screen's title alone. A read reported as failed shows its error unless the caller
	// reports failures its own way.
	//
	// @return null when the read failed, was superseded by a newer load, or the user moved on.
	async #readOverwrittenDocument(documentId: number, reportError: boolean): Promise<?Object>
	{
		let data = {};
		for (let attempt = 0; attempt < 2; attempt++)
		{
			const requestId = this.state.loadRequestId + 1;
			this.state.loadRequestId = requestId;
			const titleRevision = this.#titleRevision;

			try
			{
				// eslint-disable-next-line no-await-in-loop
				data = (await getDocumentService().loadForCollaboration({ documentId })) ?? {};
			}
			catch (error)
			{
				if (reportError)
				{
					showErrorToast(error?.message || this.messages.loadError);
				}

				return null;
			}

			if (this.state.loadRequestId !== requestId || Number(this.getDocumentId()) !== documentId)
			{
				return null;
			}

			if (this.#titleRevision === titleRevision)
			{
				return { data, titleOutdated: false };
			}
		}

		return { data, titleOutdated: true };
	}

	// The text of this overwrite is on screen: what is older is shown too, and the names kept only to
	// reject replays older than that go - the stamp rejects them by itself now.
	#markOverwriteShown(operationId: string, ts: number): void
	{
		const stamp = Number.isInteger(ts) && ts > 0 ? ts : this.#shownContentTimestamp();
		this.#shownOverwriteTs = Math.max(this.#shownOverwriteTs, stamp);

		const shown = this.#shownTimestamp();
		this.#handledOperationIds.forEach((handledTs, handledId) => {
			if (handledTs < shown)
			{
				this.#handledOperationIds.delete(handledId);
			}
		});

		// A read has no stamp of its own; it stands for everything shown so far, which keeps its name
		// until the watermark moves past it.
		this.#markOperationHandled(operationId, stamp > 0 ? stamp : shown);
	}

	#markOperationHandled(operationId: string, ts: number): void
	{
		if (operationId === '')
		{
			return;
		}

		this.#handledOperationIds.set(operationId, Number.isInteger(ts) && ts > 0 ? ts : this.#shownTimestamp());
	}

	#shownTimestamp(): number
	{
		return Math.max(this.#shownOverwriteTs, this.#shownContentTimestamp());
	}

	/**
	 * A push that is not newer than what the editor has already taken in announces nothing: whatever
	 * it reports is on screen. Channels replay their backlog to every reconnecting client, so
	 * without this one stale overwrite would rebuild the editor and claim "changed by someone else"
	 * again on every reconnect - on a flaky connection, endlessly.
	 *
	 * Two things count as "already taken in": the change the loaded content is at, and the last
	 * overwrite this session put on screen. The second one carries the check alone when the first is
	 * unknown - the loaded snapshot reports no time of its own unless the change that produced it
	 * has recorded authors. An overwrite received but not shown (the read failed, an edit session
	 * kept its text) moves neither; its name alone keeps its replay out.
	 */
	#isStaleOverwrite(params: Object): boolean
	{
		const operationId = String(params?.operationId ?? '');
		if (operationId !== '' && this.#handledOperationIds.has(operationId))
		{
			return true;
		}

		const ts = Number(params?.ts);
		if (!Number.isInteger(ts) || ts <= 0)
		{
			return false;
		}

		// Seconds are coarse: a named overwrite in the second already shown may be a write of its own,
		// and only its name can tell. One without a name has nothing but the stamp.
		return operationId === '' ? ts <= this.#shownTimestamp() : ts < this.#shownTimestamp();
	}

	/**
	 * When the content the editor is showing was last changed, in seconds. Both this and the push
	 * timestamp come from the server clock, so they are comparable; zero means the loaded snapshot
	 * said nothing about its own age.
	 */
	#shownContentTimestamp(): number
	{
		const ms = Date.parse(String(this.state.lastChange?.time || ''));

		return Number.isNaN(ms) ? 0 : Math.floor(ms / 1000);
	}

	// Detaches an open edit session from a document that has been overwritten out of band: the provider
	// goes, the text stays. The Y.Doc dies with the provider (PushPullYjsProvider.destroy), so the editor
	// cannot keep its collaborative binding - it is remounted from a snapshot of what it shows right now,
	// plain and unconnected. Nothing is materialized on the way out: the local document is a fork of a
	// text the server has already replaced, and writing it back would overwrite the change that just
	// arrived. The document is not re-read either, which is the point - a re-read is what would bring the
	// replacing text here. The activity chip therefore keeps the time it was mounted with; the toast, not
	// the chip, is what tells the user the document has moved on without them. The remount still drops
	// whatever past state the page had put into the editor, so the page is told to paint it again.
	async #keepLocalContentAfterOverwrite(documentId: number, isForeignAuthor: boolean): Promise<void>
	{
		// Read before anything is torn down: this snapshot is the user's work. A read that fails leaves
		// the content as it was loaded - worse than the snapshot, but the remount below is not optional:
		// the editor cannot stay bound to a Y.Doc that is about to be destroyed.
		const rescued = this.editorMount.readData();
		// Where the caret was, for the same reason. The node holding it is about to be destroyed, and the
		// browser has nowhere to put focus but the body - which is the one place from which the text this
		// method just rescued cannot be selected or copied without reaching for the mouse.
		const caret = this.#readCaretPosition();

		// Whatever the flush manager still held describes the text the overwrite replaced, so it must not
		// travel to the server at all: DocumentUpdateRepository::add rejects it while the document is out
		// of the collaborative format, and the moment somebody rebuilds the document onto the new text it
		// would be accepted - merging the replaced text back in. Dropped on the way out for both reasons.
		void this.providerLifecycle.destroy({ materialize: false, discardPending: true });
		PatchPersistence.clear(documentId);
		this.state.collaborationStatus = CollaborationStatus.DISCONNECTED;
		// Before the awaits below, not after: the remount takes frames, and a press of Done inside them
		// would find saving still open and close the session without a word.
		this.#settleCollaborationOutcome(
			documentId,
			isForeignAuthor ? this.messages?.contentOverwrittenKept : null,
		);

		if (rescued)
		{
			this.state.content = rescued;
		}
		this.#unmountForRemount();
		await this.nextTick();
		// A navigation may have started while the tick resolved. Mounting here would then paint the text
		// of the document being left over the one being opened, and the navigation would mount again.
		if (Number(this.getDocumentId()) !== documentId)
		{
			return;
		}

		await this.#mountEditorWithContext(this.isEditMode());
		this.#applyEditorState();
		this.#restoreCaretPosition(caret);
		this.onContentRefreshed?.({ documentId, operationId: null, source: 'kept' });
	}

	// Null unless the caret was inside the editor body: focus that was somewhere else (the title, a
	// dialog, nothing at all) is not ours to move.
	#readCaretPosition(): ?number
	{
		const editor = this.editorMount.vm?.editor;
		if (!editor?.isFocused)
		{
			return null;
		}

		const position = editor.state?.selection?.from;

		return Number.isInteger(position) ? position : null;
	}

	#restoreCaretPosition(position: ?number): void
	{
		if (position === null)
		{
			return;
		}

		const editor = this.editorMount.vm?.editor;
		if (typeof editor?.commands?.focus !== 'function')
		{
			return;
		}

		// The rescued text is the same document, so the offset still points where it pointed - but it is
		// clamped by the editor anyway, and a mount that produced no editor simply leaves focus alone.
		editor.commands.focus(position);
	}

	// A patch came back refused: the document was taken out of the collaborative format while this session
	// was typing into it, and the queue that carried the text is gone with the refusal. The situation is
	// the same one the overwrite push describes, and it is handled the same way - the text on screen is
	// kept and saving closes - the difference being only which of the two arrives first. Whichever does,
	// the other finds the claim taken and stays out.
	//
	// The push is the ordinary path and this is the backstop: a session that never received it (pull down,
	// tab asleep, the push lost) otherwise learns nothing and goes on typing into a document that keeps
	// nothing.
	async #handleSaveRefused(params: Object): Promise<void>
	{
		const documentId = Number(this.getDocumentId());
		if (documentId <= 0 || Number(params?.documentId) !== documentId)
		{
			return;
		}

		if (this.handledContentOverwriteDocumentId === documentId)
		{
			return;
		}

		// Saving has already ended for this document, with the user told once. A second refusal - the next
		// queued patch, a persisted one sent on reconnect - says nothing new.
		if (this.#hasNoPersistencePath())
		{
			return;
		}

		await this.#runUnderOverwriteLatch(documentId, async () => {
			// Someone reading has nothing queued and nothing to rescue, so there is nothing to keep: the
			// provider goes and the outcome is settled without a word (a reader is told nothing - see
			// #settleCollaborationOutcome). The refusal came from a patch, so this is the rare case of a
			// session that left edit mode while its last patch was still in the air.
			if (!this.isEditMode())
			{
				void this.providerLifecycle.destroy({ materialize: false, discardPending: true });
				PatchPersistence.clear(documentId);
				this.state.collaborationStatus = CollaborationStatus.DISCONNECTED;
				this.#settleCollaborationOutcome(documentId);

				return;
			}

			// The author of the replacement is not known here - a refusal carries no author - so the notice
			// is the general one about saving being closed rather than the one naming someone else's change.
			await this.#keepLocalContentAfterOverwrite(documentId, false);
		});

		// This path holds the same latch, so a push that arrived under it is waiting in the same slot.
		await this.#drainQueuedContentOverwrite();
	}

	// Claimed by the tab before it asks the server for a replacement of the whole text (a version
	// restore), and consumed by the push that reports THAT replacement. One-shot: an attempt that failed
	// releases it (cancelExpectedContentOverwrite), and reading the document again drops it
	// (applyLoadedDocument), so it cannot outlive the session it was made in.
	//
	// The claim is the identifier of the operation, and the caller has to carry it into the request: the
	// document number would not do. A rewrite from outside can land on the same document while the restore
	// is still in flight - the push travels faster than the answer to the request that caused it - and a
	// claim naming only the document would spend itself on that foreign write, applying somebody else's
	// text over an open edit session. Named, the tab recognises its own operation and treats every other
	// as what it is.
	//
	// Claimed whatever the format of the document: whether a push follows is told by the answer to the
	// request (contentPushed), and a claim with no push coming is settled by reading the document again
	// (reloadContentAfterRestore).
	//
	// @return the identifier to send with the request.
	expectContentOverwrite(): string
	{
		this.expectedContentOverwriteOperationId = createOperationId();

		return this.expectedContentOverwriteOperationId;
	}

	cancelExpectedContentOverwrite(): void
	{
		this.expectedContentOverwriteOperationId = '';
	}

	// Spent only by the push that names the same operation and this user as its initiator. A push naming
	// another operation - a REST overwrite carries a name of the server's own - is somebody else's write and
	// leaves the claim where it is: the restore it belongs to has its own push still coming. So does a
	// push with our id from another user, or one that does not name its initiator: the id alone is
	// readable by everyone who receives the push of the document.
	#consumeExpectedContentOverwrite(operationId: mixed, initiatorUserId: mixed): boolean
	{
		const claimed = String(this.expectedContentOverwriteOperationId || '');
		if (claimed === '' || String(operationId ?? '') !== claimed)
		{
			return false;
		}

		const initiator = Number(initiatorUserId);
		if (!Number.isInteger(initiator) || initiator <= 0 || initiator !== Number(this.state.currentUser?.id))
		{
			return false;
		}

		this.expectedContentOverwriteOperationId = '';

		return true;
	}

	// The server refused to write a collaborative baseline. This session offered the one baseline the
	// server accepts for a document taken out of the collaborative format - a rebuild of its own current
	// text - and was still refused, so every further attempt from here would be refused the same way.
	// Unlike an incoming overwrite, nothing about the content changed - only our attempt to raise
	// collaboration failed. So the document is not re-read, no provider is built again, and the user is
	// told nothing here: the text on screen is the server's own and current. What it can no longer do is
	// travel back to the server - see #settleCollaborationOutcome, called by every path that ends an
	// attempt.
	#handleGenesisRefused(params: Object): void
	{
		const documentId = Number(this.getDocumentId());
		if (documentId <= 0 || Number(params?.documentId) !== documentId)
		{
			return;
		}

		this.state.collaborationUnavailableDocumentId = documentId;

		// Push teardown: the provider never connected, and its local Y.Doc must not be materialized over
		// the server's markdown. State reset runs synchronously inside destroy(), so the terminal status
		// set below still wins (same ordering as ProviderLifecycle.handleConnectError).
		// Pending updates go with it: the refusal is final, and the server rejects every patch for a
		// document that is not collaborative - a send would only put the queue back into local storage.
		void this.providerLifecycle.destroy({ materialize: false, discardPending: true });
		PatchPersistence.clear(documentId);
		this.state.collaborationStatus = CollaborationStatus.DISCONNECTED;
	}

	// The stored collaborative state cannot be read. Someone who may edit asks the server to drop it and
	// reads the document again: it comes back as markdown and is rebuilt the way a restored version is.
	async #recoverBrokenDocument(params: Object): Promise<void>
	{
		const documentId = Number(params?.documentId) || 0;
		if (documentId <= 0 || Number(this.getDocumentId()) !== documentId)
		{
			return;
		}

		if (this.isPublicMode)
		{
			this.#failBrokenDocumentRecovery(documentId);

			return;
		}

		if (!this.canEdit())
		{
			await this.#showBrokenDocumentToReader(documentId);

			return;
		}

		const resets = this.#brokenStateResets.get(documentId) ?? 0;
		if (resets >= 2)
		{
			this.#failBrokenDocumentRecovery(documentId);

			return;
		}

		this.#brokenStateResets.set(documentId, resets + 1);
		const recovery = { documentId };
		this.#brokenStateRecovery = recovery;
		try
		{
			await this.#resetAndReread(documentId, params);
		}
		finally
		{
			if (this.#brokenStateRecovery === recovery)
			{
				this.#brokenStateRecovery = null;
			}
		}
	}

	async #resetAndReread(documentId: number, params: Object): Promise<void>
	{
		const operationId = this.expectContentOverwrite();
		let outcome = '';
		try
		{
			({ outcome } = await getDocumentService().resetBrokenState({
				documentId,
				yjsStateChecksum: String(params?.yjsStateChecksum ?? ''),
				operationId,
			}));
		}
		catch
		{
			this.#cancelExpectedContentOverwriteOf(operationId);
			this.#failBrokenDocumentRecovery(documentId);

			return;
		}

		// The user may have moved to another document meanwhile: it is not the one to read again.
		const isSameDocument = Number(this.getDocumentId()) === documentId;
		const isReset = outcome === 'reset';
		if (!isReset || !isSameDocument)
		{
			this.#cancelExpectedContentOverwriteOf(operationId);
		}

		if (!isSameDocument)
		{
			return;
		}

		const isShown = await this.reloadContentAfterRestore(isReset ? operationId : null);
		if (!isShown)
		{
			this.#failBrokenDocumentRecovery(documentId);
		}
	}

	// Releases only the claim of this operation: a newer one belongs to another request.
	#cancelExpectedContentOverwriteOf(operationId: string): void
	{
		if (this.expectedContentOverwriteOperationId === operationId)
		{
			this.cancelExpectedContentOverwrite();
		}
	}

	// A reader cannot repair the document, so it is shown from its stored text, read only and without a
	// provider. A document somebody has repaired meanwhile comes back as markdown and opens the usual way.
	async #showBrokenDocumentToReader(documentId: number): Promise<void>
	{
		await this.#waitForOverwritePass(documentId);
		if (Number(this.getDocumentId()) !== documentId)
		{
			return;
		}

		const outcome = await this.#runUnderOverwriteLatch(
			documentId,
			() => this.#showStoredTextOfBrokenDocument(documentId),
		);
		await this.#drainQueuedContentOverwrite();
		if (Number(this.getDocumentId()) !== documentId)
		{
			return;
		}

		if (outcome === 'repaired')
		{
			const isShown = await this.reloadContentAfterRestore(null);
			if (isShown)
			{
				return;
			}
		}

		if (outcome !== 'shown')
		{
			this.#failBrokenDocumentRecovery(documentId);
		}
	}

	// @return 'shown' when the stored text is on screen, 'repaired' when the document is markdown again,
	//         'failed' otherwise.
	async #showStoredTextOfBrokenDocument(documentId: number): Promise<string>
	{
		let data = null;
		try
		{
			data = await getDocumentService().loadForCollaboration({ documentId, withMarkdown: true });
		}
		catch
		{
			return 'failed';
		}

		if (Number(this.getDocumentId()) !== documentId)
		{
			return 'failed';
		}

		const contentFormat = String(data?.contentFormat ?? '');
		if (contentFormat === 'md')
		{
			return 'repaired';
		}

		const markdown = data?.markdown ?? null;
		if (contentFormat !== 'yjs' || !(Type.isString(markdown) || Type.isPlainObject(markdown)))
		{
			return 'failed';
		}

		this.state.content = this.resolveDocumentContent({ contentFormat: 'md', markdown });
		this.#unmountForRemount();
		await this.nextTick();
		if (Number(this.getDocumentId()) !== documentId)
		{
			return 'failed';
		}

		await this.#mountEditorWithContext(this.isEditMode());
		this.#applyEditorState();
		this.#settleCollaborationOutcome(documentId, '');

		return 'shown';
	}

	// Settled here rather than by the lifecycle, which leaves a corrupted attempt to this layer. The recovery
	// stays out of sight, so the settlement adds no message either.
	#failBrokenDocumentRecovery(documentId: number): void
	{
		if (Number(this.getDocumentId()) !== documentId)
		{
			return;
		}

		this.#settleCollaborationOutcome(documentId, '');
	}

	#handleGenesisFailed(documentId: number): void
	{
		if (documentId > 0 && Number(this.getDocumentId()) === documentId)
		{
			this.state.genesisFailedDocumentId = documentId;
		}
	}

	#isCollaborationUnavailable(documentId: number): boolean
	{
		return documentId > 0 && Number(this.state.collaborationUnavailableDocumentId) === documentId;
	}

	// Called by every path that ENDS an attempt to stand up collaborative editing - accepted, refused,
	// failed technically or torn down. The outcome answers a question beyond the indicator: a document
	// left without a provider has no path that persists text - the server rejects a patch for a document
	// that is not collaborative, finishEdit materializes through the provider that is not there, and no
	// ordinary save exists. A LIVE provider that merely lost its connection or went to sleep on idle is
	// the opposite case: what is typed waits in the local queue and leaves with the next connection.
	// Hence the test is the provider, not the indicator - the offline label is shown for both.
	//
	// What follows from it is that SAVING is over, not editing. The text already typed is the user's own
	// work and the only copy of it left, so the session stays open and the body editable: it is there to
	// be read, selected and carried somewhere else. Only the ways back to the server close - the Done
	// button (finishEdit), and an import that would replace the body with something else.
	//
	// A reload fixes the document but not the work: reopening the page rebuilds the collaborative format on
	// the server's text (CollaborationEligibility), and a connection that simply failed to come up comes up
	// again - but in both cases what is on screen right now is replaced by what the server holds. Hence the
	// wording: copy the text BEFORE reloading.
	#settleCollaborationOutcome(documentId: number, toast: ?string = null): void
	{
		if (!Number.isInteger(documentId) || documentId <= 0 || Number(this.getDocumentId()) !== documentId)
		{
			return;
		}

		if (this.providerLifecycle.provider)
		{
			// The flag holds one document at a time, so a provider standing for the one open now makes
			// whatever it held stale - the tab moved on to a document that persists text.
			this.state.collaborationSettledWithoutProviderDocumentId = 0;

			return;
		}

		// Already settled: stay silent. A second pass over the same outcome must not say the same thing
		// to the user twice.
		if (Number(this.state.collaborationSettledWithoutProviderDocumentId) === documentId)
		{
			return;
		}

		this.state.collaborationSettledWithoutProviderDocumentId = documentId;
		// Only someone who is mid-edit has anything to lose and anything to do about it. A reader has no
		// unsaved work and nothing to carry anywhere, so a notice would interrupt reading and ask for
		// nothing in return.
		if (this.isEditMode())
		{
			this.#showLifecycleToast(toast ?? this.messages?.saveBlocked);
		}
	}

	#hasNoPersistencePath(): boolean
	{
		const documentId = Number(this.getDocumentId());

		return documentId > 0
			&& Number(this.state.collaborationSettledWithoutProviderDocumentId) === documentId;
	}

	// Why saving is unavailable, or null when it is available. Reported outward so the surface that owns
	// the Done button can block it and say why: a button that finishes an edit session without saving it
	// would throw the text away silently.
	saveBlockedReason(): ?string
	{
		return this.#hasNoPersistencePath() ? (this.messages?.saveBlocked ?? null) : null;
	}

	#notifyContentOverwritten(): void
	{
		notify({
			content: BX.message('NOTE_EDITOR_CONTENT_OVERWRITTEN'),
			position: 'top-right',
			autoHideDelay: 5000,
		});
	}

	applyLoadedDocument(documentData: DocumentData): void
	{
		// A document read anew is a new baseline: an unspent claim from before it belongs to a text that
		// is no longer on screen, and what was shown or handled before describes another text.
		this.expectedContentOverwriteOperationId = '';
		this.#shownOverwriteTs = 0;
		this.#handledOperationIds.clear();
		this.state.collectionId = Number(documentData.collectionId || 0);
		this.state.collectionTitle = String(documentData.collectionTitle || '');
		this.state.collectionEmoji = normalizeEmoji(documentData.collectionEmoji);
		// An answer built before the field shipped names no state, and the base is read as live -
		// which is what the overwhelming majority of them are.
		this.state.collectionState = String(documentData.collectionState || 'live');
		this.state.ancestors = Array.isArray(documentData.ancestors) ? documentData.ancestors : [];
		this.#hydratePublicAncestors(Number(this.getDocumentId()));
		this.state.canEdit = this.#allowedToEdit(Boolean(documentData.canEdit), Boolean(documentData.isTemplate));
		// Before the provider is created, which takes the right at birth.
		this.providerLifecycle.setCanEdit(this.state.canEdit);
		this.state.canEditCollection = Boolean(documentData.canEditCollection);
		this.state.canManagePermissions = Boolean(documentData.canManagePermissions);
		this.state.isMain = Boolean(documentData.isMain);
		this.state.isTemplate = Boolean(documentData.isTemplate);
		this.state.templateIsPublic = this.state.isTemplate && documentData.template?.isPublic === true;
		this.state.isArchived = Boolean(documentData.isArchived);
		this.state.archivedAt = documentData.archivedAt ?? null;
		this.state.isTrashed = Boolean(documentData.isTrashed);
		this.state.recycleBinId = documentData.recycleBinId == null ? null : Number(documentData.recycleBinId);
		this.state.trashedAt = documentData.trashedAt ?? null;
		this.state.isOrphan = Boolean(documentData.isOrphan);
		this.state.canRestore = Boolean(documentData.canRestore);
		this.state.canHardDelete = Boolean(documentData.canHardDelete);
		// The size of the level of the node, added to the open context. Missing from an older
		// answer, and then the screen simply draws no counter.
		this.state.childCount = Number(documentData.childCount) || 0;
		this.state.hasChildren = Boolean(documentData.hasChildren);
		this.state.trashExpiresAt = documentData.trashExpiresAt ?? null;
		this.state.trashedWithCollection = Boolean(documentData.trashedWithCollection);
		this.state.sharedAccess = Boolean(documentData.sharedAccess);
		this.state.title = String(documentData.title || '');
		this.state.titleDraft = this.state.title;
		this.state.isTitleDefault = Boolean(documentData.isTitleDefault);
		this.#revisionTitle = this.state.title;
		this.state.emoji = normalizeEmoji(documentData.emoji);
		this.state.content = this.resolveDocumentContent(documentData);
		// [#6] Base snapshot for the views widget — null falls back to its own getViews call.
		this.state.initialViews = Type.isPlainObject(documentData.views) ? documentData.views : null;
		// Backlinks counter for the chip of incoming links. A payload without the key (an
		// older answer, or the feature switched off) stays null — the widget then reads the count
		// itself and gets a neutral zero, which renders no chip at all.
		this.state.initialBacklinks = Type.isPlainObject(documentData.backlinks) ? documentData.backlinks : null;
		// An answer without the key (an older backend) leaves every file to the resolver.
		this.state.initialFiles = Type.isPlainObject(documentData.files) ? documentData.files : null;
		// [#2] Bootstrap snapshot for the activity-line chip — already normalized upstream in
		// note.app's route-document-resolver.js (or null if the backend has nothing to report yet).
		this.state.lastChange = Type.isPlainObject(documentData.lastChange) ? documentData.lastChange : null;
		// ISO creation timestamp - spread from the resolver payload (route-document-resolver's
		// ...row). Used for the chip's "Created …" fallback when there is no last-change info.
		this.state.createdAt = typeof documentData.createdAt === 'string' && documentData.createdAt !== ''
			? documentData.createdAt
			: null;
		// The date of the last change - the only piece of the meta line a visitor keeps besides the
		// incoming links. Read from the public answer, which reports it as updatedAt.
		this.state.updatedAt = typeof documentData.updatedAt === 'string' && documentData.updatedAt !== ''
			? documentData.updatedAt
			: null;
		// Bell state — null falls back to the bell's own getState call on mount.
		this.state.initialSubscription = Type.isPlainObject(documentData.subscription) ? documentData.subscription : null;
		// Star state - bundled next to the bell. A payload without the key (an older answer)
		// stays null, which leaves the star exactly as it behaved before: sidebar store only.
		this.state.initialFavorite = typeof documentData.isFavorite === 'boolean' ? documentData.isFavorite : null;
		const collaborationContext = extractCollaborationContext(documentData);
		if (!this.state.canEdit || this.state.isArchived || this.state.isTrashed)
		{
			collaborationContext.readOnly = true;
		}
		this.applyCollaborationContext(collaborationContext);
	}

	// The chain of parents of the public circuit. The combat answer already carries it, truncated by the
	// server at the first parent the reader may not see; the public answer carries none at all, so it is
	// walked here over the tree of the shared scope. Deliberately not awaited: the breadcrumb fills in
	// when the tree arrives, and the document does not wait for it.
	#hydratePublicAncestors(documentId: number): void
	{
		if (!this.isPublicMode || !(documentId > 0))
		{
			return;
		}

		void getDocumentService().readPublicTree()
			.then((tree) => {
				// The visitor may have moved on to another document while the tree was in flight.
				if (Number(this.getDocumentId()) === documentId)
				{
					this.state.ancestors = buildAncestorsFromTree(tree, documentId);
				}
			})
			.catch(() => {
				// A path that could not be read is no path: the breadcrumb keeps the base and the document.
			});
	}

	applyDocumentPreview(preview: mixed): void
	{
		if (!Type.isPlainObject(preview))
		{
			return;
		}

		const previewTitle = String(preview.title ?? '');
		if (Type.isStringFilled(previewTitle))
		{
			this.state.title = previewTitle;
			this.state.titleDraft = previewTitle;
		}

		if ('emoji' in preview)
		{
			this.state.emoji = normalizeEmoji(preview.emoji);
		}

		const previewCollectionId = Number(preview.collectionId ?? 0);
		if (Number.isInteger(previewCollectionId) && previewCollectionId > 0)
		{
			this.state.collectionId = previewCollectionId;
			this.state.collectionTitle = String(preview.collectionTitle ?? '');
		}

		if (typeof preview.isArchived === 'boolean')
		{
			this.state.isArchived = preview.isArchived;
		}

		if (Array.isArray(preview.ancestors) && preview.ancestors.length > 0)
		{
			this.state.ancestors = preview.ancestors.map((ancestor) => ({
				id: Number(ancestor?.id) || 0,
				title: String(ancestor?.title ?? ''),
				...(Type.isPlainObject(ancestor) && 'emoji' in ancestor ? { emoji: normalizeEmoji(ancestor.emoji) } : {}),
			})).filter((ancestor) => ancestor.id > 0);
		}
	}

	async resetStateBeforeLoad(): Promise<void>
	{
		// Loader goes up synchronously, before the teardown is awaited: the teardown hands its final
		// markdown off without waiting for the network, but it still resolves a tick later, and nothing
		// in between should render the outgoing document as if it were still live.
		this.state.isLoading = true;
		await this.providerLifecycle.destroy();
		this.state.isSaving = false;
		this.state.mode = 'view';
		this.state.genesisFailedDocumentId = 0;
		this.state.emoji = null;
		this.state.collectionTitle = '';
		this.state.collectionEmoji = null;
		this.state.collectionState = 'live';
		this.state.ancestors = [];
		this.state.canEdit = false;
		this.state.canEditCollection = false;
		this.state.canManagePermissions = false;
		this.state.isMain = false;
		this.state.isTemplate = false;
		this.state.templateIsPublic = false;
		this.state.isArchived = false;
		this.state.archivedAt = null;
		this.state.isTrashed = false;
		this.state.recycleBinId = null;
		this.state.trashedAt = null;
		this.state.isOrphan = false;
		this.state.canRestore = false;
		this.state.canHardDelete = false;
		this.state.childCount = 0;
		this.state.hasChildren = false;
		this.state.trashExpiresAt = null;
		this.state.trashedWithCollection = false;
		this.state.sharedAccess = false;
		this.state.readOnly = false;
		this.state.currentUser = {};
		this.state.initialViews = null;
		this.state.initialBacklinks = null;
		this.state.initialFiles = null;
		this.state.lastChange = null;
		this.state.createdAt = null;
		this.state.updatedAt = null;
		this.state.initialSubscription = null;
		this.state.initialFavorite = null;
		this.editorMount.unmount();
	}

	async applyRouteDocumentContext(routeContext: mixed): Promise<void>
	{
		const status = String(routeContext?.status || '');
		if (status === 'loading')
		{
			// Loader and request-id bump go first, synchronously (ALG-F4): the id has to be claimed
			// before anything below is awaited, or a newer navigation could claim it first.
			this.state.loadRequestId += 1;
			const loadingRequestId = this.state.loadRequestId;
			this.state.isLoading = true;
			// Drop previous doc identity so the header renders the loader in place of the stale title.
			this.state.title = '';
			this.state.titleDraft = '';
			this.state.emoji = null;
			this.state.collectionId = 0;
			this.state.collectionTitle = '';
			this.state.collectionEmoji = null;
			this.state.collectionState = 'live';
			this.state.ancestors = [];
			this.state.isArchived = false;
			await this.providerLifecycle.destroy();

			// The teardown is awaited, and this method runs from a Vue watcher that nobody awaits, so it
			// can outlive its own navigation: with A -> B -> C in quick succession, C may claim the
			// request id while B is still suspended here. Painting B's preview then would overwrite the
			// live document.
			if (this.state.loadRequestId !== loadingRequestId)
			{
				return;
			}

			this.applyDocumentPreview(routeContext?.preview);

			return;
		}

		const currentRequestId = this.state.loadRequestId + 1;
		this.state.loadRequestId = currentRequestId;
		await this.resetStateBeforeLoad();

		// Same race as above: the reset is awaited, so a newer navigation can have taken over while it ran.
		if (this.state.loadRequestId !== currentRequestId)
		{
			return;
		}

		if (status === 'idle' && Number(this.getDocumentId()) > 0 && Number(routeContext?.docId || 0) <= 0)
		{
			return;
		}

		if (status === 'ready' && Type.isPlainObject(routeContext?.document))
		{
			// A copy made in this tab may still be getting its collaborative state; opened before that, it
			// would start a baseline of its own next to it.
			await duplicateGenesisRegistry.wait(Number(this.getDocumentId()));
			if (this.state.loadRequestId !== currentRequestId)
			{
				return;
			}

			const shouldAutoEdit = Boolean(routeContext?.autoEdit);
			const isMdFormat = routeContext.document.contentFormat === 'md';

			this.applyLoadedDocument(routeContext.document);
			if (shouldAutoEdit && routeContext.titleDefault === true)
			{
				this.state.isTitleDefault = true;
			}

			if (!isMdFormat)
			{
				const doc = routeContext.document;
				const collaboration = doc?.collaboration ?? {};
				const providerData = {
					yjsState: doc?.yjsState ?? null,
					markdown: doc?.markdown ?? null,
					patches: collaboration.patches ?? [],
					lastPatchId: collaboration.lastPatchId ?? null,
					// Without this the ordinary open would adopt an unknown waterline, and the queue any
					// earlier session left behind would be weighed against it - a queue stored under a real
					// waterline against a document that reads as having none. That is the shape of a false
					// accusation: text nobody overwrote, dropped on the next open.
					materializedUptoId: collaboration.materializedUptoId ?? null,
				};
				await this.providerLifecycle.initialize(
					Number(this.getDocumentId()),
					this.state.currentUser,
					providerData,
				);
				this.providerLifecycle.startIdleTracking();
			}

			await this.nextTick();
			if (currentRequestId !== this.state.loadRequestId)
			{
				return;
			}

			await this.#mountEditorWithContext(false);
			this.state.isLoading = false;

			if (!isMdFormat && this.providerLifecycle.provider)
			{
				this.providerLifecycle.startCompaction();
			}

			// Md genesis remounts the editor, so it must run BEFORE entering edit mode: otherwise the
			// toolbar flashes in and vanishes right after a drag-and-drop import. The remount itself
			// now carries the current mode over (see convertAndStartCollaboration), so a mode entered
			// while genesis is in flight survives it.
			if (isMdFormat)
			{
				await this.convertAndStartCollaboration(routeContext.document);
				if (currentRequestId !== this.state.loadRequestId)
				{
					return;
				}
			}

			// Both branches above have finished their attempt by now: the yjs one awaited initialize, the
			// md one awaited the conversion. Settled before the auto-edit below rather than after, so a
			// session opened here finds the Done button already carrying the reason instead of learning
			// it a tick later.
			this.#settleCollaborationOutcome(Number(this.getDocumentId()));

			if (shouldAutoEdit && this.canEdit())
			{
				// A new document is named first: the title owns the focus here, so edit mode must not
				// grab the body (see enterEditMode's focusContent).
				await this.enterEditMode({ focusContent: false });
				await this.nextTick();
				this.#focusNewTitle({ waitForTouch: routeContext?.titleFocusOnTouch === true });
			}

			return;
		}

		// 'error' / 'not_found' statuses are surfaced by pages/document-page.js as a single toast + redirect.
		this.state.isLoading = false;
	}

	// A jump goes no further than the real end of the document: no room is added under it, so a heading near
	// the end lands lower than the top. Made from the keyboard, it moves the focus to the heading (focus: true),
	// for a screen reader and Tab to go on from there.
	async scrollToAnchor(hash: mixed, { focus = false }: { focus?: boolean } = {}): Promise<void>
	{
		const slug = String(hash ?? '').replace(/^#/, '').trim();
		if (slug === '')
		{
			return;
		}

		const editor = this.editorMount.vm?.editor;
		const editorRoot = editor?.view?.dom;
		if (!editor || !(editorRoot instanceof HTMLElement))
		{
			return;
		}

		// Reveal the target if it sits inside one or more collapsed sections.
		this.#expandAncestorsForSlug(editor, slug);

		await this.nextTick();

		// `slug` comes straight from the URL hash, so it may contain characters
		// (`"`, `]`, `\`) that make an `[id="..."]` selector throw a SyntaxError.
		// CSS.escape keeps the lookup a safe no-match instead of an exception.
		const target = editorRoot.querySelector(`#${CSS.escape(slug)}`);
		if (!(target instanceof HTMLElement))
		{
			return;
		}

		if (focus)
		{
			this.#focusHeading(editor, slug, target);
		}

		// Desktop: a bounded overflow:auto element (.content) is the scrollport. Mobile: the page
		// scrolls the native viewport, so findScrollContainer returns null and we align the viewport
		// scroller instead. Both paths reuse the same align/pin logic so the heading lands under
		// the sticky actions bar / fixed mobile header (reservedTop), not at raw viewport top 0.
		const scroller = findScrollContainer(target) ?? (document.scrollingElement || document.documentElement);
		if (!(scroller instanceof HTMLElement))
		{
			target.scrollIntoView({ block: 'start', behavior: this.#getAnchorScrollBehavior() });

			return;
		}

		// Initial alignment is smooth (unless the user prefers reduced motion);
		// every later `realign` inside #keepTargetPinned stays 'auto' - see there.
		this.#alignTargetToTop(scroller, target, this.#getAnchorScrollBehavior());

		// Images above the target may still load later (browser prefetch, user
		// scrolls up). Keep the target visually pinned by re-aligning inside the
		// ResizeObserver callback, which fires after layout but before paint -
		// so the heading never drifts away on screen.
		this.#keepTargetPinned(scroller, target, editorRoot);
	}

	// Editing, the caret goes to the start of the heading. Reading, the heading itself takes the focus until it
	// loses it; its attribute is on the node view's outer element, which ProseMirror leaves alone.
	#focusHeading(editor: Object, slug: string, target: HTMLElement): void
	{
		if (editor.isEditable)
		{
			const entry = computeHeadingEntries(editor.state.doc).find((item) => item.slug === slug);
			if (entry)
			{
				const { state, view } = editor;
				view.dispatch(state.tr.setSelection(TextSelection.create(state.doc, entry.pos + 1)));
				view.focus();
			}

			return;
		}

		Dom.attr(target, 'tabindex', '-1');
		target.focus({ preventScroll: true });
		Event.bindOnce(target, 'blur', () => Dom.attr(target, 'tabindex', null));
	}

	#getAnchorScrollBehavior(): 'smooth' | 'auto'
	{
		const prefersReducedMotion = typeof window.matchMedia === 'function'
			&& window.matchMedia('(prefers-reduced-motion: reduce)').matches;

		return prefersReducedMotion ? 'auto' : 'smooth';
	}

	#alignTargetToTop(scrollContainer: HTMLElement, target: HTMLElement, behavior: 'smooth' | 'auto' = 'auto'): void
	{
		// Land the heading where the document title normally sits - flush against
		// the sticky page actions bar (plus the mobile fixed page header).
		const { reservedTop } = computeReservedTop(scrollContainer);
		const delta = target.getBoundingClientRect().top - reservedTop;

		scrollContainer.scrollTo({
			top: scrollContainer.scrollTop + delta,
			behavior,
		});
	}

	#keepTargetPinned(scrollContainer: HTMLElement, target: HTMLElement, editorRoot: HTMLElement): void
	{
		// Cancel a previous pinning session: rapidly jumping between anchors must
		// not leave an old session that re-aligns to a stale target for up to 5s.
		this.anchorPinCleanup?.();

		let active = true;
		let timerId = null;
		const cleanups = [];

		const realign = () => {
			if (!active)
			{
				return;
			}

			// Re-align synchronously so the same paint that shows the new image
			// also shows the corrected scroll position - no visible jump.
			this.#alignTargetToTop(scrollContainer, target);
		};

		// Image `load` events don't bubble, but a capture-phase listener on the
		// editor root still receives them - including from Vue NodeViews that
		// mount their <img> after the initial scroll. This is the most direct
		// signal for layout shifts caused by late-loading images above the target.
		const onLoadCapture = (event) => {
			const img = event.target;
			if (!(img instanceof HTMLImageElement))
			{
				return;
			}
			if (!(target.compareDocumentPosition(img) & Node.DOCUMENT_POSITION_PRECEDING))
			{
				return;
			}
			realign();
		};
		editorRoot.addEventListener('load', onLoadCapture, { capture: true });
		cleanups.push(() => editorRoot.removeEventListener('load', onLoadCapture, { capture: true }));

		// ResizeObserver as a fallback for anything else that resizes the editor
		// (videos, web fonts, late NodeView mounting, ...).
		// ResizeObserver always fires once on observe() with the current size (no real change);
		// that spurious 'auto' realign would clobber the smooth scroll scrollToAnchor just started.
		let skipInitialResize = true;
		const observer = new ResizeObserver(() => {
			if (skipInitialResize)
			{
				skipInitialResize = false;

				return;
			}
			realign();
		});
		observer.observe(editorRoot);
		cleanups.push(() => observer.disconnect());

		const stop = () => {
			if (!active)
			{
				return;
			}
			active = false;
			if (this.anchorPinCleanup === stop)
			{
				this.anchorPinCleanup = null;
			}
			if (timerId !== null)
			{
				clearTimeout(timerId);
				timerId = null;
			}
			cleanups.forEach((fn) => fn());
		};

		this.anchorPinCleanup = stop;

		// Stop pinning the moment the user takes scroll into their own hands.
		cleanups.push(watchManualScroll(scrollContainer, stop));

		timerId = setTimeout(stop, 5000);
	}

	#expandAncestorsForSlug(editor: Object, slug: string): void
	{
		const entries = computeHeadingEntries(editor.state.doc);
		const targetEntry = entries.find((entry) => entry.slug === slug);
		if (!targetEntry)
		{
			return;
		}

		const targetPos = targetEntry.pos;
		const docSize = editor.state.doc.content.size;
		const positionsToExpand = [];

		for (let i = 0; i < entries.length; i++)
		{
			const entry = entries[i];
			// Plain headings (table, blockquote, callout) neither collapse anything
			// nor terminate a range - same rules the collapse mask follows (see
			// heading-anchor-plugin).
			if (!entry.collapsed || entry.plain || entry.pos >= targetPos)
			{
				continue;
			}

			let rangeEnd = docSize;
			for (let j = i + 1; j < entries.length; j++)
			{
				if (!entries[j].plain && entries[j].level <= entry.level)
				{
					rangeEnd = entries[j].pos;
					break;
				}
			}

			if (targetPos < rangeEnd)
			{
				positionsToExpand.push(entry.pos);
			}
		}

		if (positionsToExpand.length === 0)
		{
			return;
		}

		// Edit mode: expanding is a deliberate change the user is allowed to make
		// and persist. Batch every ancestor into a single transaction so the
		// decoration set and editor are reconciled once, not once per level.
		if (editor.isEditable)
		{
			const tr = editor.state.tr;
			for (const pos of positionsToExpand)
			{
				const node = tr.doc.nodeAt(pos);
				if (node && node.attrs?.collapsed)
				{
					tr.setNodeMarkup(pos, undefined, { ...node.attrs, collapsed: false });
				}
			}

			if (tr.docChanged)
			{
				editor.view.dispatch(tr);
			}

			return;
		}

		// View mode: surfacing an anchor target must NOT mutate or persist the
		// shared document. A meta-only transaction (no document steps) tells the
		// anchor plugin to drop the collapse mask locally - FlushManager never
		// sees a non-remote update, so nothing is saved for read-only viewers.
		const tr = editor.state.tr;
		tr.setMeta(headingAnchorPluginKey, { reveal: positionsToExpand });
		tr.setMeta('addToHistory', false);
		editor.view.dispatch(tr);
	}

	/**
	 * `focusContent: false` keeps the caret where the caller wants it. Needed by the autoEdit path
	 * of a freshly created document, whose focus target is the title, not the body: tiptap's focus
	 * command lands through requestAnimationFrame, so a body focus started here would win a frame
	 * AFTER focusTitleAndSelectAll() and steal the title away.
	 */
	async enterEditMode({ focusContent = true }: { focusContent?: boolean } = {}): Promise<void>
	{
		if (this.state.isLoading || this.state.isSaving || this.isEditMode() || !this.canEdit())
		{
			return;
		}

		if (this.#isEditingLocked() || this.#brokenStateRecovery?.documentId === Number(this.getDocumentId()))
		{
			return;
		}

		this.state.mode = 'edit';
		this.state.titleDraft = this.state.title;
		this.providerLifecycle.setMode('edit');

		if (this.editorMount.isMounted())
		{
			this.#applyEditorState();
		}
		else
		{
			await this.#mountEditorWithContext(true);
		}

		// On a phone "edit" changes the buttons only: the caret, the keyboard and the panel come with a tap.
		if (isMobileLayout())
		{
			return;
		}

		// An article still under its default name is named first, as on creation.
		if (this.#isTitleHintActive())
		{
			await this.nextTick();
			this.editorMount.focusTitleAndSelectAll();
		}
		else if (focusContent)
		{
			await this.#focusEditorContent();
		}
	}

	async #focusEditorContent(): Promise<void>
	{
		// A11Y (WCAG 2.4.3 Focus Order): entering edit mode must move focus into the editor.
		// The edit-trigger button unmounts on the mode flip, so without this focus falls back to
		// <body>.
		await this.nextTick();
		const editor = this.editorMount.vm?.editor;
		if (!editor?.commands?.focus)
		{
			return;
		}

		// The caret lands where the reader is, and the view is left where it stands. Sent to the start
		// of the document it took the page with it - TipTap brings the caret into view - so pressing
		// "edit" halfway down a document threw the reader back to its beginning.
		editor.commands.focus(this.#firstVisiblePosition(editor) ?? 'start', { scrollIntoView: false });
	}

	// Position in the document under the top of what is on screen, or null when that cannot be resolved
	// (a document shorter than the viewport, coordinates outside the editor).
	#firstVisiblePosition(editor: Object): number | null
	{
		const dom = editor?.view?.dom;
		if (!(dom instanceof HTMLElement))
		{
			return null;
		}

		const scroller = findScrollContainer(dom) ?? (document.scrollingElement || document.documentElement);
		if (!(scroller instanceof HTMLElement))
		{
			return null;
		}

		// Same reserved top the anchor navigation aligns to: what the sticky actions bar and the fixed
		// mobile header cover is not on screen, whatever the scroll position says.
		const { reservedTop } = computeReservedTop(scroller);
		const box = dom.getBoundingClientRect();
		const found = editor.view.posAtCoords({
			left: box.left + (box.width / 2),
			top: Math.max(reservedTop, box.top) + 1,
		});

		return found ? found.pos : null;
	}

	#syncTextEmpty(): void
	{
		const editor = this.editorMount.vm?.editor;
		if (editor)
		{
			this.state.isTextEmpty = isDocumentTextEmpty(editor.state.doc);
			this.state.isTextOneLine = isDocumentTextOneLine(editor.state.doc);
		}
	}

	#isEditorContentEmpty(): boolean
	{
		const editor = this.editorMount.vm?.editor;

		return editor ? Boolean(editor.isEmpty) : true;
	}

	async finishEdit(): Promise<void>
	{
		if (!this.isEditMode() || this.state.isSaving)
		{
			return;
		}

		// Enforced here rather than in the surface that owns the button, so every surface obeys it - the
		// document page and the embedded description share this controller but not that button. Leaving
		// edit mode would drop everything typed without a word: materialize below has no provider to go
		// through, and there is no ordinary save. So the session stays open, and the press is answered
		// with the reason instead of silence.
		if (this.#hasNoPersistencePath())
		{
			this.#showLifecycleToast(this.messages?.saveBlocked);

			return;
		}

		if (this.providerLifecycle.provider)
		{
			this.providerLifecycle.provider.clearCursor();
		}

		// Leaving edit mode is a work boundary: materialize now, so that a user who types, presses Done
		// and walks away does not leave the text sitting in the journal until the next compaction tick.
		this.providerLifecycle.materialize();

		this.state.mode = 'view';
		this.state.titleDraft = this.state.title;
		this.providerLifecycle.setMode('view');

		if (!this.editorMount.isMounted())
		{
			await this.#mountEditorWithContext(false);

			return;
		}

		this.#applyEditorState();
	}

	async cancelEdit(): Promise<void>
	{
		return this.finishEdit();
	}

	// Loads a user-picked file of the article import into the document: into an empty one as its text, into one with text
	// after asking whether to put the file after the text or in its place. Gate duplicates the menu-item
	// visibility check (defence in depth). `focusContent: false` enters edit mode without the caret.
	// Nothing applied comes with the reason: `cancelled` when the user dropped the choice, `unavailable` when
	// the article was switched, the editor went away or the edit mode was left before the text went in.
	// An aborted `signal` stops the read and applies nothing, as a dropped choice does.
	// `onProgress` gets the steps of the read; `onRead` is called once the file is read and is waited for before
	// the question about the file and before edit mode is entered.
	async importMarkdown(
		file: File | DiskImportSource,
		{ choose, onUndoExpire, focusContent = true, onReading, onProgress, onRead, signal = null }: {
			choose: (fileName: string) => Promise<'append' | 'replace' | null>,
			onUndoExpire?: () => void,
			focusContent?: boolean,
			onReading?: (active: boolean) => void,
			onProgress?: (step: ImportProgress) => void,
			onRead?: () => Promise<void> | void,
			signal?: ?AbortSignal,
		} = {},
	): Promise<{
		applied: boolean,
		mode: 'empty' | 'append' | 'replace' | null,
		degraded: boolean,
		reason?: 'cancelled' | 'unavailable',
		titleFilled?: boolean,
		undo?: ImportUndoHandle,
		notices?: ImportNotice[],
	}>
	{
		// The no-persistence case is refused here even though editing itself is not: an import can replace
		// the whole body at once, so it would destroy the very text the open session exists to let the
		// user copy out - and put in its place content that can never be saved.
		if (this.#hasNoPersistencePath())
		{
			throw new Error('Document is not editable');
		}

		this.#refuseImportIntoLockedDocument();

		// The feature outlives a switch to another document, and every wait below can span one: the file
		// picked for this document must not land in the next one.
		const documentId = Number(this.getDocumentId());
		const isSameDocument = () => Number(this.getDocumentId()) === documentId;
		const skipped = (reason: 'cancelled' | 'unavailable') => ({
			applied: false,
			mode: null,
			degraded: false,
			reason: signal?.aborted ? 'cancelled' : reason,
		});

		// The file is read, and refused, before edit mode is entered: a file that cannot be taken leaves
		// the document exactly as it was.
		let imported = null;
		try
		{
			imported = await this.#readFileForImport(file, documentId, isSameDocument, {
				onReading,
				onProgress,
				onRead,
				signal,
			});
		}
		catch (error)
		{
			if (signal?.aborted)
			{
				return skipped('cancelled');
			}

			throw error;
		}

		if (imported === null || signal?.aborted)
		{
			return skipped('unavailable');
		}

		this.#refuseImportIntoLockedDocument();

		if (!this.isEditMode())
		{
			// On a phone the caret brings up the keyboard over the question about the file.
			await this.enterEditMode({ focusContent });
			if (!isSameDocument())
			{
				return skipped('unavailable');
			}
		}

		const editor = this.editorMount.vm?.editor;
		if (!editor)
		{
			throw new Error('Editor is not mounted');
		}

		// Emptiness is judged on the document as it is now, with what collaborators have typed into it.
		const fileName = String(file?.name ?? '');
		const chosen = isDocumentTextEmpty(editor.state.doc) ? 'empty' : await choose(fileName);
		if (!isSameDocument())
		{
			return skipped('unavailable');
		}

		if (!isImportMode(chosen))
		{
			return skipped('cancelled');
		}

		// The journal is cut right before the load, so that the load becomes a version of its own.
		await this.#compactBeforeImport();

		const { target, mode, reason } = await this.#settleImportTarget(chosen, () => choose(fileName), isSameDocument);
		if (!target)
		{
			return skipped(reason);
		}

		if (signal?.aborted)
		{
			return skipped('cancelled');
		}

		const { degraded } = applyImportedContent(target, imported.markdown, mode === 'append' ? 'append' : 'replace');
		const undo = new ImportUndoHandle(target, { onExpire: onUndoExpire });
		this.#compactAfterImport(documentId);
		const before = { title: this.state.title, isTitleDefault: this.#hasDefaultTitle() };
		const fileTitle = titleFromFileName(file?.name);
		const titleFilled = await this.#fillTitleFromFile(documentId, fileTitle);

		this.#lastImport = { documentId, undo, titleFilled, fileTitle, before };

		return { applied: true, mode, degraded, titleFilled, undo, notices: imported.notices };
	}

	// Best effort: a journal that could not be cut leaves the load in the version the patches around it
	// fall into, which is no reason to refuse the file.
	async #compactBeforeImport(): Promise<void>
	{
		try
		{
			await this.compactBeforeRestore();
		}
		catch
		{
			// The load goes on.
		}
	}

	// The load is cut off from what follows it as soon as the server has taken its patch. Not awaited:
	// the user is told about the load before that.
	#compactAfterImport(documentId: number): void
	{
		const provider = this.providerLifecycle.provider;
		if (!provider)
		{
			return;
		}

		const compact = async () => {
			await provider.sync();
			if (provider !== this.providerLifecycle.provider || Number(this.getDocumentId()) !== documentId)
			{
				return;
			}

			await provider.compact(() => this.editorMount.readMarkdown());
		};

		compact().catch(() => {
			// Best effort, as the cut before the load.
		});
	}

	// The cut before the load takes time too. Text that arrived meanwhile into an empty article is asked
	// about, once; an answer already given stands.
	async #settleImportTarget(
		mode: string,
		ask: () => Promise<?string>,
		isSameDocument: () => boolean,
	): Promise<{ target: ?Object, mode: ?string, reason?: 'cancelled' | 'unavailable' }>
	{
		const target = await this.#prepareImportTarget(isSameDocument);
		if (!target)
		{
			return { target: null, mode: null, reason: 'unavailable' };
		}

		if (mode !== 'empty' || isDocumentTextEmpty(target.state.doc))
		{
			return { target, mode };
		}

		const answer = await ask();
		if (!isImportMode(answer))
		{
			return { target: null, mode: null, reason: isSameDocument() ? 'cancelled' : 'unavailable' };
		}

		const settled = await this.#prepareImportTarget(isSameDocument);

		return settled ? { target: settled, mode: answer } : { target: null, mode: null, reason: 'unavailable' };
	}

	// The read file, once its reader has been told it is read; null when the document was switched meanwhile.
	async #readFileForImport(
		file: File | DiskImportSource,
		documentId: number,
		isSameDocument: () => boolean,
		{ onRead, signal, ...reading }: {
			onReading: ?((active: boolean) => void),
			onProgress: ?((step: ImportProgress) => void),
			onRead: ?(() => Promise<void> | void),
			signal: ?AbortSignal,
		},
	): Promise<?ImportedFile>
	{
		const imported = await this.#readImportedFile(file, documentId, isSameDocument, { ...reading, signal });
		if (imported === null || signal?.aborted)
		{
			return null;
		}

		await onRead?.();

		return isSameDocument() ? imported : null;
	}

	// Null when the document was switched while the file was being read. `onReading` is lit for the whole read.
	async #readImportedFile(
		file: File | DiskImportSource,
		documentId: number,
		isSameDocument: () => boolean,
		{ onReading, onProgress, signal }: {
			onReading: ?((active: boolean) => void),
			onProgress: ?((step: ImportProgress) => void),
			signal: ?AbortSignal,
		},
	): Promise<?ImportedFile>
	{
		onReading?.(true);
		try
		{
			return await this.#readImportedFileOf(file, documentId, isSameDocument, { onProgress, signal });
		}
		finally
		{
			onReading?.(false);
		}
	}

	async #readImportedFileOf(
		file: File | DiskImportSource,
		documentId: number,
		isSameDocument: () => boolean,
		{ onProgress, signal }: { onProgress: ?((step: ImportProgress) => void), signal: ?AbortSignal },
	): Promise<?ImportedFile>
	{
		// The extension loader waits for the network to come back instead of failing.
		if (!isDocumentIoLoaded() && window.navigator.onLine === false)
		{
			throw createImportRefusal(ImportMdErrorCode.NETWORK);
		}

		let readImportFile = null;
		try
		{
			({ readImportFile } = await loadDocumentIo());
		}
		catch
		{
			if (!isSameDocument())
			{
				return null;
			}

			throw createImportRefusal(ImportMdErrorCode.NETWORK);
		}

		if (!isSameDocument())
		{
			return null;
		}

		const context = { documentId };
		if (signal)
		{
			context.signal = signal;
		}

		if (onProgress)
		{
			context.onProgress = onProgress;
		}

		const imported = await readImportFile(file, context);

		return isSameDocument() ? imported : null;
	}

	// The editor the file goes into, checked right before it does: the choice takes time, and the document
	// may have been switched, the editor remounted, the edit mode left or the article taken away. Nothing is
	// applied that the server would refuse anyway, nor while the patch has no way to reach it.
	async #prepareImportTarget(isSameDocument: () => boolean): Promise<?Object>
	{
		const target = this.editorMount.vm?.editor;
		if (!isSameDocument() || !target || !this.isEditMode())
		{
			return null;
		}

		this.#refuseImportIntoLockedDocument();
		if (await this.#isKnownOffline())
		{
			throw createImportRefusal(ImportMdErrorCode.NETWORK);
		}

		if (!isSameDocument() || this.editorMount.vm?.editor !== target || !this.isEditMode())
		{
			return null;
		}

		// The reconnect takes time, and the rights may be taken away while it goes.
		this.#refuseImportIntoLockedDocument();

		return target;
	}

	// The reasons an article cannot take a file, apart from the file itself. A lost right is said as such;
	// everything else that locks editing is the read-only state of the article or of its base.
	#refuseImportIntoLockedDocument(): void
	{
		if (this.state.isArchived || this.state.isTrashed || this.state.recycleBinId)
		{
			throw createImportRefusal(ImportMdErrorCode.READ_ONLY);
		}

		if (!this.state.canEdit)
		{
			throw createImportRefusal(ImportMdErrorCode.ACCESS);
		}

		if (this.state.readOnly)
		{
			throw createImportRefusal(ImportMdErrorCode.READ_ONLY);
		}
	}

	// The provider knows it is offline only by the indicator, and an idle sleep sets the same one. So the
	// connection is asked back first, the way any activity of the user asks for it, and only a resync that
	// could not reach the server counts as no network.
	async #isKnownOffline(): Promise<boolean>
	{
		if (!this.providerLifecycle.provider || this.state.collaborationStatus !== CollaborationStatus.DISCONNECTED)
		{
			return false;
		}

		await this.providerLifecycle.softReconnect();

		return Boolean(this.providerLifecycle.provider)
			&& this.state.collaborationStatus === CollaborationStatus.DISCONNECTED;
	}

	// An article that has no name of its own takes the name of the loaded file.
	async #fillTitleFromFile(documentId: number, fileTitle: string): Promise<boolean>
	{
		if (!this.#hasDefaultTitle() || fileTitle === '')
		{
			return false;
		}

		await this.renameTitleFromEditor(fileTitle);

		return Number(this.getDocumentId()) === documentId && this.state.title === fileTitle;
	}

	// Takes back the last `.md` load while it is still the last own step, and the name it gave the article
	// unless the name has been changed since.
	async undoImport(): Promise<boolean>
	{
		const last = this.#lastImport;
		this.#lastImport = null;
		this.#forgetUndoneImport();
		if (!last || Number(this.getDocumentId()) !== last.documentId || !last.undo.undo())
		{
			last?.undo.dispose();

			return false;
		}

		if (!last.titleFilled || this.state.title !== last.fileTitle)
		{
			return true;
		}

		const manager = this.#undoManager();
		const stackItem = manager?.redoStack.at(-1) ?? null;
		const reset = this.#renameTitleToEmpty(last.documentId, last.before);
		// Known at once: the redo may come before the server gives the name back.
		if (manager && stackItem)
		{
			this.#watchImportRedo({
				documentId: last.documentId,
				fileTitle: last.fileTitle,
				before: last.before,
				attempt: this.#titleAttempt,
				reset,
				redone: null,
				manager,
				stackItem,
			});
		}

		await reset;

		return true;
	}

	// Whatever redoes the load - the header, a gesture of the system, a key - the name of the file comes back
	// with it; the step the redo leaves on the undo stack is the load again, and its undo takes the name away.
	#watchImportRedo(link: Object): void
	{
		const listener = (event: Object): void => {
			if (event?.type !== 'redo' || event.stackItem !== link.stackItem)
			{
				return;
			}

			this.#forgetUndoneImport();
			const stackItem = link.manager.undoStack.at(-1) ?? null;
			const redone = this.#redoImportTitle(link);
			if (stackItem)
			{
				this.#watchImportUndo({ ...link, stackItem, redone });
			}
		};
		link.manager.on('stack-item-popped', listener);
		this.#undoneImport = { ...link, listener };
	}

	// The load undone again by any way but the notification: the name of the file goes with it, while it is the name.
	#watchImportUndo(link: Object): void
	{
		const listener = (event: Object): void => {
			if (event?.type !== 'undo' || event.stackItem !== link.stackItem)
			{
				return;
			}

			this.#forgetUndoneImport();
			const stackItem = link.manager.redoStack.at(-1) ?? null;
			void this.#undoImportTitle(link, stackItem);
		};
		link.manager.on('stack-item-popped', listener);
		this.#undoneImport = { ...link, listener };
	}

	async #undoImportTitle(link: Object, stackItem: ?Object): Promise<void>
	{
		await link.redone;
		if (Number(this.getDocumentId()) !== link.documentId || this.state.title !== link.fileTitle)
		{
			return;
		}

		const reset = this.#renameTitleToEmpty(link.documentId, link.before);
		if (stackItem)
		{
			this.#watchImportRedo({ ...link, attempt: this.#titleAttempt, reset, redone: null, stackItem });
		}
		await reset;
	}

	// A name given after the undo stays, and so does one on its way.
	async #redoImportTitle(undone: Object): Promise<void>
	{
		if (!await undone.reset)
		{
			return;
		}

		if (
			Number(this.getDocumentId()) !== undone.documentId
			|| this.#titleAttempt !== undone.attempt
			|| this.state.title !== undone.before.title
		)
		{
			return;
		}

		await this.renameTitleFromEditor(undone.fileTitle);
	}

	#forgetUndoneImport(): void
	{
		const undone = this.#undoneImport;
		this.#undoneImport = null;
		undone?.manager.off('stack-item-popped', undone.listener);
	}

	redo(source: string): ?string
	{
		return this.editorMount.redo(source);
	}

	#undoManager(): ?Object
	{
		const state = this.editorMount.vm?.editor?.state;

		return state ? (yUndoPluginKey.getState(state)?.undoManager ?? null) : null;
	}

	#hasDefaultTitle(): boolean
	{
		return this.state.isTitleDefault === true;
	}

	// renameTitleFromEditor() refuses an empty title, as the title field must; this is the one way to give
	// the default name back, and the server turns the empty title into it.
	async #renameTitleToEmpty(documentId: number, before: { title: string, isTitleDefault: boolean }): Promise<boolean>
	{
		try
		{
			await this.client.run('note.infrastructure.DocumentController.update', {
				id: documentId,
				title: '',
			});
		}
		catch
		{
			// The article keeps the name of the file.
			return false;
		}

		if (Number(this.getDocumentId()) !== documentId)
		{
			return false;
		}

		this.#countTitleRevision(before.title);
		this.state.title = before.title;
		this.state.titleDraft = before.title;
		this.state.isTitleDefault = before.isTitleDefault;
		this.editorMount.setTitleHint(this.#isTitleHintActive());

		EventEmitter.emit(NoteEvent.DOCUMENT_RENAMED, new BaseEvent({
			data: {
				id: documentId,
				title: before.title,
				isTitleDefault: before.isTitleDefault,
				collectionId: Number(this.state.collectionId),
			},
		}));

		return true;
	}

	async saveDocumentAction(): Promise<void>
	{
		if (!this.isEditMode() || this.state.isSaving || this.state.isLoading || !this.canEdit())
		{
			return;
		}

		// The only path that writes a whole body. Nothing calls it today and the server action does not
		// bind the content fields, but if it is ever revived it must not carry a local fork of a text the
		// server has already replaced.
		if (this.#hasNoPersistencePath())
		{
			this.#showLifecycleToast(this.messages?.saveBlocked);

			return;
		}

		const title = String(this.state.titleDraft || '').trim();
		if (!title)
		{
			showErrorToast(this.messages.titleRequired);

			return;
		}

		const markdown = this.editorMount.readData();
		if (!markdown)
		{
			showErrorToast(this.messages.saveError);

			return;
		}

		this.state.isSaving = true;

		try
		{
			await saveDocument({
				documentId: Number(this.getDocumentId()),
				title,
				markdown,
				state: this.state,
			});
			this.state.mode = 'view';

			if (!this.editorMount.isMounted())
			{
				await this.#mountEditorWithContext(false);
			}
			this.#applyEditorState();
		}
		catch (error)
		{
			if (this.#isTrashedError(error))
			{
				this.#handleTrashedDuringEdit(error);

				return;
			}
			showErrorToast(error?.message || this.messages.saveError);
		}
		finally
		{
			this.state.isSaving = false;
		}
	}

	#isTrashedError(error: mixed): boolean
	{
		// The whole list of codes: the server is free to state this reason after another one.
		return (error?.codes ?? []).includes('DOCUMENT_TRASHED');
	}

	#handleTrashedDuringEdit(error: mixed): void
	{
		this.state.isTrashed = true;
		this.state.canEdit = false;
		showErrorToast(error?.message || this.messages.saveError);
		this.#applyEditorState();
	}

	async renameTitleFromEditor(newTitle: string, targetDocumentId: ?number = null): Promise<void>
	{
		const documentId = Number(targetDocumentId ?? this.getDocumentId());
		if (documentId <= 0 || !newTitle)
		{
			return;
		}

		const collectionId = Number(this.state.collectionId);
		this.#titleAttempt += 1;
		const attempt = this.#titleAttempt;
		try
		{
			await this.client.run('note.infrastructure.DocumentController.update', {
				id: documentId,
				title: newTitle,
			});

			// The page may show another article by now: its own name is not touched.
			if (Number(this.getDocumentId()) === documentId)
			{
				this.#countTitleRevision(newTitle);
				this.#dropTitleDefault(newTitle);
				this.state.title = newTitle;
				this.state.titleDraft = newTitle;
			}

			EventEmitter.emit(NoteEvent.DOCUMENT_RENAMED, new BaseEvent({
				data: {
					id: documentId,
					title: newTitle,
					collectionId,
				},
			}));
			this.onTitleSaved?.({ documentId, title: newTitle });
		}
		catch (error)
		{
			// The title in the editor stays as typed; the page says so and offers to send it again.
			this.onTitleSaveFailed?.({
				documentId,
				title: newTitle,
				message: String(error?.message ?? ''),
				attempt,
				revision: this.#titleRevision,
			});
		}
	}

	// A refused name goes again only as it was: no rename since, no other name on the article or in its field.
	async retryTitleSave(
		{ documentId, title, attempt, revision }: { documentId: number, title: string, attempt: number, revision: number },
	): Promise<boolean>
	{
		const field = this.editorMount.vm?.internalTitle;
		const unchanged = attempt === this.#titleAttempt
			&& revision === this.#titleRevision
			&& Number(this.getDocumentId()) === Number(documentId)
			&& (!Type.isString(field) || field.trim() === title);
		if (!unchanged)
		{
			return false;
		}

		await this.renameTitleFromEditor(title);

		return true;
	}

	// The choice shows at once; one request per document is in flight, a choice made meanwhile waits as the next one.
	setDocumentEmoji(emoji: ?string, targetDocumentId: ?number = null): Promise<void>
	{
		const documentId = Number(targetDocumentId ?? this.getDocumentId());
		if (documentId <= 0)
		{
			return Promise.resolve();
		}

		const shown = normalizeEmoji(emoji);
		const series = this.#emojiSeries.get(documentId);
		if (series)
		{
			series.pulled = false;
			series.next = shown;
			series.hasNext = true;
			this.#showDocumentEmoji(documentId, shown, series.collectionId);

			return series.promise;
		}

		const opened = {
			confirmed: this.state.emoji ?? null,
			collectionId: Number(this.state.collectionId),
			pulled: false,
			next: null,
			hasNext: false,
			promise: null,
		};
		this.#emojiSeries.set(documentId, opened);
		this.#showDocumentEmoji(documentId, shown, opened.collectionId);
		opened.promise = this.#runDocumentEmojiSeries(documentId, shown);

		return opened.promise;
	}

	// The initiator is left out of the pull fan-out, so the sidebar of this page learns it here.
	#showDocumentEmoji(documentId: number, value: ?string, collectionId: ?number): void
	{
		if (Number(this.getDocumentId()) === documentId)
		{
			this.state.emoji = value;
			this.editorMount.vm?.updateEmoji?.(value);
		}

		EventEmitter.emit(NoteEvent.DOCUMENT_EMOJI_CHANGED, new BaseEvent({
			data: {
				id: documentId,
				collectionId: collectionId || null,
				emoji: value,
			},
		}));
	}

	async #runDocumentEmojiSeries(documentId: number, first: ?string): Promise<void>
	{
		const series = this.#emojiSeries.get(documentId);
		let request = first;
		let failed = false;
		let answerCollectionId = null;
		for (;;)
		{
			try
			{
				// Requests of a document go one by one, so the server applies them in the order of the choices.
				// eslint-disable-next-line no-await-in-loop
				const answer = await getDocumentService().setEmoji(documentId, request);
				series.confirmed = answer.emoji ?? null;
				answerCollectionId = answer.collectionId ?? answerCollectionId;
				failed = false;
			}
			catch
			{
				failed = true;
			}

			if (!series.hasNext)
			{
				break;
			}

			request = series.next;
			series.next = null;
			series.hasNext = false;
		}

		this.#emojiSeries.delete(documentId);
		const collectionId = answerCollectionId || series.collectionId;
		if (!failed)
		{
			this.#showDocumentEmoji(documentId, series.confirmed, collectionId);

			return;
		}

		// The picker phrase is loaded with the picker; the generic one covers a page without it.
		showErrorToast(Loc.getMessage('NOTE_EMOJI_SAVE_ERROR') || this.messages.saveError);

		// A push that landed during the series is newer than our guess: it stays.
		if (!series.pulled)
		{
			this.#showDocumentEmoji(documentId, series.confirmed, collectionId);
		}
	}

	scheduleCapabilityRefresh({ immediate = false, silentRevoke = false }: { immediate?: boolean, silentRevoke?: boolean } = {}): void
	{
		if (this.capabilityRefreshTimer)
		{
			clearTimeout(this.capabilityRefreshTimer);
			this.capabilityRefreshTimer = null;
		}

		if (silentRevoke)
		{
			this.silentAccessRevoke = true;
		}

		// Lifecycle-driven re-checks resolve the banner-vs-redirect verdict synchronously
		// (no jitter) so a lost-access user is redirected without a recyclebin/archive flash.
		if (immediate)
		{
			void this.#fetchAndApplyCapabilities();

			return;
		}

		const delay = CAPABILITY_REFRESH_MIN_MS + Math.floor(Math.random() * CAPABILITY_REFRESH_JITTER_MS);
		this.capabilityRefreshTimer = setTimeout(() => {
			this.capabilityRefreshTimer = null;
			void this.#fetchAndApplyCapabilities();
		}, delay);
	}

	async #fetchAndApplyCapabilities(): Promise<void>
	{
		const documentId = Number(this.getDocumentId());
		if (!Number.isInteger(documentId) || documentId <= 0)
		{
			return;
		}

		try
		{
			const access = await this.client.run('note.infrastructure.DocumentController.getMyAccess', {
				id: documentId,
			});
			if (!Type.isPlainObject(access))
			{
				return;
			}

			if (!access.canView)
			{
				this.#handleAccessRevoked();

				return;
			}

			// Access retained - clear any pending lifecycle suppression so a later genuine revoke toasts.
			this.silentAccessRevoke = false;

			const wasInEditMode = this.isEditMode();
			const hadEditRights = Boolean(this.state.canEdit);
			const nextCanEdit = this.#allowedToEdit(Boolean(access.canEdit), Boolean(this.state.isTemplate));

			this.state.canEdit = nextCanEdit;
			this.state.canEditCollection = Boolean(access.canViewCollection) && Boolean(access.canEditCollection);
			this.state.canManagePermissions = Boolean(access.canManagePermissions);
			this.state.sharedAccess = Boolean(access.sharedAccess);

			// Trash-bookkeeping refetch path: when a cascade COLLECTION_DELETE arrived without
			// a map (requestRefetch), this is how the editor learns its recycleBinId so the
			// in-place restore button is wired.
			const remoteRecycleBinId = Number(access.recycleBinId);
			this.state.recycleBinId = Number.isFinite(remoteRecycleBinId) && remoteRecycleBinId > 0
				? remoteRecycleBinId
				: null;
			this.state.trashedAt = typeof access.trashedAt === 'string' && access.trashedAt !== ''
				? access.trashedAt
				: null;
			// Without these the more-menu's "Restore" / "Delete forever" items stay hidden
			// after a push-driven mode flip - they read state.canRestore/canHardDelete imperatively.
			this.state.canRestore = Boolean(access.canRestore);
			this.state.canHardDelete = Boolean(access.canHardDelete);
			this.state.isOrphan = Boolean(access.isOrphan);
			// The state of the base travels with the rights: a base put into the bin or brought back
			// changes what the page says above the text, and this is where the page learns of it
			// without a reload. An answer built before the field shipped names no state and is left
			// alone.
			if (typeof access.collectionState === 'string' && access.collectionState !== '')
			{
				this.state.collectionState = access.collectionState;
			}
			if (Number.isInteger(Number(access.collectionId)) && Number(access.collectionId) > 0)
			{
				this.#switchCollection(Number(access.collectionId));
			}

			// EDIT -> VIEW downgrade: yank the user out of edit mode, lock the mount.
			if (hadEditRights && !nextCanEdit)
			{
				this.#handleEditDowngraded(wasInEditMode);
			}

			// VIEW -> EDIT upgrade: unlock writes so the user can re-enter edit-mode via the header button.
			if (!hadEditRights && nextCanEdit)
			{
				this.#handleEditUpgraded();
			}
		}
		catch
		{
			// Non-critical: background capability refresh failed; retried on the next tick.
		}
	}

	#handleEditDowngraded(wasInEditMode: boolean): void
	{
		this.#applyEditorState();

		if (wasInEditMode)
		{
			this.#showLifecycleToast(this.messages?.editRevokedRemote);
		}
	}

	#handleEditUpgraded(): void
	{
		this.#applyEditorState();
	}

	#handleLifecycleChange(reason: string): void
	{
		if (reason === 'restored')
		{
			this.providerLifecycle.startCompaction();
			// Capabilities may have shifted while the doc was archived/trashed - refetch to settle canEdit.
			this.scheduleCapabilityRefresh();
		}
		else if (reason === 'archived' || reason === 'trashed')
		{
			this.providerLifecycle.stopCompaction();
			// Trash/archive may strip access (e.g. collection delete cascade). Re-check now:
			// access kept -> stay on the recyclebin/archive banner, lost -> redirect, mirroring reload.
			// The lifecycle toast already explains the removal, so the revoke path stays silent.
			this.scheduleCapabilityRefresh({ immediate: true, silentRevoke: true });
		}

		this.#applyEditorState();
	}

	#isEditingLocked(): boolean
	{
		return Boolean(this.state.isArchived)
			|| Boolean(this.state.isTrashed)
			|| Boolean(this.state.recycleBinId)
			|| !this.state.canEdit;
	}

	// Single source of truth for editor UI state - recomputed from `state`, applied to
	// the mounted Vue editor and Yjs provider. All lifecycle / ACL handlers funnel here.
	// The glyph that stands before the title: a box for a document in the archive, a trash can for
	// one in the bin - the same two the lists and the segments of the path use. A live document
	// stands in no state worth naming and gets none.
	documentStateIcon(): string
	{
		if (this.state.isTrashed)
		{
			return Outline.TRASHCAN;
		}

		return this.state.isArchived ? Outline.BOX_WITH_LID : '';
	}

	#isTitleHintActive(): boolean
	{
		return this.state.isTitleDefault === true
			&& !this.isPublicMode
			&& this.canEdit()
			&& this.isEditMode();
	}

	// Called before the new title is stored: the server drops the mark on any real rename.
	#dropTitleDefault(nextTitle: string): void
	{
		if (nextTitle === this.state.title || this.state.isTitleDefault !== true)
		{
			return;
		}

		this.state.isTitleDefault = false;
		this.editorMount.setTitleHint(false);
	}

	#applyEditorState(): void
	{
		const locked = this.#isEditingLocked();

		if (locked && this.state.mode === 'edit')
		{
			this.state.mode = 'view';
			this.state.titleDraft = this.state.title;
		}

		this.state.readOnly = locked;

		const editable = this.state.mode === 'edit' && !locked;
		const showToolbar = editable;

		if (this.editorMount.isMounted())
		{
			this.editorMount.setReadOnly(locked);
			this.editorMount.setEditable(editable);
			this.editorMount.setShowToolbar(showToolbar);
			this.editorMount.setTitleIcon(this.documentStateIcon());
			this.editorMount.setTitleHint(this.#isTitleHintActive());
		}

		const provider = this.providerLifecycle.provider;
		if (provider)
		{
			if (locked)
			{
				provider.freezeWrites();
			}
			else
			{
				provider.unfreezeWrites();
			}
		}

		// Presence action reflects the real editable state (a lock forces 'view' even if mode is edit).
		this.providerLifecycle.setMode(editable ? 'edit' : 'view');
		// The right itself, not the lock: whether this tab may compact follows it under a live provider.
		this.providerLifecycle.setCanEdit(Boolean(this.state.canEdit));
	}

	// Exposes the periodic auto-compact path (see
	// provider-lifecycle.js#startCompaction / compact-manager.js) for an on-demand call —
	// the client always compacts the pending patch window right before a version restore.
	async compactBeforeRestore(): Promise<void>
	{
		const provider = this.providerLifecycle.provider;
		if (!provider)
		{
			return;
		}

		await provider.compact(() => this.editorMount.readMarkdown());
	}

	// [#11/NEW-A rework] Bridges document-page.js's version-preview flow into the isolated
	// editor Vue app (EditorMount) — the caller (document-page.js) owns fetching the version
	// markdown (HistoryApi.getVersion) and the restore/compact/409-retry flow (SDD P1.T2); this
	// controller only pushes the resulting state across the createApp() boundary.
	showVersionPreview({
		loading = false,
		markdown = null,
		meta = null,
		error = false,
		highlight = null,
		baseMarkdown = null,
		diffTitles = null,
		files = null,
	}: {
		loading?: boolean,
		markdown?: string | null,
		meta?: Object | null,
		error?: boolean,
		highlight?: boolean | null,
		baseMarkdown?: string | null,
		diffTitles?: Object | null,
		files?: Object | null,
	} = {}): void
	{
		this.editorMount.setPreview({ loading, markdown, meta, error, highlight, baseMarkdown, diffTitles, files });
	}

	hideVersionPreview(): void
	{
		this.editorMount.clearPreview();
	}

	canDuplicate(): boolean
	{
		const vm = this.editorMount.vm;

		return !this.isPublicMode
			&& Number(this.getDocumentId()) > 0
			&& Boolean(vm?.editor)
			&& !vm?.isPreviewMode
		;
	}

	// The provider is not required: a document this tab knows will not be collaborative is copied from
	// the editor. What the scenario must not do is mistake a provider that is merely not up yet for that.
	duplicate({ onCreated = null, onGenesisDone = null, onSettled = null, signal = null }: {
		onCreated?: ((doc: Object) => void) | null,
		onGenesisDone?: ((doc: Object) => void) | null,
		onSettled?: ((error: Error | null) => void) | null,
		signal?: AbortSignal | null,
	} = {}): Promise<Object>
	{
		const documentId = Number(this.getDocumentId());
		const provider = this.providerLifecycle.provider;
		const nonCollaborativeHint = this.#isCollaborationUnavailable(documentId)
			|| Number(this.state.genesisFailedDocumentId) === documentId;

		return duplicateDocument({
			documentId,
			editor: this.canDuplicate() ? this.editorMount.vm.editor : null,
			provider,
			nonCollaborativeHint,
			service: getDocumentService(),
			isCurrent: () => Number(this.getDocumentId()) === documentId
				&& this.providerLifecycle.provider === provider,
			signal,
			onCreated,
			onGenesisDone,
			onSettled,
		});
	}

	// The text of the open document as a copy takes it, with the same readiness: the editor up and a
	// provider that can vouch. The window of templates takes the text of its preview this way.
	takeSnapshot(): Promise<Object>
	{
		const documentId = Number(this.getDocumentId());
		const provider = this.providerLifecycle.provider;
		if (!this.canDuplicate())
		{
			return Promise.reject(new Error('duplicate:not-ready'));
		}

		return takeDuplicateSnapshot({
			editor: this.editorMount.vm.editor,
			provider,
			nonCollaborativeHint: this.#isCollaborationUnavailable(documentId)
				|| Number(this.state.genesisFailedDocumentId) === documentId,
			throwIfCancelled: () => {
				if (Number(this.getDocumentId()) !== documentId || this.providerLifecycle.provider !== provider)
				{
					throw new Error('duplicate:aborted');
				}
			},
		});
	}

	// The same snapshot as a copy, so the same readiness: the editor up and a provider that can vouch.
	saveAsTemplate(params: {
		notify?: Function,
		onOpen?: Function | null,
	}): Promise<void>
	{
		const documentId = Number(this.getDocumentId());
		const provider = this.providerLifecycle.provider;

		return saveAsTemplate({
			documentId,
			editor: this.canDuplicate() ? this.editorMount.vm.editor : null,
			provider,
			nonCollaborativeHint: this.#isCollaborationUnavailable(documentId)
				|| Number(this.state.genesisFailedDocumentId) === documentId,
			notify: params.notify,
			onOpen: params.onOpen ?? null,
			documentService: getDocumentService(),
			isCurrent: () => Number(this.getDocumentId()) === documentId
				&& this.providerLifecycle.provider === provider,
		});
	}

	// A template goes into the empty article the way a loaded file does: in edit mode, as a version of its
	// own, and only while the article can still take it.
	async applyTemplate(params: { item: Object, snapshot?: ?Object, notify?: Function }): Promise<boolean>
	{
		if (this.state.isTemplate || this.#hasNoPersistencePath() || !this.#canTakeImport())
		{
			return false;
		}

		const documentId = Number(this.getDocumentId());
		const isSameDocument = () => Number(this.getDocumentId()) === documentId;
		if (!this.isEditMode())
		{
			await this.enterEditMode({ focusContent: false });
			if (!isSameDocument())
			{
				return false;
			}
		}

		await this.#compactBeforeImport();
		let before = null;

		return applyTemplate({
			getEditor: () => (isSameDocument() && this.#canTakeImport() ? (this.editorMount.vm?.editor ?? null) : null),
			documentId,
			item: params.item,
			snapshot: params.snapshot ?? null,
			notify: params.notify,
			isCurrent: isSameDocument,
			onInserted: () => this.#compactAfterImport(documentId),
			titleApi: {
				isEmpty: () => this.#hasDefaultTitle() || String(this.state.title ?? '').trim() === '',
				get: () => String(this.state.title ?? ''),
				set: (title) => {
					if (!isSameDocument())
					{
						return Promise.resolve();
					}

					before = { title: this.state.title, isTitleDefault: this.#hasDefaultTitle() };

					return this.renameTitleFromEditor(title, documentId);
				},
				reset: () => (before ? this.#renameTitleToEmpty(documentId, before) : Promise.resolve()),
			},
			emojiApi: {
				get: () => this.state.emoji ?? null,
				set: (emoji) => (isSameDocument() ? this.setDocumentEmoji(emoji, documentId) : Promise.resolve()),
			},
		});
	}

	#allowedToEdit(canEdit: boolean, isTemplate: boolean): boolean
	{
		return canEdit && !(isTemplate && this.isTemplateReadOnly());
	}

	#canTakeImport(): boolean
	{
		try
		{
			this.#refuseImportIntoLockedDocument();
		}
		catch
		{
			return false;
		}

		return true;
	}

	scrollToParticipant(userId: number): void
	{
		const id = Number(userId);
		if (!Number.isFinite(id) || id <= 0)
		{
			return;
		}

		const root = document.getElementById(this.state.editorMountId) ?? document;
		const caret = root.querySelector(`.collaboration-cursor__caret[data-user-id="${id}"]`);
		if (caret)
		{
			caret.scrollIntoView({ behavior: 'smooth', block: 'center' });
		}
	}

	// Reading time rather than one fixed window: the longest of these messages runs to 27 words, and four
	// seconds is about twice as fast as unhurried Russian reading - and for that one it is the only place
	// it is ever said. The floor keeps the short ones exactly as they were; the ceiling keeps even the
	// longest from outstaying a reader who has already moved on.
	#lifecycleToastDelay(content: string): number
	{
		const words = content.trim().split(/\s+/).length;

		return Math.min(9000, Math.max(4000, words * 400));
	}

	#showLifecycleToast(content: ?string): void
	{
		if (!Type.isStringFilled(content))
		{
			return;
		}

		// A blocked Done button stays pressable on purpose, so the same question can be asked again and
		// again. While the answer is still on screen, repeating it adds nothing: what a second balloon
		// would give is a growing stack of identical sentences, not a second answer.
		const now = Date.now();
		if (this.lastLifecycleToast?.content === content && this.lastLifecycleToast.until > now)
		{
			return;
		}

		const autoHideDelay = this.#lifecycleToastDelay(content);
		this.lastLifecycleToast = { content, until: now + autoHideDelay };
		notify({
			content,
			position: 'top-right',
			autoHideDelay,
		});
	}

	#handleAccessRevoked(): void
	{
		this.providerLifecycle.freezeForLostAccess();
		this.state.canEdit = false;
		this.state.canEditCollection = false;
		this.state.canManagePermissions = false;
		this.#applyEditorState();
		if (!this.silentAccessRevoke)
		{
			this.#showLifecycleToast(this.messages?.accessRevokedRemote);
		}
		this.silentAccessRevoke = false;

		if (this.onAccessRevoked)
		{
			this.onAccessRevoked({ documentId: Number(this.getDocumentId()) || 0 });
		}
	}

	destroy(): void
	{
		if (this.capabilityRefreshTimer)
		{
			clearTimeout(this.capabilityRefreshTimer);
			this.capabilityRefreshTimer = null;
		}

		this.#lastImport?.undo.dispose();
		this.#lastImport = null;
		this.#forgetUndoneImport();

		// Component unmount can't await; teardown materialize is best-effort here (Vue beforeUnmount).
		void this.providerLifecycle.destroy();
		this.editorMount.unmount();

		if (this.handleDocRenamed)
		{
			EventEmitter.unsubscribe(NoteEvent.DOCUMENT_RENAMED, this.handleDocRenamed);
			this.handleDocRenamed = null;
		}

		if (this.handleCollectionRenamed)
		{
			EventEmitter.unsubscribe(NoteEvent.COLLECTION_RENAMED, this.handleCollectionRenamed);
			this.handleCollectionRenamed = null;
		}

		if (this.handlePullEvent)
		{
			EventEmitter.unsubscribe(NoteEvent.PULL_EVENT, this.handlePullEvent);
			this.handlePullEvent = null;
		}

		if (this.handleDocumentPathChanged)
		{
			EventEmitter.unsubscribe(NoteEvent.DOCUMENT_PATH_CHANGED, this.handleDocumentPathChanged);
			this.handleDocumentPathChanged = null;
		}

		if (this.handleDocumentMoved)
		{
			EventEmitter.unsubscribe(NoteEvent.DOCUMENT_MOVED, this.handleDocumentMoved);
			this.handleDocumentMoved = null;
		}
	}

	// The files map of the old editor is released with it; what it learned through resolve goes on to the
	// next one, which the saved addresses keep from asking again.
	#unmountForRemount(): void
	{
		const known = FileMetaStore.snapshot(this.editorMount.vm?.editor);
		if (Object.keys(known).length > 0)
		{
			this.state.initialFiles = { ...this.state.initialFiles, ...known };
		}
		this.editorMount.unmount();
	}

	// A new document opens with its title in focus, on a phone too: the focus of the title brings the panel
	// of the edit up. An editor mounted after the focus was asked for gets it once, as it comes. `waitForTouch`:
	// the article was made from a sheet of the application, the panel comes at once and the focus with a touch.
	#focusNewTitle({ waitForTouch = false }: { waitForTouch?: boolean } = {}): void
	{
		const focused = this.editorMount.focusTitleAndSelectAll({ waitForTouch });
		this.#titleFocusRetry = focused || !isMobileLayout()
			? null
			: { documentId: Number(this.getDocumentId()), waitForTouch };
	}

	async #retryTitleFocus(): Promise<void>
	{
		const retry = this.#titleFocusRetry;
		this.#titleFocusRetry = null;
		if (retry === null || retry.documentId !== Number(this.getDocumentId()) || !this.isEditMode())
		{
			return;
		}

		await this.nextTick();
		this.editorMount.focusTitleAndSelectAll({ waitForTouch: retry.waitForTouch });
	}

	async #mountEditorWithContext(editable: boolean): Promise<boolean>
	{
		const mounted = await this.editorMount.mount(editable, {
			provider: this.providerLifecycle.provider,
			currentUser: this.state.currentUser,
			readOnly: this.state.readOnly,
			title: this.state.title,
			titleIcon: this.documentStateIcon(),
			emoji: this.state.emoji,
			initialViews: this.state.initialViews,
			initialBacklinks: this.state.initialBacklinks,
			initialFiles: this.state.initialFiles,
			lastChange: this.state.lastChange,
			createdAt: this.state.createdAt,
			updatedAt: this.state.updatedAt,
			initialSubscription: this.state.initialSubscription,
			initialFavorite: this.state.initialFavorite,
			notificationsEnabled: this.notificationsEnabled,
			diskAttachmentsEnabled: this.diskAttachmentsEnabled,
			htmlViewerMaxSize: this.htmlViewerMaxSize,
			htmlViewHintSeen: this.htmlViewHintSeen,
			navigationState: this.navigationState,
			videoEmbedLinkEnabled: this.videoEmbedLinkEnabled,
			interactiveBlock: this.interactiveBlock,
			aiEditorEnabled: this.aiEditorEnabled,
			aiEditorImageEnabled: this.aiEditorImageEnabled,
			aiEditorName: this.aiEditorName,
			aiEditorCategory: this.aiEditorCategory,
			aiEditorReadonlyCategory: this.aiEditorReadonlyCategory,
			// The meta line lives in the editor's own app too, and its incoming-links chip has to know
			// which pair of actions to ask - see BacklinksApi.
			isPublicMode: this.isPublicMode,
			routerBase: this.routerBase,
			showActivityLine: this.showActivityLine,
			showDocumentActions: !this.state.isTemplate,
			isTemplate: Boolean(this.state.isTemplate),
			showEmptyTextHint: this.showEmptyTextHint,
			onRenameTitle: this.handleTitleRename,
			onEmojiChange: this.handleEmojiChange,
			onOpenInternalLink: this.onOpenInternalLink,
			onMentionClick: this.onMentionClick,
			onOpenHistory: this.onOpenHistory,
		});
		if (mounted)
		{
			this.editorMount.setTitleHint(this.#isTitleHintActive());
		}

		// A fresh editor instance is created on every mount; wire live emptiness reporting to it.
		// The listener is dropped when the editor is destroyed on unmount, so no manual off().
		if (mounted)
		{
			this.editorMount.vm?.editor?.on('update', this.handleEditorTextChange);
			this.#syncTextEmpty();
		}

		if (mounted && this.notifyContentEmpty)
		{
			this.editorMount.vm?.editor?.on('update', this.handleEditorContentChange);
			this.notifyContentEmpty(this.#isEditorContentEmpty());
		}

		if (mounted && this.#titleFocusRetry !== null)
		{
			await this.#retryTitleFocus();
		}

		return mounted;
	}
}

function isImportMode(mode: mixed): boolean
{
	return mode === 'empty' || mode === 'append' || mode === 'replace';
}

function createImportRefusal(code: string): Error
{
	const error = new Error(code);
	error.name = 'ImportMdError';
	error.code = code;

	return error;
}

function titleFromFileName(name: ?string): string
{
	const fileName = String(name || '');
	const lowerName = fileName.toLowerCase();
	const extension = findArticleImportFormat(fileName)?.extensions.find((item) => lowerName.endsWith(item)) ?? '';

	return fileName.slice(0, fileName.length - extension.length).trim();
}

export function createDocumentFeature(options)
{
	const messages = createDocumentMessages();
	// The two requests the feature makes itself go through the client it is given here; everything
	// else in the editor goes through DocumentService, which holds a client of its own.
	const client = getNoteClient();
	const controller = new DocumentFeatureController({
		...options,
		client,
		messages,
	});

	return {
		messages,
		isEditMode: () => controller.isEditMode(),
		canEdit: () => controller.canEdit(),
		openEmojiPicker: () => controller.openEmojiPicker(),
		saveBlockedReason: () => controller.saveBlockedReason(),
		expectContentOverwrite: () => controller.expectContentOverwrite(),
		cancelExpectedContentOverwrite: () => controller.cancelExpectedContentOverwrite(),
		reloadContentAfterRestore: (operationId) => controller.reloadContentAfterRestore(operationId),
		isMain: () => Boolean(controller.state.isMain),
		getDocumentTitle: () => controller.getDocumentTitle(),
		headerDocumentTitle: () => controller.headerDocumentTitle(),
		collectionLabel: () => controller.collectionLabel(),
		applyRouteDocumentContext: (context) => controller.applyRouteDocumentContext(context),
		applyDocumentPath: (path) => controller.applyDocumentPath(path),
		enterEditMode: () => controller.enterEditMode(),
		cancelEdit: () => controller.cancelEdit(),
		finishEdit: () => controller.finishEdit(),
		renameTitle: (title) => controller.renameTitleFromEditor(title),
		retryTitleSave: (failure) => controller.retryTitleSave(failure),
		saveDocument: () => controller.saveDocumentAction(),
		getEditorMarkdown: () => controller.editorMount.readMarkdown(),
		importMarkdown: (file, importOptions) => controller.importMarkdown(file, importOptions),
		undoImport: () => controller.undoImport(),
		applyTemplate: (params) => controller.applyTemplate(params),
		subscribeHistory: (listener) => controller.editorMount.subscribeHistory(listener),
		undo: (source) => controller.editorMount.undo(source),
		redo: (source) => controller.redo(source),
		getExportMarkdown: (mode) => controller.editorMount.exportMarkdown(mode),
		hasAttachments: () => controller.editorMount.hasAttachments(),
		scrollToAnchor: (hash, scroll) => controller.scrollToAnchor(hash, scroll),
		subscribeHeadings: (listener) => controller.editorMount.subscribeHeadings(listener),
		getEditorRoot: () => controller.editorMount.getEditorRoot(),
		getEditorState: () => controller.editorMount.getEditorState(),
		getEditorNodeDom: (pos) => controller.editorMount.getNodeDom(pos),
		compactBeforeRestore: () => controller.compactBeforeRestore(),
		showVersionPreview: (payload) => controller.showVersionPreview(payload),
		hideVersionPreview: () => controller.hideVersionPreview(),
		canDuplicate: () => controller.canDuplicate(),
		duplicate: (params) => controller.duplicate(params),
		saveAsTemplate: (params) => controller.saveAsTemplate(params),
		takeSnapshot: () => controller.takeSnapshot(),
		setEmoji: (emoji) => controller.setDocumentEmoji(emoji),
		scrollToParticipant: (userId) => controller.scrollToParticipant(userId),
		setPresence: (users) => controller.editorMount.setPresence(users),
		setStartActions: (actions) => controller.editorMount.setStartActions(actions),
		scheduleCapabilityRefresh: (refreshOptions) => controller.scheduleCapabilityRefresh(refreshOptions),
		destroy: () => controller.destroy(),
	};
}
