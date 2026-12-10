import { Dom, Event, Loc, Tag } from 'main.core';
import { Center as NotificationCenter } from 'ui.notification';

import { DisplayStatus } from 'disk.docked-uploader.internal.const.status';
import {
	type WalkedFile,
	type WalkedFolder,
	walkDirectoryHandle,
} from 'disk.docked-uploader.internal.lib.directory-walk';
import { collectFileDescendants, useQueueStore, type ItemView } from 'disk.docked-uploader.internal.model';
import { UploadTransport } from 'disk.docked-uploader.internal.feature.upload-transport';
import { Ownership } from 'disk.docked-uploader.internal.feature.ownership';
import { FileHandleResume } from 'disk.docked-uploader.internal.feature.file-handle-resume';
import { A11yAnnouncer } from 'disk.docked-uploader.internal.feature.a11y-announcer';

type QueueStore = ReturnType<typeof useQueueStore>;

type WebkitFile = File & { webkitRelativePath?: string };

/** A leaf of the folder sub-tree still waiting for its bytes, under the path it is known by. */
type PendingLeaf = { item: ItemView; path: string; taken: boolean };

/**
 * The leaves under one key, read from the front: `firstFree` answers the first of them
 * nobody has taken yet. Its head only moves forward, so a leaf taken through the other
 * key is stepped over once and never looked at again - re-reading the whole bucket per
 * file is what made a tree of repeating names quadratic.
 */
type LeafQueue = { add: (leaf: PendingLeaf) => void; firstFree: () => PendingLeaf | null };

function createLeafQueue(): LeafQueue
{
	const leaves: PendingLeaf[] = [];
	let head = 0;

	return {
		add: (leaf: PendingLeaf): void => {
			leaves.push(leaf);
		},
		// The head is left ON the leaf it answers: taking the leaf marks it, and the next
		// read steps over it along with the rest.
		firstFree: (): PendingLeaf | null => {
			while (leaves[head]?.taken === true)
			{
				head += 1;
			}

			return leaves[head] ?? null;
		},
	};
}

/** The leaves under one key: those of a given size, and all of them for the fallback. */
type LeafGroup = { bySize: Map<number, LeafQueue>; anySize: LeafQueue };

/** The two indexes a walked file is looked up in; see takeLeaf for why there are two. */
type LeafIndex = { byPath: Map<string, LeafGroup>; byName: Map<string, LeafGroup> };

/**
 * Path of a leaf relative to its folder-item: the names between the two, the leaf itself
 * included. DTO-01 publishes no relativePath, so this chain is all the client knows of
 * where a leaf sits - and for a queue the enqueue built, where every leaf hangs directly
 * off its folder-item, it is the file name alone.
 */
function pathWithin(store: QueueStore, leaf: ItemView, folderItemId: string): string
{
	const segments: string[] = [leaf.name];
	let parentId = leaf.parentItemId;
	while (parentId !== null && parentId !== folderItemId)
	{
		const parent = store.getItem(parentId);
		if (parent === undefined)
		{
			break;
		}

		segments.unshift(parent.name);
		parentId = parent.parentItemId;
	}

	return segments.join('/');
}

// Everything below the picked ROOT: the walk seeds a relativePath with the root name
// (ALG-F1), and the root is exactly the segment that may legitimately differ - the user
// may hand over a renamed folder or a copy of it.
function pathBelowRoot(relativePath: string): string
{
	const separator = relativePath.indexOf('/');

	return separator === -1 ? relativePath : relativePath.slice(separator + 1);
}

function baseName(path: string): string
{
	const segments = path.split('/');

	return segments[segments.length - 1] ?? path;
}

// Root of an <input webkitdirectory> selection: the browser reports a single folder, so
// its name is the first segment of any of the paths.
function pickedRootName(files: WalkedFile[]): string
{
	const first = files[0];

	return first === undefined ? '' : (first.relativePath.split('/')[0] ?? '');
}

function addToIndex(index: Map<string, LeafGroup>, key: string, leaf: PendingLeaf): void
{
	const group = index.get(key) ?? { bySize: new Map(), anySize: createLeafQueue() };
	index.set(key, group);
	group.anySize.add(leaf);
	// A leaf the server left unsized is reachable through the fallback queue alone.
	if (leaf.item.size !== null)
	{
		const sized = group.bySize.get(leaf.item.size) ?? createLeafQueue();
		sized.add(leaf);
		group.bySize.set(leaf.item.size, sized);
	}
}

// Within one key: the leaf whose size matches the file, and the first free one behind it.
function takeFromGroup(group: LeafGroup | undefined, size: number): PendingLeaf | null
{
	if (group === undefined)
	{
		return null;
	}

	return group.bySize.get(size)?.firstFree() ?? group.anySize.firstFree();
}

/**
 * The order the browsers hand a tree over in is fixed by nothing - neither
 * `FileSystemDirectoryHandle.values()` nor a webkitdirectory FileList promises one, and
 * the queue may well have been built by the other walk. Matching in that order would let
 * a name covering several leaves bind a different one on every pick; matching in path
 * order (a path is unique within the pick) always ends the same way.
 */
function byRelativePath(one: WalkedFile, other: WalkedFile): number
{
	if (one.relativePath === other.relativePath)
	{
		return 0;
	}

	return one.relativePath < other.relativePath ? -1 : 1;
}

/**
 * A leaf the reload stranded MID-TRANSFER: the server still calls it a transfer, yet no File
 * for it lives here. Its release never left the dying page, and nothing else leaves that state
 * in time - the takeover pass never nominates an owner the broadcast channel has not heard
 * (A8), and the server's own release waits out a 120 s heartbeat that was fresh at the moment
 * the tab died. So the row keeps the queue from ever draining: the queue never reaches
 * `completed`, its outcome is never shown and the widget never auto-hides (AC-005).
 *
 * The absent File tells such a row from THIS tab's own live transfer - the transport only ever
 * marks a row `uploading` while holding its File here. It does NOT tell it from a leaf a LIVE
 * NEIGHBOUR is carrying: that File sits in the other tab, so its row reads exactly the same
 * here, and {@see collectPendingLeaves} takes the whole sub-tree of the picked folder row. What
 * bounds that is the server rather than this predicate - the hand-back asks for bare ownership,
 * and its CAS is guarded by OWNER_CLIENT_ID inside this user's own queues, so a leaf a live
 * neighbour really holds is simply lost to it: the neighbour goes on transferring the row, and
 * the File bound here is never used for that leaf.
 *
 * The owner tells nothing either: since the tab id survives a reload, a row this page life
 * never touched carries this very tab's id, which is precisely the case this predicate exists for.
 */
function isStrandedTransfer(item: ItemView): boolean
{
	return item.displayStatus === DisplayStatus.Uploading && item.localFile === null;
}

/**
 * Whether a leaf is waiting for bytes this pick can supply. Three states are, and a reload
 * leaves ALL THREE behind:
 *
 * - `interrupted_needs_file` - the leaf was transferring when the page went, and the release
 *   its tab fired on pagehide landed;
 * - `queued` with no File here - the tail of the queue, which never started transferring;
 * - `uploading` with no File here - the leaf that was transferring and whose release did NOT
 *   land ({@see isStrandedTransfer}).
 *
 * The last two exist for the same reason: the unload release is best-effort, so the state a
 * row is left in depends on what the browser managed to send before the page went.
 *
 * A leaf whose File this tab already holds is left alone whatever its state: it is this tab's
 * own live transfer, and handing it a second File would transfer it twice.
 */
function needsBytes(item: ItemView): boolean
{
	if (item.displayStatus === DisplayStatus.InterruptedNeedsFile || isStrandedTransfer(item))
	{
		return true;
	}

	return item.displayStatus === DisplayStatus.Queued && item.localFile === null;
}

// The file leaves of the sub-tree that are waiting for bytes. Everything else - committed,
// cancelled, still travelling - is left alone: the reselect brings back what was lost, it
// does not restart what was not.
function collectPendingLeaves(store: QueueStore, folderItemId: string): PendingLeaf[]
{
	return collectFileDescendants(store.childrenByParent, store.items, folderItemId)
		.filter(needsBytes)
		.map((item) => ({ item, path: pathWithin(store, item, folderItemId), taken: false }));
}

function indexLeaves(leaves: PendingLeaf[]): LeafIndex
{
	const index: LeafIndex = { byPath: new Map(), byName: new Map() };
	leaves.forEach((leaf) => {
		addToIndex(index.byPath, leaf.path, leaf);
		addToIndex(index.byName, baseName(leaf.path), leaf);
	});

	return index;
}

/**
 * The leaf a walked file belongs to, or null when the picked folder holds a file the queue
 * has no element for - an extra file is never queued, the tree is registered server-side
 * and the client creates nothing on top of it.
 *
 * The path index is asked FIRST and in full: a leaf the queue knows by the very path of
 * the file is the one the bytes belong to, and no size coincidence under another path
 * outbids it. The name index behind it is what lets a NESTED file match at all - a leaf
 * of an enqueued folder is known by its file name alone (see pathWithin), while the
 * walked path carries the sub-folders it sits in - so a miss on the path falls back to it.
 *
 * Within one key the leaf whose size matches wins and the first free one is the fallback.
 * What is left ambiguous - same name, same size, different sub-folders - the queue's own
 * order settles, and the files are matched in path order ({@see byRelativePath}) so that
 * the browser's traversal order cannot decide it.
 */
function takeLeaf(index: LeafIndex, relativePath: string, file: File): PendingLeaf | null
{
	const path = pathBelowRoot(relativePath);
	const leaf = takeFromGroup(index.byPath.get(path), file.size)
		?? takeFromGroup(index.byName.get(baseName(path)), file.size);
	if (leaf === null)
	{
		return null;
	}

	leaf.taken = true;

	return leaf;
}

/**
 * The message SC-010 owes the user for this pick, or null when the pick was the folder the
 * queue holds. The two outcomes are told apart by what was actually bound, because they end
 * differently: a PARTIAL pick - a renamed root, a copy that lost files - still starts what
 * it matched, while a pick that binds nothing starts nothing at all. Promising the second
 * one an upload of "the files that were found" would promise an upload that never comes,
 * so it is told plainly and pointed back at the folder the upload came from.
 */
function pickMessageId(rootName: string, folderName: string, bound: number, waiting: number): string | null
{
	if (waiting > 0)
	{
		return bound === 0
			? 'DISK_DOCKED_UPLOADER_RESELECT_FOLDER_NO_MATCH'
			: 'DISK_DOCKED_UPLOADER_RESELECT_FOLDER_MISMATCH';
	}

	return rootName === folderName ? null : 'DISK_DOCKED_UPLOADER_RESELECT_FOLDER_MISMATCH';
}

/**
 * Reselect-folder use-case (P10.T1), the folder half of the reselect pair. A folder row
 * shows `interrupted_needs_file` because a leaf below it lost its File on reload, and the
 * backend offers the same `selectFile` token there as on a file row (item actions are
 * derived from the blocking leaf). Picking a single FILE for a folder element is
 * meaningless, so the folder row opens the folder picker instead: the user hands the
 * original folder back, its tree is walked and the files are matched against the leaves
 * that are still waiting for bytes.
 *
 * Nothing is created and nothing is re-uploaded: the elements exist server-side already,
 * so an extra file of the pick is dropped, a leaf left without a file keeps waiting, and
 * only the freshly bound leaves are handed to UploadTransport.
 *
 * Where the File System Access API is available the picker is the native
 * showDirectoryPicker, elsewhere it is the `<input webkitdirectory>` every browser has.
 * The handle of the picked folder is not persisted (unlike a file handle): a folder is
 * re-picked, never resumed.
 */
class ReselectFolderManager
{
	// Opens the picker from the click handler so the folder dialog keeps the user gesture.
	execute(item: ItemView): void
	{
		if (FileHandleResume.isDirectorySupported())
		{
			void this.#pickWithFileSystemAccess(item);

			return;
		}

		this.#openInput(item);
	}

	async #pickWithFileSystemAccess(item: ItemView): Promise<void>
	{
		// A cancelled picker is a deliberate user action - no <input> fallback behind it. The
		// picker answers null for a cancel and for a failure of its own alike, so the walk below
		// is the one step of this path that can still refuse.
		const handle = await FileHandleResume.openDirectoryPicker();
		if (handle === null)
		{
			return;
		}

		let walked: WalkedFolder;
		try
		{
			walked = await walkDirectoryHandle(handle);
		}
		catch
		{
			// The permission on the folder was withdrawn mid-walk, the folder is gone, or a file of
			// it could not be read. Nothing is bound and nothing starts, so left silent the row would
			// keep its button unchanged and the pick would look to the user like it did nothing.
			const text = Loc.getMessage('DISK_DOCKED_UPLOADER_RESELECT_FOLDER_READ_FAILED') ?? '';
			NotificationCenter.notify({ content: text });
			// WCAG 4.1.3, as for a mismatch: the balloon is no live region, and a pick that bound
			// nothing moves no status either, so this is the only channel that reaches a reader.
			A11yAnnouncer.announce(text, true);

			return;
		}

		this.#bindAndStart(item, handle.name, walked.files);
	}

	#openInput(item: ItemView): void
	{
		const input: HTMLInputElement = Tag.render`<input type="file" webkitdirectory style="display: none;"/>`;
		const onChange = (): void => {
			// A webkitdirectory FileList carries webkitRelativePath on every file, root name
			// included - the very shape ALG-F1 produces.
			const files: WalkedFile[] = [...(input.files ?? [])].map((file: File) => ({
				file,
				relativePath: ((file as WebkitFile).webkitRelativePath ?? file.name).normalize('NFC'),
			}));
			// An empty selection is an empty FOLDER, not a cancel (a cancelled dialog fires no
			// change at all), so it goes through as any other pick and is reported as a mismatch.
			this.#bindAndStart(item, pickedRootName(files), files);

			Event.unbind(input, 'change', onChange);
			Dom.remove(input);
		};

		Event.bind(input, 'change', onChange);
		Dom.append(input, document.body);
		input.click();
	}

	#bindAndStart(item: ItemView, rootName: string, files: WalkedFile[]): void
	{
		const store = useQueueStore();
		const leaves = collectPendingLeaves(store, item.itemId);
		const index = indexLeaves(leaves);
		// Read before the files are bound: a bound leaf holds a File, which is exactly what
		// tells a stranded transfer from this tab's own live one.
		const stranded = leaves.filter((leaf) => isStrandedTransfer(leaf.item));
		const boundIds: string[] = [];

		[...files].sort(byRelativePath).forEach((walked) => {
			const leaf = takeLeaf(index, walked.relativePath, walked.file);
			if (leaf === null)
			{
				return;
			}

			store.setItemFile(leaf.item.itemId, walked.file);
			boundIds.push(leaf.item.itemId);
		});

		// SC-010 for a folder: the pick is not the folder the queue holds.
		const waiting = leaves.filter((leaf) => !leaf.taken).length;
		const messageId = pickMessageId(rootName.normalize('NFC'), item.name, boundIds.length, waiting);
		if (messageId !== null)
		{
			const text = Loc.getMessage(messageId) ?? '';
			NotificationCenter.notify({ content: text });
			// WCAG 4.1.3: the balloon is no live region, and a pick that bound nothing moves no
			// status either - the widget's own region is the only channel that reaches a screen
			// reader. Assertive: the user just handed over the wrong folder.
			A11yAnnouncer.announce(text, true);
		}

		void this.#start(boundIds, stranded.filter((leaf) => leaf.taken).map((leaf) => leaf.item));
	}

	/**
	 * Starts the freshly bound leaves, handing the stranded ones back to the queue first: the
	 * server reclassifies them to `interrupted_needs_file`, which is the state the transfer
	 * volley knows how to queue again (it asks `pending` for an unadmitted interrupted row).
	 * Left `uploading` they would be dropped from the admission backlog instead, which admits
	 * queued rows alone - the very stall the hand-back exists to end.
	 *
	 * The rows are re-read afterwards: the hand-back moved their status and cleared their
	 * owner, and the volley builds its request from both.
	 */
	async #start(boundIds: string[], stranded: ItemView[]): Promise<void>
	{
		if (stranded.length > 0)
		{
			await Ownership.handBack(stranded);
		}

		const store = useQueueStore();
		const bound = boundIds
			.map((itemId) => store.getItem(itemId))
			.filter((leaf): leaf is ItemView => leaf !== undefined);
		if (bound.length > 0)
		{
			UploadTransport.upload(bound);
		}
	}
}

export const ReselectFolder = new ReselectFolderManager();
