export type Selection = {
	entityType: string,
	entityId: number | string,
};

export type CompositionInput = {
	signers: Selection[],
	recipients: Selection[],
	excludeRejected: boolean,
	includeExcluded: boolean,
	enabled: boolean,
};

export type PreviewRequest = CompositionInput & {
	documentIds?: number[],
	templateIds?: number[],
};

export type HandOutCompanyContext = {
	companyId: number,
	representativeId: number,
	representativeType: 'user' | 'structure-node-role',
	party: number,
};

export type PrepareHandOutOnlyRequest = CompositionInput & {
	documentIds: number[],
	companyContext?: HandOutCompanyContext,
};

export type PrepareHandOutOnlyResponse = {
	prepared: true,
};

export type PreviewChip = {
	entityType: string,
	entityId: number | string,
	total: number,
	effective: number,
	overlap: number,
};

export type ExcludedPreviewChip = {
	total: number,
	effective: number,
};

export type WizardRecipientsWarning = {
	code: string,
	message: string,
};

export type PreviewResponse = {
	signerCount: number,
	handOutCount: number,
	excludedCount: number,
	overlapCount: number,
	overlapNames?: string[] | null,
	chips: PreviewChip[],
	excludedChip: ExcludedPreviewChip | null,
	canContinue: boolean,
	deliveryMethods: string[],
	warnings: WizardRecipientsWarning[],
};

export type RunRequest = CompositionInput & {
	documentIds: number[],
	requestId: string,
	deliveryMethods: string[],
};

export type WizardRecipientsRunState = 'skipped' | 'pending' | 'running' | 'done' | 'error';

export type WizardRecipientsError = {
	code: string,
	message: string,
	documentId?: number,
	recipientId?: number | string,
	customData?: Record<string, unknown>,
};

export type SigningRunResult = {
	state: WizardRecipientsRunState,
	documentIds: number[],
	recipientCount: number,
	sentCount: number,
	failedCount: number,
	errors: WizardRecipientsError[],
};

export type HandOutRunResult = {
	state: WizardRecipientsRunState,
	operationId: number | null,
	recipientCount: number,
	issuedCount: number,
	deliveredCount: number,
	failedCount: number,
	errors: WizardRecipientsError[],
};

export type RunResponse = {
	requestId: string,
	signing: SigningRunResult,
	handOut: HandOutRunResult,
	warnings: WizardRecipientsWarning[],
};

export type WizardRecipientsApiContract = {
	preview: (input: PreviewRequest) => Promise<PreviewResponse>,
	prepareHandOutOnly: (input: PrepareHandOutOnlyRequest) => Promise<PrepareHandOutOnlyResponse>,
	run: (input: RunRequest) => Promise<RunResponse>,
	status: (requestId: string) => Promise<RunResponse>,
	findByDocuments: (documentIds: number[]) => Promise<RunResponse | null>,
};
