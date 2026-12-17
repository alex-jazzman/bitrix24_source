/* eslint-disable */
declare namespace BX.Booking.Infrastructure.Service {
	const countersService: CountersService;

	class CountersService {
		get(): Promise<BX.Booking.Const.ServiceResult<BX.Booking.Model.CountersModel>>;
	}
}
