/* eslint-disable */
declare namespace BX.Call.Lib {
	const SyncTabBannerLauncher: {
		startOnSyncPage: () => void;
		cancel: typeof handleMessengerClose;
	};

	const handleMessengerClose: () => void;
}
