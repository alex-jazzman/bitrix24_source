/* eslint-disable */
type PhoneSettings = {
	phoneEnabled: boolean;
	deviceActive: boolean;
	defaultLineId: string;
	availableLines: string[];
	canInterceptCall: boolean;
	canPerformCallsByUser: boolean;
	canPerformCallsByLimits: boolean;
	canCallUserNumber: boolean;
	restApps: Record<string, unknown>[];
};

type SyncCallsPageMountProps = {
	pageTitle: string;
	copilotName?: BX.Call.Component.View.CopilotName;
	phoneSettings?: PhoneSettings | null;
	isGuest?: boolean;
};

type SyncCallsPageMountResult = {
	unmount: () => void;
};

type SyncCallsPageDependencies = {
	pageTitle: string;
	gateway: BX.Call.Component.View.CallHistoryGateway;
	feed?: BX.Call.Component.View.CallLogFeed | null;
	seenGateway?: BX.Call.Component.View.CallSeenGateway | null;
	timeFormat: BX.Call.Component.View.CallTimeFormat;
	screenReaderAnnouncer?: BX.Call.Component.View.ScreenReaderAnnouncer | null;
	copilotName?: BX.Call.Component.View.CopilotName;
	chatPanel?: BX.Call.Component.View.ChatPanel | null;
	phoneCallStarter?: BX.Call.Component.View.PhoneCallStarter | null;
	participantsGateway?: BX.Call.Component.View.CallParticipantsGateway | null;
	userProfileOpener?: BX.Call.Component.View.UserProfileOpener | null;
};

declare namespace BX.Call.Application {
	function toPhoneSettings(settings: PhoneSettings | null | undefined): PhoneSettings;

	/**
	 * The port of the card of a participant, or none for a guest. The rule of the guest lives here and nowhere
	 * else: the layer sees a port or no port, and no model or store carries a sign of a guest.
	 */
	function createUserProfileOpener(isGuest: boolean): BX.Call.Component.View.UserProfileOpener | null;

	class SyncCallsPage {
		/**
		 * Assembles the application out of the parts it was given. Nothing is mounted here: what the page is
		 * made of and where it lives are two decisions, and only the first one has a source of data in it.
		 * No host of the embedded chat is registered: the call manager meets a page mounted by mount() only.
		 */
		static createApp(dependencies: SyncCallsPageDependencies): BX.Vue3.App;
		static mount(container: HTMLElement | null, props: SyncCallsPageMountProps): SyncCallsPageMountResult;
	}
}
