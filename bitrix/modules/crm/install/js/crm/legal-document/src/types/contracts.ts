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

export type RegistryStatus = 'accepted' | 'expired' | 'revoked';

export type RegistryFilters = {
	subjectId?: number | string;
	subjectTypeId?: 1 | 3 | '1' | '3';
	documentId?: number | string;
	versionId?: number | string;
	status?: RegistryStatus;
	context?: 'crm_form';
	dateFrom?: string;
	dateTo?: string;
	sourceId?: number | string;
	formId?: number | string;
};

export type RegistrySubjectReference = {
	typeId: 1 | 3;
	id: number;
};

export type RegistryRow = {
	id: number;
	subject: RegistrySubjectReference & { url?: string };
	document: { id: number; name: string; url?: string };
	version: { id: number; number: number; url?: string };
	context: 'crm_form';
	acceptedAt: string;
	expiresAt: string | null;
	status: RegistryStatus;
	source: {
		id: number;
		formId: number;
		submissionId: number;
		name: string;
		state: 'active' | 'inactive' | 'deleted';
		url?: string;
	};
};

export type RegistryDetail = RegistryRow & {
	presentedAt: string;
	effectiveText: string;
	effectiveLabel: string;
	substitutions: Record<string, string | number | boolean | null | string[]> | [];
	contentHash: string;
	textHash: string;
	timezone: string;
	expiryRule: {
		kind: 'none' | 'period' | 'date';
		unit: 'days' | 'months' | 'years' | null;
		amount: number | null;
		date: string | null;
	};
	documentId: number;
	versionId: number;
	formId: number;
	submissionId: number;
	events: {
		id: number;
		kind: string;
		actorId: number;
		date: string;
		serverTime: string;
	}[];
	revokedBy: number | null;
	revokedAt: string | null;
	originalSubject: RegistrySubjectReference;
	originalBindings: RegistrySubjectReference[];
	resultId: number | null;
	activityId: number | null;
	languageId: string;
	canRevoke: boolean;
};

export type RegistryListResponse = ContractResponse<RegistryRow[]> & {
	totalCount?: number;
};
