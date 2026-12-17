/* eslint-disable */
type CardOpenOptions = {
	documentId?: number;
	versionId?: number;
	formId?: number;
};

type SelectionOptions = {
	formId: number;
	expectedSourceRevision: number | null;
};

type LegalDocumentOptions = {
	catalogUrl: string;
	cardUrl: string;
	openSlider: (url: string) => void;
	chooseVersion?: (options: SelectionOptions) => Promise<VersionCandidate | null>;
};

type VersionCandidate = {
	documentId?: unknown;
	versionId?: unknown;
	status?: unknown;
	agreementId?: unknown;
};

type CardMountOptions = {
	actions?: CatalogActions;
	client?: AjaxClient;
	closeSlider?: () => void;
	onSaved?: (event: DocumentSavedEvent) => void;
	onPublish?: () => void;
	onArchiveVersion?: () => void;
	onNewDraft?: () => void;
	onOpenVersion?: (versionId: number) => void;
};

type CatalogActions = {
	get: string;
	schema: string;
	save: string;
	list: string;
	publish?: string;
	archiveVersion?: string;
	createDraft?: string;
};

type AjaxClient = {
	runAction(action: string, config: {
		data: Record<string, unknown>;
	}): Promise<unknown>;
};

type DocumentSavedEvent = CardSaveResult;

type CardSaveResult = {
	documentId: LegalDocumentId;
	versionId: LegalVersionId;
	revision: number;
};

type LegalDocumentId = number;

type LegalVersionId = number;

type CatalogMountOptions = {
	actions?: CatalogActions;
	client?: AjaxClient;
	load?: (filters: CatalogFilters, cursor: number | null) => Promise<ContractResponse<CatalogRow[]>>;
	openCard: (options?: CardOpenOptions) => void;
	onSelect?: (selection: Selection) => void;
	export?: {
		trigger: HTMLElement;
		fields: Record<string, string>;
	};
};

type CatalogFilters = {
	name: string;
	id: string;
	responsible: string;
	tags: string;
	query?: string;
};

type ContractResponse<T> = {
	data: T | null;
	errors: ContractError[];
	revision?: number;
	nextCursor?: number | null;
};

type ContractError = {
	code: string;
	field?: string;
	message: string;
};

type CatalogRow = {
	documentId: number;
	name: string;
	status: 'draft' | 'published' | 'archived';
	currentVersionId: number | null;
	versionId: number | null;
	versionNumber: number | null;
	responsible: string;
	tags: string[];
	permittedFormsCount: number;
	formsUrl: string | null;
};

type Selection = {
	documentId: LegalDocumentId;
	versionId: LegalVersionId;
	expectedSourceRevision: number | null;
};

type VersionSelectorMountOptions = {
	choices: VersionChoice[];
	expectedSourceRevision: number | null;
	verify?: VerifyVersion;
	verifyAction?: string;
	client?: AjaxClient;
	onSelected: (selection: Selection) => void;
	onReload?: () => void;
	openCard?: (options: CardOpenOptions) => void;
	cardUrl?: string | null;
	searchQuery?: string;
	nextCursor?: number | null;
	onSearch?: (query: string) => void;
	onNextPage?: () => void;
	history?: UsageHistoryItem[];
};

type VersionChoice = {
	documentId: number;
	versionId: number;
	number: number;
	name: string;
	status: 'draft' | 'published' | 'archived';
	eligible: boolean;
};

type VerifyVersion = (choice: VersionChoice, expectedSourceRevision: number | null) => Promise<Selection | null>;

type UsageHistoryItem = {
	documentId: number;
	versionId: number;
	versionNumber?: number | null;
	formId?: number;
	revision?: number;
	sourceId: number;
	sourceName: string;
	sourceUrl: string | null;
	sourceStatus: 'active' | 'archived' | 'deleted';
	startedAt: string;
	endedAt: string | null;
	snapshot: string;
};

type RegistryExportOptions = {
	gridId: string;
	filters: Record<string, unknown>;
	fields: Record<string, string>;
	columns: Record<string, string>;
};

type CardSaveRequest = {
	documentId: number | null;
	versionId: number | null;
	expectedRevision: number | null;
	draft: CardDraft;
};

type CardDraft = Record<string, unknown>;

type RegistryDetail = RegistryRow & {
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

type RegistryRow = {
	id: number;
	subject: RegistrySubjectReference & {
		url?: string;
	};
	document: {
		id: number;
		name: string;
		url?: string;
	};
	version: {
		id: number;
		number: number;
		url?: string;
	};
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

type RegistrySubjectReference = {
	typeId: 1 | 3;
	id: number;
};

type RegistryStatus = 'accepted' | 'expired' | 'revoked';

type RegistryActions = {
	list: string;
	get: string;
	revoke: string;
};

type CardView = {
	schema: CardSchema;
	versions?: {
		id: number;
		number: number;
		state: 'draft' | 'published' | 'archived';
	}[];
	snapshot: CatalogSnapshot;
	status: 'draft' | 'published' | 'archived';
	capabilities: {
		canRead: boolean;
		canEdit: boolean;
		canPublish: boolean;
		canArchive: boolean;
	};
	context: 'catalog' | 'form';
	message: string | null;
};

type CardSchema = Record<string, CardFieldDefinition>;

type CardFieldDefinition = {
	type: string;
	required: boolean;
	default: unknown;
	readonly: boolean;
	options?: string[];
	dependency?: {
		field: string;
		value: string;
	};
};

type CatalogSnapshot = {
	documentId: number | null;
	versionId: number | null;
	revision: number | null;
	draft: CardDraft;
	errors: Record<string, string>;
	error: string | null;
	loading: boolean;
};

type RegistryFilters = {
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

type RegistryListResponse = ContractResponse<RegistryRow[]> & {
	totalCount?: number;
};

declare namespace BX.Crm {
	const DOCUMENT_SAVED_EVENT = "crm:legalDocument:documentSaved";

	class LegalDocument {
		constructor(options: LegalDocumentOptions);
		static initRegistryAccessibility(gridId: string): void;
		static mountRegistryExport(trigger: HTMLElement, options: RegistryExportOptions): void;
		static saveCard(actions: CatalogActions, request: CardSaveRequest, client?: AjaxClient): Promise<ContractResponse<CardSaveResult>>;
		static publishCard(actions: CatalogActions, documentId: number, versionId: number, expectedRevision: number, client?: AjaxClient): Promise<ContractResponse<CardSaveResult>>;
		static archiveVersion(actions: CatalogActions, documentId: number, versionId: number, expectedRevision: number, client?: AjaxClient): Promise<ContractResponse<CardSaveResult>>;
		static createDraft(actions: CatalogActions, documentId: number, sourceVersionId: number, client?: AjaxClient): Promise<ContractResponse<CardSaveResult>>;
		static mountCatalog(container: HTMLElement, options: CatalogMountOptions): {
			unmount(): void;
			refresh(): Promise<void>;
			ready: Promise<void>;
		};
		static mountVersionSelector(container: HTMLElement, options: VersionSelectorMountOptions): {
			unmount(): void;
		};
		static mountUsage(container: HTMLElement, options: {
			items: UsageHistoryItem[];
			cardUrl?: string | null;
			nextCursor?: number | null;
			onNextPage?: () => void;
		}): {
			unmount(): void;
		};
		static mountFact(container: HTMLElement, options: {
			record: RegistryDetail;
			onRevoke?: () => Promise<void>;
		}): {
			unmount(): void;
			update(record: RegistryDetail | null, message: string): void;
		};
		static loadFact(container: HTMLElement, options: {
			factId: number;
			actions: RegistryActions;
			client?: AjaxClient;
			onChanged?: () => void;
		}): Promise<{
			unmount(): void;
		}>;
		static mountCard(container: HTMLElement, view: CardView, options?: CardMountOptions): {
			unmount(): void;
		};
		static emitDocumentSaved(event: DocumentSavedEvent): void;
		openCatalog(): void;
		openCard(options?: CardOpenOptions): void;
		selectVersion(options: SelectionOptions): Promise<Selection | null>;
		onDocumentSaved(handler: (event: DocumentSavedEvent) => void): () => void;
		notifyDocumentSaved(event: DocumentSavedEvent): void;
	}

	class RegistryService {
		constructor(actions: RegistryActions, client?: AjaxClient);
		list(filters?: RegistryFilters, cursor?: number | null): Promise<RegistryListResponse>;
		get(factId: number): Promise<ContractResponse<RegistryDetail>>;
		revoke(factId: number): Promise<ContractResponse<RegistryDetail>>;
	}
}
