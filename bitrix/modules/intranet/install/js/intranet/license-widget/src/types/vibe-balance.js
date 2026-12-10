export type VibeBalanceOptions = {
	isAvailable: boolean,
	balanceState: 'available' | 'unavailable',
	balance: string | null,
	lastFetchedAt?: ?number,
	balanceAlert?: 'none' | 'low' | 'negative',
	action: 'purchase' | 'request' | 'requested' | 'none',
	purchaseUrl: ?string,
	dashboardUrl?: ?string,
};

export function isVibeBalanceVisible(options: ?VibeBalanceOptions): boolean
{
	return options?.isAvailable === true
		&& ((options.balanceState === 'available' && options.balance !== null)
			|| (options.balanceState === 'unavailable' && Boolean(options.dashboardUrl)));
}
