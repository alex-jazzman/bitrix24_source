/* eslint-disable */
type ListOptions = {
	gridId: string;
	countryNotice: CountryNoticeData | null;
};

type CountryNoticeData = {
	sourceCountryId: number;
	targetCountryId: number;
	sourceCountryName: string;
	targetCountryName: string;
	title: string;
	text: string;
	acceptText: string;
	rejectText: string;
	hideText: string;
};

declare namespace BX.Crm {
	class RequisitePresetList {
		static create(options: ListOptions): RequisitePresetList;
		static get(gridId: string): RequisitePresetList | undefined;
		constructor(options: ListOptions);
		add(): Promise<void>;
		edit(id: number): Promise<void>;
		setDefault(id: number, ownerType: 'company' | 'contact'): Promise<void>;
		startEdit(): void;
		saveSelected(): void;
		cancelEdit(): void;
		deleteSelected(): void;
		destroy(): void;
	}
}
