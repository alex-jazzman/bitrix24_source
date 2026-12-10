// Available-action tokens echoed by the backend (DisplayStatusResolver, DTO-01).
// The frontend renders exactly the buttons named in availableActions[] and never
// adds actions on top of the contract.

export const ItemAction = Object.freeze({
	Retry: 'retry',
	Cancel: 'cancel',
	Replace: 'replace',
	SelectFile: 'selectFile',
});

export type ItemActionValue = typeof ItemAction[keyof typeof ItemAction];

// Closing the widget is NOT among them: it is addressed to the widget, not to a queue,
// so the backend never offers it as a queue action (AC-075).
export const QueueAction = Object.freeze({
	CancelAll: 'cancelAll',
	RetryFailed: 'retryFailed',
	Resume: 'resume',
});

export type QueueActionValue = typeof QueueAction[keyof typeof QueueAction];
