import { Event, Loc, Runtime, Type } from 'main.core';
import { type BaseEvent } from 'main.core.events';
import { Center as NotificationCenter } from 'ui.notification';
import type { Uploader, UploaderError, UploaderFile, UploaderOptions } from 'ui.uploader.core';

import { Thresholds } from 'disk.docked-uploader.internal.const.transport';
import { OwnershipThresholds } from 'disk.docked-uploader.internal.const.ownership';
import { DisplayStatus, QueueDisplayStatus } from 'disk.docked-uploader.internal.const.status';
import { chunkList } from 'disk.docked-uploader.internal.lib.chunk';
import { useQueueStore, type ItemView, type QueueView } from 'disk.docked-uploader.internal.model';
import {
	QueueService,
	type UpdateItemsRowResult,
} from 'disk.docked-uploader.internal.infrastructure.service.queue-service';
import { A11yAnnouncer } from 'disk.docked-uploader.internal.feature.a11y-announcer';
import { GridRefresh } from 'disk.docked-uploader.internal.feature.grid-refresh';
import { Ownership } from 'disk.docked-uploader.internal.feature.ownership';
import { FileHandleResume } from 'disk.docked-uploader.internal.feature.file-handle-resume';
import { BizProcParams } from 'disk.docked-uploader.internal.feature.bizproc-params';
import { bizProcScenario, bizProcScenarioForItem } from 'disk.docked-uploader.internal.feature.bizproc-gate';
import { StartUploadAnalytics } from 'disk.docked-uploader.internal.feature.analytics';

// TRANSPORT-01 (NORMATIVE): the ONLY controller whose onUploadComplete does not
// commit - the one deferred commit runs on. Its name and the empty controllerOptions
// are part of the temp-token signature salt; any other controller -> INVALID_SIGNATURE
// -> ERROR_INVALID_TEMP_FILE at commit time. Never substitute either.
const TRANSPORT_CONTROLLER = 'disk.controller.dockedUploader.transport';
const FALLBACK_ERROR_CODE = 'transport_failed';
// ui.uploader.core took no file at all (addFile -> null): it reports nothing, so this
// is the only signal the item will never be transferred.
const REFUSED_ERROR_CODE = 'transport_refused';
// ui.uploader.core never arrived: its bundle was refused, or its load answered nothing at all.
// A code of its own because the server classifies the reason by exactly this code (ERR-019) -
// under the generic transport failure a widget that lost its uploader would be indistinguishable
// in support from a transfer that really broke.
const CORE_UNAVAILABLE_ERROR_CODE = 'transport_core_unavailable';
// ui.uploader.core error codes: network failure (core already exhausted its retries)
// and user abort (driven by the cancel action, not a transport failure to report).
const NETWORK_ERROR_CODE = 'NETWORK_ERROR';
const ABORT_ERROR_CODES = new Set(['FILE_UPLOAD_ABORTED', 'FILE_LOAD_ABORTED']);
const NAME_CHECKED_STATUSES = new Set<string>([
	DisplayStatus.Success,
	DisplayStatus.Error,
	DisplayStatus.ErrorEmpty,
	DisplayStatus.ErrorFormat,
]);
// Server refusals a re-send can never turn into an acceptance: the row is gone, it is
// already terminal, or the transition asked for is not one a client may make
// (ItemMutationApplier). Everything the client keeps for re-delivery - the undelivered
// commits and the undelivered transport reports - is re-sent on every 'online' and at
// every widget start, so a row kept on one of these codes is re-sent for the rest of the
// page's life and never accepted.
const TERMINAL_REFUSAL_CODES = new Set([
	'DISK_DOCKED_ITEM_NOT_FOUND',
	'DISK_DOCKED_ITEM_TERMINAL',
	'DISK_DOCKED_ITEM_STATUS_FORBIDDEN',
	'DISK_DOCKED_ITEM_TRANSITION_INVALID',
]);
// The server refused the whole request because the per-user mutation budget is spent
// (CONTRACT-MUT-RATE-01). Unlike the codes above it is retryable, and being an answer it proves
// the link is up: the commit waits for the budget, not for the network, and is not escalated.
const RATE_LIMIT_ERROR_CODE = 'DISK_DOCKED_RATE_LIMIT';
// How many transfers ui.uploader.core keeps running at once (its maxParallelUploads default,
// which the docked uploader does not override). Below it the core is no longer saturated -
// what the drain guard watches for; Thresholds.initialAdmission is sized on the same number.
const CORE_PARALLEL_UPLOADS = 2;
// The STORED queue statuses in which the queue still takes work - the client mirror of the
// server pair QueueStatus::acceptsCommit() / DisplayStatusResolver::acceptsRetry(), and the
// same set the store composes a display over (COMPOSABLE_QUEUE_STATUSES).
// The tokens come from the display dictionary because the client keeps ONE dictionary of queue
// status tokens: the stored enum and its display projection spell the same six values, and only
// `requires_action` means two different things depending on which field it was read from - which
// is exactly why this set is matched against `status` and never against `displayStatus`.
const QUEUE_STATUSES_TAKING_WORK = new Set<string>([QueueDisplayStatus.Pending, QueueDisplayStatus.Active]);

// Runtime shape of ui.uploader.core, loaded lazily on the first real transfer so the heavy
// uploader stack stays out of the folder-page bundle (rf-7). Only the members the transport
// touches are modeled; UploaderEvent is a const map of event names.
type UploaderCoreExports = {
	Uploader: new (options: UploaderOptions) => Uploader;
	UploaderEvent: Record<
		'FILE_UPLOAD_START'
		| 'FILE_UPLOAD_PROGRESS'
		| 'FILE_UPLOAD_COMPLETE'
		| 'FILE_ERROR'
		| 'FILE_LOAD_COMPLETE',
		string
	>;
	isSupportedVideo: (file: File | string, mimeType?: string | null) => boolean;
};

// The part of disk.thumbnail the transport uses. Loaded on demand for the same reason as the
// core: it is needed only after a video lands, never on the folder page itself.
type ThumbnailExports = {
	VideoFrameSender: {
		send: (file: File | Blob, fileName: string, fileId: number) => Promise<boolean>;
	};
};

// The deferred commit of an item whose bytes already reached temp - all the client has
// to re-send until the server answers it. The terminal status stays the server's.
type PendingCommit = {
	tempToken: string;
	bizProcParameters?: Record<string, unknown>;
	trackStart?: boolean;
};

// A commit sitting in the join window, with every caller awaiting its row's outcome.
type JoinedCommit = {
	commit: PendingCommit;
	resolvers: Array<(item: ItemView | null) => void>;
};

/**
 * What a caller may hand the transport at construction. `random` is the source of the wait
 * the re-send wave of an `online` event is spread over: the product passes nothing and
 * gets Math.random, a test passes a fixed draw and knows the exact moment the wave runs.
 *
 * `now` is the clock the escalation deadlines are measured on. It is injected for the same
 * reason: a test that drives its own timer queue has to be able to tell the transport what
 * time it is there, or a deadline read off a clock that never moved would answer for a run
 * that never happened.
 *
 * The default is the MONOTONIC clock, never Date.now: a deadline measures elapsed time, and a
 * system clock that jumps forward would cut the grace of a waiting row short - reporting a
 * transport failure on a link that is merely slow - while a jump back would stretch it. The
 * ownership feature draws its liveness verdicts on the same rule and for the same reason.
 */
export type UploadTransportOptions = {
	random?: () => number;
	now?: () => number;
};

// One request of a flush: the admission rows that lead it and the commits that follow them.
// Only the first chunk of a flush carries admission rows.
type CommitChunk = {
	markIds: string[];
	entries: Array<[string, JoinedCommit]>;
};

/**
 * Transport orchestration (P2.T2, ALG-F2). Drives ui.uploader.core with autoUpload
 * off: the start volley takes ownership of every uploadable item and the in-flight mark
 * of the admission window in one batched request, the core uploads the bytes, and on
 * completion the deferred commit rides the join window into a batched updateItems (the
 * core never commits). The rest of the volley waits owned-but-pending in the admission
 * backlog, and each freed core slot admits the next row on the very request the commits
 * ride - so pacing a folder upload costs no traffic of its own.
 * Byte progress is mirrored into the store. A network loss keeps the
 * item uploading with a client-local "waiting" sub-state; when the link returns the
 * transfer is started over from the first byte (the core cannot resume a file it has
 * already failed), and an item that cannot be started over is reported instead - the wait
 * never simply ends. Only a terminal failure (or an escalation past the threshold)
 * is reported to the queue through updateItem({ transportError }) - the single
 * channel a transport error has into the queue (F1), with both the report and the
 * deferred commit surviving a delivery that finds no network (A10).
 */
export class UploadTransportManager
{
	#uploader: Uploader | null = null;
	#uploaderPromise: Promise<Uploader> | null = null;
	#modulePromise: Promise<UploaderCoreExports> | null = null;
	// ui.uploader.core is not coming, and asking again is pointless: main.core keeps the settled
	// promise of an extension in a storage it never evicts from, so a load that failed once is
	// answered from that memory for the rest of the visit. Every later admission is failed
	// straight away instead - which is also what keeps a row from being reported twice when
	// #handToCore is entered again from #applyAdmission.
	#coreUnavailable: boolean = false;
	#itemIdByFileId: Map<string, string> = new Map();
	#fileIdByItemId: Map<string, string> = new Map();
	// Elements whose first video frame has already been handed to disk.thumbnail: one try each.
	#frameItemIds: Set<string> = new Set();
	#escalationTimers: Map<string, ReturnType<typeof setTimeout>> = new Map();
	#escalationCodes: Map<string, string> = new Map();
	// The MOMENT each armed escalation is due, on the clock #now reads. The deadline is what a
	// postponement moves; the timer behind it is only how that move is carried out. Keeping the
	// moment is what stops a postponement from handing back the grace a row has already spent.
	#escalationDueAt: Map<string, number> = new Map();
	#pendingReports: Map<string, string> = new Map();
	// The report ledger empties only on the ANSWERS of a flush, so a second flush started while
	// the first is on the wire would re-send every row the first is still waiting for. These two
	// keep the flushes one at a time and make sure a call that arrived meanwhile is not lost.
	#reportFlushInFlight: boolean = false;
	#reportFlushAgain: boolean = false;
	// Which run of the widget the in-flight flush belongs to. A closed widget abandons its
	// flush without waiting for it - the request sets no timeout of its own - so the answer can
	// land after the widget has been reopened and a flush of the NEW run is already on the wire.
	// Without this the abandoned answer would lift that flush's guard and the rows it is still
	// waiting for would go out a second time - the very cost the guard exists to save.
	#reportFlowGeneration: number = 0;
	#pendingCommits: Map<string, PendingCommit> = new Map();
	// The commit join window (CONTRACT-API-06): commits accumulated for the next batched
	// flush. The window timer doubles as the series-open flag - null means cold, and the
	// next commit is a leading flush.
	#joinedCommits: Map<string, JoinedCommit> = new Map();
	#commitWindowTimer: ReturnType<typeof setTimeout> | null = null;
	// One re-send of the undelivered commits after a budget refusal, shared by every row of the
	// refused request, and the count of refusals in a row its backoff is drawn from.
	#rateLimitRetryTimer: ReturnType<typeof setTimeout> | null = null;
	#rateLimitAttempts: number = 0;
	#onlineBound: boolean = false;
	// The armed re-send wave of an `online` event, held back by a wait of this client's own
	// {@see #onOnline}. Non-null means a wave is already coming: a second event joins it
	// rather than arming a wave beside it.
	#onlineWaveTimer: ReturnType<typeof setTimeout> | null = null;
	// What an armed wave has added to a row's deadline, per row. A wave that runs spends it; a
	// wave that is called off gives it back {@see #takeBackWaveGrant}. It is recorded on the ROW
	// and dropped wherever that row's deadline ends or is armed anew, so a deadline the wave
	// never touched can never be shortened by one.
	#escalationGrantedDelay: Map<string, number> = new Map();
	// Where the width of that wait comes from. Injected so a test can name the moment the
	// wave runs instead of reaching into the global Math.
	#random: () => number;
	#now: () => number;
	// The admission backlog: itemIds this tab owns and will transfer, in volley order,
	// still `pending` server-side until a core slot frees.
	#backlog: string[] = [];
	// Rows promoted out of the backlog and waiting for their mark row to reach the wire on
	// the next commit flush.
	#pendingMarks: string[] = [];
	// Rows ui.uploader.core is carrying right now - what the drain guard watches.
	#inFlight: Set<string> = new Set();
	// Rows this tab has marked `uploading` on the server and not yet ended. This is the wider
	// set: a row whose bytes are through still counts until its commit lands, because that is
	// what the server (and every peer's takeover pass) still calls a transfer.
	#marked: Set<string> = new Set();
	// Rows cancelled while an admission request for them was on the wire - the one moment a
	// cancel reaches a row through none of the sets above: it has left the backlog and has not
	// been counted into the window yet. The answer reads this before it acts on the row and
	// spends the record doing so; a row legitimately handed over again spends it too
	// ({@see #startItems}), or the memory of one cancel would refuse every later transfer of it.
	#cancelled: Set<string> = new Set();

	constructor(options: UploadTransportOptions = {})
	{
		this.#random = options.random ?? Math.random;
		this.#now = options.now ?? ((): number => performance.now());
	}

	upload(items: ItemView[]): void
	{
		if (items.length === 0)
		{
			return;
		}

		this.#bindConnectivityListeners();
		// A10: re-send at widget start what an interrupted session left undelivered - both
		// transport reports and the commits of items whose bytes landed but whose answer did not.
		this.#flushPendingReports();
		this.#flushPendingCommits();
		// An item without a File waits for reselect (interrupted_needs_file, P3.T3).
		const transferable = items.filter((item) => item.localFile !== null);
		if (transferable.length > 0)
		{
			void this.#startItems(transferable);
		}
	}

	/**
	 * Byte-less re-commit of elements whose bytes are already in temp (SC-012). A row that
	 * failed AFTER its transfer - the parameter verdict of its commit above all - has nothing
	 * left to send: the server keeps TEMP_TOKEN through the requeue and reads it off the row
	 * itself, so all that is missing is the commit. This fires the very deferred commit
	 * #onComplete fires, minus the bytes: one updateItem, no uploader core, and no ownership
	 * CAS (the commit transition is not gated on the owner).
	 *
	 * Answers the ids that must be transferred after all - the ones whose commit the server
	 * refused over the temp behind it. The verdict is read from the display status of the
	 * answer: the general `error` bucket, where a temp collected by the uploader GC lands.
	 * That bucket is a little wider than this one reason (a failed commit, a missing queue,
	 * an owner mismatch share it), so a row may be transferred again where a second commit
	 * would have done - honest work for a rare case, and never repeated: the caller remembers
	 * what it was answered. A parameter refusal keeps a status of its own
	 * (error_bizproc_params) and is deliberately NOT in the bucket - re-sending those bytes
	 * is the very waste this path exists to end.
	 */
	async commitFromTemp(items: ItemView[]): Promise<string[]>
	{
		if (items.length === 0)
		{
			return [];
		}

		// The same start-up duties upload() performs: without them a session that never
		// transferred a byte has no 'online' listener, and a commit that finds no network
		// would sit in #pendingCommits with nothing left to flush it.
		this.#bindConnectivityListeners();
		this.#flushPendingReports();
		this.#flushPendingCommits();

		const needBytes: string[] = [];
		const waits: Array<Promise<void>> = [];
		items.forEach((item) => {
			if (!Type.isStringFilled(item.tempToken))
			{
				// No temp to commit from: only the bytes are left.
				needBytes.push(item.itemId);

				return;
			}

			const wait = this.#joinCommit(item.itemId, this.#buildCommit(item.itemId, item.tempToken))
				.then((committed) => {
					if (committed !== null && committed.displayStatus === DisplayStatus.Error)
					{
						needBytes.push(item.itemId);
					}
				});
			waits.push(wait);
		});
		// The batch is complete up-front, so it is flushed as one request (chunked) instead
		// of waiting the join window out - the window exists to gather commits that arrive
		// over time, and a byte-less re-commit has nothing more to gather.
		this.#fireCommitFlush();
		await Promise.all(waits);

		return needBytes;
	}

	/**
	 * Stops the transfer of the named elements (AC-080/088/089): the bytes stop moving now,
	 * and the rows leave the transport for good. Every cancel path calls it BEFORE its own
	 * request, so the cancel and the transfer never race - by the time the server is asked
	 * to cancel, nothing of this tab is still sending for those rows.
	 *
	 * That last sentence is only true while one row means one UploaderFile: {@see #stopBytes}
	 * reaches a transfer through the single item -> file link, and a row handed to the core
	 * twice would keep one of the two files sending. The invariant is kept where a row enters
	 * the core ({@see #carriedIds}, {@see #handToCore}), not here.
	 *
	 * Ids the transport never carried are accepted and cost nothing: a queue-wide cancel
	 * names the whole queue, of which this tab may hold a few rows or none at all.
	 *
	 * The admission window is opened at the end, as the reported failure and the landed commit
	 * open it: a cancel is the third way a row leaves this tab, and the only one ui.uploader.core
	 * says nothing about when the row was carried but not yet started.
	 */
	abortItems(itemIds: string[]): void
	{
		if (itemIds.length === 0)
		{
			return;
		}

		const dropped = new Set(itemIds);
		this.#backlog = this.#backlog.filter((itemId) => !dropped.has(itemId));
		this.#pendingMarks = this.#pendingMarks.filter((itemId) => !dropped.has(itemId));
		dropped.forEach((itemId) => this.#abortItem(itemId));
		this.#resumeCore();
		// Once, and after the whole batch: the slots the cancel freed are the backlog's now,
		// and a flush per row would turn the cancel of a batch into a request per row.
		this.#scheduleCommitFlush();
	}

	/**
	 * Stops everything this tab is carrying - the confirmed close of the whole widget
	 * (SC-015, AC-080). The set is taken from the transport itself rather than from the
	 * store: a row whose queue has already left the store may still hold an undelivered
	 * commit or report here, and the close is precisely when those stop having a place
	 * to land.
	 *
	 * The store is read for one thing all the same - the rows whose admission request is still
	 * on the wire, which the transport carries in no set at all until the answer lands and which
	 * the close would otherwise leave to start transferring into a widget that is gone.
	 */
	abortAll(): void
	{
		const carried = new Set<string>([
			...this.#backlog,
			...this.#pendingMarks,
			...this.#inFlight,
			...this.#marked,
			...this.#fileIdByItemId.keys(),
			...this.#joinedCommits.keys(),
			...this.#pendingCommits.keys(),
			...this.#pendingReports.keys(),
			...this.#escalationTimers.keys(),
		]);
		this.#backlog = [];
		this.#pendingMarks = [];
		// Nothing of this widget may start moving any more, and a row still waiting on its
		// admission answer is nowhere to be named - so every row the store holds is recorded
		// instead. The answers spend what they were waiting for, and a row queued again after
		// the close spends its own record ({@see #startItems}).
		useQueueStore().itemList.forEach((item) => this.#cancelled.add(item.itemId));
		carried.forEach((itemId) => this.#abortItem(itemId));
		// The core must not stay "running" with no file, or a file added after the close never starts.
		this.#resumeCore();
		// Nothing is left for a wave to re-send, and the widget it would have reported into
		// is going: an armed wait must not outlive it.
		this.#clearOnlineWave();
		this.#clearRateLimitRetry();
		// The ledger the in-flight flush was emptying is empty now, so the flag guards nothing
		// and would only make a reopened widget wait out a request of the closed one. The run is
		// closed with it: the abandoned flush answers into a widget that is gone, and its answer
		// may touch neither the guard nor the deferred pass of whatever comes after.
		this.#reportFlowGeneration += 1;
		this.#reportFlushInFlight = false;
		this.#reportFlushAgain = false;
	}

	/**
	 * Ends one element's transfer. The row is taken off every path that could still send
	 * something for it FIRST and only then are its bytes stopped: the core answers an abort
	 * synchronously, and an ordering the other way round would let that answer walk a row
	 * that is being cancelled back into the admission window.
	 *
	 * A joined commit is resolved as an undelivered one (null) - which is what it is, and
	 * the outcome no caller may read as a verdict; the terminal status of a cancelled row
	 * is the server's answer to the cancel request that follows.
	 *
	 * Ownership goes with the rest. The row is off this tab's transport for good here, so
	 * keeping it in the keepalive would have this tab swear it is still carrying a row it
	 * has just dropped - and if the cancel request never lands (network down, lifecycle
	 * rate limit), the server row stays owned and beating, no neighbour reclaims it as
	 * orphaned, and it sits there until the page is reloaded.
	 */
	#abortItem(itemId: string): void
	{
		this.#clearEscalation(itemId);
		this.#pendingCommits.delete(itemId);
		this.#pendingReports.delete(itemId);
		const joined = this.#joinedCommits.get(itemId);
		if (joined !== undefined)
		{
			this.#joinedCommits.delete(itemId);
			joined.resolvers.forEach((resolve) => resolve(null));
		}

		this.#inFlight.delete(itemId);
		this.#marked.delete(itemId);
		// The sets above hold a row only once its admission answer has been applied; while that
		// request is on the wire the row is in none of them, and this is the only trace the
		// cancel can leave for the answer to find.
		this.#cancelled.add(itemId);
		const store = useQueueStore();
		store.setItemWaitingForTransfer(itemId, false);
		store.setItemWaitingForNetwork(itemId, false);
		this.#stopBytes(itemId);
		this.#untrack(itemId);
		Ownership.untrack(itemId);
	}

	/**
	 * Stops the bytes at ui.uploader.core. BOTH calls are needed and neither replaces the
	 * other:
	 *
	 * `abort()` is the one that names the abort - it aborts the chunk XHR and the retry
	 * timer of the upload controller AND raises FILE_UPLOAD_ABORTED, the code #onError
	 * reads to tell a user cancel from a transport failure. `removeFile()` cannot raise it:
	 * it switches the file to INIT and drops the file's subscribers (REMOVE_COMPLETE)
	 * before aborting it, so both halves of that emit are already gone by then.
	 *
	 * `removeFile()` is what takes the dead file out of the core's list - a folder upload
	 * of hundreds of rows would otherwise leave every cancelled one behind, against the
	 * core's own file-count ceiling.
	 *
	 * removeFromServer: false for the same reason the resume path passes it - the
	 * half-written temp of the stopped transfer is the uploader GC's, and the server-side
	 * cancel that follows is what ends the element.
	 */
	#stopBytes(itemId: string): void
	{
		const uploader = this.#uploader;
		const fileId = this.#fileIdByItemId.get(itemId);
		const file = uploader === null || fileId === undefined ? null : uploader.getFile(fileId);
		if (uploader === null || file === null)
		{
			return;
		}

		file.abort();
		uploader.removeFile(file, { removeFromServer: false });
	}

	/**
	 * A committed video this tab still holds the bytes of sends its first frame, so the file
	 * gets a thumbnail without waiting for the conversion. A restored row has no local file and
	 * an answer without the disk file id names nothing to attach to - both are left to the
	 * server. Best effort: any failure is a warning, the commit is never touched.
	 */
	#sendVideoFrame(item: ItemView): void
	{
		const file = item.localFile;
		const diskObjectId = item.diskObjectId ?? null;
		if (
			item.displayStatus !== DisplayStatus.Success
			|| file === null
			|| !Type.isInteger(diskObjectId)
			|| diskObjectId <= 0
			|| this.#frameItemIds.has(item.itemId)
		)
		{
			return;
		}

		this.#frameItemIds.add(item.itemId);
		this.#loadModule()
			.then((core: UploaderCoreExports): Promise<ThumbnailExports> | null => {
				if (!core.isSupportedVideo(item.name, Type.isStringFilled(file.type) ? file.type : null))
				{
					return null;
				}

				return Runtime.loadExtension('disk.thumbnail') as unknown as Promise<ThumbnailExports>;
			})
			.then((thumbnail: ThumbnailExports | null): void => {
				void thumbnail?.VideoFrameSender.send(file, item.name, diskObjectId);
			})
			.catch((error: unknown): void => {
				// eslint-disable-next-line no-console
				console.warn('DockedUploader: the video frame was not sent', error);
			})
		;
	}

	/**
	 * Re-runs the scheduling of ui.uploader.core after a cancel batch or a finished file load.
	 *
	 * The core moves its queue on only when a file of its own completes or fails, it goes back to
	 * idle only there too, and start() is a no-op on an uploader that is not idle. Aborting a
	 * transferring row is such a failure, so the core at once starts the next PENDING files - and
	 * when the batch is a folder, those are its siblings, removed by the same batch a moment
	 * later. A removed file answers nothing, so the core is left "running" with free slots: a
	 * file still PENDING behind them is never started, and a file added afterwards (a neighbour
	 * queue whose admission answer lands after the cancel) is never started either, its start()
	 * being a no-op. stop() + start() is the public way back: start() runs the core's own
	 * scheduling for whatever is PENDING, and with nothing pending the core stays idle, so the
	 * next start() works. Neither call touches a transfer that is moving.
	 */
	#resumeCore(): void
	{
		const uploader = this.#uploader;
		if (uploader === null || uploader.getUploadingFileCount() >= uploader.getMaxParallelUploads())
		{
			return;
		}

		uploader.stop();
		uploader.start();
	}

	/**
	 * Gives back what a finished transfer still holds. The core never drops an
	 * UploaderFile on its own, and each one keeps the `File`, two live subscriptions and
	 * an unrevoked client preview URL (revoked on remove/destroy alone); the store keeps
	 * the same `File` on the row. A folder upload of a thousand elements would otherwise
	 * hold all thousand for the life of the page - the very ceiling the cancel path calls
	 * removeFile() against ({@see #stopBytes}).
	 *
	 * removeFromServer: false for the same reason the cancel path passes it - the temp is
	 * the server's now, and the commit that just landed is what owns its fate.
	 *
	 * The two are NOT given back together. The UploaderFile goes on every answered commit,
	 * `duplicate_conflict` and `failed` included: the core has finished that file and will
	 * never send a byte of it again, so a link left behind has {@see #handToCore} read the
	 * row as "already the core's" and its next transfer would never start. Every way forward
	 * from those two statuses is either a byte-less commit from temp, which needs no file at
	 * all, or a fresh transfer, which needs a fresh one.
	 *
	 * The local `File` goes only on success. Those same rows still have a way forward that
	 * ends in it (a Replace whose temp has expired falls back to reselect), and taking it
	 * away would send the user to pick the file again for a file the tab is still holding.
	 */
	#releaseTransferredFile(itemId: string, item: ItemView): void
	{
		const fileId = this.#fileIdByItemId.get(itemId);
		if (this.#uploader !== null && fileId !== undefined)
		{
			// By id, not by UploaderFile: the core resolves it itself, and the transport has
			// no reason to hold the object of a file it is giving back.
			this.#uploader.removeFile(fileId, { removeFromServer: false });
		}

		this.#untrack(itemId);
		if (item.displayStatus === DisplayStatus.Success)
		{
			useQueueStore().setItemFile(itemId, null);
		}
	}

	// Loads ui.uploader.core once and builds the single Uploader, caching the creation
	// promise so concurrent items share one extension load and one uploader instance (a
	// second instance would split the file list and leave #onOnline resuming only one).
	#ensureUploader(): Promise<Uploader>
	{
		if (this.#uploaderPromise === null)
		{
			this.#uploaderPromise = this.#createUploader();
		}

		return this.#uploaderPromise;
	}

	#loadModule(): Promise<UploaderCoreExports>
	{
		if (this.#modulePromise === null)
		{
			this.#modulePromise = Runtime.loadExtension('ui.uploader.core') as unknown as Promise<UploaderCoreExports>;
		}

		return this.#modulePromise;
	}

	async #createUploader(): Promise<Uploader>
	{
		const core = await this.#loadModule();
		const uploader = new core.Uploader({
			autoUpload: false,
			multiple: true,
			controller: TRANSPORT_CONTROLLER,
			controllerOptions: {},
			maxFileSize: Number.MAX_SAFE_INTEGER,
			// The queue row draws a static icon and reads no client preview, so every
			// preview the core builds is thrown away - and it builds one per image in its
			// own Worker (decode, resize, sharpen, JPEG encode), racing the transfer for
			// the CPU. The verdict is honoured by ImagePreviewFilter alone; nothing else
			// in the core reads it, which is why previews are refused with it and not with
			// treatImageAsFile, which would flip isImage() for every file of the queue.
			imagePreviewFilter: () => false,
			// A docked upload carries arbitrary Disk files, not pictures, so an image whose
			// bytes disagree with its extension and an image over 7000px must both degrade
			// to a plain file. Transport::getConfiguration() says exactly that on the server,
			// but that Configuration never reaches the browser (the core asks for it nowhere):
			// ImageSizeFilter reads both flags from these options alone, and without them it
			// refuses the file with IMAGE_TYPE_NOT_SUPPORTED / IMAGE_IS_TOO_BIG before a byte
			// moves. Their degradation branches set treatImageAsFile, so isImage() turns false
			// and a large enough file may pick the presigned controller; the server answers
			// PRESIGNED_UNSUPPORTED to everything CFile::isImage() accepts and the core then
			// delegates the transfer back to the ordinary controller on its own.
			ignoreUnknownImageTypes: true,
			treatOversizeImageAsFile: true,
		});
		uploader.subscribe(core.UploaderEvent.FILE_UPLOAD_START, (event: BaseEvent) => this.#onUploadStart(event));
		uploader.subscribe(core.UploaderEvent.FILE_UPLOAD_PROGRESS, (event: BaseEvent) => this.#onProgress(event));
		uploader.subscribe(core.UploaderEvent.FILE_UPLOAD_COMPLETE, (event: BaseEvent) => {
			void this.#onComplete(event);
		});
		uploader.subscribe(core.UploaderEvent.FILE_ERROR, (event: BaseEvent) => {
			void this.#onError(event);
		});
		// addFile() on a CLIENT file only BEGINS an async load; with autoUpload off the sync
		// start() right after it no-ops on a cold uploader, so the core is driven from here,
		// once the file is PENDING. A bare start() would itself be a no-op on a core the first
		// loaded file has already taken, holding every later one to a single open transfer
		// (№776779): the core's scheduling is re-run instead, which hands each loaded file a
		// free slot - and stands aside once CORE_PARALLEL_UPLOADS transfers are moving.
		uploader.subscribe(core.UploaderEvent.FILE_LOAD_COMPLETE, () => this.#resumeCore());
		this.#uploader = uploader;

		return uploader;
	}

	/**
	 * The start volley (CONTRACT-API-06 + the stage-3 admission window): one batched request
	 * per chunk takes ownership of the WHOLE batch and marks the first `initialAdmission`
	 * rows in flight. The rest are this tab's to transfer later - taken, so no neighbour
	 * claims them and their File is not stranded, but left `pending`, so the server is not
	 * told that a folder of 500 files is moving 500 files at once (AC-075/076 read that
	 * count, and so does every peer's takeover pass).
	 *
	 * A batch that fits the window behaves exactly as it did before the pacing existed: it
	 * is marked whole and there is no backlog to advance. A null outcome means this tab must
	 * not touch that row - it lost the CAS, the guarded transition was refused, or the
	 * request itself failed; the keepalive is then never left running.
	 *
	 * A row this tab is already carrying is dropped from the volley first ({@see #carriedIds}):
	 * every caller may name it twice over.
	 */
	async #startItems(items: ItemView[]): Promise<void>
	{
		// Handing a row over is the user asking for it: a retry, the restore of a stopped queue,
		// a second pick of the same folder. Whatever cancel the row carries is answered by that,
		// so its record is spent here - kept, it would refuse the very transfer just asked for.
		items.forEach((item) => this.#cancelled.delete(item.itemId));
		const carried = this.#carriedIds();
		const fresh = items.filter((item) => {
			if (carried.has(item.itemId))
			{
				return false;
			}

			carried.add(item.itemId);

			return true;
		});
		if (fresh.length === 0)
		{
			// The whole volley is this tab's already. Nothing to acquire - but the backlog it
			// sits in may have become admissible meanwhile (a retry that queued it again), and
			// a series that went quiet has no timer left to notice.
			this.#scheduleCommitFlush();

			return;
		}

		const store = useQueueStore();
		const admissionSize = Math.min(fresh.length, Thresholds.initialAdmission);
		// Raise the "waits its turn" flag on the ADMITTED rows BEFORE the acquire request,
		// not after addFile: the core runs at most CORE_PARALLEL_UPLOADS transfers at once,
		// and it is the answer to that request - applied inside the ownership feature - that
		// turns the rows `uploading`. Raising it later would leave a window in which a row is uploading
		// with the flag down - harmless on screen (no repaint happens inside one microtask
		// drain), but the a11y announcer is subscribed synchronously and would announce a
		// transfer that has not started. For a transfer that does start, FILE_UPLOAD_START
		// stays the only way out of the wait. A backlog row carries no flag at all: it stays
		// `queued`, and the flag is only ever read on an uploading row.
		fresh.slice(0, admissionSize).forEach((item) => store.setItemWaitingForTransfer(item.itemId, true));
		const outcomes = await Ownership.acquireForTransferBatch(fresh, admissionSize);
		const admitted: string[] = [];
		outcomes.forEach((owned, index) => {
			const itemId = fresh[index].itemId;
			// A row cancelled while the acquire was in flight is off this tab's transport
			// whatever the answer won for it: it takes no slot of the window and goes into no
			// backlog either - the backlog is the one way into the core this volley has that
			// {@see #handToCore} never sees.
			const cancelled = this.#dropCancelled(itemId);
			if (owned === null || cancelled)
			{
				// No transfer here means no wait for one either. The flag is owner-local, and
				// left raised on a row the WINNING tab is transferring it would hide that
				// row's progress (it is read whenever the row is uploading) with nothing left
				// to lower it - FILE_UPLOAD_START only ever fires in the tab that transfers.
				store.setItemWaitingForTransfer(itemId, false);

				return;
			}

			if (index < admissionSize)
			{
				admitted.push(itemId);

				return;
			}

			this.#backlog.push(itemId);
		});
		await this.#handToCore(admitted);
		// Every admitted row may have lost its CAS, leaving a full backlog and an idle core.
		this.#scheduleCommitFlush();
	}

	/**
	 * Hands the admitted rows to ui.uploader.core and starts it once for the whole group.
	 *
	 * Rows cancelled while their admission request was in flight are dropped here, before any of
	 * it: nothing of this tab may start moving for a row the user has called off, and the answer
	 * of that request is the last place that still knows it is about to.
	 *
	 * One row, one UploaderFile - the invariant the cancel path rests on ({@see #stopBytes}
	 * stops a row's transfer through a single item -> file link, so a second file behind the
	 * same row would go on sending bytes past the cancel, and its completion would commit an
	 * element the user has cancelled). {@see #carriedIds} keeps a row from being admitted
	 * twice, but the two admission paths cannot see each other while a mark request is in
	 * flight, so the last word is here: a row the core already holds is already handed over.
	 */
	async #handToCore(itemIds: string[]): Promise<void>
	{
		// The door a row cancelled mid-request would otherwise walk through: the check below,
		// on the row's own state, cannot see it - this method is what puts the row into #marked,
		// so it would be checking its own addition.
		const admitted = itemIds.filter((itemId) => !this.#dropCancelled(itemId));
		if (admitted.length === 0)
		{
			return;
		}

		// Counted against the admission window from here, before the core extension is even
		// loaded: every later trigger reads that count, and a row already promised to the
		// core must not open its slot a second time.
		admitted.forEach((itemId) => {
			this.#inFlight.add(itemId);
			this.#marked.add(itemId);
		});
		const uploader = await this.#loadCore();
		if (uploader === null)
		{
			await this.#failWithoutCore(admitted);

			return;
		}

		const store = useQueueStore();
		for (const itemId of admitted)
		{
			if (!this.#marked.has(itemId))
			{
				// The row left the transport while the core extension was loading - cancelled
				// here, or ended past this tab. Handing its File over now would start a
				// transfer nothing is left to stop.
				continue;
			}

			if (this.#fileIdByItemId.has(itemId))
			{
				continue; // already the core's: one row, one UploaderFile
			}

			const localFile = store.getItem(itemId)?.localFile ?? null;
			const uploaderFile = localFile === null ? null : uploader.addFile(localFile);
			if (uploaderFile === null || uploaderFile === undefined)
			{
				// The core refuses a file silently - no FILE_ERROR, no id to track (an ignored
				// OS name, a count ceiling, a prevented FILE_BEFORE_ADD). Nothing would ever
				// move this element again, so report it terminally: an unreported item keeps
				// its queue active forever and the widget hangs mid-progress.
				// eslint-disable-next-line no-await-in-loop
				await this.#reportTransportError(itemId, undefined, REFUSED_ERROR_CODE);

				continue;
			}

			this.#track(itemId, uploaderFile.getId());
		}
		uploader.start();
	}

	/**
	 * Takes a row cancelled mid-request out of the admission answer that has just arrived, and
	 * answers whether it did. The record is spent either way - the request it was left for is
	 * over, and no second answer is coming for it.
	 *
	 * The ownership goes back with it. The CAS behind that answer captured the row again
	 * (OwnershipManager judges every won row into the keepalive), on top of the release the
	 * cancel already made, and left beating it would have this tab swear it is carrying a row it
	 * dropped - the very state {@see #abortItem} untracks to avoid.
	 */
	#dropCancelled(itemId: string): boolean
	{
		if (!this.#cancelled.delete(itemId))
		{
			return false;
		}

		Ownership.untrack(itemId);

		return true;
	}

	/**
	 * The one load of ui.uploader.core, answered with null when it is not going to come. Both
	 * ways it can fail are the same failure here - a refused bundle rejects, an asset list that
	 * failed leaves the promise pending forever - and neither is retriable: main.core answers
	 * every later load of the extension from the promise it already settled (or never will),
	 * so the transport gives up for the visit and says so once.
	 */
	async #loadCore(): Promise<Uploader | null>
	{
		if (this.#coreUnavailable)
		{
			return null;
		}

		try
		{
			return await this.#withCoreLoadTimeout(this.#ensureUploader());
		}
		catch (error)
		{
			// What the failure is recognised by from the outside: the reason lives in this
			// object alone - the report carries the code and nothing else.
			console.error('DockedUploader: ui.uploader.core is unavailable', error);
			this.#coreUnavailable = true;
			this.#notifyCoreUnavailable();

			return null;
		}
	}

	// The deadline answers the CALLER; it cancels nothing, because main.core offers no way to
	// take a load back. A core that arrives late is simply never used - the rows it was meant
	// for have been reported by then.
	#withCoreLoadTimeout(load: Promise<Uploader>): Promise<Uploader>
	{
		let timer: ReturnType<typeof setTimeout> | null = null;

		const expiry = new Promise<Uploader>((resolve, reject) => {
			timer = setTimeout(
				() => reject(new Error('DockedUploader: ui.uploader.core did not arrive in time')),
				Thresholds.coreLoadTimeout,
			);
		});

		return Promise.race([load, expiry]).finally(() => {
			if (timer !== null)
			{
				clearTimeout(timer);
			}
		});
	}

	/**
	 * The admission whose bytes will never move. Every row of it is already `uploading` on the
	 * server and owned by this tab, so leaving it there is the worst outcome there is: the
	 * keepalive keeps the row alive past the stale-owner threshold, the admission window stays
	 * shut behind it and the queue can neither finish nor be closed. Each is therefore reported
	 * terminally through the very path a transfer failure takes - which also stops the keepalive
	 * (Ownership.untrack) and gives the user a row to retry. A row that left the transport
	 * meanwhile is skipped: its outcome belongs to the cancel that took it.
	 */
	async #failWithoutCore(itemIds: string[]): Promise<void>
	{
		// Before the reports: the flush each of them schedules would otherwise promote the
		// backlog and mark rows this transport cannot carry either.
		this.#releaseBacklog();
		const store = useQueueStore();
		for (const itemId of itemIds)
		{
			if (!this.#marked.has(itemId))
			{
				continue;
			}

			this.#marked.delete(itemId);
			store.setItemWaitingForTransfer(itemId, false);
			// eslint-disable-next-line no-await-in-loop
			await this.#reportTransportError(itemId, undefined, CORE_UNAVAILABLE_ERROR_CODE);
		}
	}

	// The mirror of #returnToBacklog: the rows waiting their turn are let go of instead of put
	// back. They stay owned and `pending` - the state a retry and the restore of the next page
	// load both expect to find them in - and failing them one admission window at a time would
	// buy a request per window to say the same thing.
	#releaseBacklog(): void
	{
		const store = useQueueStore();
		[...this.#backlog, ...this.#pendingMarks].forEach((itemId) => {
			store.setItemWaitingForTransfer(itemId, false);
		});
		this.#backlog = [];
		this.#pendingMarks = [];
	}

	// One notification a visit, said where the transport gives up: nothing will be transferred
	// in this tab until the page is reloaded, and the rows that are already reported say only
	// that their own upload failed. Spoken as well as shown - the balloon is no live region.
	#notifyCoreUnavailable(): void
	{
		const text = Loc.getMessage('DISK_DOCKED_UPLOADER_TRANSPORT_UNAVAILABLE') ?? '';
		NotificationCenter.notify({ content: text });
		A11yAnnouncer.announce(text, true);
	}

	/**
	 * Fills the admission window from the backlog: as many rows as ui.uploader.core has room
	 * for, in volley order. The filter is applied HERE, at the moment of admission, not when
	 * the row entered the backlog - by now it may have been cancelled, terminalized in
	 * another tab or lost its queue, and only its state right now can say.
	 *
	 * A row whose queue stopped taking work (a quota stop, a cancelled queue) is not admitted
	 * and not dropped either: it stays in the backlog, owned and `pending`, which is exactly
	 * the state a retry expects to find it in. A row that is gone for good leaves the backlog.
	 *
	 * The rows only queue their mark here; it reaches the server with the next commit flush.
	 */
	#promoteFromBacklog(): void
	{
		// The window is measured on the state the next request LEAVES BEHIND, not on the one
		// it finds: the commits waiting in the accumulator ride that same request and end
		// their rows' transfers in it, so they give their share of the window back here.
		// Measuring on core occupancy alone would over-admit by exactly the rows whose bytes
		// are through and whose commit has not gone out yet - and those are still transfers
		// as far as the server is concerned.
		//
		// The share is counted off the set #countMarked has ALREADY pruned: a row that left
		// `uploading` is dropped from the count there, and giving its share back on top of that
		// would open its slot a second time.
		const marked = this.#countMarked();
		const settling = [...this.#marked].filter((itemId) => this.#joinedCommits.has(itemId)).length;
		let room = Thresholds.initialAdmission - (marked - settling) - this.#pendingMarks.length;
		if (room <= 0 || this.#backlog.length === 0)
		{
			return;
		}

		const store = useQueueStore();
		const takingWork = this.#itemsOfQueuesTakingWork();
		const kept: string[] = [];
		this.#backlog.forEach((itemId) => {
			const item = store.getItem(itemId);
			if (item === undefined || item.localFile === null || item.displayStatus !== DisplayStatus.Queued)
			{
				return; // gone for good: cancelled, terminalized elsewhere, or its File is not here
			}

			if (room === 0 || !takingWork.has(itemId))
			{
				kept.push(itemId);

				return;
			}

			room -= 1;
			this.#pendingMarks.push(itemId);
			// The mark request is what turns the row `uploading`, so the wait goes up before
			// it leaves - exactly as the start volley raises it.
			store.setItemWaitingForTransfer(itemId, true);
		});
		this.#backlog = kept;
	}

	/**
	 * Ids whose queue still takes work. An element carries no queueId, so the queue of a row
	 * is only reachable the other way round - hence the whole set is resolved once per
	 * admission pass instead of per row.
	 *
	 * Two stored statuses take work, `pending` and `active`, and a freshly created queue is
	 * the FIRST of them: the server promotes it on the first transfer mark, and the first
	 * admission pass runs before any answer of that mark has come back (the change tail
	 * carries the queue status, but only from the request that moved it). Admitting `active`
	 * alone would therefore make the tail of a batch larger than the admission window wait on
	 * a delivery that is an improvement, not a condition of correctness (AC-065) - and if the
	 * admitted rows finish before the answer lands, nothing triggers this pass again and the
	 * tail hangs until the page is reloaded.
	 *
	 * The status read is the STORED one, never the displayed: the backend displays a queue with
	 * no transfer running and an element awaiting a decision as `requires_action`, and that
	 * composition gates nothing - one file's conflict or failure must not stop the rest of its
	 * queue (AC-022/048). Reading the display here would freeze the backlog in exactly the
	 * moment it has to be admitted, since "no transfer running" is both the condition of the
	 * composition and the reason this pass exists. A real stop for space is a stored status
	 * (`stopped_by_quota` / `requires_action`) and still holds the backlog, as do the two
	 * closed states.
	 */
	#itemsOfQueuesTakingWork(): Set<string>
	{
		const taking = new Set<string>();
		useQueueStore().queueList.forEach((queue: QueueView) => {
			if (QUEUE_STATUSES_TAKING_WORK.has(queue.status))
			{
				queue.itemIds.forEach((itemId) => taking.add(itemId));
			}
		});

		return taking;
	}

	// Rows ui.uploader.core is still carrying, and rows the server still calls a transfer.
	// Both are recomputed from the store on every read: a row can leave the transport without
	// the core saying a word (cancelled here or in another tab, reclaimed by a peer), and a
	// stale count would hold the admission window shut for good.
	#countInFlight(): number
	{
		return this.#pruneEnded(this.#inFlight);
	}

	#countMarked(): number
	{
		return this.#pruneEnded(this.#marked);
	}

	#pruneEnded(itemIds: Set<string>): number
	{
		const store = useQueueStore();
		[...itemIds].forEach((itemId) => {
			const item = store.getItem(itemId);
			if (item === undefined || item.displayStatus !== DisplayStatus.Uploading)
			{
				itemIds.delete(itemId);
			}
		});

		return itemIds.size;
	}

	/**
	 * Every row this tab is carrying right now: waiting in the backlog, promoted and waiting
	 * for its mark to reach the wire, or handed to ui.uploader.core.
	 *
	 * A volley may name the same row twice over, and nothing in the row itself says so: a
	 * backlog row is `queued` and still holds its File, which is exactly what every dispatcher
	 * routes to the transport ({@see QueueActions.#carryOn} on a retry, a queue restore and a
	 * BizProc release; ReselectFolder on a second pick of the same folder). Handed over twice
	 * it would be added to the core twice, and the two UploaderFiles behind one row break the
	 * cancel path: {@see #stopBytes} reaches a row's transfer through a single link, so the
	 * other one goes on sending bytes past the cancel.
	 *
	 * The in-flight sets are pruned first: they are the only members that can go stale (a row
	 * ended past the transport leaves no core event behind), and a stale entry would refuse
	 * the very row a retry has just legitimately queued again.
	 */
	#carriedIds(): Set<string>
	{
		this.#pruneEnded(this.#inFlight);
		this.#pruneEnded(this.#marked);

		return new Set([...this.#backlog, ...this.#pendingMarks, ...this.#inFlight, ...this.#marked]);
	}

	// The pipeline is about to run dry: the core is no longer saturated and the backlog still
	// has a row to fill it with. Waiting the join window out would idle the transport for the
	// rest of it, so the window is flushed now and the idle costs one round-trip at most.
	#isPipelineDraining(): boolean
	{
		if (this.#countInFlight() >= CORE_PARALLEL_UPLOADS)
		{
			return false;
		}

		this.#promoteFromBacklog();

		return this.#pendingMarks.length > 0;
	}

	// The admission request never landed: the rows go back to the head of the backlog, still
	// owned and still `pending`, and their wait comes down with them. A row already waiting
	// there is not put back a second time - one id, one place in the queue order.
	#returnToBacklog(itemIds: string[]): void
	{
		if (itemIds.length === 0)
		{
			return;
		}

		const store = useQueueStore();
		itemIds.forEach((itemId) => store.setItemWaitingForTransfer(itemId, false));
		const returned = [...new Set(itemIds)].filter((itemId) => !this.#backlog.includes(itemId));
		this.#backlog = [...returned, ...this.#backlog];
	}

	// The core reached this file and its bytes are moving now - the only precise signal of
	// a real transfer start (a server `uploading` only means the row is taken by this tab).
	#onUploadStart(event: BaseEvent): void
	{
		const { file } = event.getData() as { file: UploaderFile };
		const itemId = this.#itemFor(file);
		if (itemId !== null)
		{
			useQueueStore().setItemWaitingForTransfer(itemId, false);
		}
	}

	#onProgress(event: BaseEvent): void
	{
		const { file, progress } = event.getData() as { file: UploaderFile; progress: number };
		const itemId = this.#itemFor(file);
		if (itemId === null)
		{
			return;
		}

		// progress is a percent (0..100); the store tracks bytes.
		const percent = Type.isNumber(progress) ? progress : file.getProgress();
		useQueueStore().setItemProgress(itemId, Math.round(file.getSize() * (percent / 100)));
	}

	async #onComplete(event: BaseEvent): Promise<void>
	{
		const { file } = event.getData() as { file: UploaderFile };
		const itemId = this.#itemFor(file);
		if (itemId === null)
		{
			return;
		}

		const tempToken = file.getServerFileId();
		if (tempToken === null || String(tempToken).length === 0)
		{
			return;
		}

		const store = useQueueStore();
		// The bytes are through, so the byte-level wait and the deadline that was to end
		// it are over; a commit that does not land arms a deadline of its own. The core slot
		// is free too - the commit joined below decides the flush, and the admission rows of
		// the backlog ride it out ahead of that very commit.
		this.#inFlight.delete(itemId);
		store.setItemWaitingForNetwork(itemId, false);
		this.#clearEscalation(itemId);
		// Deferred commit (ALG-F2): the core does NOT commit; Disk fires updateItem, and
		// the answer already carries a terminal status (committed | failed | duplicate).
		await this.#deliverCommit(itemId, {
			...this.#buildCommit(itemId, String(tempToken)),
			trackStart: true,
		});
	}

	/**
	 * Builds the deferred commit of one element - the same one whether its bytes just
	 * arrived or have been sitting in temp since an earlier attempt (commitFromTemp).
	 *
	 * The collected BizProc parameters (P3.T4) ride the commit for the (storage, scenario)
	 * pair when present; the field is additive, and the signed flag is never sent (the
	 * server does not accept it and validates unconditionally). Absent -> the server
	 * enforcement fails the item with error_bizproc_params if the workflow needs them.
	 *
	 * BOTH members of the pair are read off the ELEMENT. The scenario is not fixed to `create`
	 * (SC-012 #1): a version element (a resolved replace re-committed through the byte-less
	 * retry) commits the Edit-event autostart, so its parameters live under the `edit` pair,
	 * and reading the create set here would re-fail an edit row for the very reason it was
	 * retried. The storage is the element's own: the widget context holds a single storage per
	 * tab and any folder.list instance overwrites it, so a queue put in a group-disk slider
	 * would otherwise commit with the personal-disk set the moment the user touched the page
	 * behind it. It comes from the contract when the server named one (a restored element
	 * included), else from the enqueue stamp; the widget context stands in only when neither
	 * did - an older server, or a target that had already vanished at enqueue.
	 */
	#buildCommit(itemId: string, tempToken: string): PendingCommit
	{
		const store = useQueueStore();
		const item = store.getItem(itemId);
		const scenario = item === undefined ? bizProcScenario() : bizProcScenarioForItem(item);
		const storageId = item?.storageId ?? store.context.storageId;
		const collected = storageId === null ? null : BizProcParams.getCollected(storageId, scenario);

		return {
			tempToken,
			...(collected === null ? {} : { bizProcParameters: collected }),
		};
	}

	/**
	 * Delivers the deferred commit through the join window (CONTRACT-API-06) and answers
	 * the element the server drew, or null when the answer never arrived (the commit is
	 * then kept for the next flush - an outcome no caller may read as a verdict). A commit
	 * whose answer never arrives leaves the item in the worst spot there is - the bytes
	 * are in temp, the temp token exists in this tab alone and the row is uploading - so
	 * it is kept and re-sent on `online` and at widget start, exactly as an undelivered
	 * transport report is (A10). The client still invents no terminal status of its own:
	 * it re-sends until the server draws one, and the escalation deadline turns a commit
	 * that never lands into a reported transport failure the user can act on.
	 */
	#deliverCommit(itemId: string, commit: PendingCommit): Promise<ItemView | null>
	{
		const answer = this.#joinCommit(itemId, commit);
		this.#scheduleCommitFlush();

		return answer;
	}

	// Puts one commit into the join window. A second delivery for the same row replaces
	// the payload, and every caller gets the row's one outcome.
	#joinCommit(itemId: string, commit: PendingCommit): Promise<ItemView | null>
	{
		// The one door every commit of this tab goes through - fresh bytes, a byte-less
		// re-commit from temp, and the re-delivery of one whose answer never came. From here
		// until the server answers, the token exists in this tab alone, and a tab that closes
		// in that gap has to carry it on its release or the element comes back asking for a
		// file whose bytes are already in temp {@see OwnershipManager.noteTempToken}.
		Ownership.noteTempToken(itemId, commit.tempToken);

		return new Promise((resolve) => {
			const joined = this.#joinedCommits.get(itemId);
			if (joined === undefined)
			{
				this.#joinedCommits.set(itemId, { commit, resolvers: [resolve] });
			}
			else
			{
				joined.commit = { ...commit, trackStart: joined.commit.trackStart || commit.trackStart };
				joined.resolvers.push(resolve);
			}
		});
	}

	/**
	 * The join-window scheduler. A cold window (timer null) flushes at once - the leading
	 * flush, so a single upload commits instantly - and arms the window for the commits of
	 * a series to gather in. While commits keep coming the window flushes and re-arms on
	 * every elapse; an elapse over an empty set closes the series, leaving the next commit
	 * leading again. A full packet flushes early and restarts the window. The commits of a
	 * folder-pace series (1-2 s apart) thus ride one request per window - the very shape
	 * the grid-refresh series scheduler expects (its quiet delay outlasts this window).
	 *
	 * A draining pipeline is the one reason to flush that has nothing to do with commits:
	 * the admission rows ride this window, and a core left with nothing to transfer must
	 * not wait it out. The check is also what promotes the backlog, so it is asked first.
	 */
	#scheduleCommitFlush(): void
	{
		const draining = this.#isPipelineDraining();
		if (this.#joinedCommits.size === 0 && this.#pendingMarks.length === 0)
		{
			return;
		}

		if (this.#commitWindowTimer === null || draining || this.#joinedCommits.size >= Thresholds.commitBatchSize)
		{
			this.#forceCommitFlush();
		}
	}

	#forceCommitFlush(): void
	{
		if (this.#commitWindowTimer !== null)
		{
			clearTimeout(this.#commitWindowTimer);
		}

		this.#armCommitWindow();
		this.#fireCommitFlush();
	}

	// Every flush is fired and forgotten - no caller of the four has an outcome to wait for.
	// The flush answers its own rows whatever happens ({@see #flushJoinedCommits}), so this is
	// the last resort: a rejection nobody handled would be the one way a packet could go
	// missing without leaving a word behind.
	#fireCommitFlush(): void
	{
		this.#flushJoinedCommits().catch((flushError) => {
			console.error('DockedUploader: the commit flush failed', flushError);
		});
	}

	#armCommitWindow(): void
	{
		this.#commitWindowTimer = setTimeout(() => this.#onCommitWindowElapsed(), Thresholds.commitJoinWindow);
	}

	#onCommitWindowElapsed(): void
	{
		// Every elapse re-reads the pipeline: a row terminalized past the transport (cancelled
		// here or in a neighbour tab) frees its slot without a single core event, and this is
		// where the backlog notices.
		this.#promoteFromBacklog();
		if (this.#joinedCommits.size === 0 && this.#pendingMarks.length === 0)
		{
			this.#commitWindowTimer = null; // the series went quiet: the next commit leads again

			return;
		}

		this.#armCommitWindow();
		this.#fireCommitFlush();
	}

	/**
	 * One batched updateItems per chunk of the joined commits, in join order, with the
	 * admission rows of this flush at the head of the FIRST request.
	 *
	 * The order inside that request keeps the queue from flickering: a flush that commits the
	 * last transfers of a series would end them all, and the server composes `requires_action`
	 * over a queue with no transfer running and elements still awaiting one. Admitting the
	 * next rows before ending the previous ones means the count never touches zero mid-upload -
	 * unless the backlog is genuinely empty or stopped, which is the one case where the queue
	 * SHOULD stop looking busy.
	 *
	 * The window is emptied into `unsent` before the first request, so from here on those rows
	 * exist in that list alone - and until a row is settled by an answer or put back into
	 * #pendingCommits, nothing else in the transport knows it exists. `unsent` is therefore
	 * kept as the ledger of what has NOT been handed to a chunk: anything a chunk still throws
	 * would otherwise take every chunk behind it along, leaving those rows `uploading` with
	 * their bytes in temp and their callers waiting for the life of the page.
	 */
	async #flushJoinedCommits(): Promise<void>
	{
		this.#promoteFromBacklog();
		const marks = this.#pendingMarks;
		this.#pendingMarks = [];
		const commits = [...this.#joinedCommits.entries()];
		this.#joinedCommits.clear();
		if (marks.length === 0 && commits.length === 0)
		{
			return;
		}

		const head = commits.splice(0, Math.max(Thresholds.commitBatchSize - marks.length, 0));
		const unsent: CommitChunk[] = [{ markIds: marks, entries: head }];
		chunkList(commits, Thresholds.commitBatchSize).forEach((chunk) => {
			unsent.push({ markIds: [], entries: chunk });
		});

		while (unsent.length > 0)
		{
			try
			{
				// eslint-disable-next-line no-await-in-loop
				await this.#sendCommitChunk(unsent[0].markIds, unsent[0].entries);
			}
			catch (chunkError)
			{
				// #sendCommitChunk answers its own chunk; only a failure BEFORE its request can
				// still reach here, and then nothing of the ledger has been settled at all.
				console.error('DockedUploader: a commit chunk was not sent', chunkError);
				unsent.forEach((chunk) => this.#keepUndelivered(chunk.markIds, chunk.entries, ''));

				return;
			}

			unsent.shift();
		}
	}

	/**
	 * Hands a piece of a flush back undelivered - the one state a row that has left the join
	 * window is accounted for in. The commits return to #pendingCommits with a per-item retry
	 * armed, so the next forced flush (widget start, `online`) re-sends them, and every caller
	 * is answered null - an outcome none of them may read as a verdict. The admission rows go
	 * back to the head of the backlog, still owned and still `pending`.
	 *
	 * Rows the store no longer holds are not put back: their outcome belongs to whatever took
	 * them out of it.
	 */
	#keepUndelivered(markIds: string[], entries: Array<[string, JoinedCommit]>, code: string): void
	{
		const store = useQueueStore();
		this.#returnToBacklog(markIds.filter((itemId) => store.getItem(itemId) !== undefined));
		entries.forEach(([itemId, joined]) => {
			this.#pendingCommits.set(itemId, joined.commit);
			this.#armCommitRetry(itemId, code);
			joined.resolvers.forEach((resolve) => resolve(null));
		});
	}

	/**
	 * Sends one chunk - the admission rows first, then the commits - and applies its answer.
	 * The whole-request failure and the row-level error keep exactly the semantics the single
	 * delivery had: the commit goes to #pendingCommits and arms the per-item retry; a
	 * successful row runs the very actions the single answer ran, with the change tail
	 * applied once per envelope. An admission row that never landed goes back to the backlog.
	 *
	 * The chunk answers for itself and never throws once its request is made. Applying an
	 * answer runs through the store, the grid refresh and the ownership feature, and anything
	 * they raise - a malformed envelope above all (an updateItems answer without `results`
	 * arrives as a plain TypeError) - would otherwise strand every row the chunk has not
	 * settled yet: they left the join window before the request and this branch is the only
	 * place left that can keep them. `unsettled` is the ledger of exactly those rows.
	 */
	async #sendCommitChunk(markIds: string[], entries: Array<[string, JoinedCommit]>): Promise<void>
	{
		const store = useQueueStore();
		const marks = markIds
			.map((itemId) => store.getItem(itemId))
			.filter((item): item is ItemView => item !== undefined);
		const admission = Ownership.prepareTransferMarks(marks);
		const commitRows = entries.map(([itemId, joined]) => ({
			itemId,
			status: 'uploaded_to_temp',
			tempToken: joined.commit.tempToken,
			...(joined.commit.bizProcParameters === undefined
				? {}
				: { bizProcParameters: joined.commit.bizProcParameters }),
		}));
		const [error, result] = await QueueService.updateItems([...admission.rows, ...commitRows]);
		const returnedMarkIds = marks.map((item) => item.itemId);
		if (error !== null || result === null)
		{
			this.#keepUndelivered(returnedMarkIds, entries, error === null ? '' : error.code);

			return;
		}

		this.#rateLimitAttempts = 0;
		const unsettled = new Map(entries);
		let admissionApplied = false;
		try
		{
			this.#applyAdmission(marks, admission.apply(result.results.slice(0, admission.rows.length)));
			admissionApplied = true;
			const commitResults = result.results.slice(admission.rows.length);
			entries.forEach(([itemId, joined], index) => {
				this.#applyCommitRow(itemId, joined, commitResults[index]);
				unsettled.delete(itemId);
			});
			// The commits also ended (or advanced) the owning folder rows and may have raised
			// queue-level actions; the envelope carries both once for the whole chunk.
			store.applyQueueChange(result.change);
		}
		catch (applyError)
		{
			console.error('DockedUploader: the answer of a commit chunk could not be applied', applyError);
			this.#keepUndelivered(admissionApplied ? [] : returnedMarkIds, [...unsettled], '');
		}
	}

	// One commit answer applied: the terminal status the server drew, or - when the row carries
	// no usable answer at all - the same undelivered outcome the whole-request failure gives.
	#applyCommitRow(itemId: string, joined: JoinedCommit, row: UpdateItemsRowResult | undefined): void
	{
		if (row === undefined || row.error !== null || row.item === null)
		{
			this.#keepUndelivered([], [[itemId, joined]], row?.error?.code ?? '');

			return;
		}

		const store = useQueueStore();
		this.#pendingCommits.delete(itemId);
		this.#clearEscalation(itemId);
		store.setItemWaitingForNetwork(itemId, false);
		store.applyItem(row.item);
		// Terminal for this tab's transfer: stop the owner keepalive and drop any stored
		// FSA handle (the item is committed - it will never be reselected).
		Ownership.untrack(itemId);
		void FileHandleResume.forget(itemId);
		// Read before the release below: it gives the local file back on success.
		this.#sendVideoFrame(store.getItem(itemId) ?? row.item);
		this.#releaseTransferredFile(itemId, row.item);
		GridRefresh.onCommitted(row.item);
		const queueId = store.queueIdByItem[itemId];
		if (joined.commit.trackStart && queueId !== undefined && NAME_CHECKED_STATUSES.has(row.item.displayStatus))
		{
			StartUploadAnalytics.completeLive(queueId);
		}
		joined.resolvers.forEach((resolve) => resolve(row.item));
	}

	// The outcome of the admission rows: a row that landed `uploading` goes to the core, one
	// that did not is left where the server put it. Its wait comes down either way - the flag
	// is owner-local, and a row another tab is transferring must never carry ours.
	#applyAdmission(marks: ItemView[], outcomes: Array<ItemView | null>): void
	{
		const store = useQueueStore();
		const admitted: string[] = [];
		outcomes.forEach((owned, index) => {
			const itemId = marks[index].itemId;
			if (owned === null)
			{
				// A refused row never reaches the core door, so its cancel record is spent here
				// instead: the answer it was kept for has arrived, refusal and all.
				this.#dropCancelled(itemId);
				store.setItemWaitingForTransfer(itemId, false);

				return;
			}

			admitted.push(itemId);
		});
		void this.#handToCore(admitted);
	}

	// A commit answer that failed to arrive is no proof of a lost link - a 500 or a gateway
	// timeout reaches the client the same way - so the "waiting for network" presentation is
	// raised only for a real network state, by the same predicate #onError uses. Without it
	// the row simply stays in transfer while the re-delivery waits its chance. Either way the
	// same deadline gives the item a terminal exit, drawn as always by the server.
	#armCommitRetry(itemId: string, rawCode: string): void
	{
		if (TERMINAL_REFUSAL_CODES.has(rawCode))
		{
			// The server has already ended this row - cancelled here or in a neighbour tab,
			// committed, or gone. Re-sending its commit can only be refused the same way, and
			// the escalation behind the retry would report a transport failure for a transfer
			// that never failed. Its outcome is the server's and arrives with the cancel
			// answer or the next pull.
			this.#pendingCommits.delete(itemId);
			this.#clearEscalation(itemId);
			useQueueStore().setItemWaitingForNetwork(itemId, false);
			Ownership.untrack(itemId);

			return;
		}

		if (rawCode === RATE_LIMIT_ERROR_CODE)
		{
			// The commit is already back in #pendingCommits; the retry timer re-sends it.
			this.#clearEscalation(itemId);
			useQueueStore().setItemWaitingForNetwork(itemId, false);
			this.#scheduleRateLimitRetry();

			return;
		}

		if (this.#isNetworkLoss(rawCode))
		{
			this.#waitForNetwork(itemId);

			return;
		}

		this.#armEscalation(itemId, FALLBACK_ERROR_CODE);
	}

	// Every row of a refused request lands here, so an armed timer is joined, not doubled. A
	// success in between does not call the timer off: a flush over an empty ledger sends nothing.
	#scheduleRateLimitRetry(): void
	{
		if (this.#rateLimitRetryTimer !== null)
		{
			return;
		}

		const backoff = Math.min(
			Thresholds.rateLimitRetryMaxDelay,
			Thresholds.rateLimitRetryDelay * 2 ** this.#rateLimitAttempts,
		);
		const jitter = Math.floor(this.#random() * Thresholds.rateLimitRetryDelay);
		this.#rateLimitRetryTimer = setTimeout(() => {
			this.#rateLimitRetryTimer = null;
			this.#rateLimitAttempts += 1;
			this.#flushPendingCommits();
		}, backoff + jitter);
	}

	#clearRateLimitRetry(): void
	{
		if (this.#rateLimitRetryTimer !== null)
		{
			clearTimeout(this.#rateLimitRetryTimer);
			this.#rateLimitRetryTimer = null;
		}

		this.#rateLimitAttempts = 0;
	}

	// The forced flush points (widget start, online): the undelivered commits join the
	// window's set and everything gathered goes out at once - re-delivery has nothing to
	// wait for, and neither do rows a broken series left sitting in the window.
	#flushPendingCommits(): void
	{
		[...this.#pendingCommits.entries()].forEach(([itemId, commit]) => {
			void this.#joinCommit(itemId, commit);
		});
		this.#fireCommitFlush();
	}

	async #onError(event: BaseEvent): Promise<void>
	{
		const { file, error } = event.getData() as { file: UploaderFile; error?: UploaderError };
		const itemId = this.#itemFor(file);
		if (itemId === null)
		{
			return;
		}

		// The core is done with this file whichever way the error goes, so its slot is free;
		// a resume re-takes it through #restartTransfer.
		this.#inFlight.delete(itemId);
		this.#scheduleCommitFlush();
		const rawCode = this.#rawCode(error);
		if (ABORT_ERROR_CODES.has(rawCode))
		{
			return; // user cancel: state is driven by the cancel action (P3), not reported here
		}

		if (this.#isNetworkLoss(rawCode))
		{
			this.#waitForNetwork(itemId, error);

			return;
		}

		await this.#reportTransportError(itemId, error);
	}

	// AC-074: a network loss keeps the item uploading with a client-local "waiting"
	// sub-state and is NOT reported as a terminal error; only if the network stays down
	// past the escalation threshold does it fall through to the terminal branch.
	#waitForNetwork(itemId: string, error?: UploaderError): void
	{
		useQueueStore().setItemWaitingForNetwork(itemId, true);
		this.#armEscalation(itemId, this.#networkErrorCode(error));
	}

	/**
	 * The code the escalation of a NETWORK wait carries. The wait is only ever entered on an
	 * established loss of the link (both callers ask #isNetworkLoss first), but the failure
	 * behind it names a code only sometimes: a commit whose answer never arrived has no error
	 * object at all, and an offline browser raises plain failures with none. The generic
	 * fallback would be wrong there - the server classifies the reason by exactly this code
	 * (ERR-019), so a nameless one would tell a user whose link died that something else went
	 * wrong with their file.
	 */
	#networkErrorCode(error?: UploaderError): string
	{
		const code = this.#rawCode(error);

		return Type.isStringFilled(code) ? code : NETWORK_ERROR_CODE;
	}

	// The deadline an interrupted item lives on: if nothing resolves the wait within the
	// threshold (a resume, or a commit that finally lands, clears this timer), escalate to
	// a terminal transport error (AC-074). The code is kept because the decision taken when
	// the link returns may need it - an item that cannot be resumed is reported with the
	// very reason its wait started from.
	#armEscalation(itemId: string, code: string): void
	{
		if (this.#escalationTimers.has(itemId))
		{
			return;
		}

		this.#escalationCodes.set(itemId, code);
		this.#scheduleEscalation(itemId, code, this.#now() + Thresholds.offlineEscalationThreshold);
	}

	// Arms the timer that carries a deadline. `dueAt` is an absolute moment, so re-arming an
	// existing deadline can only move it where the caller says - never back to a full grace.
	#scheduleEscalation(itemId: string, code: string, dueAt: number): void
	{
		this.#escalationDueAt.set(itemId, dueAt);
		const timer = setTimeout(() => {
			this.#escalationTimers.delete(itemId);
			this.#escalationDueAt.delete(itemId);
			this.#escalationGrantedDelay.delete(itemId);
			void this.#reportTransportError(itemId, undefined, code);
		}, Math.max(0, dueAt - this.#now()));
		this.#escalationTimers.set(itemId, timer);
	}

	/**
	 * Ends one element as a reported transport failure - the third and last way a row leaves
	 * this tab's transport, beside the cancel ({@see #abortItem}) and the landed commit
	 * ({@see #releaseTransferredFile}).
	 *
	 * Like both of those it gives the UploaderFile back. ui.uploader.core parks a failed file
	 * in UPLOAD_FAILED and has no way out of it (see {@see #resumeWaitingItem}), so a link
	 * kept here would outlive the row's transfer: the retry the user is offered would find
	 * {@see #handToCore} reading the row as "already the core's", its File would never be
	 * handed over again, and the element would sit `uploading` with nothing moving for the
	 * rest of the page's life. The dead file leaves the core's list with it, against the
	 * file-count ceiling a folder upload of hundreds of failures would otherwise walk into.
	 */
	async #reportTransportError(itemId: string, error?: UploaderError, precomputedCode?: string): Promise<void>
	{
		this.#clearEscalation(itemId);
		const store = useQueueStore();
		const queueId = store.queueIdByItem[itemId];
		if (queueId !== undefined && !this.#pendingCommits.has(itemId) && !this.#cancelled.has(itemId))
		{
			StartUploadAnalytics.completeLive(queueId);
		}
		// The element is handed over to the server's verdict: a commit this tab was still
		// trying to place is given up with it, or every later flush would re-send a commit
		// for a row the server has already ended.
		this.#pendingCommits.delete(itemId);
		this.#inFlight.delete(itemId);
		// Before the server is told, as the cancel path does it: nothing of this tab may still
		// be sending for a row whose verdict is already being asked for.
		this.#stopBytes(itemId);
		this.#untrack(itemId);
		store.setItemWaitingForNetwork(itemId, false);
		await this.#deliverTransportError(itemId, precomputedCode ?? this.#errorCode(error));
		// The row is out of the transport for good - including the escalation route, which
		// reaches here on a timer with no core event behind it: the slot it held is now the
		// backlog's.
		this.#scheduleCommitFlush();
	}

	// F1: the code MUST be a non-empty string. An empty/undefined code would serialize
	// to nothing (BX.ajax), the param would arrive null, the terminal transition would
	// not happen and the item would silently hang in `uploading`.
	#errorCode(error?: UploaderError): string
	{
		const code = this.#rawCode(error);

		return Type.isStringFilled(code) ? code : FALLBACK_ERROR_CODE;
	}

	async #deliverTransportError(itemId: string, code: string): Promise<void>
	{
		const [error, result] = await QueueService.updateItem({ itemId, transportError: { code } });
		if (error !== null || result === null)
		{
			if (error !== null && TERMINAL_REFUSAL_CODES.has(error.code))
			{
				// Not a delivery that failed but a report with nowhere to land: the row the
				// server is being told about is already ended. Keeping it would re-send this
				// report on every 'online' and at every widget start for the rest of the
				// session, and the answer would never change.
				this.#pendingReports.delete(itemId);
				Ownership.untrack(itemId);

				return;
			}

			// A10: the report is itself a network call, made exactly when the network is
			// gone - queue it and re-send on 'online' and at widget start.
			this.#pendingReports.set(itemId, code);

			return;
		}

		this.#pendingReports.delete(itemId);
		// Terminal transport failure delivered: the owner keepalive for this item stops.
		Ownership.untrack(itemId);
		const store = useQueueStore();
		store.applyItem(result.item);
		store.applyQueueChange(result.change);
	}

	/**
	 * Re-delivers every report a dead link left undelivered (A10), as ONE batched request per
	 * chunk. It was the last mass path of the feature still spending a request per row,
	 * and it ran exactly where that costs most: in the wave of an `online` event, beside the
	 * commits and the restarted transfers. The batched surface takes `transportError` row by
	 * row with the guards of the single form (ItemMutationApplier), so nothing about a report
	 * changes but the envelope it travels in.
	 *
	 * Fired and forgotten, like the commit flush: no caller of the three has an outcome to
	 * wait for, and every row is settled by the chunk that carries it.
	 */
	#flushPendingReports(): void
	{
		if (this.#pendingReports.size === 0)
		{
			return;
		}

		if (this.#reportFlushInFlight)
		{
			// A flush is on the wire, and the ledger it is emptying is the same one this call came
			// for: sending now would put every row the first flush is still waiting for on the wire
			// a second time. The pass that follows it picks up whatever is left.
			//
			// The trade this makes, named so it is not rediscovered: duplication becomes waiting. The
			// queue action sets no timeout of its own, so a request the network leaves hanging holds
			// every later call to this one deferred pass for as long as the browser keeps it open.
			// Nothing starves - the request ends and the pass follows - and the close clears the flag
			// with the ledger {@see abortAll}, so a reopened widget never inherits the wait.
			this.#reportFlushAgain = true;

			return;
		}

		this.#reportFlushInFlight = true;
		void this.#runReportFlush(this.#reportFlowGeneration);
	}

	/**
	 * One flush of the ledger, and then a pass for whatever asked for one while it was on the
	 * wire. The flag falls before that pass, so the pass is an ordinary flush, not a nested one.
	 *
	 * Both of those only happen for the run this flush belongs to. A widget closed mid-flush
	 * abandons it {@see abortAll}, and an abandoned answer must not lift the guard of a flush
	 * the reopened widget has since started, nor spend its deferred pass.
	 */
	async #runReportFlush(generation: number): Promise<void>
	{
		try
		{
			await this.#flushReportChunks([...this.#pendingReports.entries()]);
		}
		catch (flushError)
		{
			console.error('DockedUploader: the transport report flush failed', flushError);
		}
		finally
		{
			if (generation === this.#reportFlowGeneration)
			{
				this.#reportFlushInFlight = false;
			}
		}

		if (generation === this.#reportFlowGeneration && this.#reportFlushAgain)
		{
			this.#reportFlushAgain = false;
			this.#flushPendingReports();
		}
	}

	// The chunks go one after another, as every other batched path of the feature sends them:
	// a volley of parallel requests is the very thing the wave is being spread out to avoid.
	async #flushReportChunks(entries: Array<[string, string]>): Promise<void>
	{
		for (const chunk of chunkList(entries, OwnershipThresholds.serverBatchSize))
		{
			// eslint-disable-next-line no-await-in-loop
			await this.#sendReportChunk(chunk);
		}
	}

	/**
	 * One batched request of undelivered reports, its answer applied row by row.
	 *
	 * A row is judged on its own verdict: a refusal no re-send can turn drops the report, any
	 * other outcome leaves it queued for the next wave, and neither decides anything for the
	 * rows beside it. A whole request that never arrived leaves the entire chunk queued -
	 * which is what it already is.
	 *
	 * Nothing is ever put BACK into the ledger here. A report is taken out of it by one thing
	 * only - the row leaving this tab's transport ({@see #abortItem}) - and a cancel that lands
	 * while this request is in flight must not be undone by its answer: the user called that
	 * row off, and its verdict is the cancel's to draw.
	 */
	async #sendReportChunk(entries: Array<[string, string]>): Promise<void>
	{
		const [error, result] = await QueueService.updateItems(
			entries.map(([itemId, code]) => ({ itemId, transportError: { code } })),
		);
		if (error !== null || result === null)
		{
			entries.forEach(([itemId]) => this.#dropUnlandableReport(itemId, error === null ? '' : error.code));

			return;
		}

		const store = useQueueStore();
		entries.forEach(([itemId], index) => {
			const row = result.results[index];
			if (row === undefined || row.error !== null || row.item === null)
			{
				this.#dropUnlandableReport(itemId, row?.error?.code ?? '');

				return;
			}

			this.#settleDeliveredReport(itemId);
			store.applyItem(row.item);
		});
		// The reports ended their rows, so the folders that own them moved: the envelope carries
		// that once for the whole chunk.
		store.applyQueueChange(result.change);
	}

	// A report with nowhere to land: the row the server is being told about is already ended.
	// Keeping it would re-send this report on every wave and at every widget start for the rest
	// of the session, and the answer would never change. Any other refusal is a delivery that
	// failed, and the report simply stays queued.
	#dropUnlandableReport(itemId: string, code: string): void
	{
		if (TERMINAL_REFUSAL_CODES.has(code))
		{
			this.#settleDeliveredReport(itemId);
		}
	}

	// The row is off this tab's transport: the report is spent and the owner keepalive stops.
	#settleDeliveredReport(itemId: string): void
	{
		this.#pendingReports.delete(itemId);
		Ownership.untrack(itemId);
	}

	#bindConnectivityListeners(): void
	{
		if (this.#onlineBound)
		{
			return;
		}

		this.#onlineBound = true;
		// Bound once and never unbound, so they outlive a closed widget. Deliberate: the transport
		// is a singleton the page reopens the widget on, and a wave that fires after a close finds
		// every ledger emptied by abortAll - it flushes nothing, resumes nothing and starts nothing
		// on a core with no files. Unbinding them would buy the same outcome at the cost of a
		// rebind path only the close exercises.
		Event.bind(window, 'online', () => this.#onOnline());
		// The other half of the pair: a wave that was armed for a link which has gone again
		// has nothing to re-send to, and running it would spend the re-delivery of every
		// undelivered row on a link that is down. The next `online` arms a new one.
		Event.bind(window, 'offline', () => this.#clearOnlineWave());
	}

	/**
	 * The link is back. The re-send does NOT ride this event: the browser raises it on
	 * every client of a portal at practically the same moment, and each client answering at
	 * once re-sent its undelivered commits and reports and restarted both byte streams
	 * together - a peak above the settled load, aimed at a portal that has only just come
	 * back up. Each client therefore draws a wait of its own in [0, onlineResumeJitter) and
	 * the wave runs at the end of it.
	 *
	 * One wave at a time: a second `online` during the wait joins the one already armed
	 * rather than doubling it, which is what a link that flaps produces.
	 *
	 * The wait is the client's own hesitation, never the user's: an explicit retry, a restore
	 * or a fresh enqueue flushes through {@see upload} / {@see commitFromTemp} at once, as
	 * they always did.
	 */
	#onOnline(): void
	{
		if (this.#onlineWaveTimer !== null)
		{
			return;
		}

		const delay = Math.floor(this.#random() * Thresholds.onlineResumeJitter);
		this.#postponeEscalations(delay);
		this.#onlineWaveTimer = setTimeout(() => {
			this.#onlineWaveTimer = null;
			// The wait the deadlines were moved for has happened, so it is spent and not owed back.
			this.#escalationGrantedDelay.clear();
			this.#runOnlineWave();
		}, delay);
	}

	#clearOnlineWave(): void
	{
		if (this.#onlineWaveTimer === null)
		{
			return;
		}

		clearTimeout(this.#onlineWaveTimer);
		this.#onlineWaveTimer = null;
		this.#takeBackWaveGrant();
	}

	/**
	 * Gives back what a wave that never ran was granted.
	 *
	 * The deadlines were moved because this client was about to resume those rows and was
	 * holding itself back. A wave called off resumed nothing: the link is down again and the
	 * rows are waiting on IT, which is exactly what the grace measures. Left in place the grant
	 * would be an extension bought by a wave that never happened, and a link that flaps would
	 * buy one on every flap.
	 *
	 * Only a deadline the wave really moved is shortened. A row can finish and be armed anew
	 * INSIDE the window of an armed wave - the core carries its bytes through, the answer to
	 * its commit is then lost and the wait begins again - and that fresh grace was never the
	 * wave's to hold back. Taking a wait off it would report a transport failure before the
	 * row had its minute. The record is dropped wherever a deadline ends or is armed again, so
	 * a row like that simply has nothing here to give back.
	 */
	#takeBackWaveGrant(): void
	{
		const granted = [...this.#escalationGrantedDelay.entries()];
		this.#escalationGrantedDelay.clear();
		granted.forEach(([itemId, delay]) => {
			const timer = this.#escalationTimers.get(itemId);
			const dueAt = this.#escalationDueAt.get(itemId);
			if (timer === undefined || dueAt === undefined)
			{
				return; // the row ended while the wave was armed; its deadline went with it
			}

			clearTimeout(timer);
			const code = this.#escalationCodes.get(itemId) ?? FALLBACK_ERROR_CODE;
			this.#scheduleEscalation(itemId, code, dueAt - delay);
		});
	}

	/**
	 * Moves the deadlines of the rows the wave is about to resume later by exactly the wait this
	 * client has drawn for itself - not by a grace.
	 *
	 * The escalation grace measures a link that is DOWN (AC-074): a row is given
	 * offlineEscalationThreshold to see its network come back, and is reported as a terminal
	 * transport failure if it does not. While a wave is held back the link is already back and
	 * the row is waiting on US - so a deadline left where it was would end, as a failure the
	 * user has to retry by hand, a transfer this client is about to resume itself.
	 *
	 * It moves the deadline and does NOT re-arm the grace. The two differ by whatever the row
	 * has already waited, and re-arming would hand that back: a row 59 seconds into a 60 second
	 * grace would start the whole minute again. One armed wave may move a deadline by its own
	 * wait and by no more than that - at most onlineResumeJitter. Over a SERIES of waves what
	 * accumulates is the time this client really spent holding the row back: a wave that ran
	 * keeps its wait, a wave that was called off gives it back {@see #takeBackWaveGrant}. That
	 * is a sum with no fixed ceiling, and deliberately so - the row was genuinely held every
	 * time - but it is paid for in waves that actually resumed something, which a grace per
	 * flap was not: that would leave a row with no terminal verdict at all while the flapping
	 * lasts - no error, no retry offered, and a transfer shown as running for as long as it
	 * goes on.
	 *
	 * Records on each row what it was granted, which is what a wave that never runs gives back
	 * {@see #takeBackWaveGrant}. A row armed after the move - or armed anew inside the window -
	 * carries no record, and taking a wait off it would cut its grace short.
	 */
	#postponeEscalations(delay: number): void
	{
		[...this.#escalationTimers.entries()].forEach(([itemId, timer]) => {
			clearTimeout(timer);
			const code = this.#escalationCodes.get(itemId) ?? FALLBACK_ERROR_CODE;
			const dueAt = (this.#escalationDueAt.get(itemId) ?? this.#now()) + delay;
			this.#scheduleEscalation(itemId, code, dueAt);
			this.#escalationGrantedDelay.set(itemId, delay);
		});
	}

	#runOnlineWave(): void
	{
		this.#flushPendingReports();
		this.#flushPendingCommits();
		// ERR-019/AC-074/AC-075: the wait ends with a real resume or with an honest hand-back -
		// never with a cleared flag alone. Clearing the flag and the deadline without resuming
		// anything is the one outcome that leaves the row uploading forever: no error, no retry,
		// no way out, and a queue that never finishes (so the widget cannot even be closed).
		// Every waiting item is therefore decided on its own.
		[...this.#escalationTimers.keys()].forEach((itemId) => this.#resumeWaitingItem(itemId));
		// Files the core never got to (queued behind the one that failed) are still PENDING -
		// this is what carries them on.
		this.#uploader?.start();
	}

	/**
	 * Ends one item's wait. ui.uploader.core reports a network failure only once its own
	 * chunk retries are spent, so by now the file sits in UPLOAD_FAILED - and the core has
	 * no way back from there: start() takes PENDING files only, upload() on a failed file
	 * answers with the same error again, and the file's own resume/retry are unimplemented.
	 * The transfer is therefore resumed by handing the very same File to the core anew.
	 */
	#resumeWaitingItem(itemId: string): void
	{
		if (this.#pendingCommits.has(itemId))
		{
			return; // its bytes are already in temp - the commit flush above is its resume
		}

		if (this.#restartTransfer(itemId))
		{
			this.#clearEscalation(itemId);
			useQueueStore().setItemWaitingForNetwork(itemId, false);

			return;
		}

		// Nothing left to transfer with (the File is gone): hand the element back to the user
		// as a reported failure - carrying the reason its wait began with - so the queue ends
		// and the row offers `retry` instead of hanging in uploading forever.
		void this.#reportTransportError(itemId, undefined, this.#escalationCodes.get(itemId));
	}

	// Hands the item's File to the core again and re-links it. Only public core API is used:
	// the failed file is dropped from the file list and a fresh one takes its place.
	#restartTransfer(itemId: string): boolean
	{
		const uploader = this.#uploader;
		const fileId = this.#fileIdByItemId.get(itemId);
		const file = uploader === null || fileId === undefined ? null : uploader.getFile(fileId);
		if (uploader === null || file === null)
		{
			return false;
		}

		if (!file.isUploadFailed())
		{
			return true; // still alive in the core - the start() in #onOnline carries it on
		}

		const localFile = useQueueStore().getItem(itemId)?.localFile ?? null;
		if (localFile === null)
		{
			return false;
		}

		// removeFromServer: false - the half-written temp file of the broken session is left
		// to the uploader's own GC; nothing points at it once the item is re-added, and the
		// removal request would be one more call on a link that just came back.
		uploader.removeFile(file, { removeFromServer: false });
		this.#untrack(itemId);

		const restarted = uploader.addFile(localFile);
		if (restarted === null || restarted === undefined)
		{
			return false;
		}

		this.#track(itemId, restarted.getId());
		// The row is back in the core, so it takes a slot again. The resume bypasses the
		// admission window: the row was admitted long ago and never left `uploading`.
		this.#inFlight.add(itemId);
		const store = useQueueStore();
		// The core keeps no resume point, so the transfer genuinely starts over: keeping the
		// bytes of the broken session on screen would be a second untruth on the same row.
		store.setItemProgress(itemId, 0);
		// It waits its turn in the core again; only FILE_UPLOAD_START ends that.
		store.setItemWaitingForTransfer(itemId, true);

		return true;
	}

	// The two directions of the file <-> item link: core events arrive by file id, a resume
	// starts from the item id.
	#track(itemId: string, fileId: string): void
	{
		this.#itemIdByFileId.set(fileId, itemId);
		this.#fileIdByItemId.set(itemId, fileId);
	}

	#untrack(itemId: string): void
	{
		const fileId = this.#fileIdByItemId.get(itemId);
		if (fileId !== undefined)
		{
			this.#itemIdByFileId.delete(fileId);
			this.#fileIdByItemId.delete(itemId);
		}
	}

	#clearEscalation(itemId: string): void
	{
		this.#escalationCodes.delete(itemId);
		this.#escalationDueAt.delete(itemId);
		// The deadline ends here, so whatever an armed wave had moved it by ends with it: a grace
		// armed after this point is new, and no wave has held it back.
		this.#escalationGrantedDelay.delete(itemId);
		const timer = this.#escalationTimers.get(itemId);
		if (timer !== undefined)
		{
			clearTimeout(timer);
			this.#escalationTimers.delete(itemId);
		}
	}

	#rawCode(error?: UploaderError): string
	{
		return error !== undefined && Type.isFunction(error.getCode) ? (error.getCode() ?? '') : '';
	}

	// Network loss keeps the item uploading and waiting (AC-074). It is signalled by the
	// uploader's NETWORK_ERROR code (a mid-session drop keeps navigator.onLine true) or a
	// full offline state - either way it is not a terminal failure yet.
	#isNetworkLoss(rawCode: string): boolean
	{
		return rawCode === NETWORK_ERROR_CODE || this.#isOffline();
	}

	#isOffline(): boolean
	{
		return Type.isObject(window.navigator) && window.navigator.onLine === false;
	}

	#itemFor(file: UploaderFile): string | null
	{
		return this.#itemIdByFileId.get(file.getId()) ?? null;
	}
}

export const UploadTransport = new UploadTransportManager();
