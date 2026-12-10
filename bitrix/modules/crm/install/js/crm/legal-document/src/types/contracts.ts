export type LegalDocumentId = number;
export type LegalVersionId = number;

export type CardFieldDefinition = {
	type: string;
	required: boolean;
	default: unknown;
	readonly: boolean;
	options?: string[];
	dependency?: { field: string; value: string };
};

export type CardSchema = Record<string, CardFieldDefinition>;
export type CardDraft = Record<string, unknown>;

export type ContractError = {
	code: string;
	field?: string;
	message: string;
};

export type ContractResponse<T> = {
	data: T | null;
	errors: ContractError[];
	revision?: number;
	nextCursor?: number | null;
};

export type CardRecord = {
	documentId: LegalDocumentId;
	versionId: LegalVersionId | null;
	revision: number;
	draft: CardDraft;
};

export type CardSaveResult = {
	documentId: LegalDocumentId;
	versionId: LegalVersionId;
	revision: number;
};

export type DocumentSavedEvent = CardSaveResult;

export type Selection = {
	documentId: LegalDocumentId;
	versionId: LegalVersionId;
	expectedSourceRevision: number | null;
};

export type BindingItem = {
	documentId: LegalDocumentId;
	versionId: LegalVersionId;
	checked: boolean;
	required: boolean;
	order: number;
	notice: string;
};

export type FormBindings = {
	items: BindingItem[];
	expectedSourceRevision: number | null;
};
