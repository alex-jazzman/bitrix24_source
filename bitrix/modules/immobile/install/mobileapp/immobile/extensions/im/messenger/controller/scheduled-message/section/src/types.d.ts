/**
 * Parameters of the section as the sidebar hands them over. The chat is addressed by the dialog
 * identifier alone: the operations of the section work on records and ask the server for them by
 * their own numbers.
 */
declare type ScheduledMessageSectionParams = {
	dialogId: string,
};

/**
 * The section as its source of data gives it away. `items === null` means the chat has never been
 * read from the server, and the screen shows a loader instead of an empty list.
 */
declare type ScheduledMessageSectionPage = {
	items: Array<ScheduledMessageModelState> | null,
	hasNextPage: boolean,
};

/**
 * What the screen asks of its source of data. Everything about the transport - replacing the
 * collection with the first page and continuing from the cursor - stays behind this contract.
 */
declare interface IScheduledMessageSectionSource
{
	getPage(): ScheduledMessageSectionPage;

	loadFirstPage(): Promise<void>;

	loadNextPage(): Promise<void>;
}

declare type ScheduledMessageSectionViewProps = {
	chatId: number,
	dataProvider: IScheduledMessageSectionSource,
	onItemClick: (payload: ScheduledMessageSectionItemClick) => void,
	/** tap on the floating button of the screen: the section has no other way to plan a record */
	onCreate?: () => void,
};

/**
 * `pending` is 'the model has never delivered this chat', `failed` is 'the last request for the
 * first page was rejected'. The two are separate on purpose: a screen already holding the page of
 * the sidebar batch keeps showing it when a reread fails.
 */
declare type ScheduledMessageSectionViewState = {
	items: Array<ScheduledMessageModelState> | null,
	hasNextPage: boolean,
	pending: boolean,
	failed: boolean,
};

/**
 * The row reports the tap along with the anchor the menu of the record is shown at: what the
 * operations over the record are the row does not know, and the screen that owns them does.
 */
declare type ScheduledMessageSectionItemProps = {
	scheduledMessage: ScheduledMessageModelState,
	onClick?: (payload: ScheduledMessageSectionItemClick) => void,
};

/**
 * The row keeps a clock of its own: the reading of the moment turns from a promise of a send into a
 * report of one at a moment no change of the record announces.
 */
declare type ScheduledMessageSectionItemState = {
	now: number,
};

declare type ScheduledMessageSectionItemClick = {
	scheduledMessage: ScheduledMessageModelState,
	target: object,
};

/**
 * The record travels into the menu whole, although only its identifier closes the locators today:
 * the composition of the menu is a decision about the record, and the status of the record is the
 * first thing a decision like that would be weighed against.
 */
declare type ScheduledMessageSectionActionMenuProps = {
	scheduledMessage: ScheduledMessageModelState,
	onSendNow: () => void,
	onReschedule: () => void,
	onCopy: () => void,
	onDelete: () => void,
};

/** One item of the menu of a record, in the shape the menu of the product expects. */
declare type ScheduledMessageSectionMenuItem = {
	id: string,
	testId: string,
	title: string,
	iconName: typeof Icon,
	destructive: boolean,
	onItemSelected: () => void,
};

declare type ScheduledMessageSectionMenuItemParams = {
	id: string,
	title: string,
	icon: typeof Icon,
	onItemSelected: () => void,
	destructive?: boolean,
};

/**
 * What one operation over a record is made of. The request takes the identifier of the record and
 * answers with the number the server gives back - the record itself the service lays into the
 * model on its own.
 */
declare type ScheduledMessageSectionOperationParams = {
	scheduledMessage: ScheduledMessageModelState,
	request: (id: number) => Promise<number | null>,
	successPhrase: string,
	/** called by the answer of the server; a refusal of the client never reaches it */
	reportOutcome?: (outcome: ScheduledMessageSectionOperationOutcome) => void,
};

/**
 * How an operation ended, gathered in one place. A refusal of the client - no network, a request
 * of this record already in flight - is not done and carries no code of the server.
 */
declare type ScheduledMessageSectionOperationOutcome = {
	done: boolean,
	errorCode: string | null,
};

declare type ScheduledMessageSectionStatusMode = 'empty' | 'error';

declare type ScheduledMessageSectionStatusScreenProps = {
	mode: ScheduledMessageSectionStatusMode,
	onRetry?: () => void,
};
