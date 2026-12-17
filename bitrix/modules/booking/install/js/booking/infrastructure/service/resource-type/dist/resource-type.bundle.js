/* eslint-disable */
this.BX = this.BX || {};
this.BX.Booking = this.BX.Booking || {};
this.BX.Booking.Infrastructure = this.BX.Booking.Infrastructure || {};
(function (exports, booking_lib_apiClient) {
	'use strict';

	function mapDtoToModel(resourceTypeDto) {
		return {
			id: resourceTypeDto.id,
			moduleId: resourceTypeDto.moduleId,
			name: resourceTypeDto.name,
			code: resourceTypeDto.code,
			resourcesCnt: resourceTypeDto.resourcesCnt,
			senderCode: resourceTypeDto.senderCode,
			isInfoNotificationOn: resourceTypeDto.isInfoNotificationOn,
			templateTypeInfo: resourceTypeDto.templateTypeInfo,
			infoNotificationDelay: resourceTypeDto.infoNotificationDelay,
			isConfirmationNotificationOn: resourceTypeDto.isConfirmationNotificationOn,
			templateTypeConfirmation: resourceTypeDto.templateTypeConfirmation,
			confirmationNotificationDelay: resourceTypeDto.confirmationNotificationDelay,
			confirmationNotificationRepetitions: resourceTypeDto.confirmationNotificationRepetitions,
			confirmationNotificationRepetitionsInterval: resourceTypeDto.confirmationNotificationRepetitionsInterval,
			confirmationCounterDelay: resourceTypeDto.confirmationCounterDelay,
			isReminderNotificationOn: resourceTypeDto.isReminderNotificationOn,
			templateTypeReminder: resourceTypeDto.templateTypeReminder,
			reminderNotificationDelay: resourceTypeDto.reminderNotificationDelay,
			isDelayedNotificationOn: resourceTypeDto.isDelayedNotificationOn,
			templateTypeDelayed: resourceTypeDto.templateTypeDelayed,
			delayedNotificationDelay: resourceTypeDto.delayedNotificationDelay,
			delayedCounterDelay: resourceTypeDto.delayedCounterDelay,
			isCancellationNotificationOn: resourceTypeDto.isCancellationNotificationOn,
			cancellationNotificationDelay: resourceTypeDto.cancellationNotificationDelay,
			isFeedbackNotificationOn: resourceTypeDto.isFeedbackNotificationOn,
			templateTypeFeedback: resourceTypeDto.templateTypeFeedback
		};
	}
	function mapModelToDto(resourceType) {
		return {
			id: resourceType.id,
			moduleId: resourceType.moduleId,
			name: resourceType.name,
			code: resourceType.code,
			resourcesCnt: resourceType.resourcesCnt,
			senderCode: resourceType.senderCode,
			isInfoNotificationOn: resourceType.isInfoNotificationOn,
			templateTypeInfo: resourceType.templateTypeInfo,
			infoNotificationDelay: resourceType.infoNotificationDelay,
			isConfirmationNotificationOn: resourceType.isConfirmationNotificationOn,
			templateTypeConfirmation: resourceType.templateTypeConfirmation,
			confirmationNotificationDelay: resourceType.confirmationNotificationDelay,
			confirmationNotificationRepetitions: resourceType.confirmationNotificationRepetitions,
			confirmationNotificationRepetitionsInterval: resourceType.confirmationNotificationRepetitionsInterval,
			confirmationCounterDelay: resourceType.confirmationCounterDelay,
			isReminderNotificationOn: resourceType.isReminderNotificationOn,
			templateTypeReminder: resourceType.templateTypeReminder,
			reminderNotificationDelay: resourceType.reminderNotificationDelay,
			isDelayedNotificationOn: resourceType.isDelayedNotificationOn,
			templateTypeDelayed: resourceType.templateTypeDelayed,
			delayedNotificationDelay: resourceType.delayedNotificationDelay,
			delayedCounterDelay: resourceType.delayedCounterDelay,
			isCancellationNotificationOn: resourceType.isCancellationNotificationOn,
			cancellationNotificationDelay: resourceType.cancellationNotificationDelay,
			isFeedbackNotificationOn: resourceType.isFeedbackNotificationOn,
			templateTypeFeedback: resourceType.templateTypeFeedback
		};
	}

	const LIST_SORT = {
		NAME: 'asc'
	};
	class ResourceTypeService {
		fromDto(resourceTypeDto) {
			return mapDtoToModel(resourceTypeDto);
		}
		async add(resourceType) {
			try {
				const dto = await booking_lib_apiClient.apiClient.post('ResourceType.add', {
					resourceType: mapModelToDto(resourceType)
				});
				return [null, mapDtoToModel(dto)];
			} catch (error) {
				return [error, null];
			}
		}
		async update(resourceType) {
			try {
				const dto = await booking_lib_apiClient.apiClient.post('ResourceType.update', {
					resourceType: mapModelToDto(resourceType)
				});
				return [null, mapDtoToModel(dto)];
			} catch (error) {
				return [error, null];
			}
		}
		async remove(id, newTypeId) {
			try {
				const removal = await booking_lib_apiClient.apiClient.post('ResourceType.delete', {
					id,
					newTypeId
				});
				return [null, {
					movedToTypeId: removal?.movedToTypeId ?? null,
					movedToType: removal?.movedToType ?? null,
					resourceIds: removal?.resourceIds ?? []
				}];
			} catch (error) {
				return [error, null];
			}
		}
		async list(params = {}) {
			try {
				const dtos = await booking_lib_apiClient.apiClient.post('ResourceType.list', this.#buildListRequest(params), this.#buildListNavigation(params));
				return [null, dtos.map(dto => mapDtoToModel(dto))];
			} catch (error) {
				return [error, null];
			}
		}
		#buildListRequest({
			searchQuery
		}) {
			const request = {
				sort: {
					...LIST_SORT
				}
			};
			if (searchQuery) {
				request.filter = {
					SEARCH_QUERY: searchQuery
				};
			}
			return request;
		}
		#buildListNavigation({
			offset = 0,
			limit
		}) {
			if (!limit) {
				return {};
			}
			return {
				navigation: {
					page: Math.floor(offset / limit) + 1,
					size: limit
				}
			};
		}
	}
	const resourceTypeService = new ResourceTypeService();

	exports.resourceTypeService = resourceTypeService;

})(this.BX.Booking.Infrastructure.Service = this.BX.Booking.Infrastructure.Service || {}, BX.Booking.Lib);
//# sourceMappingURL=resource-type.bundle.js.map
