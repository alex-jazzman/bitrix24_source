/* eslint-disable */
this.BX = this.BX || {};
this.BX.Booking = this.BX.Booking || {};
(function (exports, booking_const, booking_lib_store, booking_infrastructure_service_yandexIntegration) {
	'use strict';

	class YandexIntegrationWizardFeature {
		async loadData() {
			try {
				const [apiError, model] = await booking_infrastructure_service_yandexIntegration.yandexIntegrationService.getConfiguration();
				if (apiError !== null) {
					throw apiError;
				}
				const $store = booking_lib_store.bookingStore.get();
				const wizardModel = booking_const.Model.YandexIntegrationWizard;
				const actions = [$store.dispatch(`${wizardModel}/setIntegration`, model), $store.dispatch(`${wizardModel}/setLoaded`, true), $store.dispatch(`${wizardModel}/setResources`, {
					resources: model.resources,
					skipCalculateChanges: true
				})];
				if (model.isResourceSkuRelationsSaved) {
					actions.push($store.dispatch(`${wizardModel}/setCabinetLink`, {
						link: model.cabinetLink,
						skipCalculateChanges: true
					}), $store.dispatch(`${wizardModel}/setTimezone`, {
						timezone: model.timezone,
						skipCalculateChanges: true
					}));
				}
				const results = await Promise.allSettled(actions);
				const resultsRejected = results.filter(result => result.status === 'rejected');
				const errorMessages = resultsRejected.map(result => result.reason.message);
				if (errorMessages.length > 0) {
					console.error('YandexIntegrationWizardFeature loadData store errorMessages:', errorMessages);
					return {
						success: false,
						model,
						errorMessages
					};
				}
				return {
					success: true,
					model
				};
			} catch (apiError) {
				console.error('YandexIntegrationWizardFeature loadData API apiError:', apiError);
				const errorMessage = `API call failed: ${apiError.message}`;
				return {
					success: false,
					errorMessages: [errorMessage]
				};
			}
		}
		async updateIntegration(model) {
			try {
				const [error, updatedIntegration] = await booking_infrastructure_service_yandexIntegration.yandexIntegrationService.saveConfiguration(model);
				if (error !== null) {
					throw error;
				}
				const $store = booking_lib_store.bookingStore.get();
				const wizardModel = booking_const.Model.YandexIntegrationWizard;
				await Promise.all([$store.dispatch(`${wizardModel}/setIntegration`, updatedIntegration), $store.dispatch(`${wizardModel}/setStatus`, updatedIntegration.status), $store.dispatch(`${booking_const.Model.SaleChannels}/setIntegrationStatus`, {
					code: booking_const.IntegrationMapItemCode.Yandex,
					status: updatedIntegration.status
				}), $store.dispatch(`${wizardModel}/setResourceSkuRelationsSaved`, true), $store.dispatch(`${wizardModel}/resetFormDataChanges`)]);
				return {
					success: true
				};
			} catch (error) {
				console.error('YandexIntegrationWizardFeature updateIntegration API error:', error);
				return {
					success: false,
					errors: error.errors
				};
			}
		}
		async deactivateIntegration() {
			try {
				const [error, updatedIntegration] = await booking_infrastructure_service_yandexIntegration.yandexIntegrationService.deactivate();
				if (error !== null) {
					throw error;
				}
				const $store = booking_lib_store.bookingStore.get();
				await Promise.all([$store.dispatch(`${booking_const.Model.YandexIntegrationWizard}/setStatus`, updatedIntegration.status), $store.dispatch(`${booking_const.Model.SaleChannels}/setIntegrationStatus`, {
					code: booking_const.IntegrationMapItemCode.Yandex,
					status: updatedIntegration.status
				})]);
			} catch (error) {
				console.error('YandexIntegrationWizardFeature deactivateIntegration API error:', error);
			}
		}
		async dropCounterIntegration() {
			const [apiError] = await booking_infrastructure_service_yandexIntegration.yandexIntegrationService.dropCounter();
			if (apiError !== null) {
				console.error('YandexIntegrationWizardFeature dropCounterIntegration API apiError:', apiError);
				return {
					success: false,
					errorMessages: [`API call failed: ${apiError.message}`]
				};
			}
			return {
				success: true
			};
		}
	}
	const yandexIntegrationWizardFeature = new YandexIntegrationWizardFeature();

	exports.yandexIntegrationWizardFeature = yandexIntegrationWizardFeature;

})(this.BX.Booking.Feature = this.BX.Booking.Feature || {}, BX.Booking.Const, BX.Booking.Lib, BX.Booking.Infrastructure.Service);
//# sourceMappingURL=yandex-integration-wizard.bundle.js.map
