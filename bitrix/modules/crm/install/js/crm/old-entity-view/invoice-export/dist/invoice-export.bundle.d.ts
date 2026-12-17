/* eslint-disable */
type InvoiceExportOptions = {
	container: HTMLElement;
	canExport: boolean;
	exportableCount?: number | string | null;
	processParams: BX.UI.StepProcessing.ProcessOptions | null;
	helpdeskCode: string;
	smartInvoiceUrl: string;
};

declare namespace BX.Crm.OldEntityView {
	class InvoiceExport {
		constructor(options: InvoiceExportOptions);
		render(): void;
		destroy(): void;
	}
}
