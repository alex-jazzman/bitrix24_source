/* eslint-disable */
this.BX = this.BX || {};
this.BX.Booking = this.BX.Booking || {};
(function (exports, booking_const, booking_lib_store, booking_infrastructure_service_crmFormSettings, booking_infrastructure_service_resourceType) {
	'use strict';

	class CrmFormFeature {
		#getResourcesRequest = null;
		#getResourcesTypesRequest = null;
		#getCatalogSkuEntityOptionsRequest = null;
		#getDefaultResourceSkuRelations = null;
		async getResources(ids) {
			this.#getResourcesRequest ??= this.#requestResources;
			const [error, resources] = await this.#getResourcesRequest(ids);
			if (error !== null) {
				console.error('CrmFormFeature: get resources error', error);
				return [];
			}
			return resources;
		}
		async getCatalogSkuEntityOptions() {
			this.#getCatalogSkuEntityOptionsRequest ??= this.#requestCatalogSkuEntityOptions;
			const [error, options] = await this.#getCatalogSkuEntityOptionsRequest();
			if (error !== null) {
				console.error('CrmFormFeature: get CatalogSkuEntityOptions error', error);
				return null;
			}
			return options;
		}
		async getResourceTypeList() {
			try {
				this.#getResourcesTypesRequest ??= this.#requestResourceTypeList;
				const [error, resourceTypes] = await this.#getResourcesTypesRequest();
				if (error !== null) {
					throw error;
				}
				await booking_lib_store.bookingStore.get().dispatch(`${booking_const.Model.ResourceTypes}/upsertMany`, resourceTypes);
			} catch (error) {
				console.error('CrmFormFeature: get resource types error', error);
			}
		}
		getResourceSkuRelations(resources = []) {
			if (resources.length === 0) {
				return this.getDefaultResourceSkuRelations();
			}
			return this.getFormSpecificResourceSkuRelations(resources);
		}
		async getDefaultResourceSkuRelations() {
			this.#getDefaultResourceSkuRelations ??= this.#requestDefaultResourceSkuRelations;
			const [error, relations] = await this.#getDefaultResourceSkuRelations();
			if (error !== null) {
				console.error('CrmFormFeature: get default resource skus relations error', error);
				return [];
			}
			return relations;
		}
		async getFormSpecificResourceSkuRelations(resources) {
			const [error, relations] = await booking_infrastructure_service_crmFormSettings.crmFormSettingsService.getFormSpecificResourceSkuRelations(resources);
			if (error !== null) {
				console.error('CrmFormFeature: get default resource skus relations error', error);
				return [];
			}
			return relations;
		}
		#requestResources(ids) {
			return booking_infrastructure_service_crmFormSettings.crmFormSettingsService.getResources(ids);
		}
		#requestCatalogSkuEntityOptions() {
			return booking_infrastructure_service_crmFormSettings.crmFormSettingsService.getCatalogSkuEntityOptions();
		}
		#requestDefaultResourceSkuRelations() {
			return booking_infrastructure_service_crmFormSettings.crmFormSettingsService.getDefaultResourceSkuRelations();
		}
		#requestResourceTypeList() {
			return booking_infrastructure_service_resourceType.resourceTypeService.list();
		}
	}
	const crmFormFeature = new CrmFormFeature();

	exports.crmFormFeature = crmFormFeature;

})(this.BX.Booking.Feature = this.BX.Booking.Feature || {}, BX.Booking.Const, BX.Booking.Lib, BX.Booking.Infrastructure.Service, BX.Booking.Infrastructure.Service);
//# sourceMappingURL=crm-form.bundle.js.map
