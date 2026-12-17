/* eslint-disable */
type ResourceWizardData = {
	advertisingTypes: BX.Booking.Model.AdvertisingResourceType[];
	companyScheduleSlots: BX.Booking.Model.SlotRange[];
	isCompanyScheduleAccess: boolean;
	showLicenseWarning: boolean;
	companyScheduleUrl: string;
	weekStart: string;
	isChannelChoiceAvailable: boolean | number;
	notifications: BX.Booking.Model.NotificationsModel[];
};

declare namespace BX.Booking.Infrastructure.Service {
	const resourceWizardService: ResourceWizardService;

	class ResourceWizardService {
		get(): Promise<BX.Booking.Const.ServiceResult<ResourceWizardData>>;
	}
}
