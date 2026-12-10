/* eslint-disable */
type PiniaArg = Parameters<typeof BX.Disk.DockedUploaderInternal.useQueueStore>[0];

type PiniaArg = Parameters<typeof BX.Disk.DockedUploaderInternal.useQueueStore>[0];

declare namespace BX.Disk.DockedUploaderInternal.Feature {
	/**
	 * On mount, restores all actionable queues of the user (API-02) and maps them into
	 * the store for a read-only render. The widget is global: restore returns every
	 * actionable queue regardless of the open folder. A failed restore leaves the store
	 * empty (the widget stays hidden) rather than throwing into the mount path.
	 */
	class Restore {
		static run(pinia?: PiniaArg): Promise<void>;
	}

	/**
	 * The last step of the restore chain (P3.T3): finishes the restored elements whose bytes
	 * are already in temp, without moving a byte of them again.
	 *
	 * It runs AFTER the BizProc gate has adopted the sets of the session: the commit carries
	 * the parameter set of its (storage, scenario) pair, and one sent ahead of the adoption
	 * would fail the very rows it is here to save with error_bizproc_params.
	 *
	 * The re-commit itself is the shared one ({@see QueueActions.recommitFromTemp}): a batched,
	 * byte-less updateItem that needs no ownership CAS (the commit transition is not gated on
	 * the owner), idempotent on the server by INTENT_TOKEN - so a neighbour tab restoring the
	 * same queue at the same moment costs a request, never a second file - and routing a row
	 * whose temp turned out to be gone back to the re-select prompt.
	 */
	class CommitRestoredTemp {
		static run(pinia?: PiniaArg): void;
	}
}
