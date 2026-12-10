/* eslint-disable */
declare namespace BX.Disk.DockedUploaderInternal.Infrastructure.Pull {
	/**
	 * Pull handler for docked-upload queue transitions (P4.T1). It subscribes itself to
	 * BX.PULL at module load and delegates every command to the apply-from-pull feature -
	 * it never touches the store directly (architecture.md section 7). getMap centralizes the
	 * command name in one place; getModuleId scopes the handler to the `disk` module.
	 *
	 * Pull is a delivery improvement, not correctness: on portals without a configured
	 * pull client BX.PULL is absent, the subscribe is skipped, and tabs converge through
	 * restore instead.
	 */
	class QueuePullHandler {
		getModuleId(): string;
		getMap(): Record<string, (params: unknown) => void>;
	}
}
