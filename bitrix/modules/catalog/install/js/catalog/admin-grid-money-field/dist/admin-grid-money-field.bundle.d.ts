/* eslint-disable */
declare namespace BX.Catalog {
	class AdminGridMoneyField {
		gridId: string;
		grid: any;
		constructor(gridId: string);
		getGrid(): any;
		getDecimals(currency: string): number;
		setSaleField(data: Record<string, any>, name: string, productId: string, priceTypeId: string, value: string): void;
		setSalePriceData(field: HTMLElement, input: HTMLInputElement, raw: string, data: Record<string, any>): void;
		handleMoneyInput: (event: {
			target: EventTarget | null;
		}) => void;
		handleMoneyChange: (event: BX.Event.BaseEvent) => Promise<void>;
		handleBeforeRequest: (event: BX.Event.BaseEvent) => void;
	}
}
