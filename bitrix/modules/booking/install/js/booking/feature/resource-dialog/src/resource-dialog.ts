import { Type } from 'main.core';

import { Model } from 'booking.const';
import { bookingStore } from 'booking.lib.store';
import {
	resourceDialogService,
	type ResourceDialogData,
} from 'booking.infrastructure.service.resource-dialog';
import { resourcesDateCache } from 'booking.lib.resources-date-cache';
import { type ResourceModel } from 'booking.model.resources';

import { type MainResourcesOptions } from './types';

export class ResourceDialogFeature
{
	#queryCache: string[] = [];

	// Every method that writes to the store keeps its try/catch: the catch is also the failure
	// path of that write, so a failed request is routed into it.
	async loadByIds(idsToLoad: number[], dateTs: number): Promise<void>
	{
		try
		{
			const [error, data] = await resourceDialogService.loadByIds(idsToLoad, dateTs);

			if (error !== null)
			{
				throw error;
			}

			await this.#upsertLoadedData(data, dateTs);
		}
		catch (error)
		{
			console.error('ResourceDialogLoadByIdsRequest: error', error);
		}
	}

	async loadBySkuIds(idsToLoad: number[], dateTs: number): Promise<void>
	{
		try
		{
			const [error, data] = await resourceDialogService.loadBySkuIds(idsToLoad, dateTs);

			if (error !== null)
			{
				throw error;
			}

			await this.#upsertLoadedData(data, dateTs);
		}
		catch (error)
		{
			console.error('ResourceDialogLoadBySkuIdsRequest: error', error);
		}
	}

	async fillDialog(dateTs: number): Promise<void>
	{
		try
		{
			const [error, data] = await resourceDialogService.fillDialog(dateTs);

			if (error !== null)
			{
				throw error;
			}

			await this.#upsertResponseData(data, dateTs);
		}
		catch (error)
		{
			console.error('ResourceDialogFillDialogRequest: error', error);
		}
	}

	async doSearch(query: string, dateTs: number, typeIds: number[]): Promise<void>
	{
		if (!Type.isStringFilled(query) && typeIds.length === 0)
		{
			return;
		}

		const fullQuery = `${query}-${typeIds.join('-')}`;
		if (this.#isQueryLoaded(fullQuery))
		{
			return;
		}

		this.#queryCache.push(fullQuery);

		try
		{
			const [error, data] = await resourceDialogService.doSearch(query, dateTs, typeIds);

			if (error !== null)
			{
				throw error;
			}

			await this.#upsertResponseData(data, dateTs);
		}
		catch (error)
		{
			console.error('ResourceDialogDoSearchRequest: error', error);
		}
	}

	async getMainResources(options: MainResourcesOptions = {}): Promise<ResourceModel[]>
	{
		try
		{
			const shortSlotsOnly = options.shortSlotsOnly === true;
			const [error, mainResources] = await resourceDialogService.getMainResources(shortSlotsOnly);

			if (error !== null)
			{
				throw error;
			}

			const { ids, resources } = mainResources;

			if (!shortSlotsOnly)
			{
				await bookingStore.get().dispatch(`${Model.MainResources}/setMainResources`, ids);
			}

			await bookingStore.get().dispatch(`${Model.Resources}/upsertMany`, resources);

			return resources;
		}
		catch (error)
		{
			console.error('ResourceDialogGetMainResources: error', error);

			return [];
		}
	}

	clearMainResourcesCache(): void
	{
		resourceDialogService.clearMainResourcesCache();
	}

	async #upsertLoadedData(data: ResourceDialogData | null, dateTs: number): Promise<void>
	{
		if (data === null)
		{
			return;
		}

		await this.#upsertResponseData(data, dateTs);
	}

	async #upsertResponseData(data: ResourceDialogData, dateTs: number): Promise<void>
	{
		const resources = data.resources;

		const resourceIds = resources.map((it: ResourceModel) => it.id) as number[];

		resourcesDateCache.upsertIds(dateTs, resourceIds);

		await Promise.all([
			bookingStore.get().dispatch(`${Model.Bookings}/upsertMany`, data.bookings),
			bookingStore.get().dispatch(`${Model.Clients}/upsertMany`, data.clients),
			bookingStore.get().dispatch(`${Model.Resources}/upsertMany`, resources),
		]);
	}

	#isQueryLoaded(query: string): boolean
	{
		return this.#queryCache.some((it: string) => query.startsWith(it));
	}
}

export const resourceDialogFeature: ResourceDialogFeature = new ResourceDialogFeature();
