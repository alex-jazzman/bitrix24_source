/* eslint-disable */
type MeasureFormBootstrap = {
	mode: 'create' | 'edit' | null;
	measureId: string | null;
	fields: MeasureFields | null;
	listUrl: string;
	loadError: {
		code: string;
		message: string;
	} | null;
};

type MeasureFields = Record<MeasureField, string> & {
	IS_DEFAULT: 'Y' | 'N';
};

type MeasureField = 'CODE' | 'MEASURE_TITLE' | 'SYMBOL_RUS' | 'SYMBOL_INTL' | 'SYMBOL_LETTER_INTL';

declare namespace BX.Crm.Config {
	function mountMeasureForm(bootstrap: MeasureFormBootstrap, root?: HTMLElement | null): void;
}
