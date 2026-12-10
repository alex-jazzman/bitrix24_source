/* eslint-disable */
declare namespace BX.Disk.DockedUploaderInternal.Component {
	/**
	 * Confirmation of a duplicate-name replace (SC-011, AC-046). Replacing writes a new version
	 * of a file that is already on the Disk, so the layout puts it behind a question instead of
	 * the one click the row used to be.
	 *
	 * Resolves true only on `Replace`; the cancel button, the cross, Esc and the overlay all
	 * resolve false and mean nothing more than "not now" - the element keeps waiting in
	 * duplicate_conflict with both of its actions, and the queue is not touched. Declining here
	 * therefore differs from the row's own cancel, which resolves the conflict by keeping the
	 * file that is already there.
	 *
	 * Vanilla ui.system.dialog injected by the widget, like the dismiss confirmation: the
	 * use-case behind the answer (queue-actions) stays free of the component layer.
	 */
	function showReplaceConfirm(fileName: string): Promise<boolean>;
}
