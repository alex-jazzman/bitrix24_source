import type {
	BannerSlotControllerOptions,
	BannerSlotFrameIndents,
	BannerSlotKindValue,
	IBannerSlotApi,
} from '../banner-slot/types';
import type { BannerSlotRowProps, BannerSlotViewProps, IBannerSlotCardHandlers } from '../banner-slot/view/types';

/**
 * The prop `bannerSlot` of SimpleList. `api`, `isEnabled` and `loadView` are seams for the suites and the dev story:
 * product consumers pass the place and their actions only.
 */
export interface SimpleListBannerSlotProp {
	placement: string,
	/** Fresh selection requested before the list renders its items. */
	prepare?: () => Promise<{ core: SimpleListBannerSlotCore, response: unknown, api: IBannerSlotApi } | null>,
	/** Space above the banner and its shimmer; absent when no banner is shown. */
	paddingTop?: number,
	/** Handlers of the consumer by action code. */
	actions?: Record<string, () => void>,
	/** The Marketing api of the core. */
	api?: IBannerSlotApi,
	/** The flag check, isBannerSlotEnabled by default. */
	isEnabled?: () => Promise<boolean>,
	/** The loader of layout/ui/banner-slot/view. */
	loadView?: () => Promise<SimpleListBannerSlotView | undefined>,
	/** The consumer searches on its own, not through StatefulList: the slot is hidden while it does. */
	isSearchActive?: boolean,
}

export interface SimpleListBannerSlotOptions {
	bannerSlot?: SimpleListBannerSlotProp,
	testId: string,
	/** The slot changed and the list has to render it anew. */
	onChange?: () => void,
	/** The loader of the core layout/ui/banner-slot. */
	loadCore?: () => Promise<SimpleListBannerSlotCore | undefined>,
}

/** The controller of the core as the slot drives it: loaded, handed to the card, destroyed. */
export interface ISimpleListBannerSlotController extends IBannerSlotCardHandlers {
	load(): Promise<void>;
	destroy(): void;
}

/** What the slot takes of the core layout/ui/banner-slot it loads lazily. */
export interface SimpleListBannerSlotCore {
	BannerSlotController: new (options: BannerSlotControllerOptions) => ISimpleListBannerSlotController,
	getBannerSlotCardHeight(kind: BannerSlotKindValue): number,
	BannerSlotFrame: BannerSlotFrameIndents,
}

/** What the slot takes of the view layout/ui/banner-slot/view it loads lazily. */
export interface SimpleListBannerSlotView {
	BannerSlotView(props: BannerSlotViewProps): ReturnType<typeof View>,
	BannerSlotRowFactory: {
		create(type: string, props: BannerSlotRowProps): ReturnType<typeof View>,
	},
}

/** The shimmer that holds the place of a known banner while its view loads. */
export interface SimpleListBannerSlotShimmerParams {
	height: number,
	frame: BannerSlotFrameIndents,
}

/**
 * The row of the slot in the data of the list view: plain data, the bridge may hand it back as a copy. The list view
 * renders the row anew only when its data changes: the stage and the revision follow what the row draws.
 */
export interface SimpleListBannerSlotRow {
	key: string,
	type: string,
	stage: 'shimmer' | 'card',
	/** The answer of the controller the banner of the row came with. */
	revision: number,
}
