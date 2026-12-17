/* eslint-disable */
type ResourceDto = {
	id: number | null;
	type: {
		id: number;
	};
	name: string;
	description: string | null;
	avatar: ResourceAvatarDto | null;
	isMain: boolean;
	isPrimary: boolean;
	isDeleted: boolean;
	isOverbookingAllowed: boolean;
	isDealCreationEnabled: boolean;
	dealCategoryId: number | null;
	slotRanges: ResourceSlotRangeDto[];
	counter: number | null;
	createdBy: number | null;
	createdAt: number | null;
	updatedAt: number | null;
	deletedAt: number | null;
	unavailableFrom: number | null;
	unavailableUntil: number | null;
	senderCode: BX.Booking.Const.Communication;
	isInfoNotificationOn: boolean;
	templateTypeInfo: string;
	infoNotificationDelay: number;
	isCancellationNotificationOn: boolean;
	cancellationNotificationDelay: number;
	isConfirmationNotificationOn: boolean;
	templateTypeConfirmation: string;
	confirmationNotificationDelay: number;
	confirmationNotificationRepetitions: number;
	confirmationNotificationRepetitionsInterval: number;
	confirmationCounterDelay: number;
	isReminderNotificationOn: boolean;
	templateTypeReminder: string;
	reminderNotificationDelay: number;
	isDelayedNotificationOn: boolean;
	templateTypeDelayed: string;
	delayedNotificationDelay: number;
	delayedCounterDelay: number;
	isFeedbackNotificationOn: boolean;
	templateTypeFeedback: string;
	entities: BX.Booking.Model.IntegrationCalendarType[];
	skus: BX.Booking.Model.Skus[];
	skusYandex: BX.Booking.Model.Skus[];
};

type ResourceAvatarDto = {
	id: number | null;
	url: string | null;
};

type ResourceSlotRangeDto = Omit<BX.Booking.Model.SlotRange, 'weekDays'> & {
	weekDays: Record<string, string>;
};

type ResourceDtoWithFile = Omit<ResourceDto, 'avatar' | 'isPrimary' | 'deletedAt' | 'slotRanges' | 'unavailableFrom' | 'unavailableUntil'> & {
	avatar: (ResourceAvatarDto & {
		encodedFile: string | null;
	}) | null;
	slotRanges: BX.Booking.Model.SlotRange[];
};

type ResourceDeleteResult = {
	removedBookingIds?: number[];
};

type ResourceUnavailabilityPeriodRequest = {
	resourceId: number;
	fromTs: number | null;
	untilTs: number;
};

type ResourceBookingsCount = {
	count: number;
	fromTs: number;
};

type ResourceTransferChunkRequest = ResourceChunkRequest & {
	targetResourceId: number;
};

type ResourceChunkRequest = {
	resourceId: number;
	untilTs: number;
	afterBookingId: number | null;
	fromTs: number;
};

type ResourceTransferChunk = ResourceChunkResult & {
	transferredBookingIds: number[];
	conflictedBookingIds: number[];
};

type ResourceChunkResult = {
	afterBookingId: number | null;
	fromTs: number;
	isDone: boolean;
};

type ResourceRemovalChunkServiceResult = [null, ResourceRemovalChunk] | [Error, ResourceRemovalChunk | null];

type ResourceRemovalChunk = ResourceChunkResult & {
	removedBookingIds: number[];
};

declare namespace BX.Booking.Infrastructure.Service {
	const resourceService: ResourceService;

	class ResourceService {
		fromDto(resourceDto: ResourceDto): BX.Booking.Model.ResourceModel;
		toDto(resource: BX.Booking.Model.ResourceModelWithFile): Promise<ResourceDtoWithFile>;
		add(resource: BX.Booking.Model.ResourceModelWithFile, sourceResourceId?: number | null): Promise<BX.Booking.Const.ServiceResult<BX.Booking.Model.ResourceModel>>;
		update(resource: BX.Booking.Model.ResourceModelWithFile): Promise<BX.Booking.Const.ServiceResult<BX.Booking.Model.ResourceModel>>;
		delete(resourceId: number): Promise<BX.Booking.Const.ServiceResult<ResourceDeleteResult>>;
		forceDelete(resourceId: number): Promise<BX.Booking.Const.ServiceResult<ResourceDeleteResult>>;
		hasFutureBookings(resourceId: number): Promise<BX.Booking.Const.ServiceResult<boolean>>;
		hasBookingsInPeriod(request: ResourceUnavailabilityPeriodRequest): Promise<BX.Booking.Const.ServiceResult<boolean>>;
		countBookingsInPeriod(request: ResourceUnavailabilityPeriodRequest): Promise<BX.Booking.Const.ServiceResult<ResourceBookingsCount>>;
		setUnavailability(request: ResourceUnavailabilityPeriodRequest): Promise<BX.Booking.Const.ServiceResult<null>>;
		transferBookingsChunk(request: ResourceTransferChunkRequest): Promise<BX.Booking.Const.ServiceResult<ResourceTransferChunk>>;
		forceSetUnavailabilityChunk(request: ResourceChunkRequest): Promise<ResourceRemovalChunkServiceResult>;
		clearUnavailability(resourceId: number): Promise<BX.Booking.Const.ServiceResult<null>>;
	}
}
