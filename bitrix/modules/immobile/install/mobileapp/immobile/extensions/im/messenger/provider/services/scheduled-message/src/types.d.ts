/**
 * Parameters of the five operations of the scheduled messages contract. Field names repeat the
 * contract; the text of a record is `message` and the moment of sending is `sendAt` in RFC3339.
 */
declare type ScheduledMessageCreateParams = {
	chatId: number,
	/** idempotency key of the record, born once per planning attempt and reused on every retry */
	uuid: string,
	message: string,
	sendAt: string,
};

declare type ScheduledMessageListParams = {
	chatId: number,
	limit?: number,
};

declare type ScheduledMessageIdParams = {
	id: number,
};

declare type ScheduledMessageRescheduleParams = {
	id: number,
	sendAt: string,
};

declare type ScheduledMessageRestError = {
	code: string,
	message?: string,
	customData?: Record<string, unknown>,
};

/**
 * What the service rejects with when the server answered an error: `code` is the code of the first
 * answer of the list, empty when the rejection carried no list at all.
 */
declare type ScheduledMessageServiceError = Error & {
	code: string | null,
	errors: Array<ScheduledMessageRestError>,
};
