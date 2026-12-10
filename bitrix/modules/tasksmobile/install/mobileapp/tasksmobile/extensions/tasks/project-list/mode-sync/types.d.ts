/** What the sync of the mode is given by the screen it serves. */
export type ProjectListModeSyncParams = {
	/** Asks the server which mode the module is in; answers the mirrored value meanwhile. */
	resolveMode: () => Promise<boolean>;
	/** The mode the screen holds right now, read when the answer arrives. */
	getCurrentMode: () => boolean;
	/** Told the mode the screen has to become; called only when it differs from the current one. */
	onSwitch: (enabled: boolean) => void;
};
