import 'ui.notification';
import {
	selectMarkdownFiles,
	notifySelection,
	notifyImportSummary,
	createDocumentsFromMarkdownFiles,
	type MarkdownFileEntry,
} from 'note.core';

import type { Collection, SidebarDocument } from '../../type';

type FileDropTarget = { collectionId: number, parentId: number | null };

// Isolated from DocumentDndService/CollectionDndService: this drag originates outside the
// browser (OS file drag), so there is no startDrag on our side and the target shape differs
// from docTarget/collectionTarget ({ collectionId, parentId } instead of before/after/inside).
export class FileDropService
{
	#dragState: Object;
	#store: Object;
	#documentUseCases: Object;
	#onFail: (error: mixed) => void;

	constructor({ dragState, store, documentUseCases, onFail }: Object)
	{
		this.#dragState = dragState;
		this.#store = store;
		this.#documentUseCases = documentUseCases;
		this.#onFail = onFail;
	}

	resolveCollectionTarget(collection: Collection | null): void
	{
		if (collection && Boolean(collection.canEditCollection))
		{
			this.#setFileDropTarget(Number(collection.id), null);

			return;
		}

		this.#clearFileDropTarget();
	}

	resolveDocumentTarget(doc: SidebarDocument | null): void
	{
		if (doc && this.#canDropOnDocument(doc))
		{
			this.#setFileDropTarget(Number(doc.collectionId), Number(doc.id));

			return;
		}

		this.#clearFileDropTarget();
	}

	// dragover fires continuously; only swap the reactive target when its identity actually changes,
	// so the recursive TreeNode subtree doesn't re-render (and findCollection doesn't rerun) per event.
	#setFileDropTarget(collectionId: number, parentId: number | null): void
	{
		const current = this.#dragState.fileDropTarget;
		if (current && Number(current.collectionId) === collectionId && current.parentId === parentId)
		{
			return;
		}

		this.#dragState.fileDropTarget = { collectionId, parentId };
	}

	#clearFileDropTarget(): void
	{
		if (this.#dragState.fileDropTarget !== null)
		{
			this.#dragState.fileDropTarget = null;
		}
	}

	onSidebarDragEnter(event: DragEvent): void
	{
		this.#trackFileDragIfPresent(event);
	}

	onSidebarDragOver(event: DragEvent): void
	{
		this.#trackFileDragIfPresent(event);
	}

	onSidebarDragLeave(event: DragEvent): void
	{
		const container = event.currentTarget;
		const nextTarget = event.relatedTarget;
		if (container instanceof HTMLElement && nextTarget instanceof Node && container.contains(nextTarget))
		{
			// Still inside the sidebar container (moved to a child element) — not a real leave.
			return;
		}

		this.clearFileDrag();
	}

	clearFileDrag(): void
	{
		this.#dragState.fileDragItem = false;
		this.#dragState.fileDropTarget = null;
	}

	async handleCollectionDrop(collection: Collection | null, fileList: FileList): Promise<void>
	{
		if (!Boolean(collection?.canEditCollection))
		{
			this.clearFileDrag();

			return;
		}

		await this.#handleDrop({ collectionId: Number(collection.id), parentId: null }, fileList);
	}

	async handleDocumentDrop(doc: SidebarDocument | null, fileList: FileList): Promise<void>
	{
		if (!doc || !this.#canDropOnDocument(doc))
		{
			this.clearFileDrag();

			return;
		}

		await this.#handleDrop({ collectionId: Number(doc.collectionId), parentId: Number(doc.id) }, fileList);
	}

	async #handleDrop(target: FileDropTarget, fileList: FileList): Promise<void>
	{
		try
		{
			const { valid, skipped, overflow } = selectMarkdownFiles(fileList);
			notifySelection({ skipped, overflow, validCount: valid.length });
			if (valid.length === 0)
			{
				return;
			}

			if (valid.length === 1)
			{
				await this.#handleSingleFile(target, valid[0]);

				return;
			}

			await this.#handleMultipleFiles(target, valid);
		}
		finally
		{
			this.clearFileDrag();
		}
	}

	async #handleSingleFile(target: FileDropTarget, entry: MarkdownFileEntry): Promise<void>
	{
		try
		{
			const text = await entry.file.text();
			await this.#documentUseCases.createDocumentFromMarkdownFile(
				target.collectionId,
				target.parentId,
				entry.title,
				text,
				{ open: true },
			);
		}
		catch (error)
		{
			this.#onFail(error);
		}
	}

	async #handleMultipleFiles(target: FileDropTarget, entries: MarkdownFileEntry[]): Promise<void>
	{
		const summary = await createDocumentsFromMarkdownFiles({
			collectionId: target.collectionId,
			parentId: target.parentId,
			entries,
			onCreated: (dto, entry) => this.#documentUseCases.insertCreatedDocument(dto, {
				collectionId: target.collectionId,
				parentId: target.parentId,
				title: entry.title,
			}),
		});
		notifyImportSummary(summary);
	}

	#canDropOnDocument(doc: SidebarDocument): boolean
	{
		return (
			Boolean(this.#store.queries.findCollection(Number(doc.collectionId))?.canEditCollection)
			|| Boolean(doc?.canEditCollection)
		);
	}

	#trackFileDragIfPresent(event: DragEvent): void
	{
		if (!event.dataTransfer?.types?.includes('Files'))
		{
			return;
		}

		event.preventDefault();
		this.#dragState.fileDragItem = true;
	}
}
