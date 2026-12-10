import { Extension } from '@tiptap/core';
import { type Slice } from '@tiptap/pm/model';
import { Plugin, PluginKey, type EditorState, type Transaction } from '@tiptap/pm/state';
import { type EditorView } from '@tiptap/pm/view';

import {
	ClipboardUploadRegistry,
	type ClipboardUploadService,
} from '../services/clipboard-upload-registry';
import { normalizeTransferredFileNodes } from '../utils/normalize-transferred-file-nodes';

const CLIPBOARD_PASTE_KEY = new PluginKey('noteClipboardPaste');
const NEUTRAL_TAGS = new Set(['body', 'div', 'p', 'span', 'meta', 'img']);
const FORMAT_SENSITIVE_IMAGE_MIME_BY_EXTENSION = {
	avif: 'image/avif',
	gif: 'image/gif',
	webp: 'image/webp',
};

export type ClipboardPastePlan = 'delegate' | 'files' | 'html';

export function extractClipboardFiles(clipboardData: DataTransfer | null): File[]
{
	if (!clipboardData)
	{
		return [];
	}

	const itemFiles = [...(clipboardData.items ?? [])]
		.filter((item) => item.kind === 'file')
		.map((item) => item.getAsFile())
		.filter((file) => file instanceof File)
	;

	return itemFiles.length > 0 ? itemFiles : [...clipboardData.files];
}

function getFormatSensitiveSourceMimeType(source: string): string | null
{
	const normalizedSource = source.toLowerCase();
	const dataMimeType = Object.values(FORMAT_SENSITIVE_IMAGE_MIME_BY_EXTENSION).find((mimeType) => {
		return normalizedSource.startsWith(`data:${mimeType},`)
			|| normalizedSource.startsWith(`data:${mimeType};`)
		;
	});
	if (dataMimeType)
	{
		return dataMimeType;
	}

	try
	{
		const pathname = new URL(source, document.baseURI).pathname;
		const extensionMatch = /\.([\da-z]+)$/i.exec(pathname);

		return extensionMatch
			? (FORMAT_SENSITIVE_IMAGE_MIME_BY_EXTENSION[extensionMatch[1].toLowerCase()] ?? null)
			: null
		;
	}
	catch
	{
		return null;
	}
}

function isSimpleImageHtml(htmlContent: string, file: File): boolean
{
	try
	{
		const parsed = new DOMParser().parseFromString(htmlContent, 'text/html');
		const elements = [...parsed.body.querySelectorAll('*')];
		const images = elements.filter((element) => element.tagName.toLowerCase() === 'img');
		const hasUnsupportedElement = elements.some((element) => {
			return !NEUTRAL_TAGS.has(element.tagName.toLowerCase());
		});
		const hasMeaningfulText = [...parsed.body.childNodes].some((node) => {
			return node.nodeType === Node.TEXT_NODE && String(node.textContent ?? '').trim() !== '';
		}) || elements.some((element) => {
			return [...element.childNodes].some((node) => {
				return node.nodeType === Node.TEXT_NODE && String(node.textContent ?? '').trim() !== '';
			});
		});

		if (hasUnsupportedElement || hasMeaningfulText || images.length !== 1)
		{
			return false;
		}

		const sourceMimeType = getFormatSensitiveSourceMimeType(images[0].getAttribute('src') ?? '');
		const fileMimeType = String(file.type ?? '').toLowerCase();

		return sourceMimeType === null || sourceMimeType === fileMimeType;
	}
	catch
	{
		return false;
	}
}

export function resolveClipboardPastePlan(files: File[], htmlContent: string): ClipboardPastePlan
{
	if (files.length === 0)
	{
		return 'delegate';
	}

	if (htmlContent.trim() === '')
	{
		return 'files';
	}

	if (
		files.length === 1
		&& String(files[0].type ?? '').toLowerCase().startsWith('image/')
		&& isSimpleImageHtml(htmlContent, files[0])
	)
	{
		return 'files';
	}

	return 'html';
}

function normalizePastedSlice(
	slice: Slice,
	view: EditorView,
	documentId: mixed,
	storage: Object,
): Slice
{
	storage.droppedUnpersistedNodes = false;

	return normalizeTransferredFileNodes(slice, {
		currentDocumentId: Number(documentId) || null,
		preserveUnpersisted: view.dragging?.move === true,
		onDropUnpersisted: () => {
			storage.droppedUnpersistedNodes = true;
		},
	});
}

export function createClipboardPasteCoordinator(uploadService: ClipboardUploadService): Extension
{
	return Extension.create({
		name: 'clipboardPasteCoordinator',
		priority: 1002,

		addStorage()
		{
			return {
				uploadRegistry: null,
				droppedUnpersistedNodes: false,
			};
		},

		onDestroy()
		{
			this.storage.uploadRegistry?.destroy();
			this.storage.uploadRegistry = null;
		},

		addProseMirrorPlugins()
		{
			const { editor, storage } = this;
			storage.uploadRegistry = new ClipboardUploadRegistry(editor, uploadService);

			return [
				new Plugin({
					key: CLIPBOARD_PASTE_KEY,
					appendTransaction: (
						transactions: Transaction[],
						_oldState: EditorState,
						newState: EditorState,
					): Transaction | null => {
						return storage.uploadRegistry?.appendTransaction(transactions, newState) ?? null;
					},
					props: {
						transformPasted: (slice: Slice, view: EditorView): Slice => normalizePastedSlice(
							slice,
							view,
							uploadService.documentId,
							storage,
						),
						handlePaste: (view: EditorView, event: ClipboardEvent, slice: Slice): boolean => {
							const droppedOnlyUnpersistedNodes = storage.droppedUnpersistedNodes
								&& slice.content.size === 0
							;
							storage.droppedUnpersistedNodes = false;
							if (droppedOnlyUnpersistedNodes)
							{
								event.preventDefault();
								event.stopPropagation();

								return true;
							}

							const clipboardData = event.clipboardData;
							const files = extractClipboardFiles(clipboardData);
							const htmlContent = clipboardData?.getData('text/html') ?? '';
							const allowSingleFileMatch = files.length === 1
								&& String(files[0].type ?? '').toLowerCase().startsWith('image/')
							;
							if (storage.uploadRegistry?.insertPastedSlice(slice, files, { allowSingleFileMatch }))
							{
								event.preventDefault();
								event.stopPropagation();

								return true;
							}

							const plan = resolveClipboardPastePlan(files, htmlContent);
							if (plan === 'delegate')
							{
								return false;
							}

							event.preventDefault();
							event.stopPropagation();

							if (plan === 'html')
							{
								const singleNode = slice.openStart === 0
									&& slice.openEnd === 0
									&& slice.content.childCount === 1
									? slice.content.firstChild
									: null
								;
								const transaction = singleNode
									? view.state.tr.replaceSelectionWith(singleNode, false)
									: view.state.tr.replaceSelection(slice)
								;
								view.dispatch(
									transaction
										.scrollIntoView()
										.setMeta('paste', true)
										.setMeta('uiEvent', 'paste'),
								);

								return true;
							}

							storage.uploadRegistry?.insertFiles(files, undefined, { enforceImageLimit: true });

							return true;
						},
					},
				}),
			];
		},
	});
}
