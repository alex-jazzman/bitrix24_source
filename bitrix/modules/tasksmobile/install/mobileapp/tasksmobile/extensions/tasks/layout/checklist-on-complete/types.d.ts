export type ChecklistOnCompleteResult =
	| Readonly<{ action: 'return' }>
	| Readonly<{ action: 'complete', response: object }>
;

export type ChecklistOnCompleteVariant = 'checklist' | 'asIs';

export type ChecklistOnCompleteOptions = {
	projection: ChecklistProjection,
	parentWidget?: LayoutWidget | PageManager,
	onReturn?: () => Promise<void> | void,
	// Resolves null when the completion was cancelled (DoD closed) and the window stays open.
	onComplete: (variant: ChecklistOnCompleteVariant, layoutWidget: LayoutWidget | null) => Promise<object | null>,
};

export type ChecklistOnCompleteViewProps = ChecklistOnCompleteOptions & {
	closeBottomSheet: () => Promise<void> | void,
	resolveOutcome: (outcome: ChecklistOnCompleteResult) => void,
};

export type ChecklistOnCompleteState = {
	pendingVariant: ChecklistOnCompleteVariant | null,
	failedVariant: ChecklistOnCompleteVariant | null,
};
