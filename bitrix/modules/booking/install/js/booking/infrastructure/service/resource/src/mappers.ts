import { ResourceEntityType } from 'booking.const';
import { Utils } from 'booking.lib.utils';
import {
	type IntegrationCalendarType,
	type ResourceModel,
	type ResourceModelWithFile,
} from 'booking.model.resources';

import {
	type ResourceDeleteResult,
	type ResourceDeleteResultDto,
	type ResourceDto,
	type ResourceDtoWithFile,
	type ResourceRemovalChunk,
} from './types';

export function mapDtoToModel(resourceDto: ResourceDto): ResourceModel
{
	return {
		id: resourceDto.id,
		typeId: resourceDto.type.id,
		name: resourceDto.name,
		description: resourceDto.description,
		avatar: resourceDto?.avatar ? {
			id: resourceDto.avatar.id,
			url: resourceDto.avatar.url,
		} : null,
		slotRanges: resourceDto.slotRanges.map((slotRange) => ({
			...slotRange,
			weekDays: Object.values(slotRange.weekDays),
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

		// info
		isInfoNotificationOn: resourceDto.isInfoNotificationOn,
		templateTypeInfo: resourceDto.templateTypeInfo,
		infoNotificationDelay: resourceDto.infoNotificationDelay,

		// cancellation
		isCancellationNotificationOn: resourceDto.isCancellationNotificationOn,
		cancellationNotificationDelay: resourceDto.cancellationNotificationDelay,

		// confirmation
		isConfirmationNotificationOn: resourceDto.isConfirmationNotificationOn,
		templateTypeConfirmation: resourceDto.templateTypeConfirmation,
		confirmationNotificationDelay: resourceDto.confirmationNotificationDelay,
		confirmationNotificationRepetitions: resourceDto.confirmationNotificationRepetitions,
		confirmationNotificationRepetitionsInterval: resourceDto.confirmationNotificationRepetitionsInterval,
		confirmationCounterDelay: resourceDto.confirmationCounterDelay,

		// reminder
		isReminderNotificationOn: resourceDto.isReminderNotificationOn,
		templateTypeReminder: resourceDto.templateTypeReminder,
		reminderNotificationDelay: resourceDto.reminderNotificationDelay,

		// delayed
		isDelayedNotificationOn: resourceDto.isDelayedNotificationOn,
		templateTypeDelayed: resourceDto.templateTypeDelayed,
		delayedNotificationDelay: resourceDto.delayedNotificationDelay,
		delayedCounterDelay: resourceDto.delayedCounterDelay,

		// feedback
		isFeedbackNotificationOn: resourceDto.isFeedbackNotificationOn,
		templateTypeFeedback: resourceDto.templateTypeFeedback,

		// integrationCalendar
		entities: resourceDto.entities || [],

		// skus
		skus: resourceDto.skus,
		skusYandex: resourceDto.skusYandex,
	};
}

export async function mapModelToDto(resource: ResourceModelWithFile): Promise<ResourceDtoWithFile>
{
	return {
		id: resource.id,
		type: {
			id: resource.typeId,
		},
		name: resource.name,
		description: resource.description,
		avatar: resource?.avatar ? {
			id: resource.avatar.id,
			url: resource.avatar.url,
			encodedFile: resource.avatar.file ? await Utils.file.getBase64(resource.avatar.file) : null,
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

		// info
		isInfoNotificationOn: resource.isInfoNotificationOn,
		templateTypeInfo: resource.templateTypeInfo,
		infoNotificationDelay: resource.infoNotificationDelay,

		// cancellation
		isCancellationNotificationOn: resource.isCancellationNotificationOn,
		cancellationNotificationDelay: resource.cancellationNotificationDelay,

		// confirmation
		isConfirmationNotificationOn: resource.isConfirmationNotificationOn,
		templateTypeConfirmation: resource.templateTypeConfirmation,
		confirmationNotificationDelay: resource.confirmationNotificationDelay,
		confirmationNotificationRepetitions: resource.confirmationNotificationRepetitions,
		confirmationNotificationRepetitionsInterval: resource.confirmationNotificationRepetitionsInterval,
		confirmationCounterDelay: resource.confirmationCounterDelay,

		// reminder
		isReminderNotificationOn: resource.isReminderNotificationOn,
		templateTypeReminder: resource.templateTypeReminder,
		reminderNotificationDelay: resource.reminderNotificationDelay,

		// delayed
		isDelayedNotificationOn: resource.isDelayedNotificationOn,
		templateTypeDelayed: resource.templateTypeDelayed,
		delayedNotificationDelay: resource.delayedNotificationDelay,
		delayedCounterDelay: resource.delayedCounterDelay,

		// feedback
		isFeedbackNotificationOn: resource.isFeedbackNotificationOn,
		templateTypeFeedback: resource.templateTypeFeedback,

		// integrationCalendar
		entities: filterLinkedCalendarEntities(resource.entities),

		// skus
		skus: resource.skus,
		skusYandex: resource.skusYandex,
	};
}

function filterLinkedCalendarEntities(entities: IntegrationCalendarType[]): IntegrationCalendarType[]
{
	return entities.filter(
		(entity) => !(entity.entityType === ResourceEntityType.Calendar && entity.data?.userIds.length === 0),
	);
}

export function mapDeleteResultDtoToModel(dto: ResourceDeleteResultDto): ResourceDeleteResult
{
	return {
		removedBookingIds: dto.removedBookingIds,
	};
}

// A refused action still answers with its payload: the bookings named there are already gone.
export function mapRefusalToRemovalChunk(refusal: unknown): ResourceRemovalChunk | null
{
	const chunk = (refusal as { data?: ResourceRemovalChunk } | null)?.data ?? null;

	return Array.isArray(chunk?.removedBookingIds) ? chunk : null;
}
