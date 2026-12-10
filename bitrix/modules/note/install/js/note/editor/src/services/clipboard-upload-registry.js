import { Type } from 'main.core';
import { type Editor, type JSONContent } from '@tiptap/core';
// eslint-disable-next-line @bitrix24/bitrix24-rules/need-alias
import { closeHistory } from '@tiptap/pm/history';
import { Fragment, type Node as ProseMirrorNode, Slice } from '@tiptap/pm/model';
import { type EditorState, type Transaction } from '@tiptap/pm/state';
// eslint-disable-next-line @bitrix24/bitrix24-rules/need-alias
import { yUndoPluginKey } from '@tiptap/y-tiptap';

import { resolveTargetNodeTypeByPayload, buildAttachmentAttrs } from '../extensions/attachments/upload-node-view';
import { getHtmlViewerMaxSize, withInitialFileView } from '../extensions/attachments/file-view-commands';
import { createUploadToken, insertHtmlPageBlocks } from './upload-orchestration';
import { splitHtmlPages } from './html-page-routing';
import { forgetInsertSteps, rememberInsertStep } from './web-upload-registry';
import { captureHistoryStep } from '../utils/history-step';
import { FileMetaStore } from './file-meta-store';
import { readVideoSize } from '../utils/media-size';

const UPLOAD_ERROR_MESSAGE_CODE = 'NOTE_EDITOR_UPLOAD_NODE_ERROR_UPLOAD';
const RETAINED_UPLOAD_BATCH_LIMIT = 100;
const UPLOAD_TRANSACTION_META = 'noteClipboardUpload';
const PASTE_TRANSACTION_META = 'noteClipboardPasteInsertion';
const DEFAULT_MAX_CONCURRENT_UPLOADS = 3;
const DEFAULT_MAX_IMAGES_PER_PASTE = 20;
// Decoded bytes; aligned with the server-side remote image limit of 25 MiB.
const DEFAULT_MAX_DATA_IMAGE_BYTES = 25 * 1024 * 1024;
const DEFAULT_CLIENT_IMAGE_FETCH_TIMEOUT_MS = 15000;
const DATA_URL_DECODE_CHUNK_LENGTH = 256 * 1024;
const SAFE_PREVIEW_IMAGE_MIME_TYPES = new Set([
	'image/avif',
	'image/gif',
	'image/jpeg',
	'image/png',
	'image/webp',
]);
const IMAGE_EXTENSION_BY_MIME_TYPE = new Map([
	['image/avif', 'avif'],
	['image/gif', 'gif'],
	['image/jpeg', 'jpg'],
	['image/png', 'png'],
	['image/webp', 'webp'],
]);
const FORMAT_SENSITIVE_IMAGE_MIME_BY_EXTENSION = new Map([
	['avif', 'image/avif'],
	['gif', 'image/gif'],
	['webp', 'image/webp'],
]);

type UploadedFile = {
	name?: string,
	size?: number,
	type?: string,
	mimeType?: string,
	fileId?: unknown,
	showUrl?: string,
	downloadUrl?: string,
	viewerAttrs?: Record<string, unknown>,
};

export type ClipboardUploadService = {
	documentId: number,
	uploadFileWithMeta: (file: File, options?: { signal?: AbortSignal }) => Promise<UploadedFile>,
	uploadImageByUrl?: (url: string, options?: { signal?: AbortSignal }) => Promise<UploadedFile>,
};

type ImageUploadSource = {
	file: File | null,
	previewFile: File | null,
	url: string,
	name: string,
};

type DataImageSource = {
	mimeType: string,
	payload: string,
	isBase64: boolean,
};

type ResolvedImageUpload = {
	file: File | null,
	uploadedFile: UploadedFile,
};

type InsertPastedSliceOptions = {
	allowSingleFileMatch?: boolean,
};

type InsertFilesOptions = {
	enforceImageLimit?: boolean,
};

type ClipboardUploadRegistryOptions = {
	maxConcurrentUploads?: number,
	maxImagesPerPaste?: number,
	maxDataImageBytes?: number,
	clientImageFetchTimeoutMs?: number,
};

type UploadPayload = {
	name: string,
	size: number,
	mimeType: string,
	fileId?: unknown,
	documentId: number | null,
	showUrl?: string,
	downloadUrl?: string,
	viewerAttrs?: Record<string, unknown>,
	naturalWidth?: number,
	naturalHeight?: number,
};

type VideoSize = { width: number, height: number };

type UploadEntry = {
	nodeType: string,
	position: number | null,
	knownAbsent: boolean,
	previewUrl: string | null,
	retainTerminal: boolean,
	controller: AbortController | null,
};

type LocatedNode = {
	node: ProseMirrorNode,
	position: number,
};

type PendingNode = {
	token: string,
	file: File | null,
	previewFile: File | null,
	url: string,
	name: string,
	nodeType: string,
	node: JSONContent | ProseMirrorNode,
	shouldUpload: boolean,
};

type TerminalUpload = {
	nodeType: string,
	attrs: TerminalUploadAttrs,
};

type QueuedUpload = {
	token: string,
	source: ImageUploadSource,
};

type TerminalUploadAttrs = {
	name?: string,
	size?: number,
	mimeType?: string,
	fileId?: number | null,
	documentId?: number | null,
	downloadUrl?: string | null,
	showUrl?: string | null,
	viewerAttrs?: Record<string, unknown> | null,
	src?: string,
	controls?: boolean,
	naturalWidth?: number,
	naturalHeight?: number,
	view?: 'full' | null,
	uploadStatus: 'ready' | 'error',
	uploadError: string,
};

type UploadProjection = {
	showUrl?: string,
	localPreviewUrl?: string,
};

function createPreviewUrl(file: File): string | null
{
	if (!SAFE_PREVIEW_IMAGE_MIME_TYPES.has(String(file.type ?? '').toLowerCase()))
	{
		return null;
	}

	return createObjectUrl(file);
}

// A video has no preview while it uploads; after the upload its local bytes spare the download.
function createVideoPreviewUrl(file: File): string | null
{
	if (!String(file.type ?? '').toLowerCase().startsWith('video/') || file.size <= 0)
	{
		return null;
	}

	return createObjectUrl(file);
}

function createObjectUrl(file: File): string | null
{
	if (!URL.createObjectURL)
	{
		return null;
	}

	try
	{
		return URL.createObjectURL(file);
	}
	catch
	{
		return null;
	}
}

function getImageName(source: string, fallback: string = 'clipboard-image'): string
{
	try
	{
		const pathname = new URL(source, document.baseURI).pathname;
		const name = pathname.split('/').pop() ?? '';

		return name.includes('.') ? name : fallback;
	}
	catch
	{
		return fallback;
	}
}

function getDataImageSource(source: string, maxBytes: number): DataImageSource | null
{
	const match = /^data:([^,;]+)(;base64)?,(.*)$/is.exec(source);
	if (!match || !match[1].toLowerCase().startsWith('image/'))
	{
		return null;
	}

	const payload = match[3];
	const decodedSize = match[2]
		? Math.max(
			0,
			Math.floor(payload.length * 3 / 4)
				- (payload.endsWith('==') ? 2 : (payload.endsWith('=') ? 1 : 0)),
		)
		: payload.length
	;
	if (decodedSize > maxBytes)
	{
		return null;
	}

	return {
		mimeType: match[1].toLowerCase(),
		payload,
		isBase64: Boolean(match[2]),
	};
}

function yieldToMainThread(): Promise<void>
{
	return new Promise((resolve) => {
		setTimeout(resolve, 0);
	});
}

function throwIfDataUrlDecodeCancelled(signal: AbortSignal): void
{
	if (signal.aborted)
	{
		throw new DOMException('Clipboard upload was cancelled', 'AbortError');
	}
}

async function decodeBase64Payload(payload: string, maxBytes: number, signal: AbortSignal): Promise<BlobPart[]>
{
	const parts: BlobPart[] = [];
	let encodedRemainder = '';
	let decodedSize = 0;
	for (let offset = 0; offset < payload.length; offset += DATA_URL_DECODE_CHUNK_LENGTH)
	{
		throwIfDataUrlDecodeCancelled(signal);
		const isLastChunk = offset + DATA_URL_DECODE_CHUNK_LENGTH >= payload.length;
		const normalized = encodedRemainder
			+ payload.slice(offset, offset + DATA_URL_DECODE_CHUNK_LENGTH).replace(/\s/g, '')
		;
		const decodeLength = isLastChunk
			? normalized.length
			: normalized.length - (normalized.length % 4)
		;
		encodedRemainder = normalized.slice(decodeLength);
		if (decodeLength > 0)
		{
			const binary = atob(normalized.slice(0, decodeLength));
			const bytes = new Uint8Array(binary.length);
			for (let index = 0; index < binary.length; index++)
			{
				bytes[index] = binary.charCodeAt(index);
			}

			decodedSize += bytes.byteLength;
			if (decodedSize > maxBytes)
			{
				throw new Error('Data image exceeds the size limit');
			}
			parts.push(bytes);
		}

		if (!isLastChunk)
		{
			await yieldToMainThread();
		}
	}

	return parts;
}

async function decodeUrlEncodedPayload(
	payload: string,
	maxBytes: number,
	signal: AbortSignal,
): Promise<BlobPart[]>
{
	const parts: BlobPart[] = [];
	const textEncoder = new TextEncoder();
	let decodedSize = 0;
	let offset = 0;
	while (offset < payload.length)
	{
		throwIfDataUrlDecodeCancelled(signal);
		let end = Math.min(offset + DATA_URL_DECODE_CHUNK_LENGTH, payload.length);
		if (end < payload.length)
		{
			if (payload[end - 1] === '%')
			{
				end--;
			}
			else if (payload[end - 2] === '%')
			{
				end -= 2;
			}
			else if (/^[\uD800-\uDBFF]$/.test(payload[end - 1]))
			{
				end--;
			}
		}

		const bytes: number[] = [];
		for (let index = offset; index < end; index++)
		{
			if (payload[index] === '%')
			{
				const encodedByte = payload.slice(index + 1, index + 3);
				if (!/^[\da-f]{2}$/i.test(encodedByte))
				{
					throw new Error('Data image contains invalid percent encoding');
				}

				bytes.push(Number.parseInt(encodedByte, 16));
				index += 2;
				continue;
			}

			const codePoint = payload.codePointAt(index);
			if (codePoint === undefined)
			{
				continue;
			}

			const character = String.fromCodePoint(codePoint);
			bytes.push(...textEncoder.encode(character));
			index += character.length - 1;
		}

		const chunk = new Uint8Array(bytes);
		decodedSize += chunk.byteLength;
		if (decodedSize > maxBytes)
		{
			throw new Error('Data image exceeds the size limit');
		}
		parts.push(chunk);

		if (end < payload.length)
		{
			await yieldToMainThread();
		}
		offset = end;
	}

	return parts;
}

async function getDataUrlFile(
	source: string,
	name: string,
	maxBytes: number,
	signal: AbortSignal,
): Promise<File>
{
	const dataImageSource = getDataImageSource(source, maxBytes);
	if (!dataImageSource)
	{
		throw new Error('Data image source is invalid');
	}

	try
	{
		const parts = dataImageSource.isBase64
			? await decodeBase64Payload(dataImageSource.payload, maxBytes, signal)
			: await decodeUrlEncodedPayload(dataImageSource.payload, maxBytes, signal)
		;
		const fileName = getImageFileName(name, dataImageSource.mimeType);

		return new File(parts, fileName, { type: dataImageSource.mimeType });
	}
	catch (error)
	{
		if (error instanceof DOMException && error.name === 'AbortError')
		{
			throw error;
		}

		throw new Error('Data image could not be decoded');
	}
}

function getSourceExtension(source: string): string
{
	try
	{
		const pathname = new URL(source, document.baseURI).pathname;

		return /\.([\da-z]+)$/i.exec(pathname)?.[1]?.toLowerCase() ?? '';
	}
	catch
	{
		return '';
	}
}

function getFormatSensitiveSourceMimeType(source: string): string | null
{
	const normalizedSource = source.toLowerCase();
	for (const mimeType of FORMAT_SENSITIVE_IMAGE_MIME_BY_EXTENSION.values())
	{
		if (normalizedSource.startsWith(`data:${mimeType},`) || normalizedSource.startsWith(`data:${mimeType};`))
		{
			return mimeType;
		}
	}

	return FORMAT_SENSITIVE_IMAGE_MIME_BY_EXTENSION.get(getSourceExtension(source)) ?? null;
}

function isInternalFileShowUrl(source: string): boolean
{
	try
	{
		const url = new URL(source, document.baseURI);

		return url.origin === window.location.origin
			&& url.searchParams.get('action') === 'note.infrastructure.FileController.show'
		;
	}
	catch
	{
		return false;
	}
}

function shouldUseClipboardFile(file: File, source: string): boolean
{
	const fileMimeType = String(file.type ?? '').toLowerCase();
	if (isInternalFileShowUrl(source))
	{
		return false;
	}

	const sourceMimeType = getFormatSensitiveSourceMimeType(source);
	if (sourceMimeType !== null && sourceMimeType !== fileMimeType)
	{
		return false;
	}

	return fileMimeType.startsWith('image/');
}

function getImageFileName(name: string, mimeType: string): string
{
	const extension = IMAGE_EXTENSION_BY_MIME_TYPE.get(mimeType.toLowerCase());
	if (!extension)
	{
		return name;
	}

	const currentExtension = /\.([\da-z]+)$/i.exec(name)?.[1]?.toLowerCase() ?? '';
	if (currentExtension === extension || (extension === 'jpg' && currentExtension === 'jpeg'))
	{
		return name;
	}

	const baseName = currentExtension === '' ? name : name.slice(0, -(currentExtension.length + 1));

	return `${baseName || 'clipboard-image'}.${extension}`;
}

function getOpenDepth(node: ProseMirrorNode | null, edge: 'start' | 'end'): number
{
	let depth = 0;
	let currentNode = node;
	while (currentNode && !currentNode.isLeaf)
	{
		depth++;
		currentNode = edge === 'start' ? currentNode.firstChild : currentNode.lastChild;
	}

	return depth;
}

function buildUploadPayload(
	uploadedFile: UploadedFile,
	sourceFile: File,
	documentId: number | null,
	videoSize: VideoSize | null,
): UploadPayload
{
	return {
		name: uploadedFile.name || sourceFile.name || '',
		size: Number(uploadedFile.size) || Number(sourceFile.size) || 0,
		mimeType: uploadedFile.type || uploadedFile.mimeType || sourceFile.type || '',
		fileId: uploadedFile.fileId,
		documentId,
		showUrl: uploadedFile.showUrl,
		downloadUrl: uploadedFile.downloadUrl,
		viewerAttrs: uploadedFile.viewerAttrs,
		...(videoSize ? { naturalWidth: videoSize.width, naturalHeight: videoSize.height } : {}),
	};
}

export class ClipboardUploadRegistry
{
	#editor: Editor;
	#uploadService: ClipboardUploadService;
	#entries: Map<string, UploadEntry> = new Map();
	#terminalUploads: Map<string, TerminalUpload> = new Map();
	// Local bytes of finished uploads, shown by their node until it unmounts.
	#heldPreviews: Map<string, string> = new Map();
	// Node views showing a held preview: a moved node gets its new view before the old one is destroyed.
	#previewHolders: Map<string, Set<Object>> = new Map();
	#restoredTerminalPositions: Map<string, number> = new Map();
	#duplicateUploadPositions: Map<number, string> = new Map();
	#retainedBatches: string[][] = [];
	#uploadQueue: QueuedUpload[] = [];
	#uploadQueueIndex: number = 0;
	#activeUploadCount: number = 0;
	#maxConcurrentUploads: number;
	#maxImagesPerPaste: number;
	#maxDataImageBytes: number;
	#clientImageFetchTimeoutMs: number;
	#destroyed: boolean = false;

	constructor(
		editor: Editor,
		uploadService: ClipboardUploadService,
		options: ClipboardUploadRegistryOptions = {},
	)
	{
		this.#editor = editor;
		this.#uploadService = uploadService;
		this.#maxConcurrentUploads = this.#getPositiveInteger(
			options.maxConcurrentUploads,
			DEFAULT_MAX_CONCURRENT_UPLOADS,
		);
		this.#maxImagesPerPaste = this.#getPositiveInteger(
			options.maxImagesPerPaste,
			DEFAULT_MAX_IMAGES_PER_PASTE,
		);
		this.#maxDataImageBytes = this.#getPositiveInteger(
			options.maxDataImageBytes,
			DEFAULT_MAX_DATA_IMAGE_BYTES,
		);
		this.#clientImageFetchTimeoutMs = this.#getPositiveInteger(
			options.clientImageFetchTimeoutMs,
			DEFAULT_CLIENT_IMAGE_FETCH_TIMEOUT_MS,
		);
	}

	// An HTML page goes to the HTML field (see html-page-routing): after the other files, or in their place.
	insertFiles(files: File[], position?: number, options: InsertFilesOptions = {}): string[]
	{
		if (this.#destroyed || !Array.isArray(files) || files.length === 0)
		{
			return [];
		}

		const { pages, others } = splitHtmlPages(getHtmlViewerMaxSize(this.#editor), files);
		const tokens = others.length > 0 ? this.#insertUploads(others, position, options) : [];
		if (pages.length === 0)
		{
			return tokens;
		}

		// The pages are a step of their own in the history: "Undo" takes them away, not the typing before them.
		// Their uploads, once done, join that step: one "Undo" takes the page away, not back to an empty field.
		this.#closeHistoryStep();
		const pageTokens = insertHtmlPageBlocks(this.#editor, pages, {
			documentId: this.#uploadService.documentId,
			collectionId: this.#uploadService.collectionId ?? null,
			position: Number.isInteger(position) ? position : null,
			afterSelection: others.length > 0,
		});
		this.#closeHistoryStep();
		const step = captureHistoryStep(this.#editor);
		pageTokens.forEach((token) => rememberInsertStep(token, step, this.#editor));

		return tokens;
	}

	#closeHistoryStep(): void
	{
		this.#stopYjsHistoryCapture();
		const { view, state } = this.#editor;
		view?.dispatch?.(closeHistory(state.tr));
	}

	#insertUploads(files: File[], position?: number, options: InsertFilesOptions = {}): string[]
	{
		let imageIndex = 0;
		const pendingNodes = files
			.map((file) => {
				const isImage = String(file.type ?? '').toLowerCase().startsWith('image/');
				const shouldUpload = !options.enforceImageLimit
					|| !isImage
					|| imageIndex++ < this.#maxImagesPerPaste
				;

				return this.#createPendingNode(file, shouldUpload);
			})
			.filter((item) => item !== null)
		;
		if (pendingNodes.length === 0)
		{
			return [];
		}

		for (const { token, file, nodeType, shouldUpload } of pendingNodes)
		{
			if (!shouldUpload)
			{
				continue;
			}

			this.#entries.set(token, {
				nodeType,
				position: null,
				knownAbsent: false,
				previewUrl: file ? createPreviewUrl(file) : null,
				retainTerminal: true,
				controller: null,
			});
		}

		this.#stopYjsHistoryCapture();
		const { from, to } = this.#editor.state.selection;
		const insertAt = Number.isInteger(position) ? position : { from, to };
		const content = pendingNodes.map(({ node }) => node);
		const inserted = this.#editor
			.chain()
			.focus()
			.command(({ tr }) => {
				closeHistory(tr);
				tr.setMeta(PASTE_TRANSACTION_META, true);

				return true;
			})
			.insertContentAt(insertAt, content)
			.run()
		;
		if (!inserted)
		{
			pendingNodes.forEach(({ token }) => this.#forget(token));

			return [];
		}
		const uploadableNodes = pendingNodes.filter(({ shouldUpload }) => shouldUpload);
		const tokens = pendingNodes.map(({ token }) => token);
		this.#retainBatch(uploadableNodes.map(({ token }) => token));
		this.#enqueueUploads(uploadableNodes);

		return tokens;
	}

	insertPastedSlice(
		slice: Slice,
		files: File[] = [],
		options: InsertPastedSliceOptions = {},
	): boolean
	{
		if (this.#destroyed)
		{
			return false;
		}

		const imageSources: string[] = [];
		slice.content.descendants((node) => {
			if (node.type.name === 'image')
			{
				imageSources.push(String(node.attrs.src ?? ''));
			}
		});
		if (imageSources.length === 0)
		{
			return false;
		}

		const imageFiles = files.filter((file) => String(file.type ?? '').toLowerCase().startsWith('image/'));
		const canMatchFiles = options.allowSingleFileMatch === true
			&& imageFiles.length === 1
			&& imageSources.length === 1
		;
		const pendingNodes = imageSources.map((source, index) => {
			const name = getImageName(source);
			const withinPasteLimit = index < this.#maxImagesPerPaste;
			if (!withinPasteLimit)
			{
				return this.#createPendingImageNode(
					{ file: null, previewFile: null, url: source, name },
					false,
				);
			}

			const clipboardFile = canMatchFiles ? imageFiles[index] : null;
			const file = clipboardFile && shouldUseClipboardFile(clipboardFile, source)
				? clipboardFile
				: null
			;
			let previewFile = file ? null : clipboardFile;
			const isDataUrl = source.toLowerCase().startsWith('data:');
			if (!file && isDataUrl)
			{
				previewFile = null;
			}

			const isValidDataUrl = !isDataUrl || getDataImageSource(source, this.#maxDataImageBytes) !== null;

			return this.#createPendingImageNode(
				{ file, previewFile, url: file ? '' : source, name },
				isValidDataUrl,
			);
		});

		for (const { token, file, previewFile, nodeType, shouldUpload } of pendingNodes)
		{
			if (!shouldUpload)
			{
				continue;
			}

			this.#entries.set(token, {
				nodeType,
				position: null,
				knownAbsent: false,
				previewUrl: file || previewFile ? createPreviewUrl(file ?? previewFile) : null,
				retainTerminal: true,
				controller: null,
			});
		}

		let imageIndex = 0;
		const transformedContent = this.#transformContent(slice.content, () => {
			return pendingNodes[imageIndex++].node;
		});
		const transformedSlice = new Slice(
			transformedContent,
			Math.min(slice.openStart, getOpenDepth(transformedContent.firstChild, 'start')),
			Math.min(slice.openEnd, getOpenDepth(transformedContent.lastChild, 'end')),
		);
		this.#stopYjsHistoryCapture();
		const transaction = closeHistory(this.#editor.state.tr).replaceSelection(transformedSlice);
		transaction
			.scrollIntoView()
			.setMeta('paste', true)
			.setMeta('uiEvent', 'paste')
			.setMeta(PASTE_TRANSACTION_META, true)
		;
		this.#editor.view.dispatch(transaction);

		const uploadableNodes = pendingNodes.filter(({ shouldUpload }) => shouldUpload);
		this.#retainBatch(uploadableNodes.map(({ token }) => token));
		this.#enqueueUploads(uploadableNodes);

		return true;
	}

	appendTransaction(transactions: Transaction[], state: EditorState): Transaction | null
	{
		const needsHistoryBoundary = transactions.some((transaction) => {
			return transaction.getMeta(PASTE_TRANSACTION_META) === true;
		});
		const hasRestoredTerminalNodes = this.mapActivePositions(transactions);
		let transaction = hasRestoredTerminalNodes ? this.reconcileRestoredNodes(state) : null;

		if (needsHistoryBoundary)
		{
			this.#stopYjsHistoryCapture();
			transaction = closeHistory(transaction ?? state.tr);
		}

		return transaction;
	}

	getProjection(token: unknown, holder: ?Object = null): UploadProjection | null
	{
		if (!Type.isString(token))
		{
			return null;
		}

		const heldPreviewUrl = this.#heldPreviews.get(token);
		if (heldPreviewUrl)
		{
			if (holder)
			{
				const holders = this.#previewHolders.get(token) ?? new Set();
				holders.add(holder);
				this.#previewHolders.set(token, holders);
			}

			return { localPreviewUrl: heldPreviewUrl };
		}

		const entry = this.#entries.get(token);
		if (!entry)
		{
			return null;
		}

		return entry.previewUrl ? { showUrl: entry.previewUrl } : null;
	}

	releasePreview(token: ?string, holder: ?Object = null): void
	{
		const previewUrl = Type.isString(token) ? this.#heldPreviews.get(token) : null;
		if (!previewUrl)
		{
			return;
		}

		const holders = this.#previewHolders.get(token);
		holders?.delete(holder);
		if (holders && holders.size > 0)
		{
			return;
		}

		URL.revokeObjectURL(previewUrl);
		this.#heldPreviews.delete(token);
		this.#previewHolders.delete(token);
	}

	mapActivePositions(transactions: Transaction[]): boolean
	{
		if (this.#entries.size === 0 && this.#terminalUploads.size === 0)
		{
			return false;
		}

		let hasRestoredTerminalNodes = false;
		for (const transaction of transactions)
		{
			if (!transaction.docChanged || transaction.getMeta(UPLOAD_TRANSACTION_META) === true)
			{
				continue;
			}

			this.#mapStoredPositions(transaction);
			this.#mapDuplicatePositions(transaction);
			hasRestoredTerminalNodes = this.#indexChangedRanges(transaction) || hasRestoredTerminalNodes;
		}

		return hasRestoredTerminalNodes;
	}

	reconcileRestoredNodes(state: EditorState): Transaction | null
	{
		if (this.#restoredTerminalPositions.size === 0 && this.#duplicateUploadPositions.size === 0)
		{
			return null;
		}

		let transaction = this.#reconcileDuplicateNodes(state);

		const restoredPositions = [...this.#restoredTerminalPositions];
		this.#restoredTerminalPositions.clear();
		for (const [token, position] of restoredPositions)
		{
			const terminalUpload = this.#terminalUploads.get(token);
			if (!terminalUpload)
			{
				continue;
			}

			const node = state.doc.nodeAt(position);
			if (node?.attrs?.uploadToken !== token || node.type.name !== terminalUpload.nodeType)
			{
				continue;
			}

			if (node.attrs.uploadStatus === 'pending')
			{
				transaction = transaction || state.tr;
				transaction.setNodeMarkup(position, undefined, {
					...node.attrs,
					...terminalUpload.attrs,
				});
			}
		}

		if (transaction)
		{
			transaction
				.setMeta('addToHistory', false)
				.setMeta(UPLOAD_TRANSACTION_META, true)
			;
		}

		return transaction;
	}

	#reconcileDuplicateNodes(state: EditorState): Transaction | null
	{
		let transaction: Transaction | null = null;
		const duplicatePositions = [...this.#duplicateUploadPositions];
		this.#duplicateUploadPositions.clear();
		for (const [position, token] of duplicatePositions)
		{
			const node = state.doc.nodeAt(position);
			if (node?.attrs?.uploadToken !== token || node.attrs.uploadStatus === 'ready')
			{
				continue;
			}

			transaction = transaction || state.tr;
			transaction.setNodeMarkup(position, undefined, {
				...node.attrs,
				uploadToken: null,
				uploadStatus: 'error',
				uploadError: UPLOAD_ERROR_MESSAGE_CODE,
			});
		}

		return transaction;
	}

	destroy(): void
	{
		if (this.#destroyed)
		{
			return;
		}

		this.#failPendingNodes();
		this.#destroyed = true;
		for (const entry of this.#entries.values())
		{
			entry.controller?.abort();
		}
		this.#uploadQueue = [];
		this.#uploadQueueIndex = 0;
		for (const token of this.#entries.keys())
		{
			this.#forget(token);
		}

		for (const previewUrl of this.#heldPreviews.values())
		{
			URL.revokeObjectURL(previewUrl);
		}
		this.#heldPreviews.clear();
		this.#previewHolders.clear();
		this.#terminalUploads.clear();
		this.#restoredTerminalPositions.clear();
		this.#duplicateUploadPositions.clear();
		this.#retainedBatches = [];
		forgetInsertSteps(this.#editor);
	}

	#createPendingNode(file: File, shouldUpload: boolean = true): PendingNode | null
	{
		const targetNodeType = resolveTargetNodeTypeByPayload({
			name: file.name,
			mimeType: file.type,
		});
		const schemaNodeType = this.#editor.state.schema.nodes[targetNodeType];
		if (!schemaNodeType)
		{
			return null;
		}

		const token = createUploadToken();
		const attrs = {
			name: file.name || '',
			size: Number(file.size) || 0,
			mimeType: file.type || '',
			fileId: null,
			documentId: Number(this.#uploadService.documentId) || null,
			downloadUrl: null,
			showUrl: null,
			viewerAttrs: null,
			uploadToken: token,
			uploadStatus: shouldUpload ? 'pending' : 'error',
			uploadError: shouldUpload ? '' : UPLOAD_ERROR_MESSAGE_CODE,
		};
		const node = {
			type: targetNodeType,
			attrs,
		};

		return {
			token,
			file,
			previewFile: null,
			url: '',
			name: file.name || '',
			nodeType: targetNodeType,
			shouldUpload,
			node: schemaNodeType.isInline
				? { type: 'paragraph', content: [node] }
				: node
			,
		};
	}

	#createPendingImageNode(source: ImageUploadSource, shouldUpload: boolean): PendingNode
	{
		const token = createUploadToken();
		const displayFile = source.file ?? source.previewFile;
		const mimeType = displayFile?.type ?? '';
		const attrs = {
			name: displayFile?.name || source.name,
			size: Number(displayFile?.size) || 0,
			mimeType,
			fileId: null,
			documentId: Number(this.#uploadService.documentId) || null,
			downloadUrl: null,
			showUrl: null,
			viewerAttrs: null,
			uploadToken: token,
			uploadStatus: shouldUpload ? 'pending' : 'error',
			uploadError: shouldUpload ? '' : UPLOAD_ERROR_MESSAGE_CODE,
		};

		return {
			token,
			file: source.file,
			previewFile: source.previewFile,
			url: source.url,
			name: source.name,
			nodeType: 'imageAttachment',
			shouldUpload,
			node: this.#editor.state.schema.nodes.imageAttachment.create(attrs),
		};
	}

	#getPositiveInteger(value: number | undefined, fallback: number): number
	{
		return Number.isInteger(value) && Number(value) > 0 ? Number(value) : fallback;
	}

	#stopYjsHistoryCapture(): void
	{
		yUndoPluginKey.getState(this.#editor.state)?.undoManager?.stopCapturing();
	}

	#enqueueUploads(pendingNodes: PendingNode[]): void
	{
		for (const pendingNode of pendingNodes)
		{
			this.#uploadQueue.push({
				token: pendingNode.token,
				source: {
					file: pendingNode.file,
					previewFile: pendingNode.previewFile,
					url: pendingNode.url,
					name: pendingNode.name,
				},
			});
		}

		this.#drainUploadQueue();
	}

	#drainUploadQueue(): void
	{
		while (
			!this.#destroyed
			&& this.#activeUploadCount < this.#maxConcurrentUploads
			&& this.#uploadQueueIndex < this.#uploadQueue.length
		)
		{
			const queuedUpload = this.#uploadQueue[this.#uploadQueueIndex++];
			if (!queuedUpload)
			{
				return;
			}

			if (this.#uploadQueueIndex === this.#uploadQueue.length)
			{
				this.#uploadQueue = [];
				this.#uploadQueueIndex = 0;
			}
			const entry = this.#entries.get(queuedUpload.token);
			if (!entry || entry.knownAbsent)
			{
				continue;
			}

			const controller = new AbortController();
			entry.controller = controller;
			this.#activeUploadCount++;
			void this.#upload(queuedUpload.token, queuedUpload.source, controller).finally(() => {
				this.#activeUploadCount--;
				this.#drainUploadQueue();
			});
		}
	}

	#transformContent(content: Fragment, createImageNode: () => ProseMirrorNode): Fragment
	{
		const nodes: ProseMirrorNode[] = [];
		content.forEach((node) => {
			nodes.push(...this.#transformNode(node, createImageNode));
		});

		return Fragment.fromArray(nodes);
	}

	#transformNode(node: ProseMirrorNode, createImageNode: () => ProseMirrorNode): ProseMirrorNode[]
	{
		if (node.type.name === 'image')
		{
			return [createImageNode()];
		}

		if (node.isTextblock)
		{
			return this.#splitTextBlock(node, createImageNode);
		}

		if (node.isLeaf)
		{
			return [node];
		}

		let transformedContent = this.#transformContent(node.content, createImageNode);
		if (node.type.name === 'listItem' && transformedContent.firstChild?.type.name !== 'paragraph')
		{
			transformedContent = Fragment.from(
				this.#editor.state.schema.nodes.paragraph.create(),
			).append(transformedContent);
		}

		return [node.copy(transformedContent)];
	}

	#splitTextBlock(node: ProseMirrorNode, createImageNode: () => ProseMirrorNode): ProseMirrorNode[]
	{
		const result: ProseMirrorNode[] = [];
		let inlineNodes: ProseMirrorNode[] = [];
		const flushTextBlock = () => {
			if (inlineNodes.length === 0)
			{
				return;
			}

			result.push(node.type.create(node.attrs, Fragment.fromArray(inlineNodes), node.marks));
			inlineNodes = [];
		};

		node.content.forEach((child) => {
			if (child.type.name !== 'image')
			{
				inlineNodes.push(child);

				return;
			}

			flushTextBlock();
			result.push(createImageNode());
		});
		flushTextBlock();

		return result.length > 0 ? result : [node];
	}

	async #upload(token: string, source: ImageUploadSource, controller: AbortController): Promise<void>
	{
		// Read while the upload runs; a failed read resolves to null and never fails the upload.
		const videoSize = this.#entries.get(token)?.nodeType === 'video' && source.file
			? readVideoSize(source.file)
			: Promise.resolve(null)
		;
		let resolvedUpload = null;
		try
		{
			resolvedUpload = await this.#resolveImageUpload(source, controller);
		}
		catch
		{
			this.#failUpload(token);
			this.#forget(token);

			return;
		}

		// The queue slot is freed with the network upload, the metadata read finishes outside it.
		void this.#finishUpload(token, source, resolvedUpload, videoSize);
	}

	async #finishUpload(
		token: string,
		source: ImageUploadSource,
		{ file, uploadedFile }: ResolvedImageUpload,
		videoSize: Promise<VideoSize | null>,
	): Promise<void>
	{
		try
		{
			const metadataFile = file ?? new File([], source.name, { type: uploadedFile.type ?? '' });
			this.#completeUpload(token, metadataFile, uploadedFile, await videoSize);
		}
		catch
		{
			this.#failUpload(token);
		}
		finally
		{
			this.#forget(token);
		}
	}

	async #resolveImageUpload(
		source: ImageUploadSource,
		controller: AbortController,
	): Promise<ResolvedImageUpload>
	{
		this.#throwIfCancelled(controller.signal);
		if (source.file)
		{
			return {
				file: source.file,
				uploadedFile: await this.#uploadService.uploadFileWithMeta(
					source.file,
					{ signal: controller.signal },
				),
			};
		}

		const clientFile = await this.#loadClientImage(source.url, source.name, controller);
		this.#throwIfCancelled(controller.signal);
		if (clientFile)
		{
			return {
				file: clientFile,
				uploadedFile: await this.#uploadService.uploadFileWithMeta(
					clientFile,
					{ signal: controller.signal },
				),
			};
		}

		return {
			file: null,
			uploadedFile: await this.#uploadRemoteImage(source.url, controller.signal),
		};
	}

	async #loadClientImage(
		source: string,
		name: string,
		controller: AbortController,
	): Promise<File | null>
	{
		if (source.toLowerCase().startsWith('data:'))
		{
			return getDataUrlFile(source, name, this.#maxDataImageBytes, controller.signal);
		}

		if (!source.startsWith('blob:'))
		{
			try
			{
				const url = new URL(source, document.baseURI);
				if (url.origin !== window.location.origin)
				{
					return null;
				}
			}
			catch
			{
				return null;
			}
		}

		const timeoutId = setTimeout(() => {
			controller.abort();
		}, this.#clientImageFetchTimeoutMs);
		try
		{
			const response = await fetch(source, { signal: controller.signal });
			if (!response.ok)
			{
				throw new Error('Image request failed');
			}

			const blob = await response.blob();
			if (!blob.type.toLowerCase().startsWith('image/'))
			{
				throw new Error('Image response has an invalid type');
			}

			return new File([blob], getImageFileName(name, blob.type), { type: blob.type });
		}
		finally
		{
			clearTimeout(timeoutId);
		}
	}

	#throwIfCancelled(signal: AbortSignal): void
	{
		if (this.#destroyed || signal.aborted)
		{
			throw new DOMException('Clipboard upload was cancelled', 'AbortError');
		}
	}

	async #uploadRemoteImage(url: string, signal: AbortSignal): Promise<UploadedFile>
	{
		if (!url || !this.#uploadService.uploadImageByUrl)
		{
			throw new Error('Image source is unavailable');
		}

		return this.#uploadService.uploadImageByUrl(url, { signal });
	}

	#completeUpload(token: string, file: File, uploadedFile: UploadedFile, videoSize: VideoSize | null = null): void
	{
		if (this.#destroyed)
		{
			return;
		}

		const entry = this.#entries.get(token);
		if (!entry)
		{
			return;
		}

		const payload = buildUploadPayload(
			uploadedFile,
			file,
			Number(this.#uploadService.documentId) || null,
			videoSize,
		);
		if (resolveTargetNodeTypeByPayload(payload) !== entry.nodeType)
		{
			throw new Error('Upload returned a different attachment type');
		}

		const attrs = buildAttachmentAttrs(payload, entry.nodeType);
		if (!attrs)
		{
			throw new Error('Upload returned invalid file data');
		}

		const terminalAttrs: TerminalUploadAttrs = {
			...withInitialFileView(this.#editor, entry.nodeType, payload, attrs),
			uploadStatus: 'ready',
			uploadError: '',
		};
		FileMetaStore.seed(this.#editor, [uploadedFile]);
		const located = this.#findNode(token);
		this.#rememberTerminalUpload(token, entry.nodeType, terminalAttrs);
		if (located?.node.type.name === entry.nodeType)
		{
			this.#holdPreview(token, file);
			this.#updateNode(located, terminalAttrs);
		}
	}

	// Ownership of the object URL moves from the upload to the node, so #forget no longer revokes it.
	#holdPreview(token: string, file: File): void
	{
		const entry = this.#entries.get(token);
		if (!entry)
		{
			return;
		}

		const previewUrl = entry.previewUrl ?? createVideoPreviewUrl(file);
		if (!previewUrl)
		{
			return;
		}

		entry.previewUrl = null;
		this.#heldPreviews.set(token, previewUrl);
	}

	#failUpload(token: string): void
	{
		if (this.#destroyed)
		{
			return;
		}

		const entry = this.#entries.get(token);
		if (!entry)
		{
			return;
		}

		const terminalAttrs: TerminalUploadAttrs = {
			uploadStatus: 'error',
			uploadError: UPLOAD_ERROR_MESSAGE_CODE,
		};
		const located = this.#findNode(token);
		this.#rememberTerminalUpload(token, entry.nodeType, terminalAttrs);
		if (located?.node.type.name === entry.nodeType)
		{
			this.#updateNode(located, terminalAttrs);
		}
	}

	#findNode(token: string): LocatedNode | null
	{
		const entry = this.#entries.get(token);
		if (!entry)
		{
			return null;
		}
		if (entry.knownAbsent)
		{
			return null;
		}

		if (entry.position !== null)
		{
			const indexedNode = this.#editor.state.doc.nodeAt(entry.position);
			if (indexedNode?.attrs?.uploadToken === token)
			{
				return { node: indexedNode, position: entry.position };
			}

			entry.position = null;
		}

		let result: LocatedNode | null = null;
		this.#editor.state.doc.descendants((node, position) => {
			if (result === null && node.attrs?.uploadToken === token)
			{
				result = { node, position };
			}

			return result === null;
		});
		entry.position = result?.position ?? null;
		entry.knownAbsent = result === null;

		return result;
	}

	#mapStoredPositions(transaction: Transaction): void
	{
		for (const [token, storedUpload] of this.#entries)
		{
			if (storedUpload.position === null)
			{
				continue;
			}

			const mapped = transaction.mapping.mapResult(storedUpload.position, 1);
			const mappedNode = transaction.doc.nodeAt(mapped.pos);
			if (mappedNode?.attrs?.uploadToken !== token)
			{
				this.#cancelUpload(token);

				continue;
			}

			storedUpload.position = mapped.pos;
			storedUpload.knownAbsent = false;
		}
	}

	#mapDuplicatePositions(transaction: Transaction): void
	{
		if (this.#duplicateUploadPositions.size === 0)
		{
			return;
		}

		const mappedPositions = new Map();
		for (const [position, token] of this.#duplicateUploadPositions)
		{
			const mappedPosition = transaction.mapping.mapResult(position, 1).pos;
			if (transaction.doc.nodeAt(mappedPosition)?.attrs?.uploadToken === token)
			{
				mappedPositions.set(mappedPosition, token);
			}
		}

		this.#duplicateUploadPositions = mappedPositions;
	}

	#cancelUpload(token: string): void
	{
		const entry = this.#entries.get(token);
		if (!entry)
		{
			return;
		}

		entry.controller?.abort();
		this.#rememberTerminalUpload(token, entry.nodeType, {
			uploadStatus: 'error',
			uploadError: UPLOAD_ERROR_MESSAGE_CODE,
		});
		this.#forget(token);
	}

	#indexChangedRanges(transaction: Transaction): boolean
	{
		let hasRestoredTerminalNodes = false;
		transaction.mapping.maps.forEach((stepMap, index) => {
			const remainingMapping = transaction.mapping.slice(index + 1);
			stepMap.forEach((_oldStart, _oldEnd, newStart, newEnd) => {
				if (newStart === newEnd)
				{
					return;
				}

				const mappedStart = remainingMapping.map(newStart, -1);
				const mappedEnd = remainingMapping.map(newEnd, 1);
				const from = Math.max(0, Math.min(mappedStart, mappedEnd));
				const to = Math.min(transaction.doc.content.size, Math.max(mappedStart, mappedEnd));
				if (from >= to)
				{
					return;
				}

				transaction.doc.nodesBetween(from, to, (node, position) => {
					hasRestoredTerminalNodes = this.#indexNode(node, position, transaction.doc)
						|| hasRestoredTerminalNodes
					;
				});
			});
		});

		return hasRestoredTerminalNodes;
	}

	#indexNode(node: ProseMirrorNode, position: number, doc: ProseMirrorNode): boolean
	{
		const token = node.attrs?.uploadToken;
		if (!Type.isString(token))
		{
			return false;
		}

		const entry = this.#entries.get(token);
		if (entry?.nodeType === node.type.name)
		{
			const indexedNode = entry.position === null ? null : doc.nodeAt(entry.position);
			if (
				entry.position !== position
				&& indexedNode?.attrs?.uploadToken === token
			)
			{
				this.#duplicateUploadPositions.set(position, token);

				return true;
			}

			entry.position = position;
			entry.knownAbsent = false;
		}

		const terminalUpload = this.#terminalUploads.get(token);
		if (
			terminalUpload?.nodeType === node.type.name
			&& node.attrs.uploadStatus === 'pending'
		)
		{
			this.#restoredTerminalPositions.set(token, position);

			return true;
		}

		return false;
	}

	#retainBatch(tokens: string[]): void
	{
		this.#retainedBatches.push(tokens);
		if (this.#retainedBatches.length <= RETAINED_UPLOAD_BATCH_LIMIT)
		{
			return;
		}

		const evictedTokens = this.#retainedBatches.shift() ?? [];
		for (const token of evictedTokens)
		{
			this.#terminalUploads.delete(token);
			this.#restoredTerminalPositions.delete(token);
			const entry = this.#entries.get(token);
			if (entry)
			{
				entry.retainTerminal = false;
			}
		}
	}

	#rememberTerminalUpload(
		token: string,
		nodeType: string,
		attrs: TerminalUploadAttrs,
	): void
	{
		if (this.#entries.get(token)?.retainTerminal === false)
		{
			return;
		}

		this.#terminalUploads.set(token, {
			nodeType,
			attrs,
		});
	}

	#failPendingNodes(): void
	{
		if (this.#editor.isDestroyed || this.#entries.size === 0)
		{
			return;
		}

		let transaction: Transaction | null = null;
		for (const [token, entry] of this.#entries)
		{
			if (entry.knownAbsent || entry.position === null)
			{
				continue;
			}

			const node = this.#editor.state.doc.nodeAt(entry.position);
			if (
				node?.attrs?.uploadToken === token
				&& entry.nodeType === node.type.name
				&& node.attrs.uploadStatus === 'pending'
			)
			{
				transaction = transaction || this.#editor.state.tr;
				transaction.setNodeMarkup(entry.position, undefined, {
					...node.attrs,
					uploadStatus: 'error',
					uploadError: UPLOAD_ERROR_MESSAGE_CODE,
				});
			}
		}

		if (transaction)
		{
			transaction
				.setMeta('addToHistory', false)
				.setMeta(UPLOAD_TRANSACTION_META, true)
			;
			this.#editor.view.dispatch(transaction);
		}
	}

	#updateNode(located: LocatedNode, attrs: TerminalUploadAttrs): void
	{
		const transaction = this.#editor.state.tr.setNodeMarkup(
			located.position,
			undefined,
			{ ...located.node.attrs, ...attrs },
		);
		transaction
			.setMeta('addToHistory', false)
			.setMeta(UPLOAD_TRANSACTION_META, true)
		;
		this.#editor.view.dispatch(transaction);
	}

	#forget(token: string): void
	{
		const entry = this.#entries.get(token);
		if (entry?.previewUrl)
		{
			URL.revokeObjectURL(entry.previewUrl);
		}

		this.#entries.delete(token);
	}
}
