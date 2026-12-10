import type { ProviderCodeType, TemplateEntity } from 'sign.type';
import type { LoadedDocumentData } from '../type';

export type GeneralField = {
	type: 'date' | 'number' | 'string';
	name: string;
	uid: string;
	value: string;
}

export type ListField = GeneralField & {
	type: 'list';
	items: Array<{
		label: string;
		code: string;
	}>;
}

export type AddressField = GeneralField & {
	type: 'address';
	subfields?: GeneralField[];
};

export type TemplateField = GeneralField | ListField | AddressField;

export type TemplateFieldsResponse = {
	fields: TemplateField[],
	hasRegistrationNumberPlaceholder: boolean,
	hasCreationDatePlaceholder: boolean,
};

export type Template = {
	uid: string,
	title: string,
	company: {
		id: number,
		name: string,
		taxId: string,
	},
	providerCode: ProviderCodeType,
	isLastUsed: boolean,
};

export type TemplateFolder = {
	id: number;
	title: string;
	createdById: number;
	modifiedById: number;
	dateCreate: Object;
	dateModify: Object;
	status: string;
	visibility: 'visible' | 'invisible';
}

export type TemplateSelectedEntity = {
	id: number;
	entityType: TemplateEntity.template | TemplateEntity.folder;
};

export type TemplateBlankDownloadPreparation = {
	templatesCount: number;
	skippedCount: number;
};

export type TemplateUsagePlace = {
	processTitle: string,
	stageTitle: string,
	url: ?string,
};

export type TemplateUsages = {
	folder: ?{ id: number, title: string },
	places: TemplateUsagePlace[],
	placesComplete: boolean,
	placesChecked: boolean,
};

export type FieldValue = {
	name: string,
	value: string,
};

export type TemplateCreatedDocument = {
	templateId: number,
	document: LoadedDocumentData,
};
