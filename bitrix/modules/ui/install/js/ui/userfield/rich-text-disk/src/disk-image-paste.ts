import { type BaseEvent } from 'main.core.events';
import {
	$addUpdateTag,
	$createTextNode,
	$getNodeByKey,
	$getSelection,
	$isElementNode,
	$isRangeSelection,
	$nodesOfType,
	HISTORIC_TAG,
	HISTORY_MERGE_TAG,
	HISTORY_PUSH_TAG,
	PASTE_TAG,
	SKIP_DOM_SELECTION_TAG,
	type LexicalNode,
	type NodeKey,
} from 'ui.lexical.core';
import { $insertGeneratedNodes } from 'ui.lexical.clipboard';
import { $generateNodesFromDOM } from 'ui.lexical.html';
import { $createLinkNode } from 'ui.lexical.link';
import { Plugins, type TextEditor } from 'ui.text-editor';
import { UploaderEvent, type Uploader, type UploaderFile, type UploaderFileInfo } from 'ui.uploader.core';

import { decodeEmbeddedImage, readImagePaste, type PastedImage, type PastedImageSource } from './clipboard-image-paste';
import { type DiskFileController, type DiskUploaderFile } from './disk-file-controller';
import { fetchPastedImage } from './fetch-pasted-image';
import { markPasteImage, PendingPasteImageNode, type PasteImageIdentity } from './pending-paste-image';

const MAX_PARALLEL_DOWNLOADS = 2;

type PasteBatch = { notified: boolean };
type ImageAttempt = {
	abort: AbortController,
	reserved: boolean,
	downloading: boolean,
	upload: DiskUploaderFile | null,
};
type ImageSlot = {
	key: NodeKey,
	alt: string,
	width: number,
	height: number,
	source: PastedImageSource | null,
	fallback: URL | null,
	batch: PasteBatch,
	attempt: ImageAttempt | null,
	result: UploaderFileInfo | false | null,
};
type Options = {
	editor: TextEditor,
	controller: DiskFileController,
	uploader: Uploader,
	onStateChange: () => void,
	onContentChange: () => void,
	onFailure: () => void,
};

export class DiskImagePaste
{
	#editor: TextEditor;
	#controller: DiskFileController;
	#uploader: Uploader;
	#onStateChange: () => void;
	#onContentChange: () => void;
	#onFailure: () => void;
	#unregister: () => void;
	#slots = new WeakMap<PasteImageIdentity, ImageSlot>();
	#active = new Set<ImageSlot>();
	#scheduled = false;
	#destroyed = false;
	#pending = false;
	#downloads = 0;

	constructor({ editor, controller, uploader, onStateChange, onContentChange, onFailure }: Options)
	{
		this.#editor = editor;
		this.#controller = controller;
		this.#uploader = uploader;
		this.#onStateChange = onStateChange;
		this.#onContentChange = onContentChange;
		this.#onFailure = onFailure;
		this.#unregister = editor.registerUpdateListener(({ dirtyElements, dirtyLeaves, tags }): void => {
			if (tags.has(HISTORIC_TAG) || (this.#active.size > 0 && (dirtyElements.size > 0 || dirtyLeaves.size > 0)))
			{
				this.#schedule();
			}
		});
		this.#uploader.subscribe(UploaderEvent.FILE_ERROR, this.#onUploadFailed);
		this.#uploader.subscribe(UploaderEvent.FILE_REMOVE, this.#onUploadFailed);
		this.#uploader.subscribe(UploaderEvent.FILE_COMPLETE, this.#onUnconfirmedUpload);
	}

	isPending(): boolean
	{
		return this.#pending;
	}

	handle(data: DataTransfer): boolean
	{
		const paste = readImagePaste(data);
		if (!paste)
		{
			return false;
		}

		const selection = $getSelection();
		if (!$isRangeSelection(selection))
		{
			return false;
		}

		const reserved = this.#controller.reservePasteSlots(paste.images.length);
		const markers = new Map<PasteImageIdentity, PastedImage>();
		for (const image of paste.images)
		{
			if (reserved)
			{
				markers.set(markPasteImage(image.element), image);
			}
			else
			{
				this.#replaceRejectedElement(image.element, image.fallback);
			}
		}

		const lexical = this.#editor.getLexicalEditor();
		// Lexical inlines stylesheets only for a Document and requires a parent element for text.
		const pasteDocument = document.implementation.createHTMLDocument();
		pasteDocument.body.append(paste.fragment);
		const nodes = $generateNodesFromDOM(lexical, pasteDocument);
		const batch: PasteBatch = { notified: false };
		const collect = (node: LexicalNode): void => {
			if (node instanceof PendingPasteImageNode)
			{
				const identity = node.getIdentity();
				const image = identity && markers.get(identity);
				if (identity && image)
				{
					const slot: ImageSlot = {
						key: node.getKey(),
						alt: image.element.alt,
						width: image.element.width,
						height: image.element.height,
						source: image.source,
						fallback: image.fallback,
						batch,
						attempt: this.#newAttempt(),
						result: null,
					};
					this.#slots.set(identity, slot);
					this.#active.add(slot);
					markers.delete(identity);
				}
			}
			else if ($isElementNode(node))
			{
				node.getChildren().forEach((child) => collect(child));
			}
		};

		nodes.forEach((node) => collect(node));
		for (let index = 0; index < markers.size; index++)
		{
			this.#controller.releasePasteSlot();
		}

		$addUpdateTag(PASTE_TAG);
		$addUpdateTag(HISTORY_PUSH_TAG);
		$insertGeneratedNodes(lexical, nodes, selection);
		if (!reserved || markers.size > 0)
		{
			this.#notify(batch);
		}

		if (reserved && paste.images.length > markers.size)
		{
			this.#setPending(true);
		}

		return true;
	}

	#replaceRejectedElement(element: HTMLImageElement, url: URL | null): void
	{
		if (url)
		{
			const link = element.ownerDocument.createElement('a');
			link.href = url.href;
			link.textContent = element.alt || url.href;
			element.replaceWith(link);
		}
		else
		{
			element.remove();
		}
	}

	#newAttempt(): ImageAttempt
	{
		return { abort: new AbortController(), reserved: true, downloading: false, upload: null };
	}

	#schedule(): void
	{
		if (!this.#scheduled && !this.#destroyed)
		{
			this.#scheduled = true;
			queueMicrotask((): void => {
				this.#scheduled = false;
				if (!this.#destroyed)
				{
					this.#reconcile();
				}
			});
		}
	}

	#getMarker(slot: ImageSlot): PendingPasteImageNode | null
	{
		const node = $getNodeByKey(slot.key);
		const identity = node instanceof PendingPasteImageNode ? node.getIdentity() : null;

		return identity && node?.isAttached() && this.#slots.get(identity) === slot
			? node as PendingPasteImageNode
			: null
		;
	}

	#isVisible(slot: ImageSlot): boolean
	{
		return this.#editor.getEditorState().read(() => this.#getMarker(slot) !== null);
	}

	#reconcile(): void
	{
		const active = this.#editor.getEditorState().read(() => {
			const slots = new Set<ImageSlot>();
			for (const node of $nodesOfType(PendingPasteImageNode))
			{
				const identity = node.getIdentity();
				const slot = identity && this.#slots.get(identity);
				if (slot && slot.key === node.getKey())
				{
					slots.add(slot);
				}
			}

			return slots;
		});
		this.#setPending(active.size > 0);
		for (const slot of this.#active)
		{
			if (!active.has(slot))
			{
				this.#cancel(slot);
			}
		}

		this.#active = active;
		for (const slot of active)
		{
			if (slot.result !== null)
			{
				this.#replace(slot);
			}
			else if (!slot.attempt && !this.#controller.reservePasteSlots(1))
			{
				this.#fail(slot);
			}
			else
			{
				slot.attempt ??= this.#newAttempt();
				this.#start(slot, slot.attempt);
			}
		}
	}

	#start(slot: ImageSlot, attempt: ImageAttempt): void
	{
		const source = slot.source;
		if (!attempt.reserved || attempt.downloading || !source)
		{
			return;
		}

		const uploads = [...this.#active].filter((entry) => entry.attempt?.upload).length;
		if (uploads + this.#downloads >= MAX_PARALLEL_DOWNLOADS)
		{
			return;
		}

		if ('file' in source)
		{
			this.#upload(slot, attempt, source.file);

			return;
		}

		if ('embedded' in source)
		{
			const file = decodeEmbeddedImage(source.embedded);
			if (file)
			{
				this.#upload(slot, attempt, file);
			}
			else
			{
				this.#fail(slot);
			}

			return;
		}

		const entry = slot;
		const active = attempt;
		active.downloading = true;
		this.#downloads++;
		void fetchPastedImage(source.url, attempt.abort.signal)
			.then((file) => {
				if (slot.attempt === attempt)
				{
					entry.source = { file };
					this.#upload(slot, attempt, file);
				}
			})
			.catch(() => {
				if (slot.attempt === attempt)
				{
					this.#fail(slot);
				}
			})
			.finally(() => {
				this.#downloads--;
				this.#schedule();
			})
		;
	}

	#upload(slot: ImageSlot, attempt: ImageAttempt, file: File): void
	{
		if (!this.#isVisible(slot))
		{
			this.#cancel(slot);

			return;
		}

		const active = attempt;
		const entry = slot;
		active.reserved = false;
		active.upload = this.#controller.addPastedImage(file, (info): void => {
			if (slot.attempt !== attempt || !this.#isVisible(slot))
			{
				this.#cancel(slot);

				return;
			}

			entry.attempt = null;
			entry.source = null;
			entry.result = info;
			this.#replace(slot);
		});
		if (!attempt.upload)
		{
			this.#fail(slot);
		}
	}

	#onUploadFailed = (event: BaseEvent): void => {
		const file = event.getData()?.file;
		const slot = [...this.#active].find((entry) => entry.attempt?.upload === file);
		if (file && slot)
		{
			this.#fail(slot);
		}
	};

	#onUnconfirmedUpload = (event: BaseEvent): void => {
		this.#onUploadFailed(event);
	};

	#fail(slot: ImageSlot): void
	{
		const visible = this.#isVisible(slot);
		this.#cancel(slot);
		if (visible)
		{
			Object.assign(slot, { result: false, source: null });
			this.#replace(slot);
			this.#notify(slot.batch);
		}
	}

	#replace(slot: ImageSlot): void
	{
		this.#editor.update((): void => {
			const marker = this.#getMarker(slot);
			if (!marker)
			{
				return;
			}

			const info = slot.result;
			if (info && info.serverFileId !== null)
			{
				this.#editor.dispatchCommand(Plugins.File.ADD_FILE_COMMAND, info);
				const attachment = info.isImage
					? Plugins.File.$createFileImageNode(
						info.serverFileId,
						info,
						slot.width || null,
						slot.height || null,
						slot.alt,
					)
					: Plugins.File.$createFileNode(info.serverFileId, info)
				;
				marker.replace(attachment);
			}
			else if (slot.fallback)
			{
				const link = $createLinkNode(slot.fallback.href);
				link.append($createTextNode(slot.alt || slot.fallback.href));
				marker.replace(link);
			}
			else
			{
				marker.remove();
			}
		}, { tag: [HISTORY_MERGE_TAG, SKIP_DOM_SELECTION_TAG], discrete: true });
		// TextEditor does not emit onChange for a history merge.
		this.#onContentChange();
	}

	#cancel(slot: ImageSlot): void
	{
		const entry = slot;
		const attempt = entry.attempt;
		entry.attempt = null;
		if (!attempt)
		{
			return;
		}

		attempt.abort.abort();
		if (attempt.reserved)
		{
			this.#controller.releasePasteSlot();
		}

		if (attempt.upload)
		{
			const file = attempt.upload as UploaderFile;
			if (this.#uploader.getFiles().includes(file))
			{
				this.#uploader.removeFile(file, { removeFromServer: true });
			}
		}
	}

	#setPending(pending: boolean): void
	{
		if (pending !== this.#pending)
		{
			this.#pending = pending;
			this.#onStateChange();
		}
	}

	#notify(batch: PasteBatch): void
	{
		if (!batch.notified)
		{
			Object.assign(batch, { notified: true });
			this.#onFailure();
		}
	}

	destroy(): void
	{
		this.#destroyed = true;
		this.#unregister();
		this.#uploader.unsubscribe(UploaderEvent.FILE_ERROR, this.#onUploadFailed);
		this.#uploader.unsubscribe(UploaderEvent.FILE_REMOVE, this.#onUploadFailed);
		this.#uploader.unsubscribe(UploaderEvent.FILE_COMPLETE, this.#onUnconfirmedUpload);
		for (const slot of this.#active)
		{
			this.#cancel(slot);
		}
		this.#active.clear();
	}
}
