export const CompletionStates = Object.freeze({
	Success: 'success',
	Returned: 'returned',
	Cancelled: 'cancelled',
	Failed: 'failed',
} as const);

export const CompletionVariants = Object.freeze({
	Checklist: 'checklist',
	AsIs: 'asIs',
} as const);
