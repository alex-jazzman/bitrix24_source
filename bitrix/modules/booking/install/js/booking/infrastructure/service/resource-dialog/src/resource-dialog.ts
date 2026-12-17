import { Type } from 'main.core';

import { type ServiceResult } from 'booking.const';
import { type ResourceDto } from 'booking.infrastructure.service.resource';
import { apiClient } from 'booking.lib.api-client';
import { RequestCache } from 'booking.lib.request-cache';

import { DateBatches } from './date-batches';
import { mapMainResourcesToData, mapResponseToData } from './mappers';
import { type MainResourcesResult, type ResourceDialogData, type ResourceDialogResponse } from './types';

export class ResourceDialogService
{
	#byIdsBatches: DateBatches = new DateBatches();
	#bySkuIdsBatches: DateBatches = new DateBatches();
	#mainResourcesRequests: RequestCache<MainResourcesResult> = new RequestCache<MainResourcesResult>();

	/**
	 * Answers with null when every id was already asked for that date: the answer is on its way
	 * through the batch that asked for it, and there is nothing new to hand over.
	 */
	async loadByIds(ids: number[], dateTs: number): Promise<ServiceResult<ResourceDialogData | null>>
	{
		try
		{
			const data = await this.#loadBatch(
				this.#byIdsBatches,
				ids,
				dateTs,
				(batchIds: number[]): Promise<ResourceDialogData> => this.#requestByIds(batchIds, dateTs),
			);

			return [null, data];
		}
		catch (error)
		{
			return [error as Error, null];
		}
	}

	async loadBySkuIds(ids: number[], dateTs: number): Promise<ServiceResult<ResourceDialogData | null>>
	{
		try
		{
			const data = await this.#loadBatch(
				this.#bySkuIdsBatches,
				ids,
				dateTs,
				(batchIds: number[]): Promise<ResourceDialogData> => this.#requestBySkuIds(batchIds, dateTs),
			);

			return [null, data];
		}
		catch (error)
		{
			return [error as Error, null];
		}
	}

	async fillDialog(dateTs: number): Promise<ServiceResult<ResourceDialogData>>
	{
		try
		{
			const response: ResourceDialogResponse = await apiClient.post('ResourceDialog.fillDialog', { dateTs });

			return [null, mapResponseToData(response)];
		}
		catch (error)
		{
			return [error as Error, null];
		}
	}

	async doSearch(query: string, dateTs: number, typeIds: number[]): Promise<ServiceResult<ResourceDialogData>>
	{
		try
		{
			const response: ResourceDialogResponse = await apiClient.post(
				'ResourceDialog.doSearch',
				{ query, dateTs, typeIds },
			);

			return [null, mapResponseToData(response)];
		}
		catch (error)
		{
			return [error as Error, null];
		}
	}

	getMainResources(shortSlotsOnly: boolean): Promise<MainResourcesResult>
	{
		return this.#mainResourcesRequests.get(
			String(shortSlotsOnly),
			() => this.#requestMainResources(shortSlotsOnly),
		);
	}

	clearMainResourcesCache(): void
	{
		this.#mainResourcesRequests.clear();
	}

	async #loadBatch(
		batches: DateBatches,
		idsToLoad: number[],
		dateTs: number,
		request: (ids: number[]) => Promise<ResourceDialogData>,
	): Promise<ResourceDialogData | null>
	{
		const ids = batches.pendingIds(dateTs, idsToLoad);
		if (!Type.isArrayFilled(ids))
		{
			await batches.all(dateTs);

			return null;
		}

		return batches.add(dateTs, ids, request(ids));
	}

	async #requestByIds(ids: number[], dateTs: number): Promise<ResourceDialogData>
	{
		const response: ResourceDialogResponse = await apiClient.post('ResourceDialog.loadByIds', { ids, dateTs });

		return mapResponseToData(response);
	}

	async #requestBySkuIds(ids: number[], dateTs: number): Promise<ResourceDialogData>
	{
		const response: ResourceDialogResponse = await apiClient.post('ResourceDialog.loadBySkuIds', { ids, dateTs });

		return mapResponseToData(response);
	}

	async #requestMainResources(shortSlotsOnly: boolean): Promise<MainResourcesResult>
	{
		try
		{
			const resourceDtos: ResourceDto[] = await apiClient.post(
				'ResourceDialog.getMainResources',
				{ shortSlotsOnly },
			);

			return [null, mapMainResourcesToData(resourceDtos)];
		}
		catch (error)
		{
			return [error as Error, null];
		}
	}
}

export const resourceDialogService: ResourceDialogService = new ResourceDialogService();
