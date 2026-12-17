/* eslint-disable */
declare global {
	namespace BX.Disk.DockedUploaderInternal.Feature {
		const LimitPopup: LimitPopupManager;
	}
}

/**
 * Limit/tariff popup use-case (P3.T2). Opens the promoter anchored on a bind element
 * through FeaturePromotersRegistry - the popup provider, NOT InfoHelper.show (the
 * full-screen slider). Every button inside the popup belongs to the external commercial
 * module: the widget renders none of them and emits no analytics for them, so changing
 * that set costs this feature nothing (AC-031/053). The code comes only from the DTO
 * (queue or item infoHelperCode), never derived on the client.
 *
 * P4 adds the cross-cutting contract around the same open call: entry-point analytics
 * (AC-059, show / close) and focus-management (focus into the popup, focus back to the
 * initiator on close, no focus-trap - P4.T4).
 */
declare class LimitPopupManager {
	openForQueue(queue: BX.Disk.DockedUploaderInternal.QueueView, bindElement: HTMLElement): void;
	openForItem(item: BX.Disk.DockedUploaderInternal.ItemView, bindElement: HTMLElement): void;
}

export {};
