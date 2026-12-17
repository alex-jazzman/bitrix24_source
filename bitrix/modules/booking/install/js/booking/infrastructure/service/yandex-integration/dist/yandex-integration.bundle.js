/* eslint-disable */
this.BX = this.BX || {};
this.BX.Booking = this.BX.Booking || {};
this.BX.Booking.Infrastructure = this.BX.Booking.Infrastructure || {};
(function (exports, booking_lib_apiClient, booking_infrastructure_service_resource, booking_lib_yandexCabinetLink) {
	'use strict';

	function mapDtoToModel(dto) {
		const resources = dto.resources.map(resourceDto => booking_infrastructure_service_resource.resourceService.fromDto(resourceDto));
		return {
			status: dto.status,
			catalogPermissions: dto.catalogPermissions,
			isResourceSkuRelationsSaved: dto.isResourceSkuRelationsSaved,
			resources,
			cabinetLink: dto.cabinetLink,
			timezone: dto.timezone,
			settings: dto.settings
		};
	}
	async function mapModelToDto(model) {
		const resources = [];
		for await (const resourceModel of model.resources) {
			resources.push(await booking_infrastructure_service_resource.resourceService.toDto(resourceModel));
		}
		return {
			resources,
			cabinetLink: model.cabinetLink,
			cabinetId: booking_lib_yandexCabinetLink.extractCabinetId(model.cabinetLink),
			timezone: model.timezone
		};
	}

	class YandexIntegrationService {
		async getConfiguration() {
			try {
				const dto = await booking_lib_apiClient.apiClient.post('YandexIntegration.getConfiguration', {});
				return [null, mapDtoToModel(dto)];
			} catch (error) {
				return [error, null];
			}
		}
		async saveConfiguration(model) {
			try {
				const configuration = await mapModelToDto(model);
				const dto = await booking_lib_apiClient.apiClient.post('YandexIntegration.saveConfiguration', {
					configuration
				});
				return [null, mapDtoToModel(dto)];
			} catch (error) {
				return [error, null];
			}
		}
		async deactivate() {
			try {
				const dto = await booking_lib_apiClient.apiClient.post('YandexIntegration.deactivate', {});
				return [null, mapDtoToModel(dto)];
			} catch (error) {
				return [error, null];
			}
		}
		async dropCounter() {
			try {
				await booking_lib_apiClient.apiClient.post('YandexIntegration.dropCounter', {});
				return [null, undefined];
			} catch (error) {
				return [error, null];
			}
		}
	}
	const yandexIntegrationService = new YandexIntegrationService();

	exports.yandexIntegrationService = yandexIntegrationService;

})(this.BX.Booking.Infrastructure.Service = this.BX.Booking.Infrastructure.Service || {}, BX.Booking.Lib, BX.Booking.Infrastructure.Service, BX.Booking.Lib);
//# sourceMappingURL=yandex-integration.bundle.js.map
