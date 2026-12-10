/* eslint-disable */
/** Injected confirmation of the widget close (AC-080); resolve true to proceed. */
type ConfirmDismiss = (pendingCount: number) => Promise<boolean>;

declare namespace BX.Disk.DockedUploaderInternal.Feature {
	const QueueActions: QueueActionsManager;

	/**
	 * Queue/element actions over the docked upload queue (P3.T1, API-01). Each use-case
	 * calls the queue-service and applies the DTO it returns to the store - the server is
	 * the arbiter (cancel returns the re-derived queue, retry the requeued items,
	 * resolveConflict the resolved item). The only client-local, no-server path is the
	 * auto-hide of a queue that completed in this session (AC-005).
	 */
	class QueueActionsManager {
		cancelItem(itemId: string): Promise<void>;
		/**
		 * Cancels the unfinished elements of ONE queue (AC-088/089) - the cross of its strip.
		 * Successful elements are kept, the neighbour queues are not touched and the widget
		 * stays open: closing it is a separate action with a confirmation of its own (SC-015).
		 *
		 * The whole membership is named to the transport, not the unfinished part of it: a row
		 * this tab is no longer transferring costs nothing there, while deciding which rows are
		 * still moving from the store would read a state the server has not answered on yet.
		 */
		cancelQueue(queueId: string): Promise<void>;
		retryItem(itemId: string): Promise<void>;
		/**
		 * The batched form of {@see retryItem} (CONTRACT-API-06): ONE request naming every
		 * row - the banner CTA requeues whole groups of failed rows and used to spend a
		 * request per row. The server requeues only the retriable ones and answers the exact
		 * single-retry shape, so the application - and the routing of each requeued row by
		 * what it still has - is shared with the single form.
		 */
		retryItems(itemIds: string[]): Promise<void>;
		/**
		 * Starts the elements a BizProc parameter wait held back (AC-096). Their transfer never
		 * began and their status never moved - they are `queued` all along - so there is nothing
		 * to requeue: they are carried on by exactly what a requeued element is judged by, which
		 * is why this shares {@see #carryOn} with the retry and restore paths.
		 */
		startWaiting(itemIds: string[]): void;
		/**
		 * Retries every retriable failure of ONE queue (AC-076). The affordance is rendered on
		 * that queue's banner, so the request names it - otherwise the server would restart the
		 * failures of every other queue of the user too.
		 */
		retryAllFailed(queueId: string): Promise<void>;
		/**
		 * Restores a queue stopped for lack of space (API-07, AC-054/094). Despite the contract
		 * name this is not a pause/resume of the transfer - manual control over the transport is
		 * out of the v1 scope. It runs on an explicit click alone: no timer, no `online` event
		 * and no restore may call it, because a stop for space is left only by a user who has
		 * freed some.
		 *
		 * The queue keeps its identity and its successful results - no second queue is created -
		 * and the answer is the whole re-derived queue, applied as the truth it is. The elements
		 * the server queued again are then carried on by the same dispatcher the retry paths use:
		 * a live temp token finishes without sending a byte again, an element still holding its
		 * File resumes the transfer through the ordinary admission scheduler, and one that has
		 * neither waits for the file to be chosen again. Their statuses the client does not
		 * touch: restoring is a transition of the QUEUE.
		 */
		resume(queueId: string): Promise<void>;
		/**
		 * Resolves a duplicate conflict (P3.T1, API-01). `replace` commits an edit on the server,
		 * so - like the enqueue commit - it runs the blocking BizProc parameter gate first, but on
		 * the `edit` scenario (its own once-per-session pair cache, AC-078) and appends the collected
		 * set to the request. The other member of the pair, the storage, is the one the ELEMENT was
		 * enqueued in, so a conflict resolved in a group-disk slider does not collect against the
		 * storage a folder.list instance left in the widget context.
		 *
		 * A declined collection sends NOTHING (AC-096): the element stays in `duplicate_conflict`
		 * with `Replace` / `Cancel` still offered, and the user decides again when they want to.
		 * Sending replace without the set would buy the server's honest bizproc_params_required
		 * verdict - the very error a decline may not create.
		 * `cancel` keeps the existing file - no commit, so no collection and no drawer.
		 */
		resolveConflict(itemId: string, action: 'replace' | 'cancel', openBizProcDrawer?: BX.Disk.DockedUploaderInternal.Feature.OpenBizProcDrawer): Promise<void>;
		/**
		 * Confirmed close of the WHOLE widget (SC-015, AC-075/080/086/087). The request names no
		 * queue: the server cancels the unfinished elements of every queue of the user, marks the
		 * unfinished queues `dismissed` and leaves the already completed ones completed.
		 *
		 * The confirmation is the client's own: the server neither asks it nor refuses a close,
		 * not even over a running transfer, so calling `dismiss` past the dialog would take the
		 * decision away from the user with nothing to catch it. It is asked when anything is left
		 * unfinished ACROSS the queues and names their total count (AC-080); with nothing
		 * unfinished the widget closes without a question (AC-087).
		 *
		 * A pick that has not been queued yet - a folder still being walked or the policy dialog
		 * waiting for an answer - has no element on the server, so the close calls it off here.
		 * It happens AFTER the user agreed: a declined confirmation calls nothing off at all.
		 */
		dismiss(requestConfirm: ConfirmDismiss): Promise<void>;
		/**
		 * Schedules the client-local auto-hide of a queue that reached `completed` in this
		 * session (AC-005): after a grace period it is dropped from view, with NO server
		 * dismiss (the server already excludes completed queues from restore). Idempotent
		 * per queue; a queue that left `completed` before the timer fires is left alone.
		 */
		scheduleAutoHide(queueId: string): void;
		/**
		 * Re-commits the elements whose bytes are still in temp and routes the ones the server
		 * refused (its temp is gone) back onto a path that can still finish them.
		 *
		 * The way back is a second retry, not a transfer straight away: the refusal left the row
		 * `failed`, and the server allows no client transition out of it - only the retry it
		 * offers the user does (failed -> pending). The row is remembered as refused first, so
		 * the pass that follows takes it to the bytes (or to reselect when it has none) instead
		 * of committing the same dead temp again.
		 *
		 * Public because the retry paths are not the only ones that end with such rows: the
		 * restore of a reload finds the elements whose commit never left the tab that died
		 * ({@see CommitRestoredTemp}), and the refusal of THEIR commit has to be carried on by
		 * the same rules - including the memory that stops a re-commit from turning in place.
		 */
		recommitFromTemp(items: BX.Disk.DockedUploaderInternal.ItemView[]): Promise<void>;
	}
}
