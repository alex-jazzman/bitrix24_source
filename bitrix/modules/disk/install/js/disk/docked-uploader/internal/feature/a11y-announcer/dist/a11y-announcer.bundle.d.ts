/* eslint-disable */
type AnnouncementListener = (announcement: Announcement) => void;

/** A screen-reader announcement: `assertive` routes an error to aria-live="assertive". */
type Announcement = {
	text: string;
	assertive: boolean;
};

declare namespace BX.Disk.DockedUploaderInternal.Feature {
	const A11yAnnouncer: A11yAnnouncerManager;

	/**
	 * Accessibility announcer (P4.T4). Subscribes to the same queue transition stream that
	 * feeds the store and pull - the store's own journal of moved rows, not a channel of its
	 * own - and turns each status change into localized text for the live-region (a11y is a
	 * contract, not decoration - ADR). It announces item and queue transitions alike, including
	 * a non-owner's read-only state; the initial restore is read into the maps first, so a page
	 * load does not replay every element.
	 */
	class A11yAnnouncerManager {
		start(): void;
		subscribe(listener: AnnouncementListener): void;
		unsubscribe(listener: AnnouncementListener): void;
		announce(text: string, assertive?: boolean): void;
	}
}
