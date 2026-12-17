/* eslint-disable */
type VatGridOptions = {
	gridId: string;
};

declare namespace BX.Crm {
	class VatGrid {
		private constructor();
		static create(options: VatGridOptions): VatGrid;
		static confirmDelete(id: number): void;
		static confirmBatchDelete(): void;
		destroy(): void;
	}
}
