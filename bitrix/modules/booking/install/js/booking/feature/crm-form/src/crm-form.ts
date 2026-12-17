import { Model, type ServiceResult } from 'booking.const';
import { bookingStore } from 'booking.lib.store';
import {
	crmFormSettingsService,
	type CrmFormResource,
	type ResourceSkuRequest,
} from 'booking.infrastructure.service.crm-form-settings';
import { resourceTypeService } from 'booking.infrastructure.service.resource-type';
import { type ResourceTypeModel } from 'booking.model.resource-types';
import { type ResourceSkuRelationsModel } from 'booking.model.resources';
import { type CatalogSkuEntityOptions } from 'booking.model.sku';

export class CrmFormFeature
{
	#getResourcesRequest: ((ids: number[]) => Promise<ServiceResult<CrmFormResource[]>>) | null = null;
	#getResourcesTypesRequest: (() => Promise<ServiceResult<ResourceTypeModel[]>>) | null = null;
	#getCatalogSkuEntityOptionsRequest: (() => Promise<ServiceResult<CatalogSkuEntityOptions>>) | null = null;
	#getDefaultResourceSkuRelations: (() => Promise<ServiceResult<ResourceSkuRelationsModel[]>>) | null = null;

	async getResources(ids: number[]): Promise<CrmFormResource[]>
	{
		this.#getResourcesRequest ??= this.#requestResources;

		const [error, resources] = await this.#getResourcesRequest(ids);

		if (error !== null)
		{
			console.error('CrmFormFeature: get resources error', error);

			return [];
		}

		return resources;
	}

	async getCatalogSkuEntityOptions(): Promise<CatalogSkuEntityOptions | null>
	{
		this.#getCatalogSkuEntityOptionsRequest ??= this.#requestCatalogSkuEntityOptions;

		const [error, options] = await this.#getCatalogSkuEntityOptionsRequest();

		if (error !== null)
		{
			console.error('CrmFormFeature: get CatalogSkuEntityOptions error', error);

			return null;
		}

		return options;
	}

	async getResourceTypeList(): Promise<void>
	{
		// The catch stays: it is also the failure path of the store write below.
		try
		{
			this.#getResourcesTypesRequest ??= this.#requestResourceTypeList;

			const [error, resourceTypes] = await this.#getResourcesTypesRequest();

			if (error !== null)
			{
				throw error;
			}

			await bookingStore.get().dispatch(`${Model.ResourceTypes}/upsertMany`, resourceTypes);
		}
		catch (error)
		{
			console.error('CrmFormFeature: get resource types error', error);
		}
	}

	getResourceSkuRelations(resources: ResourceSkuRequest[] = []): Promise<ResourceSkuRelationsModel[]>
	{
		if (resources.length === 0)
		{
			return this.getDefaultResourceSkuRelations();
		}

		return this.getFormSpecificResourceSkuRelations(resources);
	}

	async getDefaultResourceSkuRelations(): Promise<ResourceSkuRelationsModel[]>
	{
		this.#getDefaultResourceSkuRelations ??= this.#requestDefaultResourceSkuRelations;

		const [error, relations] = await this.#getDefaultResourceSkuRelations();

		if (error !== null)
		{
			console.error('CrmFormFeature: get default resource skus relations error', error);

			return [];
		}

		return relations;
	}

	async getFormSpecificResourceSkuRelations(
		resources: ResourceSkuRequest[],
	): Promise<ResourceSkuRelationsModel[]>
	{
		const [error, relations] = await crmFormSettingsService.getFormSpecificResourceSkuRelations(resources);

		if (error !== null)
		{
			console.error('CrmFormFeature: get default resource skus relations error', error);

			return [];
		}

		return relations;
	}

	#requestResources(ids: number[]): Promise<ServiceResult<CrmFormResource[]>>
	{
		return crmFormSettingsService.getResources(ids);
	}

	#requestCatalogSkuEntityOptions(): Promise<ServiceResult<CatalogSkuEntityOptions>>
	{
		return crmFormSettingsService.getCatalogSkuEntityOptions();
	}

	#requestDefaultResourceSkuRelations(): Promise<ServiceResult<ResourceSkuRelationsModel[]>>
	{
		return crmFormSettingsService.getDefaultResourceSkuRelations();
	}

	#requestResourceTypeList(): Promise<ServiceResult<ResourceTypeModel[]>>
	{
		return resourceTypeService.list();
	}
}

export const crmFormFeature: CrmFormFeature = new CrmFormFeature();
