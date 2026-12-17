import { type PromoIdType } from 'im.v2.const';

export type PromotionUpdatedParams = {
	addedPromotions: RawPromoData[],
	deletedPromotions: RawPromoData[],
};

export type RawPromoData = {
	id: PromoIdType,
	params: PromoParams,
};

export type PromoParams = {
	chatId?: number,
};
