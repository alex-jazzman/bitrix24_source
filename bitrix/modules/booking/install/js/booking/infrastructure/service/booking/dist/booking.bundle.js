/* eslint-disable */
this.BX = this.BX || {};
this.BX.Booking = this.BX.Booking || {};
this.BX.Booking.Infrastructure = this.BX.Booking.Infrastructure || {};
(function (exports, booking_lib_apiClient, booking_lib_requestCache, main_core, booking_infrastructure_service_crmClient, booking_infrastructure_service_resource) {
	'use strict';

	function mapModelToDto(booking) {
		const mappings = {
			id: () => Number(booking.id) || 0,
			resources: () => booking.resourcesIds.map(id => ({
				id
			})),
			primaryClient: () => mapClientRefToDto(booking.clients?.[0]),
			clients: () => booking.clients?.map(client => mapClientRefToDto(client)),
			name: () => booking.name,
			datePeriod: () => ({
				from: {
					timestamp: booking.dateFromTs / 1000,
					timezone: booking.timezoneFrom
				},
				to: {
					timestamp: booking.dateToTs / 1000,
					timezone: booking.timezoneTo
				}
			}),
			isConfirmed: () => booking.isConfirmed,
			rrule: () => booking.rrule,
			note: () => booking.note,
			visitStatus: () => booking.visitStatus,
			externalData: () => booking.externalData?.map(item => mapExternalDataToDto(item)),
			skus: () => booking.skus,
			payment: () => booking.payment
		};
		const dependentFields = new Map([['resources', ['resourcesIds']], ['datePeriod', ['dateFromTs', 'dateToTs']]]);
		return Object.keys(mappings).reduce((result, field) => {
			const dependencies = dependentFields.get(field);
			const hasDependencies = dependencies ? dependencies.every(dep => dep in booking) : true;
			if (hasDependencies && (field in booking || dependencies)) {
				const value = mappings[field]();
				if (value !== undefined) {
					result[field] = value;
				}
			}
			return result;
		}, {});
	}
	function mapDtoToModel(bookingDto) {
		const clients = bookingDto.clients.filter(client => main_core.Type.isArrayFilled(Object.values(client.data))).map(client => mapClientRefToModel(client));
		const booking = {
			id: bookingDto.id,
			updatedAt: bookingDto.updatedAt,
			resourcesIds: getSortedResourcesByPrimary(bookingDto),
			primaryClient: clients?.[0],
			clients,
			counter: bookingDto.counter,
			counters: bookingDto.counters,
			createdAt: bookingDto.createdAt * 1000,
			name: bookingDto.name,
			dateFromTs: bookingDto.datePeriod.from.timestamp * 1000,
			timezoneFrom: bookingDto.datePeriod.from.timezone,
			dateToTs: bookingDto.datePeriod.to.timestamp * 1000,
			timezoneTo: bookingDto.datePeriod.to.timezone,
			isConfirmed: bookingDto.isConfirmed ?? false,
			rrule: bookingDto.rrule,
			note: bookingDto.note,
			visitStatus: bookingDto.visitStatus,
			externalData: bookingDto.externalData?.map(item => mapExternalDataToModel(item)),
			isConfirmationSent: bookingDto.isConfirmationSent ?? false,
			skus: bookingDto.skus,
			payment: bookingDto.payment,
			source: bookingDto.source
		};
		return Object.fromEntries(Object.entries(booking).filter(([, value]) => !main_core.Type.isUndefined(value)));
	}
	function mapDtoToBookingData(bookingDto) {
		return {
			booking: mapDtoToModel(bookingDto),
			clients: extractClients([bookingDto])
		};
	}
	function getSortedResourcesByPrimary({
		resources
	}) {
		const sortedResources = [resources.find(resource => resource.isPrimary), ...resources.filter(resource => !resource.isPrimary)];
		return sortedResources.map(({
			id
		}) => id);
	}
	function mapModelToCreateFromWaitListItemDto(waitListItemId, booking) {
		return {
			waitListItemId,
			resources: booking.resourcesIds.map(id => ({
				id
			})),
			datePeriod: {
				from: {
					timestamp: booking.dateFromTs / 1000,
					timezone: booking.timezoneFrom
				},
				to: {
					timestamp: booking.dateToTs / 1000,
					timezone: booking.timezoneTo
				}
			}
		};
	}
	function extractBookings(bookingDtos) {
		return bookingDtos.map(bookingDto => mapDtoToModel(bookingDto));
	}
	function extractBookingsIds(bookingDtos) {
		return bookingDtos.map(({
			id
		}) => id);
	}
	function extractClients(bookingDtos) {
		return bookingDtos.flatMap(({
			clients
		}) => clients).map(clientDto => booking_infrastructure_service_crmClient.crmClientService.fromDto(clientDto));
	}
	function extractResources(bookingDtos) {
		return bookingDtos.flatMap(({
			resources
		}) => resources).map(resourceDto => booking_infrastructure_service_resource.resourceService.fromDto(resourceDto));
	}
	function mapClientRefToModel(clientDto) {
		return {
			id: clientDto.id,
			type: clientDto.type
		};
	}
	function mapClientRefToDto(client) {
		if (!client) {
			return undefined;
		}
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

	class BookingService {
		#filterRequests = new booking_lib_requestCache.RequestCache();
		fromDto(bookingDto) {
			return mapDtoToModel(bookingDto);
		}
		fromPullPayload(bookingDto) {
			return {
				booking: mapDtoToModel(bookingDto),
				clients: extractClients([bookingDto]),
				resources: extractResources([bookingDto])
			};
		}
		async add(booking) {
			try {
				const dto = await booking_lib_apiClient.apiClient.post('Booking.add', {
					booking: mapModelToDto(booking)
				});
				return [null, mapDtoToBookingData(dto)];
			} catch (error) {
				return [error, null];
			}
		}
		async addList(bookings) {
			try {
				const dtos = await booking_lib_apiClient.apiClient.post('Booking.addList', {
					bookingList: bookings.map(booking => mapModelToDto(booking))
				});
				return [null, extractBookings(dtos)];
			} catch (error) {
				return [error, null];
			}
		}
		async update(booking) {
			try {
				const dto = await booking_lib_apiClient.apiClient.post('Booking.update', {
					booking: mapModelToDto(booking)
				});
				return [null, mapDtoToBookingData(dto)];
			} catch (error) {
				return [error, null];
			}
		}
		async confirm(id, isConfirmed) {
			try {
				const dto = await booking_lib_apiClient.apiClient.post('Booking.confirm', {
					id,
					isConfirmed
				});
				return [null, mapDtoToModel(dto)];
			} catch (error) {
				return [error, null];
			}
		}
		async delete(id) {
			try {
				await booking_lib_apiClient.apiClient.post('Booking.delete', {
					id
				});
				return [null, undefined];
			} catch (error) {
				return [error, null];
			}
		}
		async deleteList(ids) {
			try {
				await booking_lib_apiClient.apiClient.post('Booking.deleteList', {
					ids
				});
				return [null, undefined];
			} catch (error) {
				return [error, null];
			}
		}
		async createFromWaitListItem(waitListItemId, booking) {
			try {
				const dto = await booking_lib_apiClient.apiClient.post('Booking.createFromWaitListItem', mapModelToCreateFromWaitListItemDto(waitListItemId, booking));
				return [null, mapDtoToBookingData(dto)];
			} catch (error) {
				return [error, null];
			}
		}
		async createDeal(bookingId, categoryId = null) {
			try {
				const dto = await booking_lib_apiClient.apiClient.post('Booking.createDeal', {
					bookingId,
					...(categoryId === null ? {} : {
						categoryId
					})
				});
				return [null, mapDtoToModel(dto)];
			} catch (error) {
				return [error, null];
			}
		}
		list(filter) {
			return this.#filterRequests.get(JSON.stringify(filter), () => this.#requestList(filter));
		}
		isLastListRequest(filter) {
			return this.#filterRequests.isLast(JSON.stringify(filter));
		}
		clearFilterCache() {
			this.#filterRequests.clear();
		}
		listByIds(ids) {
			return this.#requestList({
				ID: ids
			});
		}
		async canChangeDate(bookingId, dateFromTs, dateToTs) {
			try {
				const isAllowed = await booking_lib_apiClient.apiClient.post('Booking.canChangeDate', {
					bookingId,
					dateFromTs: Math.floor(dateFromTs / 1000),
					dateToTs: Math.floor(dateToTs / 1000)
				});
				return [null, isAllowed];
			} catch (error) {
				return [error, null];
			}
		}
		async #requestList(filter) {
			try {
				const dtos = await booking_lib_apiClient.apiClient.post('Booking.list', {
					filter,
					select: ['RESOURCES', 'CLIENTS', 'EXTERNAL_DATA', 'NOTE', 'SKUS'],
					withCounters: true,
					withClientData: true,
					withExternalData: true,
					withSkus: true
				}, {
					navigation: {
						page: 'all'
					}
				});
				return [null, {
					bookings: extractBookings(dtos),
					bookingIds: extractBookingsIds(dtos),
					clients: extractClients(dtos),
					resources: extractResources(dtos)
				}];
			} catch (error) {
				return [error, null];
			}
		}
	}
	const bookingService = new BookingService();

	exports.bookingService = bookingService;

})(this.BX.Booking.Infrastructure.Service = this.BX.Booking.Infrastructure.Service || {}, BX.Booking.Lib, BX.Booking.Lib, BX, BX.Booking.Infrastructure.Service, BX.Booking.Infrastructure.Service);
//# sourceMappingURL=booking.bundle.js.map
