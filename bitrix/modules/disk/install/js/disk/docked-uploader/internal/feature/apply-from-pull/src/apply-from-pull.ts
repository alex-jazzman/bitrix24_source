import { Type } from 'main.core';

import { DisplayStatus, QueueDisplayStatus } from 'disk.docked-uploader.internal.const.status';
import { useQueueStore, type QueueQuota } from 'disk.docked-uploader.internal.model';
import { mapItemDtoToModel, type ItemDto } from 'disk.docked-uploader.internal.infrastructure.service.queue-service';
import { GridRefresh } from 'disk.docked-uploader.internal.feature.grid-refresh';
import { MountSingleton } from 'disk.docked-uploader.internal.feature.mount-singleton';
import { StartUploadAnalytics } from 'disk.docked-uploader.internal.feature.analytics';

/**
 * EVENT-01 payload: a queue status transition plus the changed elements (subset of
 * DTO-01) and the queue action list recomputed with them. changedItems carries the
 * folder-items whose aggregate the change moved alongside the leaves themselves.
 */
export type QueuePullPayload = {
	queueId: string;
	// The STORED status the transition left the queue in.
	queueStatus: string;
	// The same queue as it is DISPLAYED, composed by the backend at the moment of the emit
	// (DisplayStatusResolver::resolveQueueDisplayStatus). The server always sends it, so it
	// is optional here only for a server that predates the field: the fallback is the
	// stored status, which is what the composition returns outside pending/active anyway.
	queueDisplayStatus?: string;
	changedItems: ItemDto[];
	queueActions?: string[];
	// Quota classification the event delivers (the QueueDto pair, additive): the cloud/box
	// split and the code of the popup that sells the way out. Unkeyed - the event names its
	// single queue. The whole key is absent when the emitting command did not recompute the
	// classification, and from a server that does not send it yet.
	queueQuota?: QueueQuota;
};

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
export class ApplyFromPull
{
	static apply(payload: QueuePullPayload): void
	{
		// The graph can be loaded without being mounted: warmUp() brings it in on its own,
		// and the pull handler subscribes at load. There is no store to apply into then -
		// mount() is what creates the Pinia - and dropping the event costs nothing: the
		// mount that follows runs restore, which brings the whole queues the server holds,
		// while this event carries a transition of elements an unmounted tab cannot hold.
		if (!MountSingleton.isMounted())
		{
			return;
		}

		const store = useQueueStore();
		// The widget was closed elsewhere (DismissCommand emits the transition for every queue
		// it closed): the queue is over - its unfinished elements are cancelled and restore
		// excludes it - and `dismissed` is the one queue status the widget has no rendering for.
		// Applied like any other transition it would leave the section on screen for the rest of
		// the visit, summed up as a running upload over rows that all read "cancelled".
		if (payload.queueStatus === QueueDisplayStatus.Dismissed)
		{
			StartUploadAnalytics.forget(payload.queueId);
			store.removeQueue(payload.queueId);

			return;
		}

		const changed = Array.isArray(payload.changedItems) ? payload.changedItems : [];

		changed.forEach((dto) => {
			const existing = store.getItem(dto.itemId);
			if (existing === undefined)
			{
				return; // not held here - wait for restore, do not orphan an item off any queue
			}

			const before = existing.displayStatus;
			store.applyItem(mapItemDtoToModel(dto));

			// A commit performed by another tab: refresh the target folder grid here too.
			if (dto.displayStatus === DisplayStatus.Success && before !== DisplayStatus.Success)
			{
				const committed = store.getItem(dto.itemId);
				if (committed !== undefined)
				{
					GridRefresh.onCommitted(committed);
				}
			}
		});

		// Before the status: the banner reads the stop and its classification in the same
		// render, and pull is the only delivery that brings the cloud/box split without a
		// whole queue - the status string alone would leave the stop classified as the box
		// one (AC-030/AC-064).
		if (Type.isPlainObject(payload.queueQuota))
		{
			store.applyQueueQuota(payload.queueId, payload.queueQuota);
		}

		// The displayed status travels beside the stored one and is what the widget renders:
		// taking the display from the stored value would overwrite a composed
		// `requires_action` on the first transition this tab hears about, and composing it
		// here is what the "display belongs to the backend" invariant forbids (DTO-01).
		// A missing value is passed on as missing for that very reason - standing the stored
		// status in for it here would reach the store as a composed verdict and walk straight
		// past the guard that exists to keep exactly this composition alive.
		if (Type.isStringFilled(payload.queueStatus))
		{
			store.applyQueueStatus(payload.queueId, payload.queueStatus, payload.queueDisplayStatus);
		}

		// After the status: applyQueueStatus restates the list for `completed` on its own,
		// and the server's verdict must win over that fallback whenever it travels.
		if (Array.isArray(payload.queueActions))
		{
			store.applyQueueActions(payload.queueId, payload.queueActions);
		}
	}
}
