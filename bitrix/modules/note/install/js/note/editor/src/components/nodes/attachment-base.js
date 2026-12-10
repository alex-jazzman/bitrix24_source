import { Loc, Type } from 'main.core';
import { normalizeFileSize } from '../../utils/file-size';
import { openFileNative } from '../../utils/open-link';
import { buildDiskViewerDataAttrs, buildViewerDataAttrs, sanitizeAttachmentUrl } from '../../utils/viewer-attrs';
import { getDocumentService } from '../../application/document-service';
import { FileMetaStore } from '../../services/file-meta-store';

// In the public circuit an address naming a combat action is not an address: it was written into the
// document by the workspace and answers a visitor with 401. Dropped before render, so the browser
// never requests it - the node then waits for the resolver exactly like one that arrived without an
// address, and degrades to "unavailable" if the resolver refuses it (see resolve-file-nodes.js).
const COMBAT_ACTION_MARKER = 'action=note.infrastructure.';

export function readAttachmentUrl(url: mixed): string
{
	const sanitized = sanitizeAttachmentUrl(url) || '';
	if (sanitized === '' || !getDocumentService().isPublicMode())
	{
		return sanitized;
	}

	return sanitized.includes(COMBAT_ACTION_MARKER) ? '' : sanitized;
}

export const AttachmentNodeViewBaseComponent = {
	props: {
		attrs: {
			type: Object,
			required: true,
		},
		editable: {
			type: Boolean,
			default: false,
		},
		selected: {
			type: Boolean,
			default: false,
		},
		onResize: {
			type: Function,
			default: null,
		},
		onResizeActive: {
			type: Function,
			default: null,
		},
		onResizeProgress: {
			type: Function,
			default: null,
		},
		onAlign: {
			type: Function,
			default: null,
		},
		onReplace: {
			type: Function,
			default: null,
		},
		// (url) => boolean, null when the node has no editable source. false means the url was
		// refused, so the caller shows the error instead of closing its form.
		onEditSource: {
			type: Function,
			default: null,
		},
		// True while the page lives inside the native shell. The node view keeps it fresh by a
		// subscription: the bridge is announced later than the first frame.
		nativeShell: {
			type: Boolean,
			default: false,
		},
		// () => editor; keys the FileMetaStore of the editor instance the node belongs to.
		getEditor: {
			type: Function,
			default: null,
		},
		// Rendered block width in px, reported by the ResizeObserver of the node view.
		blockWidth: {
			type: Number,
			default: 0,
		},
		// False until the node view measured the block for the first time.
		layoutMeasured: {
			type: Boolean,
			default: true,
		},
	},
	data(): Object
	{
		return {
			fileMetaVersion: 0,
		};
	},
	computed: {
		width(): number | null
		{
			const value = Number(this.attrs.width);

			return Number.isFinite(value) && value > 0 ? value : null;
		},
		align(): string
		{
			const value = this.attrs.align;

			return (value === 'left' || value === 'right') ? value : 'center';
		},
		fileName(): string
		{
			return this.attrs.name || Loc.getMessage('NOTE_EDITOR_FILE_ATTACHMENT_UNTITLED');
		},
		fileSize(): string
		{
			return normalizeFileSize(this.attrs.size);
		},
		// An url that fails the check degrades to '' — the same value these properties already
		// return when the attribute is missing, so the existing "no url" branches take over.
		downloadUrl(): string
		{
			return readAttachmentUrl(this.attrs.downloadUrl);
		},
		showUrl(): string
		{
			return readAttachmentUrl(this.attrs.showUrl);
		},
		// Where an <img>/<video> may read the bytes from, as opposed to where the block points.
		// For a file of ours the two coincide, so the show url stands in when there is no inline one.
		// For a file on Disk they do not: `showUrl` is Disk's HTML page for the file and its download
		// url is served as an attachment, so neither may stand in — a player pointed at a page is an
		// empty player. Only `inlineUrl` serves bytes there, and a Disk file without one has nothing
		// to show at all.
		mediaUrl(): string
		{
			const inlineUrl = readAttachmentUrl(this.attrs.inlineUrl);
			if (this.diskObjectId !== null)
			{
				return inlineUrl || '';
			}

			return inlineUrl || this.showUrl || this.downloadUrl;
		},
		fileId(): number | null
		{
			const value = Number(this.attrs.fileId);

			return Number.isInteger(value) && value > 0 ? value : null;
		},
		documentId(): number | null
		{
			const value = Number(this.attrs.documentId);

			return Number.isInteger(value) && value > 0 ? value : null;
		},
		// Single filtering point for viewer attributes: descendants must never read
		// `attrs.viewerAttrs` directly, it is author-controlled document data. A Disk attachment reads
		// `diskViewerAttrs` instead: the server's answer, put there by the node view under a key the
		// node schema does not declare. The public circuit keeps the narrow list, since Disk's own
		// viewers are for signed-in users only.
		viewerDataAttrs(): Object
		{
			if (this.diskObjectId !== null)
			{
				return getDocumentService().isPublicMode()
					? buildViewerDataAttrs(this.attrs.diskViewerAttrs)
					: buildDiskViewerDataAttrs(this.attrs.diskViewerAttrs)
				;
			}

			return buildViewerDataAttrs(this.attrs.viewerAttrs);
		},
		isUnavailable(): boolean
		{
			return Boolean(this.attrs.unavailable);
		},
		isUploadError(): boolean
		{
			return this.attrs.uploadStatus === 'error';
		},
		isUploadPending(): boolean
		{
			return this.attrs.uploadStatus === 'pending';
		},
		uploadErrorMessage(): string
		{
			return this.isUploadError
				? Loc.getMessage('NOTE_EDITOR_UPLOAD_NODE_ERROR_UPLOAD')
				: ''
			;
		},
		// Disk attachment: the object id the token carries, filled instead of fileId.
		diskObjectId(): number | null
		{
			const value = Number(this.attrs.diskObjectId);

			return Number.isInteger(value) && value > 0 ? value : null;
		},
		// A Disk attachment whose file sits in Disk's trash can. The block stays where it is — the
		// document must not reshape itself because somebody deleted a file elsewhere.
		isDeleted(): boolean
		{
			return Boolean(this.attrs.deleted);
		},
		// The restore action appears only when the server said this reader may restore it, and it
		// leads into Disk's trash can: the module performs no restore of its own.
		restoreUrl(): string
		{
			return this.attrs.canRestore === true
				? readAttachmentUrl(this.attrs.restoreUrl)
				: ''
			;
		},
		// An id present but no URL yet and not flagged failed: the resolver is in flight.
		// Render a skeleton instead of the "Untitled" name fallback during this window.
		isResolving(): boolean
		{
			return (this.fileId !== null || this.diskObjectId !== null)
				&& !this.showUrl
				&& !this.downloadUrl
				&& !this.isUnavailable
			;
		},
		unavailableMessage(): string
		{
			return Loc.getMessage('NOTE_EDITOR_FILE_ATTACHMENT_UNAVAILABLE');
		},
		deletedMessage(): string
		{
			return Loc.getMessage('NOTE_EDITOR_FILE_ATTACHMENT_DELETED');
		},
		restoreMessage(): string
		{
			return Loc.getMessage('NOTE_EDITOR_FILE_ATTACHMENT_RESTORE');
		},
		// Where the bytes are, which is what the native viewer reads — not where the block points.
		// For a file on Disk `showUrl` is Disk's own HTML page and the viewer would show its markup,
		// so only the inline and the download addresses may stand here.
		nativeFileUrl(): string
		{
			return this.mediaUrl || this.downloadUrl;
		},
		// Payload of a note file (sizes, preview copy) that is never written into the node attributes.
		fileMeta(): Object | null
		{
			const editor = this.resolveEditor();
			if (editor === null || this.fileId === null || this.diskObjectId !== null)
			{
				return null;
			}

			// The store is not reactive: reading the version ties this computed to its notifications.
			return this.fileMetaVersion >= 0 ? FileMetaStore.get(editor, this.fileId) : null;
		},
	},
	watch: {
		fileId(): void
		{
			this.subscribeFileMeta();
		},
	},
	mounted(): void
	{
		this.subscribeFileMeta();
	},
	beforeUnmount(): void
	{
		this.unsubscribeFileMeta?.();
		this.unsubscribeFileMeta = null;
	},
	methods: {
		resolveEditor(): Object | null
		{
			const editor = Type.isFunction(this.getEditor) ? this.getEditor() : null;

			return Type.isObject(editor) ? editor : null;
		},
		subscribeFileMeta(): void
		{
			this.unsubscribeFileMeta?.();
			this.unsubscribeFileMeta = null;

			const editor = this.resolveEditor();
			if (editor !== null && this.fileId !== null)
			{
				this.unsubscribeFileMeta = FileMetaStore.subscribe(editor, this.fileId, () => {
					this.fileMetaVersion++;
				});
			}
		},
		// @returns true when the shell took the file over and the block must do nothing else.
		openInNativeShell(event: Event): boolean
		{
			// No address of the bytes is no reason to swallow the tap: the viewer would have nothing to
			// open, so the block takes its ordinary path instead of a dead touch.
			if (!this.nativeShell || this.nativeFileUrl === '')
			{
				return false;
			}

			event.preventDefault();
			openFileNative(this.nativeFileUrl, this.fileName);

			return true;
		},
	},
};
