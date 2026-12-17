import { type PromoIdType } from 'im.v2.const';

import { type PromoParams, type RawPromoData } from 'im.v2.provider.pull';

export class Promo
{
	id: PromoIdType;
	params: PromoParams;

	constructor(id: PromoIdType, params: PromoParams)
	{
		this.id = id;
		this.params = params;
	}

	static createFromRawPromoData(data: RawPromoData): Promo
	{
		return new Promo(data.id, data.params);
	}

	// a promo without params matches the promo of every chat
	isEqual(promo: Promo): boolean
	{
		if (this.id !== promo.id)
		{
			return false;
		}

		if (this.#isEmptyParams())
		{
			return true;
		}

		return this.#isParamsEqual(promo.params);
	}

	#isEmptyParams(): boolean
	{
		return Object.keys(this.params).length === 0;
	}

	#isParamsEqual(params: PromoParams): boolean
	{
		return Number(this.params.chatId ?? null) === Number(params.chatId ?? null);
	}
}
