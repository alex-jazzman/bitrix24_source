import { Dom, Loc, Type } from 'main.core';
import { Center as NotificationCenter } from 'ui.notification';

import { DisplayStatus, QueueDisplayStatus } from 'disk.docked-uploader.internal.const.status';
import { Thresholds } from 'disk.docked-uploader.internal.const.transport';
import {
	QueueService,
	type QueueServiceError,
} from 'disk.docked-uploader.internal.infrastructure.service.queue-service';
import {
	collectFileDescendants,
	useQueueStore,
	type ItemView,
	type QueueChange,
	type QueueView,
} from 'disk.docked-uploader.internal.model';
import { UploadTransport } from 'disk.docked-uploader.internal.feature.upload-transport';
import { PickFiles } from 'disk.docked-uploader.internal.feature.pick-files';
import { FileHandleResume } from 'disk.docked-uploader.internal.feature.file-handle-resume';
import { Ownership } from 'disk.docked-uploader.internal.feature.ownership';
import {
	BizProcGate,
	bizProcTargetForItem,
	type OpenBizProcDrawer,
} from 'disk.docked-uploader.internal.feature.bizproc-gate';
import { BizProcParams } from 'disk.docked-uploader.internal.feature.bizproc-params';
import { A11yAnnouncer } from 'disk.docked-uploader.internal.feature.a11y-announcer';
import { MountSingleton } from 'disk.docked-uploader.internal.feature.mount-singleton';
import { StartUploadAnalytics } from 'disk.docked-uploader.internal.feature.analytics';

/** Injected confirmation of the widget close (AC-080); resolve true to proceed. */
export type ConfirmDismiss = (pendingCount: number) => Promise<boolean>;

// Item display statuses that are already finished (not counted as unfinished, AC-080).
const TERMINAL_ITEM_STATUSES = new Set<string>([DisplayStatus.Success, DisplayStatus.Cancelled]);

/**
 * Queue/element actions over the docked upload queue (P3.T1, API-01). Each use-case
 * calls the queue-service and applies the DTO it returns to the store - the server is
 * the arbiter (cancel returns the re-derived queue, retry the requeued items,
 * resolveConflict the resolved item). The only client-local, no-server path is the
 * auto-hide of a queue that completed in this session (AC-005).
 */
class QueueActionsManager
{
	#autoHideTimers: Map<string, ReturnType<typeof setTimeout>> = new Map();
	// Elements whose byte-less re-commit the server has already refused this session. The
	// requeue does NOT clear TEMP_TOKEN and the failure does not either, so the row comes
	// back from every following retry looking re-committable - and this set is the ONLY
	// thing that stops retry -> byte-less commit -> refusal -> retry from turning in place
	// forever. No server gate closes that circle. It is armed by a refusal alone: a commit
	// that landed (or ended in a duplicate conflict the user still resolves) leaves the row
	// re-committable, exactly as it should be.
	#byteLessCommitFailed: Set<string> = new Set();

	async cancelItem(itemId: string): Promise<void>
	{
		const store = useQueueStore();
		const item = store.getItem(itemId);
		// A duplicate conflict is resolved, not cancelled: its "cancel" is the conflict's
		// keep-existing branch (resolveConflict), not the transport cancel endpoint.
		if (item !== undefined && item.displayStatus === DisplayStatus.DuplicateConflict)
		{
			await this.resolveConflict(itemId, 'cancel');

			return;
		}

		// Stop the bytes BEFORE the request: the cancel is a promise to interrupt the
		// transfer, and a transfer left running would race its own cancel - finishing under
		// it, committing a row the user has just called off. A folder row carries no bytes of
		// its own: its transfer is the one of its file rows, so those are named as well.
		const fileIds = collectFileDescendants(store.childrenByParent, store.items, itemId)
			.map((file: ItemView) => file.itemId);
		UploadTransport.abortItems([itemId, ...fileIds]);
		const [error, result] = await QueueService.cancel({ itemId });
		if (error !== null || result === null)
		{
			this.#reportRefused('DISK_DOCKED_UPLOADER_CANCEL_FAILED');

			return;
		}

		// Cancelled terminally: drop any stored FSA handle (it will never be reselected).
		void FileHandleResume.forget(itemId);
		store.upsertQueue(result.queue);
	}

	/**
	 * Cancels the unfinished elements of ONE queue (AC-088/089) - the cross of its strip.
	 * Successful elements are kept, the neighbour queues are not touched and the widget
	 * stays open: closing it is a separate action with a confirmation of its own (SC-015).
	 *
	 * The whole membership is named to the transport, not the unfinished part of it: a row
	 * this tab is no longer transferring costs nothing there, while deciding which rows are
	 * still moving from the store would read a state the server has not answered on yet.
	 */
	async cancelQueue(queueId: string): Promise<void>
	{
		const cancelled = await this.#cancelQueue(queueId);
		if (!cancelled)
		{
			this.#reportRefused('DISK_DOCKED_UPLOADER_CANCEL_FAILED');
		}
	}

	async retryItem(itemId: string): Promise<void>
	{
		const [error, result] = await QueueService.retry({ itemId });
		this.#applyRetried(error, result);
	}

	/**
	 * The batched form of {@see retryItem} (CONTRACT-API-06): ONE request naming every
	 * row - the banner CTA requeues whole groups of failed rows and used to spend a
	 * request per row. The server requeues only the retriable ones and answers the exact
	 * single-retry shape, so the application - and the routing of each requeued row by
	 * what it still has - is shared with the single form.
	 */
	async retryItems(itemIds: string[]): Promise<void>
	{
		if (itemIds.length === 0)
		{
			return;
		}

		const [error, result] = await QueueService.retry({ itemIds });
		this.#applyRetried(error, result);
	}

	/**
	 * Starts the elements a BizProc parameter wait held back (AC-096). Their transfer never
	 * began and their status never moved - they are `queued` all along - so there is nothing
	 * to requeue: they are carried on by exactly what a requeued element is judged by, which
	 * is why this shares {@see #carryOn} with the retry and restore paths.
	 */
	startWaiting(itemIds: string[]): void
	{
		const store = useQueueStore();
		const items = itemIds
			.map((itemId) => store.getItem(itemId))
			.filter((item): item is ItemView => item !== undefined);
		if (items.length > 0)
		{
			this.#carryOn(items);
		}
	}

	/**
	 * Retries every retriable failure of ONE queue (AC-076). The affordance is rendered on
	 * that queue's banner, so the request names it - otherwise the server would restart the
	 * failures of every other queue of the user too.
	 */
	async retryAllFailed(queueId: string): Promise<void>
	{
		const [error, result] = await QueueService.retry({ scope: 'failed', queueId });
		this.#applyRetried(error, result);
	}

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
	async resume(queueId: string): Promise<void>
	{
		const [error, result] = await QueueService.resume({ queueId });
		if (error !== null || result === null)
		{
			return;
		}

		useQueueStore().upsertQueue(result.queue);
		this.#carryOn(result.queue.items);
	}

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
	async resolveConflict(
		itemId: string,
		action: 'replace' | 'cancel',
		openBizProcDrawer?: OpenBizProcDrawer,
	): Promise<void>
	{
		const store = useQueueStore();
		// eslint-disable-next-line init-declarations -- assigned only on the replace path
		let bizProcParameters: Record<string, unknown> | undefined;
		if (action === 'replace' && openBizProcDrawer !== undefined)
		{
			// The element's own storage (contract value, else the enqueue stamp); the widget
			// context stands in only for an element that carries neither. The target is the
			// element's as well: an element awaiting Replace names the folder its name
			// collides in, the file it will version being the server's to find.
			const item = store.getItem(itemId);
			const storageId = item?.storageId ?? store.context.storageId;
			const outcome = await BizProcGate.ensureCollected(
				storageId,
				'edit',
				openBizProcDrawer,
				item === undefined ? undefined : bizProcTargetForItem(item),
			);
			if (outcome === 'cancelled')
			{
				return;
			}

			const collected = storageId === null ? null : BizProcParams.getCollected(storageId, 'edit');
			if (collected !== null)
			{
				bizProcParameters = collected;
			}
		}

		const [error, result] = await QueueService.resolveConflict(itemId, action, bizProcParameters);
		if (error === null && result !== null)
		{
			const queueId = store.queueIdByItem[itemId];
			if (action === 'replace' && queueId !== undefined
				&& result.item.displayStatus !== DisplayStatus.DuplicateConflict
				&& result.item.displayStatus !== DisplayStatus.Cancelled)
			{
				StartUploadAnalytics.confirmReplacement(queueId);
			}

			store.applyItem(result.item);
			store.applyQueueChange(result.change);
		}
	}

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
	async dismiss(requestConfirm: ConfirmDismiss): Promise<void>
	{
		const pendingCount = this.#pendingCount();
		if (pendingCount > 0)
		{
			const proceed = await requestConfirm(pendingCount);
			if (!proceed)
			{
				return;
			}
		}

		// Everything the close calls off, called off at the one point the user has agreed to
		// it: the picks that have no element yet, and the transfers that do - the confirmation
		// says the active uploads will be interrupted, and this is what interrupts them.
		PickFiles.cancelPending();
		UploadTransport.abortAll();
		this.#announceClose();

		const [error, result] = await QueueService.dismiss();
		if (error !== null || result === null || !result.ok)
		{
			this.#reportRefused('DISK_DOCKED_UPLOADER_DISMISS_FAILED');

			return;
		}

		const store = useQueueStore();
		const queueIds = store.queueList.map((queue: QueueView) => queue.queueId);
		this.#moveFocusOffWidget();
		queueIds.forEach((queueId: string) => {
			this.#clearAutoHide(queueId);
			StartUploadAnalytics.forget(queueId);
			store.removeQueue(queueId);
		});
	}

	/**
	 * Schedules the client-local auto-hide of a queue that reached `completed` in this
	 * session (AC-005): after a grace period it is dropped from view, with NO server
	 * dismiss (the server already excludes completed queues from restore). Idempotent
	 * per queue; a queue that left `completed` before the timer fires is left alone.
	 */
	scheduleAutoHide(queueId: string): void
	{
		if (this.#autoHideTimers.has(queueId))
		{
			return;
		}

		const timer = setTimeout(() => {
			this.#autoHideTimers.delete(queueId);
			const store = useQueueStore();
			const queue = store.getQueue(queueId);
			if (queue !== undefined && queue.displayStatus === QueueDisplayStatus.Completed)
			{
				StartUploadAnalytics.forget(queueId);
				store.removeQueue(queueId);
			}
		}, Thresholds.autoHideCompletedMs);
		this.#autoHideTimers.set(queueId, timer);
	}

	// The cancel of ONE queue behind the cross of its strip. Answers whether the server took it,
	// leaving the wording of the refusal to the caller.
	async #cancelQueue(queueId: string): Promise<boolean>
	{
		const store = useQueueStore();
		UploadTransport.abortItems(store.getQueue(queueId)?.itemIds ?? []);
		const [error, result] = await QueueService.cancel({ queueId });
		if (error !== null || result === null)
		{
			return false;
		}

		store.upsertQueue(result.queue);

		return true;
	}

	// Unfinished work across ALL queues of the widget - the one number the confirmation
	// names (AC-080). A folder still being traversed counts: it has no element behind it yet,
	// so the server-side close cancels nothing for it, but closing the widget destroys the
	// pick ({@see PickFiles.cancelPending}) and the user loses a selection they are waiting
	// on. That is exactly the loss the confirmation exists to announce, and it is the reading
	// {@see UnloadGuardManager} already takes of the same rule - this brings the second half
	// to the first rather than introducing a new one.
	#pendingCount(): number
	{
		const store = useQueueStore();

		return store.queueList.reduce((count: number, queue: QueueView) => {
			return count + store.getTopLevelItems(queue.queueId).filter(
				(item: ItemView) => !TERMINAL_ITEM_STATUSES.has(item.displayStatus),
			).length;
		}, 0) + store.analyzingFolders.length;
	}

	/**
	 * Speaks the close (WCAG 4.1.3). The live-region belongs to the widget and is unmounted
	 * with it, so the announcement is emitted here, one request AHEAD of the removal: said
	 * next to the removal it would land in a node that leaves the page in the same tick and
	 * would never be read. Assertive for the same reason - a polite message waits for a
	 * pause that the disappearing region may not get.
	 *
	 * The price is a close spoken before the server confirmed it; a refused dismiss is the
	 * rare path (the server neither asks nor refuses a close, only a transport error can),
	 * and the client has committed to closing by this point anyway - the pending pick above
	 * is already called off.
	 */
	#announceClose(): void
	{
		A11yAnnouncer.announce(Loc.getMessage('DISK_DOCKED_UPLOADER_A11Y_DISMISSED') ?? '', true);
	}

	/**
	 * Says that the server turned a cancel or a close down. Without it the refusal is silent in
	 * the worst possible way: the transfer was stopped before the request, so the row keeps a
	 * progress that will never move again and the widget a close that never happened - the only
	 * sign left to the user. The action itself stays offered, and pressing it again finishes the
	 * job once whatever refused it (the rate limiter, a lost link) lets go.
	 *
	 * Spoken as well as shown: the balloon is no live region, so a screen reader would otherwise
	 * hear nothing at all. Assertive - the user is waiting for the outcome of their own click.
	 */
	#reportRefused(messageId: string): void
	{
		const text = Loc.getMessage(messageId) ?? '';
		NotificationCenter.notify({ content: text });
		A11yAnnouncer.announce(text, true);
	}

	/**
	 * Takes the focus off the widget before it goes (WCAG 2.4.3). The focus is on the close
	 * button - the confirmation returns it to its opener - and removing a focused element
	 * drops the focus to <body>, leaving the keyboard user at the top of the page.
	 *
	 * The widget CONTAINER outlives the close: the Vue app is mounted into it and only its
	 * subtree is removed, so it can hold the focus at the place of the page the widget
	 * occupied. Best-effort, like the focus return of the limit popup: no container, or a
	 * focus that was never inside the widget, and nothing happens.
	 */
	#moveFocusOffWidget(): void
	{
		const container = MountSingleton.getContainer();
		if (container === null || !container.contains(document.activeElement))
		{
			return;
		}

		Dom.attr(container, 'tabindex', '-1');
		container.focus({ preventScroll: true });
	}

	// Applies the requeued items and hands them to the dispatcher below.
	#applyRetried(error: QueueServiceError | null, result: { items: ItemView[]; change: QueueChange } | null): void
	{
		if (error !== null || result === null)
		{
			return;
		}

		const store = useQueueStore();
		store.applyQueueChange(result.change);
		result.items.forEach((item) => store.applyItem(item));
		this.#carryOn(result.items);
	}

	/**
	 * Carries each element the server has just put back into the queue on by what it still
	 * has. Shared by the retry paths and by the restore of a stopped queue: both end with
	 * rows the server queued again and a client that has to decide what moves them - and one
	 * copy of these rules is the point (P7.T3).
	 *
	 * An element whose bytes reached temp before it failed keeps its TEMP_TOKEN through the
	 * requeue (the server clears the error code alone), so it is re-committed byte-less -
	 * the case the parameter refusal of a commit makes the common one, where re-sending the
	 * file would move every byte of it a second time for nothing. It holds whether the File
	 * of this session is still there or not: the bytes the commit needs are the server's.
	 *
	 * Without a temp token there is nothing but the file: an element still holding its File
	 * this session restarts the transfer, while one that lost it (no bytes after a reload)
	 * cannot upload and has no reselect affordance while queued, so it is handed back to the
	 * queue to land in interrupted_needs_file, where "choose file" reappears (P3.T3).
	 *
	 * The fileless rows travel as ONE batched hand-back {@see OwnershipManager.handBack}, not
	 * as an acquire and a release per row: a reload strands whole queues at once, and the
	 * per-row form raced 2N requests at the server on a single click - filling the connection
	 * queue of the browser while the rows that DO have their bytes waited to start.
	 *
	 * Fire-and-forget, and last of the three: a lost CAS means a live owner carries its row
	 * itself, and nothing here may hold up the bytes of the rows above.
	 *
	 * Statuses are read, never written: the element the server left outside `queued` is
	 * shown as it is.
	 */
	#carryOn(items: ItemView[]): void
	{
		const store = useQueueStore();
		const uploadable: ItemView[] = [];
		const recommittable: ItemView[] = [];
		const reselectable: ItemView[] = [];
		items.forEach((item) => {
			const fresh = store.getItem(item.itemId);
			if (fresh === undefined || fresh.displayStatus !== DisplayStatus.Queued)
			{
				return;
			}

			if (Type.isStringFilled(fresh.tempToken) && !this.#byteLessCommitFailed.has(fresh.itemId))
			{
				recommittable.push(fresh);

				return;
			}

			if (fresh.localFile === null)
			{
				reselectable.push(fresh);

				return;
			}

			uploadable.push(fresh);
		});

		if (uploadable.length > 0)
		{
			UploadTransport.upload(uploadable);
		}

		if (recommittable.length > 0)
		{
			void this.recommitFromTemp(recommittable);
		}

		if (reselectable.length > 0)
		{
			void Ownership.handBack(reselectable);
		}
	}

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
	async recommitFromTemp(items: ItemView[]): Promise<void>
	{
		const refused = await UploadTransport.commitFromTemp(items);
		refused.forEach((itemId) => {
			this.#byteLessCommitFailed.add(itemId);
			void this.retryItem(itemId);
		});
	}

	#clearAutoHide(queueId: string): void
	{
		const timer = this.#autoHideTimers.get(queueId);
		if (timer !== undefined)
		{
			clearTimeout(timer);
			this.#autoHideTimers.delete(queueId);
		}
	}
}

export const QueueActions = new QueueActionsManager();
