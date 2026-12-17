/* eslint-disable */
this.BX = this.BX || {};
this.BX.Booking = this.BX.Booking || {};
this.BX.Booking.Infrastructure = this.BX.Booking.Infrastructure || {};
(function (exports, booking_lib_apiClient, booking_const, booking_lib_utils) {
	'use strict';

	function mapDtoToModel(resourceDto) {
		return {
			id: resourceDto.id,
			typeId: resourceDto.type.id,
			name: resourceDto.name,
			description: resourceDto.description,
			avatar: resourceDto?.avatar ? {
				id: resourceDto.avatar.id,
				url: resourceDto.avatar.url
			} : null,
			slotRanges: resourceDto.slotRanges.map(slotRange => ({
				...slotRange,
				weekDays: Object.values(slotRange.weekDays)
			})),
			counter: resourceDto.counter,
			isMain: resourceDto.isMain,
			isPrimary: resourceDto.isPrimary,
			isDeleted: resourceDto.isDeleted,
			isOverbookingAllowed: resourceDto.isOverbookingAllowed ?? true,
			isDealCreationEnabled: resourceDto.isDealCreationEnabled ?? true,
			dealCategoryId: resourceDto.dealCategoryId ?? null,
			createdBy: resourceDto.createdBy,
			createdAt: resourceDto.createdAt,
			updatedAt: resourceDto.updatedAt,
			deletedAt: resourceDto.deletedAt,
			unavailableFrom: resourceDto.unavailableFrom ?? null,
			unavailableUntil: resourceDto.unavailableUntil,
			senderCode: resourceDto.senderCode,
			isInfoNotificationOn: resourceDto.isInfoNotificationOn,
			templateTypeInfo: resourceDto.templateTypeInfo,
			infoNotificationDelay: resourceDto.infoNotificationDelay,
			isCancellationNotificationOn: resourceDto.isCancellationNotificationOn,
			cancellationNotificationDelay: resourceDto.cancellationNotificationDelay,
			isConfirmationNotificationOn: resourceDto.isConfirmationNotificationOn,
			templateTypeConfirmation: resourceDto.templateTypeConfirmation,
			confirmationNotificationDelay: resourceDto.confirmationNotificationDelay,
			confirmationNotificationRepetitions: resourceDto.confirmationNotificationRepetitions,
			confirmationNotificationRepetitionsInterval: resourceDto.confirmationNotificationRepetitionsInterval,
			confirmationCounterDelay: resourceDto.confirmationCounterDelay,
			isReminderNotificationOn: resourceDto.isReminderNotificationOn,
			templateTypeReminder: resourceDto.templateTypeReminder,
			reminderNotificationDelay: resourceDto.reminderNotificationDelay,
			isDelayedNotificationOn: resourceDto.isDelayedNotificationOn,
			templateTypeDelayed: resourceDto.templateTypeDelayed,
			delayedNotificationDelay: resourceDto.delayedNotificationDelay,
			delayedCounterDelay: resourceDto.delayedCounterDelay,
			isFeedbackNotificationOn: resourceDto.isFeedbackNotificationOn,
			templateTypeFeedback: resourceDto.templateTypeFeedback,
			entities: resourceDto.entities || [],
			skus: resourceDto.skus,
			skusYandex: resourceDto.skusYandex
		};
	}
	async function mapModelToDto(resource) {
		return {
			id: resource.id,
			type: {
				id: resource.typeId
			},
			name: resource.name,
			description: resource.description,
			avatar: resource?.avatar ? {
				id: resource.avatar.id,
				url: resource.avatar.url,
				encodedFile: resource.avatar.file ? await booking_lib_utils.Utils.file.getBase64(resource.avatar.file) : null
			} : null,
			slotRanges: resource.slotRanges,
			counter: null,
			isMain: resource.isMain,
			isDeleted: resource.isDeleted,
			isOverbookingAllowed: resource.isOverbookingAllowed,
			isDealCreationEnabled: resource.isDealCreationEnabled ?? true,
			dealCategoryId: resource.dealCategoryId ?? null,
			createdBy: null,
			createdAt: null,
			updatedAt: null,
			senderCode: resource.senderCode,
			isInfoNotificationOn: resource.isInfoNotificationOn,
			templateTypeInfo: resource.templateTypeInfo,
			infoNotificationDelay: resource.infoNotificationDelay,
			isCancellationNotificationOn: resource.isCancellationNotificationOn,
			cancellationNotificationDelay: resource.cancellationNotificationDelay,
			isConfirmationNotificationOn: resource.isConfirmationNotificationOn,
			templateTypeConfirmation: resource.templateTypeConfirmation,
			confirmationNotificationDelay: resource.confirmationNotificationDelay,
			confirmationNotificationRepetitions: resource.confirmationNotificationRepetitions,
			confirmationNotificationRepetitionsInterval: resource.confirmationNotificationRepetitionsInterval,
			confirmationCounterDelay: resource.confirmationCounterDelay,
			isReminderNotificationOn: resource.isReminderNotificationOn,
			templateTypeReminder: resource.templateTypeReminder,
			reminderNotificationDelay: resource.reminderNotificationDelay,
			isDelayedNotificationOn: resource.isDelayedNotificationOn,
			templateTypeDelayed: resource.templateTypeDelayed,
			delayedNotificationDelay: resource.delayedNotificationDelay,
			delayedCounterDelay: resource.delayedCounterDelay,
			isFeedbackNotificationOn: resource.isFeedbackNotificationOn,
			templateTypeFeedback: resource.templateTypeFeedback,
			entities: filterLinkedCalendarEntities(resource.entities),
			skus: resource.skus,
			skusYandex: resource.skusYandex
		};
	}
	function filterLinkedCalendarEntities(entities) {
		return entities.filter(entity => !(entity.entityType === booking_const.ResourceEntityType.Calendar && entity.data?.userIds.length === 0));
	}
	function mapDeleteResultDtoToModel(dto) {
		return {
			removedBookingIds: dto.removedBookingIds
		};
	}
	function mapRefusalToRemovalChunk(refusal) {
		const chunk = refusal?.data ?? null;
		return Array.isArray(chunk?.removedBookingIds) ? chunk : null;
	}

	class ResourceService {
		fromDto(resourceDto) {
			return mapDtoToModel(resourceDto);
		}
		toDto(resource) {
			return mapModelToDto(resource);
		}
		async add(resource, sourceResourceId = null) {
			try {
				const payload = await mapModelToDto(resource);
				const dto = await booking_lib_apiClient.apiClient.post('Resource.add', {
					resource: {
						...payload,
						avatar: payload.avatar ? {
							...payload.avatar,
							id: null
						} : null
					},
					sourceResourceId
				});
				return [null, mapDtoToModel(dto)];
			} catch (error) {
				return [error, null];
			}
		}
		async update(resource) {
			try {
				const dto = await booking_lib_apiClient.apiClient.post('Resource.update', {
					resource: await mapModelToDto(resource)
				});
				return [null, mapDtoToModel(dto)];
			} catch (error) {
				return [error, null];
			}
		}
		async delete(resourceId) {
			try {
				const dto = await booking_lib_apiClient.apiClient.post('Resource.delete', {
					id: resourceId
				});
				return [null, mapDeleteResultDtoToModel(dto)];
			} catch (error) {
				return [error, null];
			}
		}
		async forceDelete(resourceId) {
			try {
				const dto = await booking_lib_apiClient.apiClient.post('Resource.forceDelete', {
					id: resourceId
				});
				return [null, mapDeleteResultDtoToModel(dto)];
			} catch (error) {
				return [error, null];
			}
		}
		async hasFutureBookings(resourceId) {
			try {
				const hasBookings = await booking_lib_apiClient.apiClient.post('Resource.hasFutureBookings', {
					resourceId
				});
				return [null, hasBookings];
			} catch (error) {
				return [error, null];
			}
		}
		async hasBookingsInPeriod(request) {
			try {
				const hasBookings = await booking_lib_apiClient.apiClient.post('Resource.hasBookingsInPeriod', request);
				return [null, hasBookings];
			} catch (error) {
				return [error, null];
			}
		}
		async countBookingsInPeriod(request) {
			try {
				const result = await booking_lib_apiClient.apiClient.post('Resource.countBookingsInPeriod', request);
				return [null, result];
			} catch (error) {
				return [error, null];
			}
		}
		async setUnavailability(request) {
			try {
				await booking_lib_apiClient.apiClient.post('Resource.setUnavailability', request);
				return [null, null];
			} catch (error) {
				return [error, null];
			}
		}
		async transferBookingsChunk(request) {
			try {
				const chunk = await booking_lib_apiClient.apiClient.post('Resource.transferBookingsChunk', request);
				return [null, chunk];
			} catch (error) {
				return [error, null];
			}
		}
		async forceSetUnavailabilityChunk(request) {
			try {
				const chunk = await booking_lib_apiClient.apiClient.post('Resource.forceSetUnavailabilityChunk', request);
				return [null, chunk];
			} catch (error) {
				return [error, mapRefusalToRemovalChunk(error)];
			}
		}
		async clearUnavailability(resourceId) {
			try {
				await booking_lib_apiClient.apiClient.post('Resource.clearUnavailability', {
					resourceId
				});
				return [null, null];
			} catch (error) {
				return [error, null];
			}
		}
	}
	const resourceService = new ResourceService();

	exports.resourceService = resourceService;

})(this.BX.Booking.Infrastructure.Service = this.BX.Booking.Infrastructure.Service || {}, BX.Booking.Lib, BX.Booking.Const, BX.Booking);
//# sourceMappingURL=resource.bundle.js.map
