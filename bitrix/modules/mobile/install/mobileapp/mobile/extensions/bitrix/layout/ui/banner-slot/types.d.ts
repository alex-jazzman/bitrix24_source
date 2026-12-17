import type { ActionResponse } from '../../../rest/transport/types';

export type BannerSlotKindValue = 'text' | 'image';

/** How a refusal of the banner is kept: until the next day of the portal, or for good. */
export type BannerSlotDismissMode = 'day' | 'forever';

export type BannerSlotActionCode = 'tasks.create' | 'intranet.invite' | 'more.goToWeb';

export type BannerSlotAction = BannerSlotActionCode | { type: 'external', url: string };

export interface BannerSlotTextContent {
	title: string,
	description?: string,
	/** Caption of the CTA button. */
	button: string,
}

export interface BannerSlotImageContent {
	/** Always an https address. */
	imageUrl: string,
	accessibilityDescription: string,
}

export interface BannerSlotAnalyticsData {
	tool: string,
	category: string,
	section: string,
	/** The number of the chosen step from 1, null for a banner without steps. */
	step: number | null,
	/** Calendar days of the portal since its creation, null while the creation is unknown. */
	day: number | null,
}

export interface BannerSlotBanner {
	code: string,
	placement: string,
	kind: BannerSlotKindValue,
	content: BannerSlotTextContent | BannerSlotImageContent,
	action: BannerSlotAction,
	dismiss: BannerSlotDismissMode,
	/** The code utils/dismiss keeps a refusal for good under; always present for `forever`. */
	dismissCode: string | null,
	/**
	 * Whether the server counts the showings against a limit, so the client reports them; null from an old
	 * server that does not say, and then they are reported.
	 */
	countShows: boolean | null,
	analytics: BannerSlotAnalyticsData,
}

export interface BannerSlotResponse {
	banner: BannerSlotBanner | null,
	/** The day of the portal, YYYY-MM-DD. Kept for compatibility, the client does not read it. */
	day: string | null,
	/**
	 * The moment the next day of the portal starts, UTC seconds. Kept for compatibility, the client does not
	 * read it.
	 */
	nextDayAt: number | null,
	/** The moment of the server, UTC seconds; null from an old server. */
	now: number | null,
	/** The moment an empty answer of the place may change, UTC seconds; only in an empty answer. */
	retryAt: number | null,
}

/** The moments of an empty answer the cache keeps it by, UTC seconds of the server. */
export interface BannerSlotEmptyAnswerMoments {
	now: unknown,
	retryAt: unknown,
}

/** The part of EmptyAnswerCache the API relies on. */
export interface IBannerSlotEmptyAnswerCache {
	/** True while the empty answer of the place still holds and the place need not be asked. */
	isFresh(placement: string): boolean;
	/** Keeps the empty answer of the place for `retryAt − now` seconds, at most an hour; anything else is ignored. */
	remember(placement: string, moments: BannerSlotEmptyAnswerMoments): void;
}

export interface BannerSlotEmptyAnswerCacheOptions {
	application?: { sharedStorage(storageId: string): JSSharedStorage },
	/** The device clock, milliseconds. */
	clock?: () => number,
}

/** The part of RunActionExecutor the API relies on. */
export interface BannerSlotExecutor {
	enableJson(): BannerSlotExecutor;
	setCacheId(id: string): BannerSlotExecutor;
	call(useCache?: boolean): Promise<ActionResponse>;
}

export type BannerSlotExecutorFactory = (action: string, options: Record<string, string>) => BannerSlotExecutor;

export type BannerSlotEventName = 'banner_shown' | 'banner_dismissed' | 'banner_cta_clicked';

/** The part of BannerSlotApi the controller relies on; the dev story hands in one without network. */
export interface IBannerSlotApi {
	getBanner(placement: string): Promise<unknown>;
	markShown(code: string, impressionId?: string): Promise<unknown>;
	dismiss(code: string): Promise<unknown>;
}

export interface IBannerSlotAnalytics {
	send(event: BannerSlotEventName, banner: BannerSlotBanner): unknown;
}

/** The part of DismissService of utils/dismiss the controller relies on. */
export interface IBannerSlotDismissService {
	isDismissed(code: string): Promise<boolean>;
	dismiss(code: string): Promise<void>;
}

export interface BannerSlotControllerOptions {
	placement: string,
	/** Handlers of the consumer by action code; they override the core. */
	actions?: Record<string, () => void>,
	api?: IBannerSlotApi,
	analytics?: IBannerSlotAnalytics,
	dismissService?: IBannerSlotDismissService,
	/** The banner to show, or null when the place has none. */
	onChange?: (banner: BannerSlotBanner | null) => void,
}

/** The frame of the slot around its card and around the shimmer standing in for it: indent tokens. */
export interface BannerSlotFrameIndents {
	horizontal: { toNumber(): number },
	bottom: { toNumber(): number },
}

/** The controller as a surface drives it: loaded, handed to the card, destroyed. */
export interface IBannerSlotController {
	load(): Promise<void>;
	handleCta(): void;
	handleDismissConfirmed(): Promise<boolean>;
	handleShown(): void;
	handleHidden(): void;
	destroy(): void;
}

/** The exports of layout/ui/banner-slot, which surfaces load lazily. */
export interface BannerSlotCore {
	isBannerSlotEnabled(): Promise<boolean>;
	normalizeBannerResponse(raw: unknown): BannerSlotResponse;
	BannerSlotKind: { TEXT: 'text', IMAGE: 'image' };
	BannerSlotApi: new () => IBannerSlotApi;
	BannerSlotController: new (options: BannerSlotControllerOptions) => IBannerSlotController;
	getBannerSlotCardHeight(kind: BannerSlotKindValue): number;
	BannerSlotFrame: BannerSlotFrameIndents;
}
