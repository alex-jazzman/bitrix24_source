/* eslint-disable */
this.BX = this.BX || {};
this.BX.Booking = this.BX.Booking || {};
(function (exports, booking_const, booking_lib_store, booking_infrastructure_service_mainPage) {
	'use strict';

	class SaleChannelsFeature {
		async loadData() {
			const $store = booking_lib_store.bookingStore.get();
			if ($store.state[booking_const.Model.Interface].saleChannelsLoaded) {
				return;
			}
			try {
				const [error, data] = await booking_infrastructure_service_mainPage.mainPageService.getSaleChannels();
				if (error !== null) {
					throw error;
				}
				const saleChannelsModel = booking_const.Model.SaleChannels;
				await Promise.all([$store.dispatch(`${saleChannelsModel}/setFormsMenu`, data.formsMenu), $store.dispatch(`${saleChannelsModel}/setIntegrations`, data.integrations), $store.dispatch(`${saleChannelsModel}/setLoaded`, true), $store.dispatch(`${booking_const.Model.Interface}/setSaleChannelsLoaded`, true)]);
			} catch (error) {
				console.error('SaleChannelsFeature load data error', error);
			}
		}
	}
	const saleChannelsFeature = new SaleChannelsFeature();

	exports.saleChannelsFeature = saleChannelsFeature;

})(this.BX.Booking.Feature = this.BX.Booking.Feature || {}, BX.Booking.Const, BX.Booking.Lib, BX.Booking.Infrastructure.Service);
//# sourceMappingURL=sale-channels.bundle.js.map
