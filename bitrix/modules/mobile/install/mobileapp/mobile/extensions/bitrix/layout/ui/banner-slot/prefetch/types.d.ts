import type { BannerSlotCore, IBannerSlotApi } from '../types';

/** An early answer of a place: the core it was asked through, the raw answer and the api to mark it with. */
export interface BannerSlotPreparation {
	core: BannerSlotCore,
	response: unknown,
	api: IBannerSlotApi,
}

/** Hands the early answer to the first mount of the list, and a fresh request to every later one. */
export type BannerSlotPrepare = () => Promise<BannerSlotPreparation | null>;
