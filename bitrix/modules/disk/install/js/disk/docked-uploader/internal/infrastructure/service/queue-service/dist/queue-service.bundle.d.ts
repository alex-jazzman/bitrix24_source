/* eslint-disable */
declare global {
	namespace BX.Disk.DockedUploaderInternal.Infrastructure.Service {
		type ServiceResult<T> = [null, T] | [QueueServiceError, null];

		type QueueServiceError = {
			code: string;
			message: string;
		};

		type RestoreResponse = {
			queues: QueueDto[];
		};

		type QueueDto = {
			queueId: string;
			status: string;
			displayStatus: string;
			availableActions: string[];
			restorable: boolean;
			infoHelperCode: string | null;
			quotaScenario: string | null;
			totalSize: number;
			uploadedSize: number;
			storageName?: string | null;
			targetFolderName?: string | null;
			storageImageSrc?: string | null;
			storageKind?: string | null;
			items: ItemDto[];
		};

		type ItemDto = {
			itemId: string;
			parentItemId: string | null;
			type: string;
			status: string;
			displayStatus: string;
			availableActions: string[];
			name: string;
			size: number | null;
			itemsCount: number | null;
			readyCount: number | null;
			readySize: number | null;
			skippedCount: number | null;
			targetFolderId: number | null;
			targetFileId?: number | null;
			diskObjectId?: number | null;
			storageId?: number | null;
			errorCode: string | null;
			tempToken: string | null;
			ownerClientId: string | null;
			ownerHeartbeatAgeSeconds: number | null;
			clientId: string | null;
			infoHelperCode: string | null;
			restoreTempUnchecked: boolean;
		};

		/** Create-request element (API-01, CreateQueueCommand). Built on enqueue (P2). */
		type CreateItemDto = {
			type: string;
			name: string;
			size: number;
			targetFolderId?: number;
			targetFileId?: number;
			relativePath?: string;
			clientId?: string;
			parentClientId?: string;
		};

		/** updateItem request fields (API-01). itemId is the server key; the rest are additive. */
		type UpdateItemParams = {
			itemId: string;
			tempToken?: string;
			status?: string;
			ownerClientId?: string;
			knownStaleClientId?: string;
			ownerAction?: string;
			bizProcParameters?: Record<string, unknown>;
			transportError?: TransportError;
		};

		/** Terminal transport failure the client reports back to the server (API-01). */
		type TransportError = {
			code: string;
		};

		/** The same per-row outcome with the DTO mapped; exactly one of item/error is set. */
		type UpdateItemsRowResult = {
			itemId: string;
			item: BX.Disk.DockedUploaderInternal.ItemView | null;
			error: QueueServiceError | null;
		};

		/**
		 * One row of the unload release wave {@see QueueService.releaseItemsOnUnload}. The owner and
		 * the action are one value for the whole wave and travel beside it; what varies per row is the
		 * temp token - carried only by an element whose bytes reached temp while its commit was still
		 * unanswered, so the server writes the token before it reclassifies and the row lands in
		 * uploaded_to_temp instead of asking for a file it already holds.
		 */
		type ReleaseRow = {
			itemId: string;
			tempToken?: string;
		};

		/** The same answer as the service hands it on, with the DTOs already mapped. */
		type FolderTreeResult = {
			createdFolders: CreatedFolder[];
			fileItemBindings: FileItemBinding[];
			queueStatus: string | null;
			queueDisplayStatus: string | null;
			stepperToken: string | null;
			failedItems: BX.Disk.DockedUploaderInternal.ItemView[];
			change: BX.Disk.DockedUploaderInternal.QueueChange;
		};

		/** createFolderTree response (API-04): folder id per relative path + file-item bindings. */
		type CreatedFolder = {
			relativePath: string;
			folderId: number;
		};

		type FileItemBinding = {
			itemId: string;
			targetFolderId: number;
		};

		/**
		 * Additive tail of every item answer (updateItem / retry / resolveConflict): the
		 * folder-items whose aggregate the change moved, the recomputed queue actions, the
		 * quota classification of a stop and the queue statuses the change left behind, all but
		 * the first keyed by queueId. All are empty when the request changed no state. Keyed
		 * rather than flat because a change spans queues (retry) and the applying callers pass
		 * the tail on its own, with no queueId of their own. The plural key holds a map for that
		 * very reason - a flat `queueStatus` is what an answer naming ONE queue carries (API-04)
		 * and what the pull event sends.
		 */
		type QueueChangeDto = {
			folderItems?: ItemDto[];
			queueActions?: Record<string, string[]>;
			queueQuota?: Record<string, QueueQuotaDto>;
			queueStatuses?: Record<string, QueueStatusDto>;
		};

		/**
		 * One row of the updateItems wire answer (API-01, CONTRACT-API-06): item/error are
		 * mutually exclusive. A lost CAS or a refused guarded transition is NOT an error - it
		 * answers an item carrying the actual row state for the client to compare.
		 */
		type UpdateItemsRowDto = {
			itemId?: string;
			item?: ItemDto;
			error?: {
				code?: string;
				message?: string;
			};
		};

		/** updateItems wire answer: per-row results in request order + the one change tail. */
		type UpdateItemsResponseDto = {
			results?: UpdateItemsRowDto[];
		} & QueueChangeDto;

		/**
		 * createFolderTree wire answer (API-04). Beside the tree it built, it reports the
		 * server's verdict on the branches it could NOT build: the leaves left in
		 * docked_folder_tree_failed, followed by the very change tail an item answer ends with
		 * (hence the intersection - the shape is deliberately the one updateItem uses).
		 *
		 * The async (stepper) branch answers those four keys EMPTY: nothing is built by the time
		 * it replies, and a single answer shape spares the caller a branch. Its verdict comes
		 * later, by pull alone.
		 */
		type FolderTreeDto = {
			createdFolders?: CreatedFolder[];
			fileItemBindings?: FileItemBinding[];
			queueStatus?: string | null;
			queueDisplayStatus?: string | null;
			stepperToken?: string | null;
			failedItems?: ItemDto[];
		} & QueueChangeDto;

		/**
		 * Group of wrappers over the docked-uploader queue controller (API-01/02/04). HTTP
		 * lives only here; each method returns a parsed [error, data] envelope so features
		 * can route the domain error code (quota, duplicate_conflict, permission, ...)
		 * without reimplementing its decode for display (displayStatus is ready in DTO-01).
		 *
		 * create / updateItem also unwrap the response envelope and map DTO -> model here
		 * (ALG-F2: "the queue-service unpacks the envelope"): create returns the mapped
		 * queue, updateItem the single mapped item with its terminal status.
		 */
		const QueueService: {
			restore(): Promise<ServiceResult<RestoreResponse>>;
			create(items: CreateItemDto[], conflictPolicy?: BX.Disk.DockedUploaderInternal.Const.ConflictPolicyValue): Promise<ServiceResult<BX.Disk.DockedUploaderInternal.MappedQueue>>;
			updateItem(params: UpdateItemParams): Promise<ServiceResult<{
				item: BX.Disk.DockedUploaderInternal.ItemView;
				change: BX.Disk.DockedUploaderInternal.QueueChange;
			}>>;
			updateItems(rows: UpdateItemParams[]): Promise<ServiceResult<{
				results: UpdateItemsRowResult[];
				change: BX.Disk.DockedUploaderInternal.QueueChange;
			}>>;
			/**
			 * The release a closing page fires (API-01 updateItems with ownerAction release), sent
			 * through navigator.sendBeacon.
			 *
			 * ajax.runAction cannot carry it: a request started in `pagehide` is an ordinary
			 * asynchronous XHR, and the browser drops whatever it has not dispatched by the time the
			 * document goes - so the rows of a lost request keep the dead tab as their owner AND its
			 * transport status until the server's own 120 s heartbeat threshold. A beacon is handed to
			 * the browser, which sends it independently of the page. Nothing is read back: the store
			 * dies with the page, so there is nobody left to apply an answer.
			 *
			 * CSRF travels in the body rather than in the X-Bitrix-Csrf-Token header ajax.runAction
			 * sets - a beacon carries no headers of its own - which is the other form
			 * check_bitrix_sessid accepts (main/tools.php).
			 *
			 * A row carries its temp token when this tab holds one the server has not answered for yet:
			 * the server writes it under the owner and releasable-status guards BEFORE it reclassifies,
			 * so the element lands in uploaded_to_temp rather than being sent back for a file whose
			 * bytes are already in temp.
			 *
			 * Answers whether the browser TOOK the beacon: it refuses one that no longer fits the
			 * pending-beacon quota of the page, and the caller then falls back to the ordinary request.
			 */
			releaseItemsOnUnload(rows: ReleaseRow[], ownerClientId: string): boolean;
			cancel(target: {
				queueId?: string;
				itemId?: string;
				itemIds?: string[];
			}): Promise<ServiceResult<{
				queue: BX.Disk.DockedUploaderInternal.MappedQueue;
			}>>;
			dismiss(): Promise<ServiceResult<{
				ok: boolean;
			}>>;
			resume(target: {
				queueId: string;
			}): Promise<ServiceResult<{
				queue: BX.Disk.DockedUploaderInternal.MappedQueue;
			}>>;
			retry(target?: {
				itemId?: string;
				scope?: string;
				queueId?: string;
				itemIds?: string[];
			}): Promise<ServiceResult<{
				items: BX.Disk.DockedUploaderInternal.ItemView[];
				change: BX.Disk.DockedUploaderInternal.QueueChange;
			}>>;
			resolveConflict(itemId: string, action: string, bizProcParameters?: Record<string, unknown>): Promise<ServiceResult<{
				item: BX.Disk.DockedUploaderInternal.ItemView;
				change: BX.Disk.DockedUploaderInternal.QueueChange;
			}>>;
			createFolderTree(payload: {
				queueId: string;
				rootFolderId: number;
				folderItemId: string;
				relativePaths: string[];
				conflictPolicy?: BX.Disk.DockedUploaderInternal.Const.ConflictPolicyValue;
			}): Promise<ServiceResult<FolderTreeResult>>;
		};

		/** DTO-01 queue -> denormalized mapped queue (the store flattens it on upsert). */
		function mapDtoToModel(dto: QueueDto): BX.Disk.DockedUploaderInternal.MappedQueue;

		/**
		 * DTO-01 element -> view-model. Every contract field is carried through verbatim,
		 * including parentItemId (null at the top level - the only way to rebuild the tree
		 * on restore) and ownerClientId / ownerHeartbeatAgeSeconds (both null on a
		 * folder-item). displayStatus / availableActions are copied as-is, never recomputed.
		 */
		function mapItemDtoToModel(dto: ItemDto): BX.Disk.DockedUploaderInternal.ItemView;

		/**
		 * View-model -> create-request element (API-01). Carries the fields the enqueue
		 * surface reads for a top-level element; nested (parentClientId) enqueue is built
		 * from the folder traversal on the enqueue path (P2), not from a restored item.
		 */
		function mapModelToDto(item: BX.Disk.DockedUploaderInternal.ItemView): CreateItemDto;

		/**
		 * Additive tail of an item answer -> view-model. An absent or malformed part maps to
		 * an empty one, so an older server (or a request that changed nothing) simply leaves
		 * the folder rows, the queue actions and the queue statuses as they were.
		 */
		function mapQueueChange(dto: QueueChangeDto): BX.Disk.DockedUploaderInternal.QueueChange;
	}
}

/**
 * Quota classification of a queue (same field names as QueueDto) as an item answer
 * reports it: present only for a queue the change stopped, both fields nullable.
 */
type QueueQuotaDto = {
	quotaScenario?: string | null;
	infoHelperCode?: string | null;
};

/**
 * Queue status a change tail reports for a queue the request moved: the stored value and
 * the display projection the backend composed with it - the very pair the pull event of
 * the same request carries (EVENT-01). The two travel together because they legitimately
 * differ (`requires_action` is composed over a stored pending/active queue) and the client
 * may not compose the display itself (DTO-01); displayStatus is null from a delivery that
 * recomputed none.
 */
type QueueStatusDto = {
	status?: string;
	displayStatus?: string | null;
};

export {};
