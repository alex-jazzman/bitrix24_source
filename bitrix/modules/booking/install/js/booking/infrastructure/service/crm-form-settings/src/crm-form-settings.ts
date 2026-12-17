import { type ServiceResult } from 'booking.const';
import { apiClient } from 'booking.lib.api-client';
import { type ResourceSkuRelationsModel } from 'booking.model.resources';
import { type CatalogSkuEntityOptions } from 'booking.model.sku';

import { mapResourceDtoToModel, mapSkuRelationsToModels } from './mappers';
import {
	type CrmFormResource,
	type ResourceDto,
	type ResourceSkuRelationsData,
	type ResourceSkuRequest,
} from './types';

export class CrmFormSettingsService
{
	async getResources(ids: number[]): Promise<ServiceResult<CrmFormResource[]>>
	{
		try
		{
			const resources: ResourceDto[] = await apiClient.post('CrmForm.SettingsForm.getResources', { ids });

			return [null, resources.map(
				(resourceDto: ResourceDto): CrmFormResource => mapResourceDtoToModel(resourceDto),
			)];
		}
		catch (error)
		{
			return [error as Error, null];
		}
	}

	// Returned verbatim: the payload is spread into ui.entity-selector options and its empty
	// form is the "no catalog access" marker, so field-by-field mapping would change behaviour.
	async getCatalogSkuEntityOptions(): Promise<ServiceResult<CatalogSkuEntityOptions>>
	{
		try
		{
			const options: CatalogSkuEntityOptions = await apiClient.post(
				'CrmForm.SettingsForm.getCatalogSkuEntityOptions',
				{},
			);

			return [null, options];
		}
		catch (error)
		{
			return [error as Error, null];
		}
	}

	async getDefaultResourceSkuRelations(): Promise<ServiceResult<ResourceSkuRelationsModel[]>>
	{
		try
		{
			const data: ResourceSkuRelationsData = await apiClient.post(
				'CrmForm.SettingsForm.getDefaultResourceSkuRelations',
				{},
			);

			return [null, mapSkuRelationsToModels(data)];
		}
		catch (error)
		{
			return [error as Error, null];
		}
	}

	async getFormSpecificResourceSkuRelations(
		resources: ResourceSkuRequest[],
	): Promise<ServiceResult<ResourceSkuRelationsModel[]>>
	{
		try
		{
			const data: ResourceSkuRelationsData = await apiClient.post(
				'CrmForm.SettingsForm.getFormSpecificResourceSkuRelations',
				{ resources },
			);

			return [null, mapSkuRelationsToModels(data)];
		}
		catch (error)
		{
			return [error as Error, null];
		}
	}
}

export const crmFormSettingsService: CrmFormSettingsService = new CrmFormSettingsService();
