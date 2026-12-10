/**
 * An entity of the selector as the field of the recipients holds it: a person, a department, a group
 * of employees. The composition behind it is read on the server, so the client never holds the people
 * of a group and never sends them.
 */
export type HandOutRecipient = {
	entityType: string,
	entityId: number | string,
};

export type HandOutDeliveryMethod = 'chat' | 'archive';

/**
 * The answer of the start comes back before the copies do: the operation and its positions are written,
 * and the queue builds the documents afterwards. `recipientCount` and `documentCount` are the volume the
 * operation was accepted with - what the screen showed beforehand is a preview and may be stale.
 */
export type HandOutRunResponse = {
	operationId: number,
	recipientCount: number,
	documentCount: number,
};

export type HandOutOperationStatus = 'queued' | 'done' | 'failed';

export type HandOutItemStatus = 'waiting' | 'issued' | 'skipped' | 'failed';

export type HandOutFailureReason = 'incomplete_profile' | 'user_inactive' | 'build_failed' | 'expired';

export type HandOutSourceContext = {
	entityType?: string | null,
	entityTypeId?: number | null,
	entityId?: number | string | null,
};

export type HandOutDocumentResult = {
	sourceDocumentId: number,
	state: 'pending' | 'done' | 'error',
	error: string | null,
	errorMessage?: string | null,
	context: HandOutSourceContext,
};

export type HandOutOperationResult = {
	id: number,
	status: HandOutOperationStatus,
	recipientCount: number,
	documentCount: number,
	issuedCount: number,
	failedCount: number,
	dateIssued: string | null,
	context?: {
		wizardOperationId: number | null,
		sourceDocumentIds: number[],
	},
};

export type HandOutRecipientResult = {
	userId: number,
	status: HandOutItemStatus,
	delivered: boolean,
	failureReason: HandOutFailureReason | null,
	dateIssued: string | null,
	fileUrl: string | null,
	documentResults?: HandOutDocumentResult[],
};

export type HandOutGetResponse = {
	operation: HandOutOperationResult,
	items: HandOutRecipientResult[],
	nextCursor: string | null,
};

export type HandOutWarningCode =
	| 'SIGN_HAND_OUT_WARNING_RECIPIENTS_EMPTY'
	| 'SIGN_HAND_OUT_WARNING_TEMPLATES_EMPTY'
	| 'SIGN_HAND_OUT_WARNING_TEMPLATE_INACTIVE'
	| 'SIGN_HAND_OUT_WARNING_LARGE_VOLUME'
	| 'SIGN_HAND_OUT_WARNING_AUTHOR_NAME_MISSING';

/**
 * A warning has one text, so the server sends it ready to show and the code only says which of them it
 * is. The numbers a phrase mentions are already substituted into `message`.
 */
export type HandOutWarning = {
	code: HandOutWarningCode,
	message: string,
};

/**
 * The volume the hand-out would have. Nothing is written by the preview, so an empty field of recipients
 * or documents arrives here as a warning of a successful answer and not as a refusal: the form asks
 * about its own unfinished state on every change.
 */
export type HandOutPreviewVolumeResponse = {
	recipientCount: number,
	documentCount: number,
	warnings: HandOutWarning[],
};
