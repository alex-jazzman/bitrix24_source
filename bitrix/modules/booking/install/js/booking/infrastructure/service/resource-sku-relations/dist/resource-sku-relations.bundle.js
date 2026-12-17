/* eslint-disable */
this.BX = this.BX || {};
this.BX.Booking = this.BX.Booking || {};
this.BX.Booking.Infrastructure = this.BX.Booking.Infrastructure || {};
(function (exports, booking_lib_apiClient) {
	'use strict';

	function mapDtoToModel(resource) {
		return {
			id: resource.id,
			typeId: resource.type?.id,
			name: resource.name,
			skus: resource.skus,
			avatar: resource?.avatar ? {
				id: resource.avatar.id,
				url: resource.avatar.url
			} : null
		};
	}
	function mapModelToDto(resource) {
		return {
			id: resource.id,
			type: {
				id: resource.typeId
			},
			name: resource.name,
			skus: resource.skus,
			avatar: resource?.avatar ? {
				id: resource.avatar.id,
				url: resource.avatar.url
			} : null
		};
	}

	class ResourceSkuRelationsService {
		fromDto(resourceDto) {
			return mapDtoToModel(resourceDto);
		}
		async get() {
			try {
				const {
					resources
				} = await booking_lib_apiClient.apiClient.get('ResourceSkuRelations.get');
				return [null, resources.map(resourceDto => mapDtoToModel(resourceDto))];
			} catch (error) {
				return [error, null];
			}
		}
		async save(resources) {
			try {
				await booking_lib_apiClient.apiClient.post('ResourceSkuRelations.save', {
					resources: resources.map(resource => {
						return mapModelToDto(resource);
					})
				});
				return [null, undefined];
			} catch (error) {
				return [error, null];
			}
		}
	}
	const resourceSkuRelationsService = new ResourceSkuRelationsService();

	exports.resourceSkuRelationsService = resourceSkuRelationsService;

})(this.BX.Booking.Infrastructure.Service = this.BX.Booking.Infrastructure.Service || {}, BX.Booking.Lib);
//# sourceMappingURL=resource-sku-relations.bundle.js.map
