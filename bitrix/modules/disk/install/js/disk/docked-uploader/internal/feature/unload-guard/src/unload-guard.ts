import { DisplayStatus } from 'disk.docked-uploader.internal.const.status';
import { useQueueStore, type ItemView } from 'disk.docked-uploader.internal.model';

// The two displays in which a row of THIS tab still has bytes to move: one waiting its turn in
// the volley, and one in flight - which stays `uploading` until its commit lands, since the
// backend draws `uploaded_to_temp` the same way (DisplayStatusResolver).
//
// `blocked` is deliberately absent: it marks a queue stopped in place, and both stored stops are
// drawn that way - the cloud tariff limit (stopped_by_quota) and every other space shortage
// (requires_action, where there is no tariff to upgrade). Neither moves again without an explicit
// resume, and making room is exactly what the user leaves the page for. The states that wait for
// a person (interrupted_needs_file, duplicate_conflict), the failures and the terminal displays
// are out for the same reason - nothing is being transferred.
const ACTIVE_STATUSES: Set<string> = new Set([DisplayStatus.Queued, DisplayStatus.Uploading]);

/**
 * Native "leave the page?" confirmation while this tab is uploading (P20, LBS parity item 31).
 *
 * The dialog is the browser's own: its wording cannot be set from script, so the guard only
 * cancels the event and adds no phrase of its own. Browsers also gate the prompt on sticky user
 * activation, so a path that reached the transfer without a gesture (a delivery retried after
 * restore, a resume on `online`) leaves silently - a property of the platform, not a defect.
 */
export class UnloadGuardManager
{
	#started: boolean = false;

	start(): void
	{
		if (this.#started)
		{
			return;
		}

		this.#started = true;
		window.addEventListener('beforeunload', this.#onBeforeUnload);
	}

	/**
	 * Whether leaving right now would throw away work only this tab can finish.
	 *
	 * The tab-local half of the predicate is `localFile`, not ownership: a File never crosses
	 * tabs and the server never sends one, so it is the one proof the bytes are HERE. An owner
	 * tab of another window shows its transfer as `uploading` too, and stopping the person in
	 * front of an observer row would warn them about work their page is not doing. Ownership
	 * cannot stand in for it either - between the enqueue and the first acquire (and for a row
	 * the BizProc gate holds) the File is already here while the row is owned by nobody.
	 */
	#hasActiveWork(): boolean
	{
		const store = useQueueStore();
		if (store.isAnalyzing)
		{
			return true; // a folder traversal is local work with no element behind it yet (AC-013)
		}

		return store.itemList.some(
			(item: ItemView) => item.localFile !== null && ACTIVE_STATUSES.has(item.displayStatus),
		);
	}

	// The store is read at dispatch time and never cached: the guard holds no subscription, so a
	// queue that finished between two navigation attempts falls silent by itself.
	#onBeforeUnload = (event: BeforeUnloadEvent): void => {
		if (!this.#hasActiveWork())
		{
			return;
		}

		event.preventDefault();
		// Legacy engines (Chrome / Edge before 119) show the prompt for a truthy returnValue
		// alone and ignore the cancellation above.
		event.returnValue = true;
	};
}

export const UnloadGuard = new UnloadGuardManager();
