/* eslint-disable */
this.BX = this.BX || {};
this.BX.Booking = this.BX.Booking || {};
(function (exports, booking_const, booking_lib_store, booking_feature_option, booking_infrastructure_service_resourceWizard) {
	'use strict';

	class ResourceCreationWizardFeature {
		async fetchData() {
			await this.loadData();
		}
		async loadData() {
			try {
				const [error, data] = await booking_infrastructure_service_resourceWizard.resourceWizardService.get();
				if (error !== null) {
					throw error;
				}
				const store = booking_lib_store.bookingStore.get();
				const wizard = booking_const.Model.ResourceCreationWizard;
				await Promise.all([store.dispatch(`${wizard}/setAdvertisingTypes`, data.advertisingTypes), store.dispatch(`${wizard}/setCompanyScheduleSlots`, data.companyScheduleSlots), store.dispatch(`${wizard}/setCompanyScheduleAccess`, data.isCompanyScheduleAccess), store.dispatch(`${wizard}/setLicenseWarning`, data.showLicenseWarning), store.dispatch(`${wizard}/setCompanyScheduleUrl`, data.companyScheduleUrl), store.dispatch(`${wizard}/setWeekStart`, data.weekStart), store.dispatch(`${wizard}/setIsChannelChoiceAvailable`, data.isChannelChoiceAvailable), store.dispatch(`${booking_const.Model.Notifications}/upsertMany`, data.notifications)]);
			} catch (error) {
				console.error('ResourceCreationWizardFeature loadData error', error);
			}
		}
		async updateNotificationExpanded(type, isExpanded) {
			const store = booking_lib_store.bookingStore.get();
			await store.dispatch(`${booking_const.Model.Notifications}/setIsExpanded`, {
				type,
				isExpanded
			});
			const notifications = store.getters[`${booking_const.Model.Notifications}/get`];
			const expandedMap = Object.fromEntries(notifications.map(notification => [notification.type, notification.isExpanded]));
			try {
				await booking_feature_option.optionFeature.set(booking_const.Option.NotificationsExpanded, JSON.stringify(expandedMap));
			} catch (error) {
				await store.dispatch(`${booking_const.Model.Notifications}/setIsExpanded`, {
					type,
					isExpanded: !isExpanded
				});
				console.error('ResourceCreationWizardFeature updateNotificationExpanded error', error);
			}
		}
	}
	const resourceCreationWizardFeature = new ResourceCreationWizardFeature();

	exports.resourceCreationWizardFeature = resourceCreationWizardFeature;

})(this.BX.Booking.Feature = this.BX.Booking.Feature || {}, BX.Booking.Const, BX.Booking.Lib, BX.Booking.Feature, BX.Booking.Infrastructure.Service);
//# sourceMappingURL=resource-creation-wizard.bundle.js.map
