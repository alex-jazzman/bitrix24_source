/* eslint-disable */
declare namespace BX.Tasks.V2.Lib {
	const interactionSignal: InteractionSignal;

	/**
	 * Reports an "open" signal once a task card has stayed open in the foreground for
	 * the engagement threshold. Time spent while the tab is hidden or the window is
	 * not focused does not count. The registry is keyed by task and shared across the
	 * compact and full surfaces, so a compact -> full escalation still produces one
	 * signal; card sessions end on `CardClosed` / `FullCardClosed`.
	 */
	class InteractionSignal {
		constructor();
		start(taskId: BX.Tasks.V2.Lib.TaskId): void;
		stop(taskId: BX.Tasks.V2.Lib.TaskId): void;
	}
}
