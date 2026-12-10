import { Core } from 'im.v2.application.core';
import { RecentType, type RecentTypeItem } from 'im.v2.const';
import { BaseRecentService, type RecentRestResult } from 'im.v2.provider.service.recent';
import { type RawRecentItem } from 'im.v2.provider.service.types';

type ExtractItemsResult = { collectionItems: RawRecentItem[], fixedItems: RawRecentItem[] };

export class CollabDefaultService extends BaseRecentService
{
	getRecentType(): RecentTypeItem
	{
		return RecentType.collabDefault;
	}

	saveRecentItems(restResult: RecentRestResult): Promise
	{
		const { collectionItems, fixedItems } = this.#extractFixedItems(restResult);

		return Promise.all([
			Core.getStore().dispatch('recent/set', fixedItems),
			super.saveRecentItems({ ...restResult, recentItems: collectionItems }),
		]);
	}

	#extractFixedItems(restResult: RecentRestResult): ExtractItemsResult
	{
		const { recentItems, sectionMeta } = restResult;
		const fixedChatIds = sectionMeta ? sectionMeta.fixedChatIds : [];

		const collectionItems = [];
		const fixedItems = [];

		recentItems.forEach((item) => {
			if (fixedChatIds.includes(item.chatId))
			{
				fixedItems.push(item);

				return;
			}

			collectionItems.push(item);
		});

		return { collectionItems, fixedItems };
	}
}
