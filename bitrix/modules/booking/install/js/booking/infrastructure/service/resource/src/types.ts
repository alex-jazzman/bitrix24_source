import { type Communication } from 'booking.const';
import {
	type IntegrationCalendarType,
	type Skus,
	type SlotRange,
} from 'booking.model.resources';

type ResourceAvatarDto = {
	id: number | null,
	url: string | null,
};

type ResourceSlotRangeDto = Omit<SlotRange, 'weekDays'> & {
	weekDays: Record<string, string>,
};

export type ResourceDto = {
	id: number | null,
	type: {
		id: number,
	},
	name: string,
	description: string | null,
	avatar: ResourceAvatarDto | null,
	isMain: boolean,
	isPrimary: boolean,
	isDeleted: boolean,
	isOverbookingAllowed: boolean,
	isDealCreationEnabled: boolean,
	dealCategoryId: number | null,
	slotRanges: ResourceSlotRangeDto[],
	counter: number | null,
	createdBy: number | null,
	createdAt: number | null,
	updatedAt: number | null,
	deletedAt: number | null,
	unavailableFrom: number | null,
	unavailableUntil: number | null,

	senderCode: Communication,

	// info
	isInfoNotificationOn: boolean,
	templateTypeInfo: string,
	infoNotificationDelay: number,

	// cancellation
	isCancellationNotificationOn: boolean,
	cancellationNotificationDelay: number,

	// confirmation
	isConfirmationNotificationOn: boolean,
	templateTypeConfirmation: string,
	confirmationNotificationDelay: number,
	confirmationNotificationRepetitions: number,
	confirmationNotificationRepetitionsInterval: number,
	confirmationCounterDelay: number,

	// reminder
	isReminderNotificationOn: boolean,
	templateTypeReminder: string,
	reminderNotificationDelay: number,

	// delayed
	isDelayedNotificationOn: boolean,
	templateTypeDelayed: string,
	delayedNotificationDelay: number,
	delayedCounterDelay: number,

	// feedback
	isFeedbackNotificationOn: boolean,
	templateTypeFeedback: string,

	// integrationCalendar
	entities: IntegrationCalendarType[],

	// skus
	skus: Skus[],
	skusYandex: Skus[],
};

// The period is written by its own actions: the wizard would otherwise send back the snapshot it opened with.
export type ResourceDtoWithFile = Omit<
	ResourceDto,
	'avatar' | 'isPrimary' | 'deletedAt' | 'slotRanges' | 'unavailableFrom' | 'unavailableUntil'
> & {
	avatar: (ResourceAvatarDto & { encodedFile: string | null }) | null,
	slotRanges: SlotRange[],
};

export type ResourceDeleteResultDto = {
	removedBookingIds?: number[],
};

export type ResourceDeleteResult = {
	removedBookingIds?: number[],
};

// `fromTs` is worked out by the server once; the client carries it into every chunk unchanged.
export type ResourceBookingsCount = {
	count: number,
	fromTs: number,
};

// Empty `fromTs` means "from the current moment"; a moment in the past means the same.
export type ResourceUnavailabilityPeriodRequest = {
	resourceId: number,
	fromTs: number | null,
	untilTs: number,
};

// The cursor and the window come back from the previous chunk: the state of the walk lives on the client.
export type ResourceChunkRequest = {
	resourceId: number,
	untilTs: number,
	afterBookingId: number | null,
	fromTs: number,
};

export type ResourceTransferChunkRequest = ResourceChunkRequest & {
	targetResourceId: number,
};

type ResourceChunkResult = {
	afterBookingId: number | null,
	fromTs: number,
	isDone: boolean,
};

export type ResourceTransferChunk = ResourceChunkResult & {
	transferredBookingIds: number[],
	conflictedBookingIds: number[],
};

export type ResourceRemovalChunk = ResourceChunkResult & {
	removedBookingIds: number[],
};

// A removal chunk can be refused halfway, so the error branch still carries the bookings it removed.
export type ResourceRemovalChunkServiceResult =
	| [null, ResourceRemovalChunk]
	| [Error, ResourceRemovalChunk | null]
;
