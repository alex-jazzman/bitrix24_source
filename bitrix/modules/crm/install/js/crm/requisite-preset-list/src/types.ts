import { type EditorData, type SaveValues } from 'crm.requisite-preset-editor';

export type CountryNoticeData = {
	sourceCountryId: number,
	targetCountryId: number,
	sourceCountryName: string,
	targetCountryName: string,
	title: string,
	text: string,
	acceptText: string,
	rejectText: string,
	hideText: string,
};

export type ListOptions = {
	gridId: string,
	countryNotice: CountryNoticeData | null,
};

export type InlineFields = Partial<{
	NAME: string,
	ACTIVE: 'Y' | 'N',
	SORT: string | number,
}>;

export type InlineSnapshot = {
	ids: readonly number[],
	fields: Readonly<Record<number, Readonly<InlineFields>>>,
};

export type { EditorData, SaveValues };
