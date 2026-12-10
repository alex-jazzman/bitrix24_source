/* eslint-disable */
type PickedTop = PickedFile | PickedFolder;

/** A flat file picked directly (drag&drop of a lone file or an <input> selection). */
type PickedFile = {
	kind: 'file';
	file: File;
};

/**
 * A picked folder with its files traversed path-preserving (ALG-F1). `directories`
 * holds every directory of the traversed tree, so the ones holding no file still
 * reach API-04 (empty from an `<input>` selection - the browser hides them).
 */
type PickedFolder = {
	kind: 'folder';
	name: string;
	files: BX.Disk.DockedUploaderInternal.Lib.WalkedFile[];
	directories: string[];
};

/** Default target routed from the active folder.list instance (LBS section 12 item 30). */
type EnqueueContext = {
	storageId: number | null;
	folderId: number | null;
};

type ServiceResult<T> = [null, T] | [BX.Disk.DockedUploaderInternal.Infrastructure.Service.QueueServiceError, null];

type EnqueueResult = {
	queueId: string;
	uploadableItems: BX.Disk.DockedUploaderInternal.ItemView[];
};

type Draft = {
	createItems: BX.Disk.DockedUploaderInternal.Infrastructure.Service.CreateItemDto[];
	optimisticItems: BX.Disk.DockedUploaderInternal.ItemView[];
	filesByClientId: Map<string, File>;
	folders: Array<{
		folderClientId: string;
		relativePaths: string[];
	}>;
	totalSize: number;
};

/**
 * What the folder trees of a batch left behind: the folders whose tree could not be built
 * and the first error that stopped one. The ids are the client's own guard - the cancel that
 * closes such a folder server-side travels the very link that has just failed, so its leaves
 * are kept out of the upload whether or not it landed.
 */
type FolderTreesOutcome = {
	unbuiltFolderItemIds: string[];
	error: BX.Disk.DockedUploaderInternal.Infrastructure.Service.QueueServiceError | null;
};

declare namespace BX.Disk.DockedUploaderInternal.Feature {
	/**
	 * Client mirror of the server ceiling on ONE create (queue.php: MAX_BATCH_SIZE = 500 behind
	 * the `docked_upload_batch_max_size` option, the effective cap being the smaller of it and
	 * the per-queue ceiling). The SERVER stays authoritative: it re-checks every batch and
	 * answers DISK_DOCKED_LIMIT_BATCH, so a portal that lowered the option refuses there exactly
	 * as it does today and nothing here is consulted about a batch that fits.
	 *
	 * What the copy buys is the work a refusal throws away. The whole gesture travels in one
	 * create - the client splits none - so a pick above the ceiling is refused wholesale, and by
	 * then the folder has been walked: ten thousand files are minutes of traversal and every File
	 * of them held in memory, all of it dropped by an answer the client could have drawn itself.
	 */
	const BATCH_CEILING = 500;

	/**
	 * Rows one create would carry for these picks - what the server counts against its ceiling
	 * ({@see BATCH_CEILING}): every top-level pick is a row of its own, and a folder brings one
	 * more per file it holds.
	 */
	function createRowCount(picks: PickedTop[]): number;

	/**
	 * Enqueue use-case (P2.T3): turns a pick-files result into a create request (API-01)
	 * plus folder trees (API-04), with optimistic add and rollback on request-level
	 * failure. Each element gets a per-item clientId - it links parentClientId ->
	 * PARENT_ITEM_ID and echoes back so the server itemId is matched by clientId, not by
	 * order (the two-phase insert returns folders before leaves).
	 *
	 * `conflictPolicy` is the folder-level policy the caller collected before the batch
	 * (AC-071); it reaches both create (API-01) and createFolderTree (API-04) as one value
	 * for every folder of the batch, and is omitted entirely from a folder-less batch.
	 */
	class Enqueue {
		static execute(picks: PickedTop[], context: EnqueueContext, conflictPolicy?: BX.Disk.DockedUploaderInternal.Const.ConflictPolicyValue): Promise<ServiceResult<EnqueueResult>>;
		/**
		 * Builds the sub-tree of every picked folder (API-04) and names the folders it could not
		 * build, having closed them server-side: a build that did not reach the server leaves its
		 * leaves pointing at the placeholder target `create` gave them - the VIEWED folder - and
		 * uploading them would flatten the whole sub-tree into it, silently.
		 */
		static buildFolderTrees(draft: Draft, queueId: string, rootFolderId: number, serverIdByClientId: Map<string, string>, store: ReturnType<typeof BX.Disk.DockedUploaderInternal.useQueueStore>, conflictPolicy: BX.Disk.DockedUploaderInternal.Const.ConflictPolicyValue): Promise<FolderTreesOutcome>;
	}

	const NODE_BUDGET = 200;
}
