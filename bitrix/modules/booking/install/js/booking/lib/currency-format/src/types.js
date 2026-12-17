export type Currency = {
	CURRENCY: string,
	FORMAT: Object,
};

export type Settings = {
	baseCurrencyId: string,
	currencies: Currency[],
};
