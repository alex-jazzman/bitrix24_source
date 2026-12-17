/* eslint-disable */
declare global {
	namespace BX.Disk.DockedUploaderInternal.Application {
		type DockedUploaderContext = {
			storageId?: number | null;
			folderId?: number | null;
			componentId?: string | null;
		};

		type DockedUploaderSurface = BX.Disk.DockedUploaderInternal.WidgetSurface;

		const DockedUploader: DockedUploaderApp;
	}
}

/**
 * Public facade of the docked uploader widget (TPL-F1).
 *
 * `mount()` is idempotent: the first call creates the body container, mounts the
 * Vue app once, registers it above the sliders and restores the queues; later
 * calls (from other folder.list instances, including sliders) only route the
 * default target for new elements. A single module-level instance is the guard.
 * A portal page mounts with a null context: it shows the existing queues and never
 * touches the folder the Disk page routed.
 */
declare class DockedUploaderApp {
	mount(context?: BX.Disk.DockedUploaderInternal.Application.DockedUploaderContext | null, surface?: BX.Disk.DockedUploaderInternal.Application.DockedUploaderSurface): void;
	routeContext(context?: BX.Disk.DockedUploaderInternal.Application.DockedUploaderContext): void;
	/**
	 * Entry of the P2 chain for an `<input>` selection already snapshotted by the caller
	 * (P17.T1, AC-057). The File objects of the snapshot are independent of the input, so
	 * the caller may await anything - loading this very bundle - between the change event
	 * and this call; `input.value = ''` no longer takes the selection with it. Returns null
	 * on success or a domain error code the caller can surface.
	 */
	pickFromFiles(files: File[], context?: BX.Disk.DockedUploaderInternal.Application.DockedUploaderContext): Promise<string | null>;
	/**
	 * Entry of the P2 chain for a drop already snapshotted by the caller (P17.T1,
	 * AC-057/AC-058): the DataTransfer is dead by the time an awaited caller gets here,
	 * the capture is not. Folders keep their relative paths inside the traversal (ALG-F1).
	 */
	pickFromCapture(capture: BX.Disk.DockedUploaderInternal.Lib.DropCapture, context?: BX.Disk.DockedUploaderInternal.Application.DockedUploaderContext): Promise<string | null>;
	/** Same chain from a live FileList, snapshotted here (AC-057). */
	pickFromInput(fileList: FileList, context?: BX.Disk.DockedUploaderInternal.Application.DockedUploaderContext): Promise<string | null>;
	/** Same chain from a live DataTransfer, snapshotted here (AC-057/AC-058). */
	pickFromDrop(dataTransfer: DataTransfer, context?: BX.Disk.DockedUploaderInternal.Application.DockedUploaderContext): Promise<string | null>;
}

export {};
