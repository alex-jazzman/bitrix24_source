/**
 * Scenario of the sheet, one per operation of the contract. The runtime dictionary of the modes is
 * ScheduledMessageSheetMode of im/messenger/const.
 */
declare type ScheduledMessageSheetMode = 'create' | 'reschedule';

/**
 * Planning a new record. The sheet is addressed to a chat and starts from the text the entry point
 * gives it; the moment is chosen in the picker that opens first.
 */
declare type ScheduledMessageSheetCreateParams = {
	mode?: 'create',
	chatId: number,
	dialogId: string,
	/**
	 * the text of the chat input row as it stands at the tap on the entry point. It is what draws
	 * the line between the two ways into creation: a text handed over is the whole record, and the
	 * choice of the moment ends the flow. The section has no input row of its own and hands nothing
	 * over at all, so it is asked for the text in the sheet the picker opens.
	 */
	text?: string,
	parentWidget?: PageManager,
	/** the record is in: the caller clears its own input row here, never before the answer */
	onScheduled?: (scheduledMessage: ScheduledMessageModelState) => void,
};

/**
 * Moving the moment of a record that already exists. The sheet is addressed to the record and takes
 * the moment out of it: the picker opens on the moment the record has.
 */
declare type ScheduledMessageSheetRecordParams = {
	mode: 'reschedule',
	scheduledMessage: ScheduledMessageModelState,
	parentWidget?: PageManager,
	/** the server has answered, and the answer is the record as it is now */
	onDone?: (scheduledMessage: ScheduledMessageModelState) => void,
	/** the server has refused: the code of the contract, or null where it named none */
	onFail?: (code: string | null) => void,
};

declare type ScheduledMessageSheetParams = (
	ScheduledMessageSheetCreateParams
	| ScheduledMessageSheetRecordParams
);

/**
 * One attempt of the operation, alive from the entry point to the answer of the server.
 *
 * `uuid` is the idempotency key of a record being born and belongs to creation alone: a repeat of
 * the attempt after a failure goes with the key it already has. Moving the moment addresses a record
 * that exists, by its identifier, and carries no key. `sendAt` is the moment chosen in the picker,
 * which both scenarios go through.
 */
declare type ScheduledMessageAttempt = {
	uuid: string | null,
	sendAt: number,
};

/**
 * The key of a creation the server has not answered for, waiting for the attempt that repeats it.
 * `text` is what that attempt carries: the same text in the same chat is the same record, and a text
 * changed since is another one and takes a key of its own.
 */
declare type ScheduledMessageCreationKey = {
	uuid: string,
	text: string,
};

/**
 * What the client knows about planning in one chat. Both fields belong to creation: moving the moment
 * of a record that exists writes nothing here.
 */
declare type ScheduledMessageChatMemory = {
	/** the moment of the last record created in the chat, the one the picker of the next one opens on */
	sendAt?: number,
	/** the key of a creation the server has not answered for, spent as soon as it does */
	creationKey?: ScheduledMessageCreationKey | null,
};

declare type ScheduledMessageSheetViewProps = {
	text: string,
	sendAtText: string,
	confirmText: string,
	onSendAtClick: () => void,
	onConfirm: (message: string) => void,
	onTextFilledChange: (hasText: boolean) => void,
};

declare type ScheduledMessageSheetViewState = {
	hasText: boolean,
	sendAtText: string,
};
