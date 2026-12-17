/* eslint-disable */
declare namespace BX.Booking.Infrastructure.Service {
	const yandexIntegrationService: YandexIntegrationService;

	class YandexIntegrationService {
		getConfiguration(): Promise<BX.Booking.Const.ServiceResult<BX.Booking.Model.YandexIntegrationModel>>;
		saveConfiguration(model: BX.Booking.Model.YandexIntegrationModel): Promise<BX.Booking.Const.ServiceResult<BX.Booking.Model.YandexIntegrationModel>>;
		deactivate(): Promise<BX.Booking.Const.ServiceResult<BX.Booking.Model.YandexIntegrationModel>>;
		dropCounter(): Promise<BX.Booking.Const.ServiceResult<void>>;
	}
}
