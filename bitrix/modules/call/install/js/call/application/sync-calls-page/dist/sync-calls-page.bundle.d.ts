/* eslint-disable */
type SyncCallsPageMountProps = {
	pageTitle: string;
	copilotName?: BX.Call.Component.View.CopilotName;
};

type SyncCallsPageMountResult = {
	unmount: () => void;
};

type SyncCallsPageDependencies = {
	pageTitle: string;
	gateway: BX.Call.Component.View.CallHistoryGateway;
	timeFormat: BX.Call.Component.View.CallTimeFormat;
	screenReaderAnnouncer?: BX.Call.Component.View.ScreenReaderAnnouncer | null;
	copilotName?: BX.Call.Component.View.CopilotName;
};

declare namespace BX.Call.Application {
	class SyncCallsPage {
		/**
		 * Assembles the application out of the parts it was given. Nothing is mounted here: what the page is
		 * made of and where it lives are two decisions, and only the first one has a source of data in it.
		 */
		static createApp(dependencies: SyncCallsPageDependencies): BX.Vue3.App;
		static mount(container: HTMLElement | null, props: SyncCallsPageMountProps): SyncCallsPageMountResult;
	}
}
