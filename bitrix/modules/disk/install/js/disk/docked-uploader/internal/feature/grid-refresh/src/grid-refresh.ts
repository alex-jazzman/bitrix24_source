import { Type } from 'main.core';

import { DisplayStatus } from 'disk.docked-uploader.internal.const.status';
import { useQueueStore, type ItemView } from 'disk.docked-uploader.internal.model';
import { type FolderListInstance, MountSingleton } from 'disk.docked-uploader.internal.feature.mount-singleton';

// The quiet delay has to outlast the gap between arriving commits with a margin -
// anything shorter degenerates into a refresh per commit (the 300 ms debounce this
// scheduler once used paid ~50 grid reloads for a folder of 55 files: folder.list
// re-reads the listing, the rights and the markup, the most expensive request of the
// whole scenario). Since the transport joins commits into packets one commitJoinWindow
// (4.5 s) apart (CONTRACT-API-06), the gap to outlast is that window, not the 1-2 s
// stride of the raw commits - at 4.5 s every packet would close the series and pay a
// leading refresh of its own.
const SERIES_QUIET_DELAY = 7000;

// The longest a still-running series may go unflushed: a multi-minute folder upload
// has to put intermediate results into the grid without waiting for the series to end.
const FORCED_FLUSH_INTERVAL = 25000;

/**
 * Targeted Disk grid refresh after a commit (AC-070, LBS section 12 item 27).
 *
 * On an item reaching `success`, its target folder - plus every ancestor container's
 * target folder, walked up the parentItemId tree - is queued, and every live
 * folder.list instance currently showing one of those folders is reloaded - never a
 * global BX.reload(). A folder dropped via DnD commits its nested FILES (each carrying
 * its created sub-folder as targetFolderId), while the VIEWED folder is the target of
 * the folder-item above them: queueing the ancestors is what refreshes the viewed grid,
 * and a lone file has no parent so its behaviour is unchanged. If no open instance shows
 * a folder, it is a no-op (the file is already committed server-side). The refresh is
 * best-effort: its failure never affects the queue state or the commit.
 *
 * A series of commits collapses into a handful of refreshes (P2.T5: far fewer than
 * commits): the first commit of a cold series flushes at once (a single upload stays
 * instant), every commit then pushes the quiet-delay timer back - its firing flushes
 * the tail and closes the series - and a forced timer flushes a still-running series
 * every FORCED_FLUSH_INTERVAL so a multi-minute upload shows intermediate results.
 * Neither main.core utility gives this shape: Runtime.debounce has no leading edge and
 * no max-wait (a long series would show nothing until it ends), Runtime.throttle
 * rate-limits instead of detecting quiescence (a 60 s series still pays a refresh per
 * window, ~24 of them), and neither can be reset so that the closing flush leaves the
 * next commit leading again.
 */
export class GridRefreshManager
{
	#pendingFolders: Set<number> = new Set();
	// The quiet timer doubles as the series-open flag: it is armed for the whole life of
	// a series, so a null id means the scheduler is cold. The forced timer never outlives
	// it - the quiet flush disarms both.
	#quietTimerId: ReturnType<typeof setTimeout> | null = null;
	#forcedTimerId: ReturnType<typeof setTimeout> | null = null;

	onCommitted(item: ItemView): void
	{
		if (item.displayStatus !== DisplayStatus.Success)
		{
			return;
		}

		const queuedTarget = this.#queueFolder(item.targetFolderId);
		const queuedAncestors = this.#queueAncestorFolders(item);

		if (queuedTarget || queuedAncestors)
		{
			this.#scheduleFlush();
		}
	}

	/**
	 * Folders materialised by createFolderTree (API-04). They are created directly under
	 * the VIEWED folder, so its grid has to show them at once. A folder upload carrying
	 * no file never reaches onCommitted - this is the only refresh it ever gets.
	 *
	 * It flushes outside the commit series on purpose: the tree is built once per folder
	 * upload (per chunk of its paths), and holding it back would leave the user looking at
	 * a grid without the folder they just dropped. A series left open beside it is
	 * unharmed - the pending set is shared, so its timers simply find the set empty.
	 */
	onFoldersCreated(rootFolderId: number | null): void
	{
		if (this.#queueFolder(rootFolderId))
		{
			this.#doFlush();
		}
	}

	// Answers whether there is a folder to refresh at all - a queued id, new or already
	// pending. Not "whether the set grew": a folder queued twice still has to be shown.
	#queueFolder(folderId: number | null): boolean
	{
		if (folderId === null || folderId <= 0)
		{
			return false;
		}

		this.#pendingFolders.add(folderId);

		return true;
	}

	// Walk up the parentItemId chain, queueing each ancestor container's target folder:
	// for a nested file the parent is the folder-item whose targetFolderId is the VIEWED
	// folder, so its grid refreshes too (the file's own targetFolderId is the created
	// sub-folder). An ancestor is queued regardless of its own status - the committed file
	// proves the container already exists server-side. The visited set bounds the walk
	// against a cycle. A lone file has parentItemId === null, so this is a no-op.
	#queueAncestorFolders(item: ItemView): boolean
	{
		const store = useQueueStore();
		const visited: Set<string> = new Set();
		let queued = false;
		let parentItemId = item.parentItemId;

		while (parentItemId !== null && !visited.has(parentItemId))
		{
			visited.add(parentItemId);
			const parent = store.getItem(parentItemId);
			if (parent === undefined)
			{
				return queued;
			}

			queued = this.#queueFolder(parent.targetFolderId) || queued;
			parentItemId = parent.parentItemId;
		}

		return queued;
	}

	// Any commit with a refreshable folder marks the series active - even one whose
	// folder is already pending: the quiet delay measures the time since the LAST
	// commit, not since the last new folder.
	#scheduleFlush(): void
	{
		if (this.#quietTimerId === null)
		{
			this.#doFlush();
			this.#forcedTimerId = setTimeout(() => this.#flushForced(), FORCED_FLUSH_INTERVAL);
		}
		else
		{
			clearTimeout(this.#quietTimerId);
		}

		this.#quietTimerId = setTimeout(() => this.#flushQuiet(), SERIES_QUIET_DELAY);
	}

	// The series went quiet: put its tail into the grid and leave the scheduler cold,
	// so the next commit is a leading flush again.
	#flushQuiet(): void
	{
		this.#quietTimerId = null;
		if (this.#forcedTimerId !== null)
		{
			clearTimeout(this.#forcedTimerId);
			this.#forcedTimerId = null;
		}

		this.#doFlush();
	}

	#flushForced(): void
	{
		this.#forcedTimerId = setTimeout(() => this.#flushForced(), FORCED_FLUSH_INTERVAL);
		this.#doFlush();
	}

	#doFlush(): void
	{
		const folders = [...this.#pendingFolders];
		this.#pendingFolders.clear();

		folders.forEach((folderId) => {
			MountSingleton.getInstancesShowingFolder(folderId).forEach((instance) => this.#reload(instance));
		});
	}

	#reload(instance: FolderListInstance): void
	{
		const grid = instance.commonGrid;
		if (Type.isObjectLike(grid) && Type.isFunction(grid.reload))
		{
			grid.reload();
		}
	}
}

export const GridRefresh = new GridRefreshManager();
