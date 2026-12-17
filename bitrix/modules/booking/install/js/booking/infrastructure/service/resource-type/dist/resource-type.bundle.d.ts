/* eslint-disable */
type ResourceTypeDto = {
	id: number | null;
	moduleId: string | null;
	name: string;
	code: string;
	resourcesCnt: number | null;
	senderCode: BX.Booking.Const.Communication;
	isInfoNotificationOn: boolean;
	templateTypeInfo: string;
	infoNotificationDelay: number;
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
	isCancellationNotificationOn: boolean;
	cancellationNotificationDelay: number;
	isFeedbackNotificationOn: boolean;
	templateTypeFeedback: string;
};

type ResourceTypeRemoveResult = {
	movedToTypeId: number | null;
	movedToType: ResourceTypeDto | null;
	resourceIds: number[];
};

type ResourceTypeListParams = {
	offset?: number;
	limit?: number;
	searchQuery?: string;
};

declare namespace BX.Booking.Infrastructure.Service {
	const resourceTypeService: ResourceTypeService;

	class ResourceTypeService {
		fromDto(resourceTypeDto: ResourceTypeDto): BX.Booking.Model.ResourceTypeModel;
		add(resourceType: BX.Booking.Model.ResourceTypeModel): Promise<BX.Booking.Const.ServiceResult<BX.Booking.Model.ResourceTypeModel>>;
		update(resourceType: BX.Booking.Model.ResourceTypeModel): Promise<BX.Booking.Const.ServiceResult<BX.Booking.Model.ResourceTypeModel>>;
		remove(id: number, newTypeId: number | null): Promise<BX.Booking.Const.ServiceResult<ResourceTypeRemoveResult>>;
		list(params?: ResourceTypeListParams): Promise<BX.Booking.Const.ServiceResult<BX.Booking.Model.ResourceTypeModel[]>>;
	}
}
