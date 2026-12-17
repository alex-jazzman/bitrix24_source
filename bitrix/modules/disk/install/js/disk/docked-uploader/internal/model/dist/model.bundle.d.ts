/* eslint-disable */
declare global {
	namespace BX.Disk.DockedUploaderInternal {
		type QueueState = {
			queues: Record<string, QueueView>;
			items: Record<string, ItemView>;
			childrenByParent: Record<string, string[]>;
			overall: BX.Disk.DockedUploaderInternal.Lib.ByteProgress;
			queueTotals: Record<string, BX.Disk.DockedUploaderInternal.Lib.ByteProgress>;
			queueIdByItem: Record<string, string>;
			analyzingFolders: string[];
			collapsed: boolean;
			context: WidgetContext;
			surface: WidgetSurface | null;
			session: UploaderSession;
			bizProcWaitingQueueIds: string[];
			bizProcActiveQueueIds: string[];
			statusRevision: number;
			changedItemIds: string[];
			changedQueueIds: string[];
			statusJournalOverflow: boolean;
		};

		/**
		 * View-model of a whole queue, mirroring QueueDto (DTO-01). Items are normalized
		 * away into the store item map; the queue keeps only their ids.
		 */
		type QueueView = {
			queueId: string;
			status: string;
			displayStatus: BX.Disk.DockedUploaderInternal.Const.QueueDisplayStatusValue | string;
			availableActions: Array<BX.Disk.DockedUploaderInternal.Const.QueueActionValue | string>;
			restorable: boolean;
			infoHelperCode: string | null;
			quotaScenario: string | null;
			totalSize: number;
			uploadedSize: number;
			storageName: string | null;
			targetFolderName: string | null;
			storageImageSrc?: string | null;
			storageKind?: string | null;
			itemIds: string[];
		};

		/**
		 * View-model of a single queue element, mirroring ItemDto (DTO-01) plus the
		 * client-local transport fields the widget adds on top.
		 *
		 * `status` is the raw wire status kept for debugging only - the render and the
		 * actions read `displayStatus` / `availableActions`, which the backend computed
		 * from the derived aggregate (a completed folder-item still has status='pending').
		 */
		type ItemView = {
			itemId: string;
			parentItemId: string | null;
			type: ItemTypeValue | string;
			status: string;
			displayStatus: BX.Disk.DockedUploaderInternal.Const.DisplayStatusValue | string;
			availableActions: Array<BX.Disk.DockedUploaderInternal.Const.ItemActionValue | string>;
			name: string;
			size: number | null;
			itemsCount: number | null;
			readyCount: number | null;
			readySize: number | null;
			skippedCount: number | null;
			targetFolderId: number | null;
			targetFileId?: number | null;
			diskObjectId?: number | null;
			errorCode: string | null;
			tempToken: string | null;
			ownerClientId: string | null;
			ownerHeartbeatAgeSeconds: number | null;
			infoHelperCode: string | null;
			restoreTempUnchecked: boolean;
			clientId: string | null;
			storageId: number | null;
			localFile: File | null;
			bytesSent: number;
			waitingForNetwork: boolean;
			waitingForTransfer: boolean;
		};

		type ItemTypeValue = typeof ItemType[keyof typeof ItemType];

		/** Default target for newly enqueued elements, routed from a folder.list instance. */
		type WidgetContext = {
			storageId: number | null;
			folderId: number | null;
			componentId: string | null;
		};

		/** Page the widget is mounted on; `disk` outranks `portal` and is never downgraded. */
		type WidgetSurface = 'disk' | 'portal';

		/**
		 * Uploader session (AC-093), a client-only notion: it opens when the first queue is put
		 * into an empty uploader and closes at the first moment every queue added to it is over.
		 * It is wider than one queue, is no field of a queue row and never reaches the server.
		 *
		 * `seq` counts the sessions opened in this tab, so a consumer that missed a whole
		 * open/close pair still sees that the session it holds state for is gone.
		 */
		type UploaderSession = {
			queueIds: string[];
			open: boolean;
			seq: number;
		};

		/** Denormalized queue as produced by the DTO mapper, before the store flattens it. */
		type MappedQueue = Omit<QueueView, 'itemIds'> & {
			items: ItemView[];
		};

		/**
		 * One read of the transition journal: the rows whose status moved since the previous read,
		 * emptied by the read itself. `overflow` means the journal was dropped meanwhile, so the
		 * lists are incomplete and the reader has to re-read the store whole.
		 */
		type StatusChanges = {
			itemIds: string[];
			queueIds: string[];
			overflow: boolean;
		};

		/**
		 * Quota classification of a queue (the DTO-01 pair) as it travels on its own, apart from
		 * a whole QueueDto: a quota stop is delivered by an item answer or a pull event, and both
		 * carry only what changed. Either field may be missing - the update states what it knows.
		 */
		type QueueQuota = {
			quotaScenario?: string | null;
			infoHelperCode?: string | null;
		};

		/**
		 * What an item answer carries besides the element it names (API-01 additive): the
		 * folder-items whose aggregate the change moved, the fresh queue action lists, the
		 * quota classification of a queue the change stopped and the statuses the change left
		 * the queues in - all but the first keyed by queueId (retry spans queues). A queue absent
		 * from a map is untouched. The statuses are optional: a tail from a server that predates
		 * them carries none, and then the queue keeps the status it holds.
		 */
		type QueueChange = {
			folderItems: ItemView[];
			queueActions: Record<string, Array<BX.Disk.DockedUploaderInternal.Const.QueueActionValue | string>>;
			queueQuota: Record<string, QueueQuota>;
			queueStatuses?: Record<string, QueueStatusChange>;
		};

		/**
		 * Queue status transition an item answer reports for a queue it moved: the stored value
		 * and the display projection the backend composed with it. The pair is indivisible - the
		 * two legitimately differ and the client may not compose the display itself (DTO-01) -
		 * and displayStatus is null from a delivery that recomputed none.
		 */
		type QueueStatusChange = {
			status: string;
			displayStatus: string | null;
		};

		/** Queue sets the bizproc gate publishes; membership decides the parameter blocks. */
		type BizProcQueueSets = {
			needing: Set<string>;
			waiting: Set<string>;
			active: Set<string>;
		};

		/** One block of the stack: what it is about and which queue it belongs to. */
		type QueueIssue = {
			key: string;
			kind: QueueIssueKindValue;
			queue: QueueView;
			position: number;
		};

		type QueueIssueKindValue = typeof QueueIssueKind[keyof typeof QueueIssueKind];

		/**
		 * Store accessor of the docked upload queue, bound to the widget's own Pinia instance.
		 *
		 * Non-component code calls it without an argument, and Pinia would resolve that to the
		 * page-global ACTIVE instance - which any foreign Vue 3 app re-points when it installs
		 * its own Pinia (see model/src/pinia.ts). Passing the widget's instance keeps every such
		 * call on our store. Naming an instance also makes Pinia adopt it as the active one
		 * (`setActivePinia` inside `useStore`), which would turn the widget into the very thing it
		 * defends against - so the active instance is put back the way the caller found it.
		 *
		 * An explicit argument keeps the plain `useStore(pinia)` semantics, side effect included:
		 * the pinia map helpers (they call `useStore(this.$pinia)`) and the unit tests behave
		 * exactly as before, and so does the whole accessor while nothing is bound yet.
		 */
		const useQueueStore: typeof queueStoreDefinition;

		const ItemType: Readonly<{
			File: "file";
			Folder: "folder";
		}>;

		function collectFileDescendants(childrenByParent: Record<string, string[]>, items: Record<string, ItemView>, rootId: string): ItemView[];

		function setWidgetPinia(pinia: BX.Vue3.Pinia.Pinia | null): void;

		/**
		 * What a queue puts into the single stack of attention blocks. The three status kinds are
		 * read off the contract (queue displayStatus + quota classification + action tokens, never
		 * a recomposition of them - DTO-01); the two parameter kinds come from the bizproc gate,
		 * which publishes its queue sets into the store.
		 */
		const QueueIssueKind: Readonly<{
			QuotaTariff: "quota_tariff";
			QuotaStorage: "quota_storage";
			Error: "error";
			BizProcFill: "bizproc_fill";
			BizProcChange: "bizproc_change";
		}>;

		/**
		 * The blocks of the whole widget, in the order they are stacked (MD-10): queue by queue, and
		 * within a queue the stop or the failure first - it is one click away from a way out - then
		 * the process parameters. A queue can raise both.
		 */
		function collectQueueIssues(queues: QueueView[], bizProc: BizProcQueueSets): QueueIssue[];

		/**
		 * Whether the queue is in a state its section paints in the alert accent - the same condition
		 * that puts it into the stack of attention blocks. The section header and the stack must never
		 * disagree about it, hence the single predicate.
		 */
		function hasQueueProblem(queue: QueueView | null): boolean;

		/**
		 * A queue stopped for space, in either sense: the portal-wide cloud tariff limit raises the
		 * stored stop, while a storage running out is DISPLAYED requires_action and told from an
		 * ordinary decision-awaiting queue by the contract classification alone (the client composes
		 * nothing). Both mean the same thing to the user.
		 */
		function isQueueStoppedForSpace(queue: QueueView | null): boolean;

		/**
		 * Whether the queue is held back for a parameter set that is not ready: a file failed for
		 * missing autostart parameters, or the pair has no checked set at all (AC-051/063/096).
		 */
		function needsBizProcParams(queueId: string, needing: Set<string>, waiting: Set<string>): boolean;

		/**
		 * The status block the queue raises, if any. The scenario follows the PAIR "queue status +
		 * quota classification", never the classification alone: `requires_action` reaches the client
		 * both as the stored status of a queue stopped for space and as a display the server composed
		 * over a working queue that merely holds elements awaiting a decision. Telling the second user
		 * that the disk is full would be the same defect seen from the other side.
		 */
		function queueStatusIssueKind(queue: QueueView | null): QueueIssueKindValue | null;

		/**
		 * Destination of the queue, "Storage · Folder" (the folder half is dropped at the ROOT of a
		 * storage, which carries no name of its own). Names travel as a pair, so an unknown storage
		 * means the queue names nothing and falls back to the caption the caller offers.
		 *
		 * Two places name the same queue - the header of its section and its block in the stack of
		 * attention blocks - and a queue called differently in the two would break the only tie the
		 * block has to a section.
		 */
		function queueCaption(queue: QueueView | null, fallbackLabel: string): string;

		/**
		 * Caption of the queue at `position` in `queues`, told apart from the queues before it that
		 * go to the same place: several picks into the root of one storage would otherwise stand as
		 * identical sections. The first keeps the plain caption, the next ones carry their number
		 * among the namesakes - "My Drive", "My Drive (2)". The section header and the block of the
		 * queue in the stack both read it from here, over the same list, so they stay alike.
		 */
		function queueCaptionAt(queues: QueueView[], position: number): string;

		/** Caption of a queue whose destination is unknown: its place in the list. */
		function queuePositionLabel(position: number): string;
	}
}

/**
 * Single source of truth for the docked upload queue on the client.
 *
 * It only stores and normalizes: it never fetches, never calls another store and
 * never recomputes displayStatus / availableActions (those come from the backend
 * and are held verbatim). Items are kept in a flat map keyed by itemId; the tree
 * is walked through the childrenByParent index. Byte aggregates (progress) are
 * kept in sync by the mutations (overall and per-queue running totals + folder
 * sub-tree index), so a progress tick updates them without re-scanning items[]
 * (P2.T4).
 */
declare const queueStoreDefinition: import("ui.vue3.pinia").StoreDefinition<"diskDockedUploadQueue", BX.Disk.DockedUploaderInternal.QueueState, {
	queueList: (state: {
		queues: Record<string, BX.Disk.DockedUploaderInternal.QueueView>;
		items: Record<string, BX.Disk.DockedUploaderInternal.ItemView>;
		childrenByParent: Record<string, string[]>;
		overall: {
			uploaded: number;
			total: number;
		};
		queueTotals: Record<string, BX.Disk.DockedUploaderInternal.Lib.ByteProgress>;
		queueIdByItem: Record<string, string>;
		analyzingFolders: string[];
		collapsed: boolean;
		context: {
			storageId: number | null;
			folderId: number | null;
			componentId: string | null;
		};
		surface: BX.Disk.DockedUploaderInternal.WidgetSurface | null;
		session: {
			queueIds: string[];
			open: boolean;
			seq: number;
		};
		bizProcWaitingQueueIds: string[];
		bizProcActiveQueueIds: string[];
		statusRevision: number;
		changedItemIds: string[];
		changedQueueIds: string[];
		statusJournalOverflow: boolean;
	} & import("ui.vue3.pinia").PiniaCustomStateProperties<BX.Disk.DockedUploaderInternal.QueueState>) => BX.Disk.DockedUploaderInternal.QueueView[];
	itemList: (state: {
		queues: Record<string, BX.Disk.DockedUploaderInternal.QueueView>;
		items: Record<string, BX.Disk.DockedUploaderInternal.ItemView>;
		childrenByParent: Record<string, string[]>;
		overall: {
			uploaded: number;
			total: number;
		};
		queueTotals: Record<string, BX.Disk.DockedUploaderInternal.Lib.ByteProgress>;
		queueIdByItem: Record<string, string>;
		analyzingFolders: string[];
		collapsed: boolean;
		context: {
			storageId: number | null;
			folderId: number | null;
			componentId: string | null;
		};
		surface: BX.Disk.DockedUploaderInternal.WidgetSurface | null;
		session: {
			queueIds: string[];
			open: boolean;
			seq: number;
		};
		bizProcWaitingQueueIds: string[];
		bizProcActiveQueueIds: string[];
		statusRevision: number;
		changedItemIds: string[];
		changedQueueIds: string[];
		statusJournalOverflow: boolean;
	} & import("ui.vue3.pinia").PiniaCustomStateProperties<BX.Disk.DockedUploaderInternal.QueueState>) => BX.Disk.DockedUploaderInternal.ItemView[];
	hasQueues: (state: {
		queues: Record<string, BX.Disk.DockedUploaderInternal.QueueView>;
		items: Record<string, BX.Disk.DockedUploaderInternal.ItemView>;
		childrenByParent: Record<string, string[]>;
		overall: {
			uploaded: number;
			total: number;
		};
		queueTotals: Record<string, BX.Disk.DockedUploaderInternal.Lib.ByteProgress>;
		queueIdByItem: Record<string, string>;
		analyzingFolders: string[];
		collapsed: boolean;
		context: {
			storageId: number | null;
			folderId: number | null;
			componentId: string | null;
		};
		surface: BX.Disk.DockedUploaderInternal.WidgetSurface | null;
		session: {
			queueIds: string[];
			open: boolean;
			seq: number;
		};
		bizProcWaitingQueueIds: string[];
		bizProcActiveQueueIds: string[];
		statusRevision: number;
		changedItemIds: string[];
		changedQueueIds: string[];
		statusJournalOverflow: boolean;
	} & import("ui.vue3.pinia").PiniaCustomStateProperties<BX.Disk.DockedUploaderInternal.QueueState>) => boolean;
	isAnalyzing: (state: {
		queues: Record<string, BX.Disk.DockedUploaderInternal.QueueView>;
		items: Record<string, BX.Disk.DockedUploaderInternal.ItemView>;
		childrenByParent: Record<string, string[]>;
		overall: {
			uploaded: number;
			total: number;
		};
		queueTotals: Record<string, BX.Disk.DockedUploaderInternal.Lib.ByteProgress>;
		queueIdByItem: Record<string, string>;
		analyzingFolders: string[];
		collapsed: boolean;
		context: {
			storageId: number | null;
			folderId: number | null;
			componentId: string | null;
		};
		surface: BX.Disk.DockedUploaderInternal.WidgetSurface | null;
		session: {
			queueIds: string[];
			open: boolean;
			seq: number;
		};
		bizProcWaitingQueueIds: string[];
		bizProcActiveQueueIds: string[];
		statusRevision: number;
		changedItemIds: string[];
		changedQueueIds: string[];
		statusJournalOverflow: boolean;
	} & import("ui.vue3.pinia").PiniaCustomStateProperties<BX.Disk.DockedUploaderInternal.QueueState>) => boolean;
	analyzingRows: (state: {
		queues: Record<string, BX.Disk.DockedUploaderInternal.QueueView>;
		items: Record<string, BX.Disk.DockedUploaderInternal.ItemView>;
		childrenByParent: Record<string, string[]>;
		overall: {
			uploaded: number;
			total: number;
		};
		queueTotals: Record<string, BX.Disk.DockedUploaderInternal.Lib.ByteProgress>;
		queueIdByItem: Record<string, string>;
		analyzingFolders: string[];
		collapsed: boolean;
		context: {
			storageId: number | null;
			folderId: number | null;
			componentId: string | null;
		};
		surface: BX.Disk.DockedUploaderInternal.WidgetSurface | null;
		session: {
			queueIds: string[];
			open: boolean;
			seq: number;
		};
		bizProcWaitingQueueIds: string[];
		bizProcActiveQueueIds: string[];
		statusRevision: number;
		changedItemIds: string[];
		changedQueueIds: string[];
		statusJournalOverflow: boolean;
	} & import("ui.vue3.pinia").PiniaCustomStateProperties<BX.Disk.DockedUploaderInternal.QueueState>) => BX.Disk.DockedUploaderInternal.ItemView[];
	getQueue: (state: {
		queues: Record<string, BX.Disk.DockedUploaderInternal.QueueView>;
		items: Record<string, BX.Disk.DockedUploaderInternal.ItemView>;
		childrenByParent: Record<string, string[]>;
		overall: {
			uploaded: number;
			total: number;
		};
		queueTotals: Record<string, BX.Disk.DockedUploaderInternal.Lib.ByteProgress>;
		queueIdByItem: Record<string, string>;
		analyzingFolders: string[];
		collapsed: boolean;
		context: {
			storageId: number | null;
			folderId: number | null;
			componentId: string | null;
		};
		surface: BX.Disk.DockedUploaderInternal.WidgetSurface | null;
		session: {
			queueIds: string[];
			open: boolean;
			seq: number;
		};
		bizProcWaitingQueueIds: string[];
		bizProcActiveQueueIds: string[];
		statusRevision: number;
		changedItemIds: string[];
		changedQueueIds: string[];
		statusJournalOverflow: boolean;
	} & import("ui.vue3.pinia").PiniaCustomStateProperties<BX.Disk.DockedUploaderInternal.QueueState>) => (queueId: string) => BX.Disk.DockedUploaderInternal.QueueView | undefined;
	getItem: (state: {
		queues: Record<string, BX.Disk.DockedUploaderInternal.QueueView>;
		items: Record<string, BX.Disk.DockedUploaderInternal.ItemView>;
		childrenByParent: Record<string, string[]>;
		overall: {
			uploaded: number;
			total: number;
		};
		queueTotals: Record<string, BX.Disk.DockedUploaderInternal.Lib.ByteProgress>;
		queueIdByItem: Record<string, string>;
		analyzingFolders: string[];
		collapsed: boolean;
		context: {
			storageId: number | null;
			folderId: number | null;
			componentId: string | null;
		};
		surface: BX.Disk.DockedUploaderInternal.WidgetSurface | null;
		session: {
			queueIds: string[];
			open: boolean;
			seq: number;
		};
		bizProcWaitingQueueIds: string[];
		bizProcActiveQueueIds: string[];
		statusRevision: number;
		changedItemIds: string[];
		changedQueueIds: string[];
		statusJournalOverflow: boolean;
	} & import("ui.vue3.pinia").PiniaCustomStateProperties<BX.Disk.DockedUploaderInternal.QueueState>) => (itemId: string) => BX.Disk.DockedUploaderInternal.ItemView | undefined;
	getTopLevelItems: (state: {
		queues: Record<string, BX.Disk.DockedUploaderInternal.QueueView>;
		items: Record<string, BX.Disk.DockedUploaderInternal.ItemView>;
		childrenByParent: Record<string, string[]>;
		overall: {
			uploaded: number;
			total: number;
		};
		queueTotals: Record<string, BX.Disk.DockedUploaderInternal.Lib.ByteProgress>;
		queueIdByItem: Record<string, string>;
		analyzingFolders: string[];
		collapsed: boolean;
		context: {
			storageId: number | null;
			folderId: number | null;
			componentId: string | null;
		};
		surface: BX.Disk.DockedUploaderInternal.WidgetSurface | null;
		session: {
			queueIds: string[];
			open: boolean;
			seq: number;
		};
		bizProcWaitingQueueIds: string[];
		bizProcActiveQueueIds: string[];
		statusRevision: number;
		changedItemIds: string[];
		changedQueueIds: string[];
		statusJournalOverflow: boolean;
	} & import("ui.vue3.pinia").PiniaCustomStateProperties<BX.Disk.DockedUploaderInternal.QueueState>) => (queueId: string) => BX.Disk.DockedUploaderInternal.ItemView[];
	overallProgress: (state: {
		queues: Record<string, BX.Disk.DockedUploaderInternal.QueueView>;
		items: Record<string, BX.Disk.DockedUploaderInternal.ItemView>;
		childrenByParent: Record<string, string[]>;
		overall: {
			uploaded: number;
			total: number;
		};
		queueTotals: Record<string, BX.Disk.DockedUploaderInternal.Lib.ByteProgress>;
		queueIdByItem: Record<string, string>;
		analyzingFolders: string[];
		collapsed: boolean;
		context: {
			storageId: number | null;
			folderId: number | null;
			componentId: string | null;
		};
		surface: BX.Disk.DockedUploaderInternal.WidgetSurface | null;
		session: {
			queueIds: string[];
			open: boolean;
			seq: number;
		};
		bizProcWaitingQueueIds: string[];
		bizProcActiveQueueIds: string[];
		statusRevision: number;
		changedItemIds: string[];
		changedQueueIds: string[];
		statusJournalOverflow: boolean;
	} & import("ui.vue3.pinia").PiniaCustomStateProperties<BX.Disk.DockedUploaderInternal.QueueState>) => BX.Disk.DockedUploaderInternal.Lib.ByteProgress;
	folderProgress: (state: {
		queues: Record<string, BX.Disk.DockedUploaderInternal.QueueView>;
		items: Record<string, BX.Disk.DockedUploaderInternal.ItemView>;
		childrenByParent: Record<string, string[]>;
		overall: {
			uploaded: number;
			total: number;
		};
		queueTotals: Record<string, BX.Disk.DockedUploaderInternal.Lib.ByteProgress>;
		queueIdByItem: Record<string, string>;
		analyzingFolders: string[];
		collapsed: boolean;
		context: {
			storageId: number | null;
			folderId: number | null;
			componentId: string | null;
		};
		surface: BX.Disk.DockedUploaderInternal.WidgetSurface | null;
		session: {
			queueIds: string[];
			open: boolean;
			seq: number;
		};
		bizProcWaitingQueueIds: string[];
		bizProcActiveQueueIds: string[];
		statusRevision: number;
		changedItemIds: string[];
		changedQueueIds: string[];
		statusJournalOverflow: boolean;
	} & import("ui.vue3.pinia").PiniaCustomStateProperties<BX.Disk.DockedUploaderInternal.QueueState>) => (folderItemId: string) => BX.Disk.DockedUploaderInternal.Lib.ByteProgress;
	queueProgress: (state: {
		queues: Record<string, BX.Disk.DockedUploaderInternal.QueueView>;
		items: Record<string, BX.Disk.DockedUploaderInternal.ItemView>;
		childrenByParent: Record<string, string[]>;
		overall: {
			uploaded: number;
			total: number;
		};
		queueTotals: Record<string, BX.Disk.DockedUploaderInternal.Lib.ByteProgress>;
		queueIdByItem: Record<string, string>;
		analyzingFolders: string[];
		collapsed: boolean;
		context: {
			storageId: number | null;
			folderId: number | null;
			componentId: string | null;
		};
		surface: BX.Disk.DockedUploaderInternal.WidgetSurface | null;
		session: {
			queueIds: string[];
			open: boolean;
			seq: number;
		};
		bizProcWaitingQueueIds: string[];
		bizProcActiveQueueIds: string[];
		statusRevision: number;
		changedItemIds: string[];
		changedQueueIds: string[];
		statusJournalOverflow: boolean;
	} & import("ui.vue3.pinia").PiniaCustomStateProperties<BX.Disk.DockedUploaderInternal.QueueState>) => (queueId: string) => BX.Disk.DockedUploaderInternal.Lib.ByteProgress;
	queuesNeedingBizProcParams: (state: {
		queues: Record<string, BX.Disk.DockedUploaderInternal.QueueView>;
		items: Record<string, BX.Disk.DockedUploaderInternal.ItemView>;
		childrenByParent: Record<string, string[]>;
		overall: {
			uploaded: number;
			total: number;
		};
		queueTotals: Record<string, BX.Disk.DockedUploaderInternal.Lib.ByteProgress>;
		queueIdByItem: Record<string, string>;
		analyzingFolders: string[];
		collapsed: boolean;
		context: {
			storageId: number | null;
			folderId: number | null;
			componentId: string | null;
		};
		surface: BX.Disk.DockedUploaderInternal.WidgetSurface | null;
		session: {
			queueIds: string[];
			open: boolean;
			seq: number;
		};
		bizProcWaitingQueueIds: string[];
		bizProcActiveQueueIds: string[];
		statusRevision: number;
		changedItemIds: string[];
		changedQueueIds: string[];
		statusJournalOverflow: boolean;
	} & import("ui.vue3.pinia").PiniaCustomStateProperties<BX.Disk.DockedUploaderInternal.QueueState>) => Set<string>;
	sessionQueueIds: (state: {
		queues: Record<string, BX.Disk.DockedUploaderInternal.QueueView>;
		items: Record<string, BX.Disk.DockedUploaderInternal.ItemView>;
		childrenByParent: Record<string, string[]>;
		overall: {
			uploaded: number;
			total: number;
		};
		queueTotals: Record<string, BX.Disk.DockedUploaderInternal.Lib.ByteProgress>;
		queueIdByItem: Record<string, string>;
		analyzingFolders: string[];
		collapsed: boolean;
		context: {
			storageId: number | null;
			folderId: number | null;
			componentId: string | null;
		};
		surface: BX.Disk.DockedUploaderInternal.WidgetSurface | null;
		session: {
			queueIds: string[];
			open: boolean;
			seq: number;
		};
		bizProcWaitingQueueIds: string[];
		bizProcActiveQueueIds: string[];
		statusRevision: number;
		changedItemIds: string[];
		changedQueueIds: string[];
		statusJournalOverflow: boolean;
	} & import("ui.vue3.pinia").PiniaCustomStateProperties<BX.Disk.DockedUploaderInternal.QueueState>) => string[];
	sessionOpen: (state: {
		queues: Record<string, BX.Disk.DockedUploaderInternal.QueueView>;
		items: Record<string, BX.Disk.DockedUploaderInternal.ItemView>;
		childrenByParent: Record<string, string[]>;
		overall: {
			uploaded: number;
			total: number;
		};
		queueTotals: Record<string, BX.Disk.DockedUploaderInternal.Lib.ByteProgress>;
		queueIdByItem: Record<string, string>;
		analyzingFolders: string[];
		collapsed: boolean;
		context: {
			storageId: number | null;
			folderId: number | null;
			componentId: string | null;
		};
		surface: BX.Disk.DockedUploaderInternal.WidgetSurface | null;
		session: {
			queueIds: string[];
			open: boolean;
			seq: number;
		};
		bizProcWaitingQueueIds: string[];
		bizProcActiveQueueIds: string[];
		statusRevision: number;
		changedItemIds: string[];
		changedQueueIds: string[];
		statusJournalOverflow: boolean;
	} & import("ui.vue3.pinia").PiniaCustomStateProperties<BX.Disk.DockedUploaderInternal.QueueState>) => boolean;
	sessionSeq: (state: {
		queues: Record<string, BX.Disk.DockedUploaderInternal.QueueView>;
		items: Record<string, BX.Disk.DockedUploaderInternal.ItemView>;
		childrenByParent: Record<string, string[]>;
		overall: {
			uploaded: number;
			total: number;
		};
		queueTotals: Record<string, BX.Disk.DockedUploaderInternal.Lib.ByteProgress>;
		queueIdByItem: Record<string, string>;
		analyzingFolders: string[];
		collapsed: boolean;
		context: {
			storageId: number | null;
			folderId: number | null;
			componentId: string | null;
		};
		surface: BX.Disk.DockedUploaderInternal.WidgetSurface | null;
		session: {
			queueIds: string[];
			open: boolean;
			seq: number;
		};
		bizProcWaitingQueueIds: string[];
		bizProcActiveQueueIds: string[];
		statusRevision: number;
		changedItemIds: string[];
		changedQueueIds: string[];
		statusJournalOverflow: boolean;
	} & import("ui.vue3.pinia").PiniaCustomStateProperties<BX.Disk.DockedUploaderInternal.QueueState>) => number;
	queuesWaitingForBizProcParams: (state: {
		queues: Record<string, BX.Disk.DockedUploaderInternal.QueueView>;
		items: Record<string, BX.Disk.DockedUploaderInternal.ItemView>;
		childrenByParent: Record<string, string[]>;
		overall: {
			uploaded: number;
			total: number;
		};
		queueTotals: Record<string, BX.Disk.DockedUploaderInternal.Lib.ByteProgress>;
		queueIdByItem: Record<string, string>;
		analyzingFolders: string[];
		collapsed: boolean;
		context: {
			storageId: number | null;
			folderId: number | null;
			componentId: string | null;
		};
		surface: BX.Disk.DockedUploaderInternal.WidgetSurface | null;
		session: {
			queueIds: string[];
			open: boolean;
			seq: number;
		};
		bizProcWaitingQueueIds: string[];
		bizProcActiveQueueIds: string[];
		statusRevision: number;
		changedItemIds: string[];
		changedQueueIds: string[];
		statusJournalOverflow: boolean;
	} & import("ui.vue3.pinia").PiniaCustomStateProperties<BX.Disk.DockedUploaderInternal.QueueState>) => Set<string>;
	queuesWithActiveBizProcParams: (state: {
		queues: Record<string, BX.Disk.DockedUploaderInternal.QueueView>;
		items: Record<string, BX.Disk.DockedUploaderInternal.ItemView>;
		childrenByParent: Record<string, string[]>;
		overall: {
			uploaded: number;
			total: number;
		};
		queueTotals: Record<string, BX.Disk.DockedUploaderInternal.Lib.ByteProgress>;
		queueIdByItem: Record<string, string>;
		analyzingFolders: string[];
		collapsed: boolean;
		context: {
			storageId: number | null;
			folderId: number | null;
			componentId: string | null;
		};
		surface: BX.Disk.DockedUploaderInternal.WidgetSurface | null;
		session: {
			queueIds: string[];
			open: boolean;
			seq: number;
		};
		bizProcWaitingQueueIds: string[];
		bizProcActiveQueueIds: string[];
		statusRevision: number;
		changedItemIds: string[];
		changedQueueIds: string[];
		statusJournalOverflow: boolean;
	} & import("ui.vue3.pinia").PiniaCustomStateProperties<BX.Disk.DockedUploaderInternal.QueueState>) => Set<string>;
}, {
	upsertQueue(mapped: BX.Disk.DockedUploaderInternal.MappedQueue): void;
	reindexQueueItems(queueId: string, previousItemIds: string[], itemIds: string[]): void;
	/**
	 * Puts a queue into the uploader session (AC-093), opening a new one when the previous
	 * has closed: the first queue of an empty uploader starts a session whose parameters
	 * are determined afresh. A queue already in the session is not added twice - a full
	 * refresh of it is the same queue, not a new one.
	 */
	noteSessionQueue(queueId: string): void;
	/**
	 * Closes the session at the first moment every queue added to it is over (AC-093).
	 * "Over" covers a queue that left the store as well as a completed one: auto-hide,
	 * the confirmed close and the 24 h background cleanup all end a queue for the session
	 * exactly like a finished transfer does.
	 */
	refreshSession(): void;
	setBizProcQueueState(waitingQueueIds: string[], activeQueueIds: string[]): void;
	upsertItem(item: BX.Disk.DockedUploaderInternal.ItemView): void;
	applyItem(item: BX.Disk.DockedUploaderInternal.ItemView): void;
	syncAggregates(previous: BX.Disk.DockedUploaderInternal.ItemView | undefined, next: BX.Disk.DockedUploaderInternal.ItemView): void;
	relinkParent(previous: BX.Disk.DockedUploaderInternal.ItemView | undefined, next: BX.Disk.DockedUploaderInternal.ItemView): void;
	shiftAggregates(itemId: string, uploadedDelta: number, totalDelta: number): void;
	noteItemStatusChange(itemId: string): void;
	noteQueueStatusChange(queueId: string): void;
	bumpStatusRevision(): void;
	takeStatusChanges(): BX.Disk.DockedUploaderInternal.StatusChanges;
	applyQueueStatus(queueId: string, status: string, displayStatus?: string | null): void;
	applyQueueActions(queueId: string, actions: Array<string>): void;
	applyQueueQuota(queueId: string, quota: BX.Disk.DockedUploaderInternal.QueueQuota): void;
	applyQueueChange(change: BX.Disk.DockedUploaderInternal.QueueChange): void;
	removeQueue(queueId: string): void;
	setItemProgress(itemId: string, bytesSent: number): void;
	setItemFile(itemId: string, file: File | null): void;
	setItemStorage(itemId: string, storageId: number | null): void;
	setItemTargetFolder(itemId: string, targetFolderId: number): void;
	setItemWaitingForNetwork(itemId: string, waiting: boolean): void;
	setItemWaitingForTransfer(itemId: string, waiting: boolean): void;
	setAnalyzingFolders(names: string[]): void;
	setCollapsed(collapsed: boolean): void;
	expandForPick(): void;
	setContext(context: BX.Disk.DockedUploaderInternal.WidgetContext): void;
	setSurface(surface: BX.Disk.DockedUploaderInternal.WidgetSurface): void;
}>;

export {};
