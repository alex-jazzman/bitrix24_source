import type { BannerSlotBanner } from '../types';

/** The handlers of the controller the card of the slot leads to. */
export interface IBannerSlotCardHandlers {
	handleCta(): void;
	handleDismissConfirmed(): Promise<boolean>;
	handleShown(): void;
	handleHidden(): void;
}

export interface BannerSlotViewProps {
	horizontalInset?: number,
	bottomInset?: number,
	testId: string,
	banner: BannerSlotBanner,
	controller: IBannerSlotCardHandlers,
}

/** What the slot of SimpleList hands to the item factory of its row. */
export interface BannerSlotRowProps {
	testId: string,
	item: {
		banner: BannerSlotBanner,
		controller: IBannerSlotCardHandlers,
	},
}
