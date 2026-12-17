/* eslint-disable */
this.BX = this.BX || {};
this.BX.Booking = this.BX.Booking || {};
this.BX.Booking.Infrastructure = this.BX.Booking.Infrastructure || {};
(function (exports, booking_lib_apiClient, main_core, booking_infrastructure_service_crmClient) {
	'use strict';

	function mapModelToDto(waitListItem) {
		return {
			id: waitListItem.id,
			createdBy: waitListItem.createdBy,
			createdAt: waitListItem.createdAt / 1000,
			updatedAt: waitListItem.updatedAt / 1000,
			clients: waitListItem.clients?.map(client => mapClientRefToDto(client)),
			note: waitListItem.note,
			externalData: waitListItem.externalData?.map(item => mapExternalDataToDto(item))
		};
	}
	function mapDtoToModel(waitListItemDto) {
		const clients = waitListItemDto.clients.filter(client => main_core.Type.isArrayFilled(Object.values(client.data)));
		return {
			id: waitListItemDto.id,
			createdBy: waitListItemDto.createdBy,
			createdAt: waitListItemDto.createdAt * 1000,
			updatedAt: waitListItemDto.updatedAt * 1000,
			clients: clients.map(client => mapClientRefToModel(client)),
			note: waitListItemDto.note,
			externalData: waitListItemDto.externalData.map(item => mapExternalDataToModel(item))
		};
	}
	function extractClients(waitListItemDtos) {
		return waitListItemDtos.flatMap(({
			clients
		}) => clients).map(clientDto => booking_infrastructure_service_crmClient.crmClientService.fromDto(clientDto));
	}
	function mapClientRefToModel(clientDto) {
		return {
			id: clientDto.id,
			type: clientDto.type
		};
	}
	function mapClientRefToDto(client) {
		return {
			id: client.id,
			type: client.type
		};
	}
	function mapExternalDataToModel(dto) {
		return {
			moduleId: dto.moduleId,
			entityTypeId: dto.entityTypeId,
			value: dto.value,
			data: dto.data
		};
	}
	function mapExternalDataToDto(externalData) {
		return {
			moduleId: externalData.moduleId,
			entityTypeId: externalData.entityTypeId,
			value: externalData.value,
			data: externalData.data
		};
	}

	class WaitListItemService {
		fromDto(waitListItemDto) {
			return mapDtoToModel(waitListItemDto);
		}
		fromPullPayload(waitListItemDto) {
			return {
				waitListItem: mapDtoToModel(waitListItemDto),
				clients: extractClients([waitListItemDto])
			};
		}
		async get(id) {
			try {
				const dto = await booking_lib_apiClient.apiClient.post('WaitListItem.get', {
					id
				});
				return [null, mapDtoToModel(dto)];
			} catch (error) {
				return [error, null];
			}
		}
		async add(waitListItem) {
			try {
				const dto = await booking_lib_apiClient.apiClient.post('WaitListItem.add', {
					waitListItem: mapModelToDto(waitListItem)
				});
				return [null, mapDtoToModel(dto)];
			} catch (error) {
				return [error, null];
			}
		}
		async createFromBooking(bookingId) {
			try {
				const dto = await booking_lib_apiClient.apiClient.post('WaitListItem.createFromBooking', {
					bookingId
				});
				return [null, mapDtoToModel(dto)];
			} catch (error) {
				return [error, null];
			}
		}
		async update(waitListItem) {
			try {
				const dto = await booking_lib_apiClient.apiClient.post('WaitListItem.update', {
					waitListItem: mapModelToDto(waitListItem)
				});
				return [null, {
					waitListItem: mapDtoToModel(dto),
					clients: extractClients([dto])
				}];
			} catch (error) {
				return [error, null];
			}
		}
		async delete(id) {
			try {
				await booking_lib_apiClient.apiClient.post('WaitListItem.delete', {
					id
				});
				return [null, undefined];
			} catch (error) {
				return [error, null];
			}
		}
		async deleteList(ids) {
			try {
				await booking_lib_apiClient.apiClient.post('WaitListItem.deleteList', {
					ids
				});
				return [null, undefined];
			} catch (error) {
				return [error, null];
			}
		}
	}
	const waitListItemService = new WaitListItemService();

	exports.waitListItemService = waitListItemService;

})(this.BX.Booking.Infrastructure.Service = this.BX.Booking.Infrastructure.Service || {}, BX.Booking.Lib, BX, BX.Booking.Infrastructure.Service);
//# sourceMappingURL=wait-list-item.bundle.js.map
