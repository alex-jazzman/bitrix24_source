/* eslint-disable */
this.BX = this.BX || {};
this.BX.Booking = this.BX.Booking || {};
this.BX.Booking.Infrastructure = this.BX.Booking.Infrastructure || {};
(function (exports, booking_lib_apiClient) {
	'use strict';

	function mapDtoToData(dto) {
		return {
			advertisingTypes: mapAdvertisingTypes(dto),
			companyScheduleSlots: mapCompanyScheduleSlots(dto),
			isCompanyScheduleAccess: mapCompanyScheduleAccess(dto),
			showLicenseWarning: mapShowLicenseWarning(dto),
			companyScheduleUrl: mapCompanyScheduleUrl(dto),
			weekStart: mapWeekStart(dto),
			isChannelChoiceAvailable: mapIsChannelChoiceAvailable(dto),
			notifications: mapNotifications(dto)
		};
	}
	function mapAdvertisingTypes(dto) {
		return dto.advertisingResourceTypes ?? [];
	}
	function mapCompanyScheduleSlots(dto) {
		return dto.companyScheduleSlots;
	}
	function mapCompanyScheduleAccess(dto) {
		return Boolean(dto.isCompanyScheduleAccess);
	}
	function mapShowLicenseWarning(dto) {
		return Boolean(dto.notificationsSettings.showLicenseWarning);
	}
	function mapCompanyScheduleUrl(dto) {
		return dto.companyScheduleUrl;
	}
	function mapWeekStart(dto) {
		return dto.weekStart;
	}
	function mapIsChannelChoiceAvailable(dto) {
		return dto.isChannelChoiceAvailable;
	}
	function mapNotifications(dto) {
		return dto.notificationsSettings.notifications;
	}

	class ResourceWizardService {
		async get() {
			try {
				const dto = await booking_lib_apiClient.apiClient.post('ResourceWizard.get', {});
				return [null, mapDtoToData(dto)];
			} catch (error) {
				return [error, null];
			}
		}
	}
	const resourceWizardService = new ResourceWizardService();

	exports.resourceWizardService = resourceWizardService;

})(this.BX.Booking.Infrastructure.Service = this.BX.Booking.Infrastructure.Service || {}, BX.Booking.Lib);
//# sourceMappingURL=resource-wizard.bundle.js.map
