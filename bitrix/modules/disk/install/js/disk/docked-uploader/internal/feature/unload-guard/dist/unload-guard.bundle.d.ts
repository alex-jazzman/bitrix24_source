/* eslint-disable */
declare namespace BX.Disk.DockedUploaderInternal.Feature {
	const UnloadGuard: UnloadGuardManager;

	/**
	 * Native "leave the page?" confirmation while this tab is uploading (P20, LBS parity item 31).
	 *
	 * The dialog is the browser's own: its wording cannot be set from script, so the guard only
	 * cancels the event and adds no phrase of its own. Browsers also gate the prompt on sticky user
	 * activation, so a path that reached the transfer without a gesture (a delivery retried after
	 * restore, a resume on `online`) leaves silently - a property of the platform, not a defect.
	 */
	class UnloadGuardManager {
		start(): void;
	}
}
