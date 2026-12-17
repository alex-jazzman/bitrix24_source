/* eslint-disable */
type ScreenOptions = {
	gridId: string;
	isVatMode: boolean;
	productRowTaxUniform: boolean;
};

declare namespace BX.Crm {
	class TaxGridScreen {
		private constructor();
		static create(options: ScreenOptions): TaxGridScreen;
		static setMode(mode: 'vat' | 'document'): void;
		static confirmDocumentDelete(title: string, message: string, path: string): void;
		destroy(): void;
	}
}
