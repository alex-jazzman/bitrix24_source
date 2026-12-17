import { bookingStore } from 'booking.lib.store';
import { CrmEntity, Model } from 'booking.const';
import { waitListFeature } from 'booking.feature.wait-list';
import type { DealData } from 'booking.model.booking';
import type { WaitListItemModel } from 'booking.model.wait-list';

import { DealHelper } from './deal-helper';
import type { CreateCrmDealLoadParams } from './types';

export class WaitListDealHelper extends DealHelper
{
	#waitListItemId: number;

	constructor(waitListItemId: number)
	{
		super();
		this.#waitListItemId = waitListItemId;
	}

	hasDeal(): boolean
	{
		return Boolean(this.#deal);
	}

	get #deal(): DealData | null
	{
		return this.#waitListItem?.externalData?.find((data) => data.entityTypeId === CrmEntity.Deal) || null;
	}

	get #waitListItem(): WaitListItemModel
	{
		return bookingStore.get().getters[`${Model.WaitList}/getById`](this.#waitListItemId);
	}

	openDeal(): void
	{
		super.openDealSidePanel({
			deal: this.#deal,
			onClose: async (deal: DealData | null): void => {
				if (deal?.value)
				{
					await waitListFeature.getById(this.#waitListItemId);
				}
			},
		});
	}

	createDeal(): void
	{
		const itemIdQueryParamName = 'waitListItemId';

		super.createCrmDeal({
			itemIdQueryParamName,
			itemId: this.#waitListItemId,
			clients: this.#waitListItem?.clients || [],
			onLoad: async (data: CreateCrmDealLoadParams): Promise<void> => {
				if (!data.isDeal || this.#waitListItemId !== data.itemIdFromQuery)
				{
					return;
				}

				await this.saveDeal(data.dealData);
			},
			onClose: async (): Promise<void> => {
				if (this.#deal?.value)
				{
					await this.saveDeal(this.#deal);
				}
			},
		});
	}

	async saveDeal(dealData: DealData | null): Promise<void>
	{
		const externalData = dealData ? [dealData] : [];

		await waitListFeature.update({
			id: this.#waitListItemId,
			externalData,
		});
	}
}
