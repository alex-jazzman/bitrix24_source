import {
	dealCategoryService,
	type DealCategory,
	type DealCategoryList,
} from 'booking.infrastructure.service.deal-category';

import { emptyList } from './lib/empty-list';

export class DealCategoryFeature
{
	#names: Map<number, string | null> = new Map();

	async getList(currentCategoryId: number | null = null): Promise<DealCategoryList>
	{
		const [error, list] = await dealCategoryService.getList(currentCategoryId);

		if (error !== null)
		{
			console.error('DealCategoryFeature: getList error', error);

			// The transport keeps a failed answer; the next call has to ask the server again.
			dealCategoryService.clearListCache();

			return emptyList();
		}

		list.categories.forEach((category: DealCategory) => {
			this.#names.set(category.id, category.name);
		});

		return list;
	}

	getCategoryName(id: number): string | null
	{
		return this.#names.get(id) ?? null;
	}

	clearListCache(): void
	{
		dealCategoryService.clearListCache();
		this.#names.clear();
	}
}

export const dealCategoryFeature: DealCategoryFeature = new DealCategoryFeature();
