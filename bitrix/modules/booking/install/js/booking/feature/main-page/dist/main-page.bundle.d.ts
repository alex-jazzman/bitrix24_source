/* eslint-disable */
declare namespace BX.Booking.Feature {
	const mainPageFeature: MainPageFeature;

	class MainPageFeature {
		constructor(minInterval?: number);
		clearCache(ids: number[]): void;
		fetchData(datePeriod: BX.Booking.Lib.DatePeriodTs): Promise<void>;
		loadData(datePeriod: BX.Booking.Lib.DatePeriodTs): Promise<void>;
		fetchCounters(): Promise<void>;
		activateDemo(): Promise<boolean>;
		switchAllToAiCall(): Promise<boolean>;
		registerAiCallBannerShown(): Promise<boolean>;
		getTimezones(): Promise<BX.Booking.Infrastructure.Service.Timezone[] | undefined>;
	}
}
