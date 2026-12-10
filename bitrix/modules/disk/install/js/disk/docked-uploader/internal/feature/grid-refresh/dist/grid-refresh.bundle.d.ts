/* eslint-disable */
declare namespace BX.Disk.DockedUploaderInternal.Feature {
	const GridRefresh: GridRefreshManager;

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
	class GridRefreshManager {
		onCommitted(item: BX.Disk.DockedUploaderInternal.ItemView): void;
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
		onFoldersCreated(rootFolderId: number | null): void;
	}
}
