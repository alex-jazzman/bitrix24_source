/* eslint-disable */
type LimitPopupEventValue = typeof BX.Disk.DockedUploaderInternal.Feature.LimitPopupEvent[keyof typeof BX.Disk.DockedUploaderInternal.Feature.LimitPopupEvent];

type LimitPopupSurface = 'disk' | 'portal';

type UploadSelectionType = 'files' | 'folders' | 'mixed';

declare namespace BX.Disk.DockedUploaderInternal.Feature {
	const LimitPopupAnalytics: LimitPopupAnalyticsManager;

	/**
	 * Client analytics of the single limit popup (P4.T5, AC-059). Emits show / close through
	 * ui.analytics (BX.UI.Analytics.sendData), each tagged with the docked-uploader entry point
	 * so the common popup scheme attributes the event to this surface.
	 *
	 * Scope guard: the successful-upload parity event (AC-061) is emitted by the backend on
	 * durable commit (FileCommitService) and is deliberately NOT duplicated here; state
	 * logging (quota stops / errors, AC-060) is likewise a backend concern.
	 */
	class LimitPopupAnalyticsManager {
		buildData(event: LimitPopupEventValue, code?: string | null, surface?: LimitPopupSurface | null): BX.UI.Analytics.AnalyticsOptions;
		send(event: LimitPopupEventValue, code?: string | null, surface?: LimitPopupSurface | null): void;
		show(code?: string | null, surface?: LimitPopupSurface | null): void;
		close(code?: string | null, surface?: LimitPopupSurface | null): void;
	}

	/**
	 * Limit-popup analytics events (ADR limit-popup analytics section). Opening (the click on
	 * the details link is the same instant) and closing - and nothing else: the popup's own
	 * buttons are the external module's to render AND to log, so the widget carries no event
	 * for them (AC-031/059).
	 */
	const LimitPopupEvent: Readonly<{
		Show: "show";
		Close: "close";
	}>;

	const StartUploadAnalytics: StartUploadAnalyticsManager;

	class StartUploadAnalyticsManager {
		constructor(send?: typeof BX.UI.Analytics.sendData);
		remember(queueId: string, type: UploadSelectionType): void;
		completeLive(queueId: string): void;
		confirmReplacement(queueId: string): void;
		storedQueueIds(): string[];
		forgetMissing(storedQueueIds: string[], restoredQueueIds: string[]): void;
		forget(queueId: string): void;
	}
}
