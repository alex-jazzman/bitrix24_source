// Error codes the controller can refuse with.
export const ErrorCode = {
	Restricted: 'DUPLICATE_SEARCH_RESTRICTED',
	TypeUnknown: 'DUPLICATE_SEARCH_TYPE_UNKNOWN',
	AccessDenied: 'DUPLICATE_SEARCH_ACCESS_DENIED',
	RuleEmpty: 'DUPLICATE_SEARCH_RULE_EMPTY',
	RuleLimitExceeded: 'DUPLICATE_SEARCH_RULE_LIMIT_EXCEEDED',
	RuleFieldUnknown: 'DUPLICATE_SEARCH_RULE_FIELD_UNKNOWN',
	StrictnessNotAllowed: 'DUPLICATE_SEARCH_STRICTNESS_NOT_ALLOWED',
	RunAlreadyActive: 'DUPLICATE_SEARCH_RUN_ALREADY_ACTIVE',
	QueueBusy: 'DUPLICATE_SEARCH_QUEUE_BUSY',
	RunNotFound: 'DUPLICATE_SEARCH_RUN_NOT_FOUND',
	RunAlreadyFinished: 'DUPLICATE_SEARCH_RUN_ALREADY_FINISHED',
	TemplateNotFound: 'DUPLICATE_SEARCH_TEMPLATE_NOT_FOUND',
	ItemsLimitExceeded: 'DUPLICATE_SEARCH_ITEMS_LIMIT_EXCEEDED',
	RefreshLimitExceeded: 'DUPLICATE_SEARCH_RESULT_REFRESH_LIMIT_EXCEEDED',
} as const;

export type ErrorCodeValue = typeof ErrorCode[keyof typeof ErrorCode];

export type RuleFieldUnknownCustomData = {
	missingFieldIds: string[];
};

export type StrictnessNotAllowedCustomData = {
	fieldId: string;
	allowedStrictness: string[];
};

// Same shape as the API-02 response — kept local because `const/` may not import other layers
// (architecture.md § 3); duplicating a nine-field wire shape is cheaper than a layering exception.
export type ActiveRunSnapshot = {
	runId: number | null;
	state: string;
	processedItems: number;
	totalItems: number;
	totalEntities: number | null;
	processedEntities?: number;
	resultIncomplete?: boolean;
	incompleteBuckets?: number;
	foundGroups: number;
	skippedBuckets: number;
	updatedAt: string;
	isStalled: boolean;
	isAgentAlive: boolean;
	errorCode: string | null;
};

export type RunAlreadyActiveCustomData = {
	activeRun: ActiveRunSnapshot;
};

// API-07 (getGroupFields): the record count requested for comparison exceeds `mergeLimit`. Kept
// as a defensive server-side echo — the caller is expected to never send an oversized request in
// the first place (`component/field-compare` checks the count against `mergeLimit` before it ever
// calls the transport).
export type ItemsLimitExceededCustomData = {
	limit: number;
};
