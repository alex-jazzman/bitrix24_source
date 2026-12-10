/**
 * Everything the playback branch decision depends on (ALG-01). Assembled by
 * Ringtone.collectBranchState() - the only place that reads the globals behind these fields - and
 * consumed by the pure predicates: selectBranch, isNewBranchAvailable, hasIndependentPlayers.
 */
type RingtoneBranchState = {
	// The branch already fixed for this call; null or absent while the decision is not taken yet.
	branch?: string | null,
	// Lower case, as returned by Application.getPlatform().
	platform: string,
	// Whether the application build is new enough for the silent-mode aware player.
	isVersionSupported: boolean,
	// Whether the build keeps a single native player slot per process.
	isNativePlayerV2Enabled: boolean,
	isPlayerReady: boolean,
	isPreparePending: boolean,
};
