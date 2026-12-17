/* eslint-disable */
declare global {
	namespace BX.Disk {
		/**
		 * Where new elements go: the storage and folder the calling folder.list instance shows,
		 * plus the id of that instance. Every field is optional - a caller that knows nothing
		 * about the target routes the widget to the storage root.
		 */
		type DockedUploaderContext = {
			storageId?: number | null;
			folderId?: number | null;
			componentId?: string | null;
		};

		/**
		 * Page that mounts the widget: the Disk folder page, which routes new elements to a folder,
		 * or any other portal page, which only shows the queues that already exist. `disk` wins
		 * whichever of the two mounts first.
		 */
		type DockedUploaderSurface = 'disk' | 'portal';

		const DockedUploader: DockedUploaderFacade;
	}
}

/**
 * Public facade of the docked uploader (TPL-F1, P17.T2).
 *
 * The widget itself - Vue, Pinia, the components, the transport - sits behind
 * `Runtime.loadExtension`, so a folder page where nobody uploads anything pays nothing
 * for the feature. Every method is safe on such a cold page: `mount` and `routeContext`
 * only remember where new elements should go, and the graph is pulled in by the first
 * real gesture - or by `mount` itself on a page with queues to restore, or by a queue
 * event of another tab, which a cold page keeps a bare subscription for (AC-065).
 */
declare class DockedUploaderFacade {
	/**
	 * Wiring entry of a folder.list instance: synchronous, returns nothing and throws
	 * nothing. The widget appears with the first upload. The exception is a page with
	 * queues left from an earlier visit - those have to come back on their own, so there
	 * the graph is pulled in right away. A page with nothing to restore is left listening
	 * for the queue events of the other tabs instead.
	 */
	mount(context?: BX.Disk.DockedUploaderContext): void;
	/**
	 * Entry of any other portal page (TPL-01): the widget shows the queues that already
	 * exist and offers no way to start a new upload. Same contract as `mount` - synchronous,
	 * returns nothing, throws nothing, safe to repeat - but it never routes a folder, and on
	 * the Disk page, which may call both, `mount` wins in either order.
	 */
	mountOnPortal(): void;
	/**
	 * Retarget of new elements after a navigation. Never loads the graph: on a cold page
	 * changing folders is not a reason to pay for the widget, so the context is only
	 * remembered until something is actually uploaded.
	 */
	routeContext(context?: BX.Disk.DockedUploaderContext): void;
	/**
	 * `<input>` selection (AC-057). The FileList is a live view of the input, and the
	 * caller clears the input right after this call, so the selection is snapshotted here
	 * and now - before the lazy load - and only the snapshot is handed over.
	 */
	pickFromInput(fileList: FileList, context?: BX.Disk.DockedUploaderContext): Promise<string | null>;
	/**
	 * Drop (AC-057/AC-058). The browser empties the DataTransfer the moment the drop
	 * handler returns, so the entries are taken synchronously, before anything is awaited;
	 * otherwise every dropped folder would be lost to the bundle load.
	 */
	pickFromDrop(dataTransfer: DataTransfer, context?: BX.Disk.DockedUploaderContext): Promise<string | null>;
	/**
	 * Optional prefetch: brings the graph in without mounting anything, so a gesture that
	 * follows finds it ready. Failure is not the caller's business - the gesture itself
	 * reports it - so the returned promise always resolves.
	 */
	warmUp(): Promise<void>;
}

export {};
