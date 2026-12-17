import { Text, Type } from 'main.core';

import { DisplayStatus } from 'disk.docked-uploader.internal.const.status';
import { ConflictPolicy, type ConflictPolicyValue } from 'disk.docked-uploader.internal.const.conflict-policy';
import { chunkList } from 'disk.docked-uploader.internal.lib.chunk';
import { type WalkedFile } from 'disk.docked-uploader.internal.lib.directory-walk';
import { ItemType, type ItemView, type MappedQueue, useQueueStore } from 'disk.docked-uploader.internal.model';
import {
	type CreateItemDto,
	type QueueServiceError,
	QueueService,
} from 'disk.docked-uploader.internal.infrastructure.service.queue-service';
import { GridRefresh } from 'disk.docked-uploader.internal.feature.grid-refresh';
import { StartUploadAnalytics } from 'disk.docked-uploader.internal.feature.analytics';

// Contract sync/stepper threshold of API-04 (DockedFolderTreeStepper::PORTION): a
// createFolderTree request with <= 200 unique tree nodes always answers synchronously
// with ready fileItemBindings, so the client chunks below it to avoid the stepper.
export const NODE_BUDGET = 200;

// Safety ceiling of ONE batched cancel, keeping the same margin to the server's 500-row
// batch limit the ownership batches keep. A typical pick fits a single chunk; a wider one
// simply travels as several sequential requests.
export const CANCEL_BATCH_SIZE = 200;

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
export const BATCH_CEILING = 500;

/** A flat file picked directly (drag&drop of a lone file or an <input> selection). */
export type PickedFile = { kind: 'file'; file: File };

/**
 * A picked folder with its files traversed path-preserving (ALG-F1). `directories`
 * holds every directory of the traversed tree, so the ones holding no file still
 * reach API-04 (empty from an `<input>` selection - the browser hides them).
 */
export type PickedFolder = { kind: 'folder'; name: string; files: WalkedFile[]; directories: string[] };

export type PickedTop = PickedFile | PickedFolder;

/**
 * Rows one create would carry for these picks - what the server counts against its ceiling
 * ({@see BATCH_CEILING}): every top-level pick is a row of its own, and a folder brings one
 * more per file it holds.
 */
export function createRowCount(picks: PickedTop[]): number
{
	return picks.reduce(
		(count, pick) => count + (pick.kind === 'folder' ? 1 + pick.files.length : 1),
		0,
	);
}

/** Default target routed from the active folder.list instance (LBS section 12 item 30). */
export type EnqueueContext = { storageId: number | null; folderId: number | null };

export type EnqueueResult = { queueId: string; uploadableItems: ItemView[] };

type ServiceResult<T> = [null, T] | [QueueServiceError, null];

type Draft = {
	createItems: CreateItemDto[];
	optimisticItems: ItemView[];
	filesByClientId: Map<string, File>;
	folders: Array<{ folderClientId: string; relativePaths: string[] }>;
	totalSize: number;
};

function clientId(): string
{
	return `cid-${Text.getRandom(20)}`;
}

function lastSegment(path: string): string
{
	const segments = path.split('/');

	return segments[segments.length - 1] ?? path;
}

// The containing directory of a file relative path (the path without its file name);
// '' when the file sits directly at the walk root. Mirrors the backend directoryOf().
function directoryOf(relativePath: string): string
{
	const segments = relativePath.split('/').filter((segment) => segment.length > 0);
	segments.pop();

	return segments.join('/');
}

// Every tree node a directory relative path materialises: the union of all its path
// prefixes, INCLUDING the full path itself (the leaf directory is a node too). Matches
// the backend FolderTreePathAnalyzer::countUniqueNodes model used for API-04 sizing.
function pathNodes(relativePath: string): string[]
{
	const nodes: string[] = [];
	let acc = '';
	relativePath.split('/').forEach((segment) => {
		if (segment.length === 0)
		{
			return;
		}
		acc = acc.length > 0 ? `${acc}/${segment}` : segment;
		nodes.push(acc);
	});

	return nodes;
}

// Chunk directory relative paths so each chunk stays within the unique-node budget of
// API-04. Node count is over all path prefixes, not the array length; the build is
// idempotent, so overlapping prefixes across chunks are safe.
function chunkByNodeBudget(relativePaths: string[], budget: number): string[][]
{
	const chunks: string[][] = [];
	let current: string[] = [];
	let currentNodes = new Set<string>();

	relativePaths.forEach((path) => {
		const projected = new Set(currentNodes);
		pathNodes(path).forEach((node) => projected.add(node));

		if (current.length > 0 && projected.size > budget)
		{
			chunks.push(current);
			current = [];
			currentNodes = new Set<string>();
		}

		current.push(path);
		pathNodes(path).forEach((node) => currentNodes.add(node));
	});

	if (current.length > 0)
	{
		chunks.push(current);
	}

	return chunks;
}

function optimisticItem(fields: {
	itemId: string;
	parentItemId: string | null;
	type: string;
	name: string;
	size: number;
	storageId: number | null;
	targetFolderId: number | null;
	itemsCount: number | null;
	localFile: File | null;
}): ItemView
{
	return {
		itemId: fields.itemId,
		parentItemId: fields.parentItemId,
		type: fields.type,
		status: 'pending',
		displayStatus: DisplayStatus.Queued,
		availableActions: [],
		name: fields.name,
		size: fields.size,
		itemsCount: fields.itemsCount,
		readyCount: null,
		readySize: null,
		skippedCount: null,
		targetFolderId: fields.targetFolderId,
		errorCode: null,
		tempToken: null,
		ownerClientId: null,
		ownerHeartbeatAgeSeconds: null,
		infoHelperCode: null,
		restoreTempUnchecked: false,
		clientId: fields.itemId,
		storageId: fields.storageId,
		localFile: fields.localFile,
		bytesSent: 0,
		waitingForNetwork: false,
		waitingForTransfer: false,
	};
}

function buildDraft(picks: PickedTop[], folderId: number, storageId: number | null): Draft
{
	const draft: Draft = {
		createItems: [],
		optimisticItems: [],
		filesByClientId: new Map(),
		folders: [],
		totalSize: 0,
	};

	picks.forEach((pick) => {
		if (pick.kind === 'file')
		{
			const id = clientId();
			const name = pick.file.name.normalize('NFC');
			draft.createItems.push({ type: ItemType.File, name, size: pick.file.size, targetFolderId: folderId, clientId: id });
			draft.optimisticItems.push(optimisticItem({
				itemId: id, parentItemId: null, type: ItemType.File, name, size: pick.file.size,
				storageId, targetFolderId: folderId, itemsCount: null, localFile: pick.file,
			}));
			draft.filesByClientId.set(id, pick.file);
			draft.totalSize += pick.file.size;

			return;
		}

		const folderClientId = clientId();
		const folderSize = pick.files.reduce((sum, walked) => sum + walked.file.size, 0);
		draft.createItems.push({
			type: ItemType.Folder, name: pick.name.normalize('NFC'), size: folderSize,
			targetFolderId: folderId, clientId: folderClientId,
		});
		draft.optimisticItems.push(optimisticItem({
			itemId: folderClientId, parentItemId: null, type: ItemType.Folder, name: pick.name.normalize('NFC'),
			size: folderSize, storageId, targetFolderId: folderId, itemsCount: pick.files.length, localFile: null,
		}));

		const containerDirs: string[] = [];
		const seenDirs = new Set<string>();
		const collectDir = (dir: string): void => {
			if (dir === '' || seenDirs.has(dir))
			{
				return;
			}

			seenDirs.add(dir);
			containerDirs.push(dir);
		};

		pick.files.forEach((walked) => {
			const id = clientId();
			const name = lastSegment(walked.relativePath);
			// Nested files carry the root folder as a placeholder target (create requires
			// a valid target); createFolderTree rebinds them to the real subfolder later.
			draft.createItems.push({
				type: ItemType.File, name, size: walked.file.size, relativePath: walked.relativePath,
				targetFolderId: folderId, clientId: id, parentClientId: folderClientId,
			});
			draft.optimisticItems.push(optimisticItem({
				itemId: id, parentItemId: folderClientId, type: ItemType.File, name, size: walked.file.size,
				storageId, targetFolderId: folderId, itemsCount: null, localFile: walked.file,
			}));
			draft.filesByClientId.set(id, walked.file);
			draft.totalSize += walked.file.size;

			// API-04 creates a folder per path segment, so it must receive each file's
			// CONTAINER directory, not the file path (that would turn the file name into a
			// folder). bindFileItems re-derives the directory from the item relativePath
			// kept above, so only the distinct directoryOf() values go to createFolderTree.
			collectDir(directoryOf(walked.relativePath));
		});

		// A directory whose sub-tree holds no file is named by no relativePath above, so
		// the file paths alone would drop it (and a folder with no file at all would send
		// nothing and never be created). The walk reports every directory it visited -
		// they all go to API-04, whose build is idempotent about the overlap.
		pick.directories.forEach(collectDir);

		draft.folders.push({ folderClientId, relativePaths: containerDirs });
	});

	return draft;
}

type FolderTreeTarget = {
	queueId: string;
	rootFolderId: number;
	folderItemId: string;
	conflictPolicy: ConflictPolicyValue;
};

/**
 * What the folder trees of a batch left behind: the folders whose tree could not be built
 * and the first error that stopped one. The ids are the client's own guard - the cancel that
 * closes such a folder server-side travels the very link that has just failed, so its leaves
 * are kept out of the upload whether or not it landed.
 */
type FolderTreesOutcome = {
	unbuiltFolderItemIds: string[];
	error: QueueServiceError | null;
};

/**
 * Sends the chunks of ONE folder to API-04 and applies each answer that lands. Stops at the
 * first request that did NOT land and returns its error: that request left no server verdict
 * at all (an item-level branch failure comes back as an ordinary answer carrying failedItems),
 * so the leaves of the chunk keep the placeholder target `create` gave them and nothing will
 * ever rebind them. The chunks left would only build a structure with a hole in it.
 */
async function buildOneFolderTree(
	target: FolderTreeTarget,
	relativePathChunks: string[][],
	store: ReturnType<typeof useQueueStore>,
): Promise<QueueServiceError | null>
{
	for (const relativePaths of relativePathChunks)
	{
		// eslint-disable-next-line no-await-in-loop
		const [error, tree] = await QueueService.createFolderTree({ ...target, relativePaths });

		if (error !== null || tree === null)
		{
			return error ?? { code: 'DISK_DOCKED_UNKNOWN', message: '' };
		}

		tree.fileItemBindings.forEach((binding) => {
			store.setItemTargetFolder(binding.itemId, binding.targetFolderId);
		});

		// API-04 is the last server work of a folder that carries no file to upload,
		// so it is what ends such a queue. Apply the status the answer reports instead
		// of waiting for the pull event: pull is a best-effort delivery, and without
		// the transition the widget would sit at 0% with nothing left to move it.
		//
		// The display projection travels beside the stored status and is passed on as-is:
		// this very answer reports the leaves whose branch failed, and they are what the
		// server composes `requires_action` from. A build that recomputed no verdict sends
		// none, and then the store moves the display just where the two cannot differ.
		if (Type.isStringFilled(tree.queueStatus))
		{
			store.applyQueueStatus(target.queueId, tree.queueStatus, tree.queueDisplayStatus);
		}

		// The server verdict on the branches that could NOT be created (ERR-002): the
		// failed leaves and the rows their failure moved. It is applied here instead of
		// being left to the pull event, because when EVERY file of the folder landed in
		// a broken branch there is no neighbouring commit to carry the verdict along,
		// and pull is best-effort - the folder row would sit at `queued` until a reload.
		// The rows are applied verbatim (the failure is not repeatable, so the server
		// leaves them cancel-only, AC-023), exactly as the pull handler applies them.
		//
		// Applied after applyQueueStatus to mirror the pull handler, though here the two
		// orders are indistinguishable: a queue only reaches `completed` once every file
		// leaf is closed, so the list the server recomputes for it is the same empty one
		// the fallback writes. A convention for uniformity, not an observable behaviour.
		tree.failedItems.forEach((item) => store.applyItem(item));
		store.applyQueueChange(tree.change);

		// The new sub-tree sits directly in the viewed folder. Its files refresh the
		// grid when they commit, but a folder holding none has no commit to do it.
		if (tree.createdFolders.length > 0)
		{
			GridRefresh.onFoldersCreated(target.rootFolderId);
		}
	}

	return null;
}

/**
 * Closes the folders whose tree the server never got to build. cancel cascades onto the
 * children of every named folder-item and re-derives the whole queue (draining it when
 * nothing unfinished is left), so its answer is applied as the truth it is - the cancelled
 * leaves then drop out of the uploadable list by the ordinary status filter. Without it
 * they would stay `queued` server-side forever and the queue would never complete.
 *
 * The whole batch travels as ONE request (CONTRACT-API-06) rather than a cancel per folder,
 * so a wide pick no longer spends the queue-closing budget of the user on itself. Chunks go
 * one after another - every answer is the whole queue, so overlapping them would let a stale
 * one win - and the first refusal ends the run: whatever turned that request down (the rate
 * limiter above all) turns down the next one just the same.
 *
 * No queueId rides along: itemIds addresses the elements on its own, while a server that
 * does not know the batched form yet would read a queueId as "cancel the WHOLE queue".
 */
async function cancelUnbuiltFolders(
	folderItemIds: string[],
	store: ReturnType<typeof useQueueStore>,
): Promise<void>
{
	for (const itemIds of chunkList(folderItemIds, CANCEL_BATCH_SIZE))
	{
		// eslint-disable-next-line no-await-in-loop
		const [error, result] = await QueueService.cancel({ itemIds });
		if (error !== null || result === null)
		{
			return;
		}

		store.upsertQueue(result.queue);
	}
}

function optimisticQueue(queueId: string, items: ItemView[], totalSize: number): MappedQueue
{
	return {
		queueId,
		status: 'active',
		displayStatus: 'active',
		availableActions: [],
		// Nothing of this queue exists server-side yet, so restore would not bring it
		// back; the create answer replaces the placeholder with the server's verdict.
		restorable: false,
		infoHelperCode: null,
		quotaScenario: null,
		totalSize,
		uploadedSize: 0,
		// The destination is named by the server, and this placeholder never reached it.
		storageName: null,
		targetFolderName: null,
		items,
	};
}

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
export class Enqueue
{
	static async execute(
		picks: PickedTop[],
		context: EnqueueContext,
		conflictPolicy: ConflictPolicyValue = ConflictPolicy.Skip,
	): Promise<ServiceResult<EnqueueResult>>
	{
		if (picks.length === 0)
		{
			return [{ code: 'DISK_DOCKED_EMPTY_BATCH', message: '' }, null];
		}

		if (context.folderId === null || context.folderId <= 0)
		{
			return [{ code: 'DISK_DOCKED_ITEM_INVALID_TARGET', message: '' }, null];
		}

		// The refusal the server would answer, drawn before its request. Nothing reaches the
		// store and nothing reaches the wire, so the pick costs no optimistic queue to roll back
		// here and no round-trip there. The code is the server's own, so every caller surfaces the
		// phrase it already surfaces for a batch the server turned down.
		if (createRowCount(picks) > BATCH_CEILING)
		{
			return [{ code: 'DISK_DOCKED_LIMIT_BATCH', message: '' }, null];
		}

		const store = useQueueStore();
		const draft = buildDraft(picks, context.folderId, context.storageId);
		const tempQueueId = `temp-${Date.now()}-${Text.getRandom(6)}`;
		const hasFolder = draft.folders.length > 0;
		const hasFile = picks.some((pick) => pick.kind === 'file');
		const selectionType = hasFolder ? (hasFile ? 'mixed' : 'folders') : 'files';

		store.upsertQueue(optimisticQueue(tempQueueId, draft.optimisticItems, draft.totalSize));

		const [error, mappedQueue] = await QueueService.create(
			draft.createItems,
			hasFolder ? conflictPolicy : undefined,
		);
		if (error !== null || mappedQueue === null)
		{
			store.removeQueue(tempQueueId);

			return [error ?? { code: 'DISK_DOCKED_UNKNOWN', message: '' }, null];
		}

		const acceptedItems = mappedQueue.items.filter((item) => item.status === 'pending');
		if (acceptedItems.length > 0)
		{
			StartUploadAnalytics.remember(mappedQueue.queueId, selectionType);
			if (acceptedItems.some((item) => item.type === ItemType.Folder))
			{
				StartUploadAnalytics.completeLive(mappedQueue.queueId);
			}
		}

		store.removeQueue(tempQueueId);
		store.upsertQueue(mappedQueue);

		const serverIdByClientId = new Map<string, string>();
		mappedQueue.items.forEach((item) => {
			// The answer replaced the optimistic rows with server ones. Every element of the
			// queue - folder-items included - gets its storage back, so its commit reads the
			// BizProc set by that storage and not by a widget context another instance may
			// have moved. The server value wins when it came (it resolved the storage from
			// the actual target); the enqueue context stands in when it did not.
			store.setItemStorage(item.itemId, item.storageId ?? context.storageId);
			if (item.clientId !== null)
			{
				serverIdByClientId.set(item.clientId, item.itemId);
				const file = draft.filesByClientId.get(item.clientId);
				if (file)
				{
					store.setItemFile(item.itemId, file);
				}
			}
		});

		const { unbuiltFolderItemIds, error: folderTreeError } = await this.buildFolderTrees(
			draft,
			mappedQueue.queueId,
			context.folderId,
			serverIdByClientId,
			store,
			conflictPolicy,
		);
		const unbuiltFolders = new Set<string | null>(unbuiltFolderItemIds);

		// Read back from the store, not from the create answer: the folder trees above have
		// just written the server verdict over it, so a leaf whose branch could not be created
		// is no longer `queued` and drops out here - its bytes would otherwise be sent towards
		// a folder that does not exist, only to be refused at the commit.
		//
		// A folder whose tree was not built at all is excluded by its id instead: its leaves are
		// closed by a cancel that travels the same link the build has just failed on, so they may
		// well still read `queued`. Sending them would upload the whole sub-tree flat into the
		// VIEWED folder - they still carry the placeholder target `create` gave them.
		const uploadableItems = mappedQueue.items
			.map((item) => store.getItem(item.itemId))
			.filter((item): item is ItemView => item !== undefined
				&& item.type === ItemType.File
				&& item.localFile !== null
				&& item.displayStatus === DisplayStatus.Queued
				&& !unbuiltFolders.has(item.parentItemId));

		// A build that never reached the server is the outcome of the whole enqueue once it
		// left nothing to upload, so it goes out through the ordinary error channel and the
		// caller surfaces its code. With other elements still uploadable the batch carries on -
		// stopping it would abandon the healthy part of the pick, whose dropped folder is
		// already shown cancelled in the widget.
		if (folderTreeError !== null && uploadableItems.length === 0)
		{
			return [folderTreeError, null];
		}

		return [null, { queueId: mappedQueue.queueId, uploadableItems }];
	}

	/**
	 * Builds the sub-tree of every picked folder (API-04) and names the folders it could not
	 * build, having closed them server-side: a build that did not reach the server leaves its
	 * leaves pointing at the placeholder target `create` gave them - the VIEWED folder - and
	 * uploading them would flatten the whole sub-tree into it, silently.
	 */
	static async buildFolderTrees(
		draft: Draft,
		queueId: string,
		rootFolderId: number,
		serverIdByClientId: Map<string, string>,
		store: ReturnType<typeof useQueueStore>,
		conflictPolicy: ConflictPolicyValue,
	): Promise<FolderTreesOutcome>
	{
		const unbuiltFolderItemIds: string[] = [];
		let firstError: QueueServiceError | null = null;

		for (const folder of draft.folders)
		{
			const folderItemId = serverIdByClientId.get(folder.folderClientId);
			if (folderItemId === undefined)
			{
				continue;
			}

			// eslint-disable-next-line no-await-in-loop
			const error = await buildOneFolderTree(
				{ queueId, rootFolderId, folderItemId, conflictPolicy },
				chunkByNodeBudget(folder.relativePaths, NODE_BUDGET),
				store,
			);
			if (error !== null)
			{
				firstError = firstError ?? error;
				unbuiltFolderItemIds.push(folderItemId);
			}
		}

		await cancelUnbuiltFolders(unbuiltFolderItemIds, store);

		return { unbuiltFolderItemIds, error: firstError };
	}
}
