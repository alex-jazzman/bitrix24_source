/* eslint-disable */
declare namespace BX.Booking.Infrastructure.Service {
	const aiAgentService: AiAgentService;

	class AiAgentService {
		launch(): Promise<BX.Booking.Const.ServiceResult<void>>;
	}
}
