/* eslint-disable */
declare namespace BX.Disk.DockedUploaderInternal.Component {
	/**
	 * Confirmation of the WIDGET close (SC-015, AC-080). Shown before a dismiss that would
	 * interrupt unfinished uploads - `pendingCount` is their total across every queue, not
	 * of one of them; resolves true when the user confirms the close and false on cancel /
	 * cross / overlay / Esc. Vanilla ui.system.dialog (JS API), not a Vue view - it is the
	 * confirm the widget injects into QueueActions.dismiss.
	 *
	 * A standard dialog of the design system: its own title and header cross, the text under
	 * them, the actions at the left. Closing is the destructive branch, so it is drawn the way a
	 * deletion is; the dialog puts the focus on no button, so a stray Enter closes nothing.
	 */
	function showDismissConfirm(pendingCount: number): Promise<boolean>;
}
