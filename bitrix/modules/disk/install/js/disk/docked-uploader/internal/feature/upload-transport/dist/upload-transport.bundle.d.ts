/* eslint-disable */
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
type UploadTransportOptions = {
	random?: () => number;
	now?: () => number;
};

declare namespace BX.Disk.DockedUploaderInternal.Feature {
	const UploadTransport: UploadTransportManager;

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
	class UploadTransportManager {
		constructor(options?: UploadTransportOptions);
		upload(items: BX.Disk.DockedUploaderInternal.ItemView[]): void;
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
		commitFromTemp(items: BX.Disk.DockedUploaderInternal.ItemView[]): Promise<string[]>;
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
		abortItems(itemIds: string[]): void;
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
		abortAll(): void;
	}
}
