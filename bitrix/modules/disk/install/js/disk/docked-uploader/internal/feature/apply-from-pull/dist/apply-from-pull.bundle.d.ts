/* eslint-disable */
/**
 * EVENT-01 payload: a queue status transition plus the changed elements (subset of
 * DTO-01) and the queue action list recomputed with them. changedItems carries the
 * folder-items whose aggregate the change moved alongside the leaves themselves.
 */
type QueuePullPayload = {
	queueId: string;
	queueStatus: string;
	queueDisplayStatus?: string;
	changedItems: BX.Disk.DockedUploaderInternal.Infrastructure.Service.ItemDto[];
	queueActions?: string[];
	queueQuota?: BX.Disk.DockedUploaderInternal.QueueQuota;
};

declare namespace BX.Disk.DockedUploaderInternal.Feature {
	/**
	 * Pull synchronizer (P4.T1): applies a server-confirmed queue transition to the store
	 * WITHOUT optimism (the data is already the server's truth, so there is nothing to roll
	 * back). It updates the changed elements' displayStatus / availableActions / aggregates
	 * and the queue status, which clears a "hanging uploading" left in a non-owner tab after
	 * another tab committed.
	 *
	 * It only touches elements the tab already holds: pull carries transitions, not whole
	 * new queues, so a brand-new queue from another tab converges on the next restore rather
	 * than being half-materialized here. A transition into `committed` additionally triggers
	 * grid-refresh (P2.T5), exactly as a local commit would.
	 */
	class ApplyFromPull {
		static apply(payload: QueuePullPayload): void;
	}
}
