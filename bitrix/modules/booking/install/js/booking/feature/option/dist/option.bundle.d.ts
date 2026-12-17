/* eslint-disable */
declare namespace BX.Booking.Feature {
	const optionFeature: OptionFeature;

	class OptionFeature {
		set(optionName: string, value: string): Promise<void>;
		setBool(optionName: string, value: boolean): Promise<void>;
	}
}
