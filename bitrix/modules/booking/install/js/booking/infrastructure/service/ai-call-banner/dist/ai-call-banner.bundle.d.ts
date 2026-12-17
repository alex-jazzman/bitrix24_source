/* eslint-disable */
declare namespace BX.Booking.Infrastructure.Service {
	const aiCallBannerService: AiCallBannerService;

	class AiCallBannerService {
		switchAllToAiCall(): Promise<BX.Booking.Const.ServiceResult<void>>;
		registerShown(): Promise<BX.Booking.Const.ServiceResult<void>>;
	}
}
