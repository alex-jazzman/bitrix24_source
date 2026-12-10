export type CompanyEditorOptions = {
	documentEntityId: number;
	entityTypeId: number;
	guid: string;
	companyId?: string,
	mode?: string,
	showOnlyCompany: boolean,
	events?: {
		onCompanySavedHandler?: (companyId: number) => void,
	},
	layoutTitle?: string,
}

export const CompanyEditorMode = Object.freeze({
	Edit: 'edit',
	Create: 'create',
});

export const DocumentEntityTypeId = Object.freeze({
	B2b: 36,
	B2e: 39,
});

export const EditorTypeGuid = Object.freeze({
	B2b: 'sign_b2b_entity_editor',
	B2e: 'sign_b2e_entity_editor',
});
