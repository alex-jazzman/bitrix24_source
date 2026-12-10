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

type CardSaveRequest = {
	documentId: number | null;
	versionId: number | null;
	expectedRevision: number | null;
	draft: CardDraft;
};

type CardDraft = Record<string, unknown>;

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

declare namespace BX.Crm {
	const DOCUMENT_SAVED_EVENT = "crm:legalDocument:documentSaved";

	class LegalDocument {
		constructor(options: LegalDocumentOptions);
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
			nextCursor?: number | null;
			onNextPage?: () => void;
		}): {
			unmount(): void;
		};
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
}
