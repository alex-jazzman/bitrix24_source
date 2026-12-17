/* eslint-disable */
type ApplicationLimitStatus = {
	state: typeof BX.Market.ApplicationLimitState[keyof typeof BX.Market.ApplicationLimitState];
	count: number;
	limit: number;
};

declare namespace BX.Market {
	function getApplicationLimitStatus(value: unknown): ApplicationLimitStatus | null;

	const ApplicationLimitState: Readonly<{
		readonly REACHED: "reached";
		readonly EXCEEDED: "exceeded";
	}>;
}
