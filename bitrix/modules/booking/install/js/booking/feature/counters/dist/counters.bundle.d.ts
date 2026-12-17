/* eslint-disable */
declare namespace BX.Booking.Feature {
	const countersFeature: CountersFeature;

	class CountersFeature {
		fetchData(): Promise<void>;
		applyPulledCountersUpdate(entityId: number): Promise<void>;
	}
}
