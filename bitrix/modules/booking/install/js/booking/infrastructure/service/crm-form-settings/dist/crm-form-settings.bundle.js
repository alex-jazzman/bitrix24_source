/* eslint-disable */
this.BX = this.BX || {};
this.BX.Booking = this.BX.Booking || {};
this.BX.Booking.Infrastructure = this.BX.Booking.Infrastructure || {};
(function (exports, booking_lib_apiClient, booking_infrastructure_service_resourceSkuRelations) {
	'use strict';

	function mapResourceDtoToModel(resourceDto) {
		return {
			id: resourceDto.id,
			name: resourceDto.name,
			typeName: resourceDto.typeName,
			slotRanges: resourceDto.slotRanges
		};
	}
	function mapSkuRelationsToModels(data) {
		return data.resources.map(dto => booking_infrastructure_service_resourceSkuRelations.resourceSkuRelationsService.fromDto(dto));
	}

	class CrmFormSettingsService {
		async getResources(ids) {
			try {
				const resources = await booking_lib_apiClient.apiClient.post('CrmForm.SettingsForm.getResources', {
					ids
				});
				return [null, resources.map(resourceDto => mapResourceDtoToModel(resourceDto))];
			} catch (error) {
				return [error, null];
			}
		}
		async getCatalogSkuEntityOptions() {
			try {
				const options = await booking_lib_apiClient.apiClient.post('CrmForm.SettingsForm.getCatalogSkuEntityOptions', {});
				return [null, options];
			} catch (error) {
				return [error, null];
			}
		}
		async getDefaultResourceSkuRelations() {
			try {
				const data = await booking_lib_apiClient.apiClient.post('CrmForm.SettingsForm.getDefaultResourceSkuRelations', {});
				return [null, mapSkuRelationsToModels(data)];
			} catch (error) {
				return [error, null];
			}
		}
		async getFormSpecificResourceSkuRelations(resources) {
			try {
				const data = await booking_lib_apiClient.apiClient.post('CrmForm.SettingsForm.getFormSpecificResourceSkuRelations', {
					resources
				});
				return [null, mapSkuRelationsToModels(data)];
			} catch (error) {
				return [error, null];
			}
		}
	}
	const crmFormSettingsService = new CrmFormSettingsService();

	exports.crmFormSettingsService = crmFormSettingsService;

})(this.BX.Booking.Infrastructure.Service = this.BX.Booking.Infrastructure.Service || {}, BX.Booking.Lib, BX.Booking.Infrastructure.Service);
//# sourceMappingURL=crm-form-settings.bundle.js.map
