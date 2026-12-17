import { Core } from 'im.v2.application.core';
import { type PromoIdType } from 'im.v2.const';
import { Logger } from 'im.v2.lib.logger';
import { type PromotionUpdatedParams, type PromoParams, type RawPromoData } from 'im.v2.provider.pull';

import { Promo } from './classes/promo';
import { PromoService } from './classes/promo-service';

export class PromoManager
{
	static #instance: PromoManager;

	#promoList: Promo[];
	#watchedPromos: Promo[] = [];

	static getInstance(): PromoManager
	{
		if (!this.#instance)
		{
			this.#instance = new this();
		}

		return this.#instance;
	}

	static init()
	{
		PromoManager.getInstance();
	}

	constructor()
	{
		const { promoList = [] } = Core.getApplicationData();
		Logger.warn('PromoManager: promoList', promoList);
		this.#init(promoList);
	}

	needToShow(promoId: PromoIdType, promoParams: PromoParams = {}): boolean
	{
		const promo = new Promo(promoId, promoParams);

		return Boolean(this.#get(promo));
	}

	async markAsWatched(promoId: PromoIdType, promoParams: PromoParams = {}): Promise<void>
	{
		const promo = new Promo(promoId, promoParams);
		if (!this.#get(promo))
		{
			return;
		}

		this.#remove(promo);
		this.#watchedPromos.push(promo);
		void PromoService.markAsWatched(promo);
	}

	onPromotionUpdated(params: PromotionUpdatedParams): void
	{
		const deletedPromotions: Promo[] = this.#createPromoList(params.deletedPromotions);
		const addedPromotions: Promo[] = this.#createPromoList(params.addedPromotions);

		this.#promoList = [
			...this.#promoList.filter((promo: Promo) => !this.#isDeleted(promo, deletedPromotions)),
			...addedPromotions.filter((promo: Promo) => !this.#hasWatched(promo)),
		];
	}

	#init(promoList: RawPromoData[]): void
	{
		this.#promoList = this.#createPromoList(promoList);
	}

	#createPromoList(promoList: RawPromoData[]): Promo[]
	{
		return promoList.map((promoData: RawPromoData) => Promo.createFromRawPromoData(promoData));
	}

	#get(promo: Promo): ?Promo
	{
		return this.#promoList.find((item: Promo) => item.isEqual(promo));
	}

	#hasWatched(promo: Promo): boolean
	{
		return this.#watchedPromos.some((watchedPromo: Promo) => watchedPromo.isEqual(promo));
	}

	#remove(promo: Promo): void
	{
		this.#promoList = this.#promoList.filter((item: Promo) => !item.isEqual(promo));
	}

	#isDeleted(promo: Promo, deletedPromotions: Promo[]): boolean
	{
		return deletedPromotions.some((deleted: Promo) => deleted.isEqual(promo));
	}
}
