/* eslint-disable */
type OptionSetBoolRequest = {
	optionName: string;
	value: boolean;
};

type OptionSetRequest = {
	optionName: string;
	value: string;
};

declare namespace BX.Booking.Infrastructure.Service {
	const optionService: OptionService;

	class OptionService {
		set(optionName: string, value: string): Promise<BX.Booking.Const.ServiceResult<void>>;
		setBool(optionName: string, value: boolean): Promise<BX.Booking.Const.ServiceResult<void>>;
	}
}
