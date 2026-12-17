/* eslint-disable */
type CallListFilterType = typeof BX.Call.Component.View.CallListFilter[keyof typeof BX.Call.Component.View.CallListFilter];

type CallListRow = {
	id: number;
	kind: CallKindType;
	direction: CallDirectionType;
	outcome: CallOutcomeType;
	title: string;
	statusTime: Date | null;
	duration: number | null;
	avatar: string | null;
	color: string | null;
	participants: CallParticipant[];
	participantsTotal: number;
	hasFollowUp: boolean;
	isUnseen: boolean;
	dialogId: string | null;
	phoneNumber: string | null;
	sourceCallId: number;
	callUuid: string | null;
};

type CallKindType = typeof BX.Call.Component.View.CallKind[keyof typeof BX.Call.Component.View.CallKind];

type CallDirectionType = typeof BX.Call.Component.View.CallDirection[keyof typeof BX.Call.Component.View.CallDirection];

type CallOutcomeType = typeof BX.Call.Component.View.CallOutcome[keyof typeof BX.Call.Component.View.CallOutcome];

type CallParticipant = {
	id: number;
	name: string;
	avatar: string | null;
	color: string | null;
};

type CallHistoryCursor = {
	lastId: number;
	lastStatusTime: string;
};

type CallHistoryGateway = {
	fetchPage: (query: CallHistoryQuery) => Promise<CallHistoryPage>;
	maxPageSize: number;
	closePendingRequests: () => void;
};

type CallHistoryQuery = {
	filter: CallListFilterType;
	search: string;
	cursor: CallHistoryCursor | null;
	limit: number;
};

type CallHistoryPage = {
	rows: CallListRow[];
	cursor: CallHistoryCursor | null;
	hasMore: boolean;
};

/**
 * The counter of the section as the server has just recounted it, and the records whose sign the same operation took
 * off. The identifiers arrive already read into the numbers the row model tells rows apart by.
 *
 * The list is allowed to be empty while the value is zero: part of the places that publish the counter send no list
 * at all, and such an event still means "nothing is left unseen".
 */
type CallLogCounterUpdate = {
	counterValue: number;
	rowIds: number[];
};

type CallLogFeed = {
	subscribe: (handlers: CallLogFeedHandlers) => () => void;
};

type CallLogFeedHandlers = {
	onRowAdded: (row: CallListRow) => void;
	onRowUpdated: (row: CallListRow) => void;
	onCounterUpdate: (update: CallLogCounterUpdate) => void;
	onRowsDeleted: (rowIds: number[]) => void;
};

type ChatPanel = {
	mount: (payload: ChatPanelMountPayload) => Promise<void>;
	unmount: () => Promise<void>;
};

type ChatPanelMountPayload = {
	container: HTMLElement;
	dialogId: string | null;
	onUnavailable: () => void;
};

type CallParticipantsGateway = {
	fetchParticipants: (request: CallRosterRequest) => Promise<CallParticipant[]>;
};

type CallRosterRequest = {
	sourceCallId: number;
	participantsTotal: number;
};

type CallSeenGateway = {
	markAsSeen: (rowIds: number[]) => Promise<void>;
};

type CallTimeFormat = (date: Date) => string;

type CopilotName = string;

type PhoneCallStarter = {
	start: (phoneNumber: string | null) => void;
};

type UserProfileOpener = {
	linkOf: (userId: number) => string;
	open: (userId: number) => void;
};

type ScreenReaderAnnouncer = {
	announce: (message: string) => void;
};

type CallHistoryQuerySnapshot = {
	filter: CallListFilterType;
	search: string;
};

type CallHistoryStoreState = {
	rows: CallListRow[];
	cursor: CallHistoryCursor | null;
	hasMore: boolean;
	isLoading: boolean;
	hasAnswered: boolean;
	hasError: boolean;
	isLoadingNextPage: boolean;
	hasNextPageError: boolean;
	filter: CallListFilterType;
	search: string;
	appliedQuery: CallHistoryQuerySnapshot | null;
	loadedQuery: CallHistoryQuerySnapshot | null;
	isReloading: boolean;
	hasReloadError: boolean;
	gateway: CallHistoryGateway | null;
	seenGateway: CallSeenGateway | null;
	seenByUs: Set<number>;
	seenByUsBeforeLoad: Set<number> | null;
	deletedWhileNextPageLoads: Set<number>;
	feed: CallLogFeed | null;
	feedUnsubscribe: (() => void) | null;
	feedListener: CallHistoryFeedListener | null;
	feedQueue: CallHistoryFeedEvent[];
	isRefreshingFromFeed: boolean;
	needsAnotherRefresh: boolean;
	needsRefreshAfterNextPage: boolean;
	loadAskedByFeed: boolean;
};

/**
 * What the store tells the list about the feed changing the composition of its rows; the wording and the voice
 * belong to the list. A row leaving is named and told of while the rows still hold it: the list may have work to do
 * on that very row. Rows arriving are counted after they are in, and the count is never zero.
 */
type CallHistoryFeedListener = {
	onRowRemoved: (rowId: number) => void;
	onRowsAdded: (count: number) => void;
};

type CallHistoryFeedEvent = {
	kind: 'added' | 'updated';
	row: CallListRow;
} | {
	kind: 'deleted';
	rowIds: number[];
} | {
	kind: 'counter';
	counterValue: number;
	rowIds: number[];
};

type SyncCallsPageStoreState = {
	selectedRowId: number | null;
	selectedDialogId: string | null;
};

type CallListSetup = {
	callHistoryStore: ReturnType<typeof BX.Call.Component.View.useCallHistoryStore>;
	syncCallsPageStore: ReturnType<typeof BX.Call.Component.View.useSyncCallsPageStore>;
	area: BX.Vue3.Ref<HTMLElement | null>;
	virtualWindow: BX.Vue3.ComputedRef<VirtualWindowRows<CallListRow>>;
	measureWindow: () => void;
	errorMessageId: string;
	nextPageErrorMessageId: string;
	reloadErrorMessageId: string;
	announceOutbox: AnnounceOutbox | null;
};

type VirtualWindowRows<Row> = {
	rows: Row[];
	start: number;
	offsetTop: number;
	offsetBottom: number;
};

type AnnounceOutbox = {
	write: (phrase: string) => void;
	dropHeldPhrases: () => void;
	destroy: () => void;
};

type CallListState = {
	rowsBeforeNextPage: number;
	queryOfNextPage: CallHistoryQuerySnapshot | null;
	activeRowId: number | null;
	seenMarker: SeenMarker | null;
	rowsByFeedDuringNextPage: number | null;
	rowsAddedByFeed: number;
	rowsRemovedByFeed: number;
	compositionWindow: ReturnType<typeof setTimeout> | null;
	shouldMeasureThresholdAfterRender: boolean;
};

type SeenMarker = {
	start: (root: Element) => void;
	observe: (node: Element, rowId: number) => void;
	unobserve: (node: Element) => void;
	destroy: () => void;
};

type ListLoadType = typeof BX.Call.Component.View.ListLoad[keyof typeof BX.Call.Component.View.ListLoad];

type CallPopupBindOptions = BX.Main.PopupTargetOptions;

type CallPopupAngle = BX.Main.PopupOptions['angle'];

type FocusTrapOptions = {
	initialFocus?: InitialFocus | InitialFocus[];
	forceInitialFocus?: boolean;
	restoreFocus?: RestoreFocus;
	preventScroll?: boolean;
	suppressFocusOnRestore?: boolean;
	isolateOutside?: boolean;
	outsideExceptionSelectors?: string[];
	looped?: boolean;
	startBoundary?: FocusBoundaryTarget;
	endBoundary?: FocusBoundaryTarget;
};

type InitialFocus = 'first-tabbable' | 'container' | string | boolean | (() => HTMLElement | null);

type RestoreFocus = boolean | string | HTMLElement | (() => HTMLElement | null);

type FocusBoundaryTarget = string | HTMLElement | (() => HTMLElement | null);

type PopupOptions = {
	id?: string;
	bindElement?: PopupTarget;
	bindOptions?: PopupTargetOptions;
	offsetTop?: number;
	offsetLeft?: number;
	content?: string | Element | Node;
	closeByEsc?: boolean;
	blockBackgroundEsc?: boolean;
	buttons?: PopupButton[];
	className?: string;
	width?: number;
	height?: number;
	minWidth?: number;
	minHeight?: number;
	maxWidth?: number;
	maxHeight?: number;
	resizable?: boolean;
	padding?: number;
	contentPadding?: number;
	borderRadius?: string;
	contentBorderRadius?: string;
	background?: string;
	cacheable?: boolean;
	contentBackground?: string;
	animation?: PopupAnimationOptions;
	closeIcon?: boolean | Record<string, string | number>;
	closeIconSize?: (typeof BX.Main.CloseIconSize)[keyof typeof BX.Main.CloseIconSize];
	autoHide?: boolean;
	autoHideHandler?: (event: MouseEvent) => boolean;
	zIndexOptions?: BX.ZIndexComponentOptions;
	toFrontOnShow?: boolean;
	events?: {
		[eventName: string]: (event: BX.Event.BaseEvent) => void;
	};
	titleBar?: PopupTitleBar;
	angle?: boolean | {
		offset: number;
		position?: 'top' | 'bottom' | 'left' | 'right';
	};
	overlay?: boolean | PopupOverlay;
	contentColor?: string;
	draggable?: boolean | PopupDraggable;
	darkMode?: boolean;
	fixed?: boolean;
	designSystemContext?: string;
	compatibleMode?: boolean;
	bindOnResize?: boolean;
	targetContainer?: HTMLElement;
	disableScroll?: boolean;
	isScrollBlock?: boolean;
	focusTrap?: boolean | BX.UI.Accessibility.FocusTrapOptions;
	ariaLabel?: string;
	ariaLabelledBy?: string;
	ariaDescribedBy?: string;
	role?: string;
	noAllPaddings?: boolean;
	contentNoPaddings?: boolean;
};

type PopupTarget = Element | {
	left: number;
	top: number;
} | null | MouseEvent;

type PopupTargetOptions = {
	forceBindPosition?: boolean;
	forceLeft?: boolean;
	forceTop?: boolean;
	position?: 'top' | 'bottom';
};

type PopupButton = BX.Main.Button | BX.UI.Button;

type PopupAnimationOptions = string | boolean | {
	showClassName?: string;
	closeClassName?: string;
	closeAnimationType: string | null | undefined;
};

type PopupTitleBar = string | Node | {
	content: string | Node;
};

type PopupOverlay = {
	backgroundColor?: string;
	opacity?: number;
	blur?: string;
};

type PopupDraggable = {
	restrict?: boolean;
	element?: HTMLElement;
};

type ChatPanelHostSetup = {
	syncCallsPageStore: ReturnType<typeof BX.Call.Component.View.useSyncCallsPageStore>;
	generation: number;
	shownDialogId: string | null;
};

type ChatPanelHostState = {
	isWaiting: boolean;
	outcomeAnnouncement: string;
};

type BrandAccentParts = {
	before: string;
	accent: string;
	after: string;
};

type SyncCallsPageSetup = {
	syncCallsPageStore: ReturnType<typeof BX.Call.Component.View.useSyncCallsPageStore>;
};

type FilterMenuCloseReason = 'escape' | 'select';

declare namespace BX.Call.Component.View {
	const CallListFilter: {
		readonly All: 'all';
		readonly Incoming: 'incoming';
		readonly Outgoing: 'outgoing';
		readonly Missed: 'missed';
	};

	function matchesCallListFilter(row: CallListRow, filter: CallListFilterType): boolean;

	const CallKind: Readonly<{
		Chat: "chat";
		Conference: "conference";
		Telephony: "telephony";
	}>;

	const CallDirection: {
		readonly Incoming: 'incoming';
		readonly Outgoing: 'outgoing';
	};

	const CallOutcome: Readonly<{
		Answered: "answered";
		Missed: "missed";
		Declined: "declined";
		Completed: "completed";
		NoAnswer: "noAnswer";
	}>;

	const ChatPanelKey = "chatPanel";

	const CallParticipantsGatewayKey = "callParticipantsGateway";

	const CallTimeFormatKey = "callTimeFormat";

	const CopilotNameKey = "copilotName";

	const PhoneCallStarterKey = "phoneCallStarter";

	const UserProfileOpenerKey = "userProfileOpener";

	const ScreenReaderAnnouncerKey = "screenReaderAnnouncer";

	const useCallHistoryStore: import("ui.vue3.pinia").StoreDefinition<"call-history", CallHistoryStoreState, {
		canLoadNextPage: (state: {
			rows: {
				id: number;
				kind: CallKindType;
				direction: CallDirectionType;
				outcome: CallOutcomeType;
				title: string;
				statusTime: Date | null;
				duration: number | null;
				avatar: string | null;
				color: string | null;
				participants: {
					id: number;
					name: string;
					avatar: string | null;
					color: string | null;
				}[];
				participantsTotal: number;
				hasFollowUp: boolean;
				isUnseen: boolean;
				dialogId: string | null;
				phoneNumber: string | null;
				sourceCallId: number;
				callUuid: string | null;
			}[];
			cursor: CallHistoryCursor | null;
			hasMore: boolean;
			isLoading: boolean;
			hasAnswered: boolean;
			hasError: boolean;
			isLoadingNextPage: boolean;
			hasNextPageError: boolean;
			filter: CallListFilterType;
			search: string;
			appliedQuery: CallHistoryQuerySnapshot | null;
			loadedQuery: CallHistoryQuerySnapshot | null;
			isReloading: boolean;
			hasReloadError: boolean;
			gateway: CallHistoryGateway | null;
			seenGateway: CallSeenGateway | null;
			seenByUs: Set<number> & Omit<Set<number>, keyof Set<any>>;
			seenByUsBeforeLoad: (Set<number> & Omit<Set<number>, keyof Set<any>>) | null;
			deletedWhileNextPageLoads: Set<number> & Omit<Set<number>, keyof Set<any>>;
			feed: CallLogFeed | null;
			feedUnsubscribe: (() => void) | null;
			feedListener: CallHistoryFeedListener | null;
			feedQueue: ({
				kind: 'added' | 'updated';
				row: {
					id: number;
					kind: CallKindType;
					direction: CallDirectionType;
					outcome: CallOutcomeType;
					title: string;
					statusTime: Date | null;
					duration: number | null;
					avatar: string | null;
					color: string | null;
					participants: {
						id: number;
						name: string;
						avatar: string | null;
						color: string | null;
					}[];
					participantsTotal: number;
					hasFollowUp: boolean;
					isUnseen: boolean;
					dialogId: string | null;
					phoneNumber: string | null;
					sourceCallId: number;
					callUuid: string | null;
				};
			} | {
				kind: 'deleted';
				rowIds: number[];
			} | {
				kind: 'counter';
				counterValue: number;
				rowIds: number[];
			})[];
			isRefreshingFromFeed: boolean;
			needsAnotherRefresh: boolean;
			needsRefreshAfterNextPage: boolean;
			loadAskedByFeed: boolean;
		} & import("ui.vue3.pinia").PiniaCustomStateProperties<CallHistoryStoreState>) => boolean;
		isEmpty: (state: {
			rows: {
				id: number;
				kind: CallKindType;
				direction: CallDirectionType;
				outcome: CallOutcomeType;
				title: string;
				statusTime: Date | null;
				duration: number | null;
				avatar: string | null;
				color: string | null;
				participants: {
					id: number;
					name: string;
					avatar: string | null;
					color: string | null;
				}[];
				participantsTotal: number;
				hasFollowUp: boolean;
				isUnseen: boolean;
				dialogId: string | null;
				phoneNumber: string | null;
				sourceCallId: number;
				callUuid: string | null;
			}[];
			cursor: CallHistoryCursor | null;
			hasMore: boolean;
			isLoading: boolean;
			hasAnswered: boolean;
			hasError: boolean;
			isLoadingNextPage: boolean;
			hasNextPageError: boolean;
			filter: CallListFilterType;
			search: string;
			appliedQuery: CallHistoryQuerySnapshot | null;
			loadedQuery: CallHistoryQuerySnapshot | null;
			isReloading: boolean;
			hasReloadError: boolean;
			gateway: CallHistoryGateway | null;
			seenGateway: CallSeenGateway | null;
			seenByUs: Set<number> & Omit<Set<number>, keyof Set<any>>;
			seenByUsBeforeLoad: (Set<number> & Omit<Set<number>, keyof Set<any>>) | null;
			deletedWhileNextPageLoads: Set<number> & Omit<Set<number>, keyof Set<any>>;
			feed: CallLogFeed | null;
			feedUnsubscribe: (() => void) | null;
			feedListener: CallHistoryFeedListener | null;
			feedQueue: ({
				kind: 'added' | 'updated';
				row: {
					id: number;
					kind: CallKindType;
					direction: CallDirectionType;
					outcome: CallOutcomeType;
					title: string;
					statusTime: Date | null;
					duration: number | null;
					avatar: string | null;
					color: string | null;
					participants: {
						id: number;
						name: string;
						avatar: string | null;
						color: string | null;
					}[];
					participantsTotal: number;
					hasFollowUp: boolean;
					isUnseen: boolean;
					dialogId: string | null;
					phoneNumber: string | null;
					sourceCallId: number;
					callUuid: string | null;
				};
			} | {
				kind: 'deleted';
				rowIds: number[];
			} | {
				kind: 'counter';
				counterValue: number;
				rowIds: number[];
			})[];
			isRefreshingFromFeed: boolean;
			needsAnotherRefresh: boolean;
			needsRefreshAfterNextPage: boolean;
			loadAskedByFeed: boolean;
		} & import("ui.vue3.pinia").PiniaCustomStateProperties<CallHistoryStoreState>) => boolean;
	}, {
		setGateway(gateway: CallHistoryGateway): void;
		setSeenGateway(gateway: CallSeenGateway | null): void;
		setFilter(filter: CallListFilterType): void;
		setSearch(search: string): void;
		loadFirstPage(): Promise<void>;
		retryFirstPage(): Promise<void>;
		reloadList(): Promise<void>;
		loadNextPage(): Promise<void>;
		retryNextPage(): Promise<void>;
		closePendingRequests(): void;
		lowerUnseen(rowIds: number[]): number[];
		/**
		 * The single place that takes the sign down, whatever the reason. The rows that changed are handed back in
		 * the order of the list, each once.
		 *
		 * A changed row is a new object in a new list: the directive that keeps a row under observation hears of the
		 * sign only through a render of the list, and the window remeasures on a new list only. The neighbours keep
		 * their objects and are not redrawn. A list where nothing changed is left as it was.
		 */
		lowerUnseenWhere(isWanted: (row: CallListRow) => boolean, { rememberAsSeen }?: {
			rememberAsSeen?: boolean;
		}): number[];
		/**
		 * The circle goes off the screen at once, the identifiers leave by the window of the queue: lowering and
		 * sending are two moments of their own. A refusal is swallowed without a word -- the sign is not put back up
		 * and nothing is repeated; the counter straightens itself out the next time the section is opened.
		 */
		sendSeen(rowIds: number[]): void;
		lowerSeenByUs(row: CallListRow): CallListRow;
		setFeed(feed: CallLogFeed | null): void;
		subscribeToFeed(listener?: CallHistoryFeedListener | null): void;
		unsubscribeFromFeed(): void;
		/**
		 * The counter of the section was recounted elsewhere -- another tab, a call answered on the phone -- and the
		 * rows on the screen are brought in line with it. Zero says nothing is left unseen anywhere, so the sign goes
		 * off every row even when the event named none; a value above zero touches the rows named and no others.
		 *
		 * The rows on the screen when it comes lose the sign at once, load or no load, and are remembered: a late event
		 * built before the mark keeps the circle off. While the events of the journal are held back, it is held with
		 * them as well, so an earlier queued add cannot restore a sign this update took off. Taken from the queue, it
		 * may land on the rows of an answer the server read after it, so it remembers none: a later queued row may
		 * carry a new sign.
		 */
		applyCounterUpdate(counterValue: number, rowIds: number[], { isFromQueue }?: {
			isFromQueue?: boolean;
		}): void;
		/**
		 * A record the journal has created. Everything the screen can settle on its own is settled here, and only what
		 * is left over is worth a request.
		 */
		applyRowAdded(row: CallListRow): void;
		applyRowUpdated(row: CallListRow): void;
		/**
		 * Records the journal has deleted. Neither the entry of the menu nor the search string has anything to judge
		 * here: a row on the screen goes, a record the screen never loaded costs nothing.
		 */
		applyRowsDeleted(rowIds: number[]): void;
		applyRowOnScreen(row: CallListRow, filter: CallListFilterType): void;
		isLeftToNextPage(row: CallListRow): boolean;
		isFeedHeldBack(): boolean;
		takeRowsOffByFeed(rowIds: number[]): void;
		drainFeedQueue(): void;
		putOutFeedRefresh(): void;
		/**
		 * The queue after a load of the reader: reached only by the request whose snapshot is still the applied one,
		 * and after its flag is down -- an event applied under the flag would go straight back into the queue.
		 *
		 * An answer carries the truth of the server, so the marks made before the request go, but after the queue: the
		 * events held back belong to the moment the marks were made. A mark made while the request was on its way
		 * stays: the server may have read the answer before it heard of the mark. On refusal, counters still apply to
		 * retained rows.
		 */
		settleFeedQueueOfReader(isRefused: boolean): void;
		rememberMarksBeforeLoad(): void;
		refreshWindowSize(): number;
		/**
		 * Never under a load of the reader or a next page on its way: the refresh walks the path of a reload, and its
		 * window would replace a list measured before that page landed. A refresh turned away by a next page is not
		 * lost: refreshFromFeed() asks for it once that page has landed.
		 */
		canRefreshFromFeed(): boolean;
		/**
		 * Asks the journal again for the list the screen stands on, on behalf of an event the screen cannot judge. A
		 * request of its own and not a load of the reader: it runs under the flag of the load, which the skeleton, the
		 * voice and the focus of the list do not follow, touches no strip of a refusal, and its refusal says nothing --
		 * the reader made no move here.
		 *
		 * A window within the ceiling of the port replaces the list together with its cursor. Above the ceiling the top
		 * of the window is asked for -- the journal goes newest first, so a new record comes there -- and the rows held
		 * below the answer stay in their order, the cursor and the end of the journal with them: a cut answer must not
		 * take away rows the reader holds.
		 */
		refreshFromFeed(): Promise<void>;
	}>;

	const useSyncCallsPageStore: import("ui.vue3.pinia").StoreDefinition<"call-sync-calls-page", SyncCallsPageStoreState, {}, {
		selectRow(rowId: number, dialogId: string | null): void;
		clearSelection(): void;
	}>;

	const CallList: BX.Vue3.DefineComponent<{}, CallListSetup, CallListState, {
		rows(): CallListRow[];
		selectedRowId(): number | null;
		appliedQuery(): CallHistoryQuerySnapshot | null;
		listLoad(): ListLoadType | null;
		showsSkeleton(): boolean;
		showsError(): boolean;
		showsEmptyState(): boolean;
		isEmptyStateDrawn(): boolean;
		showsNothingFound(): boolean;
		emptyStateProps(): Record<string, string>;
		emptyStateTitleId(): string;
		showsReloadError(): boolean;
		isLoadingNextPage(): boolean;
		showsNextPageSkeleton(): boolean;
		showsNextPageError(): boolean;
		canLoadNextPage(): boolean;
		isWorking(): boolean;
		isActiveRowInWindow(): boolean;
	}, {
		getMessage(messageId: string, replacements?: Record<string, string>): string;
		say(messageId: string, replacements?: Record<string, string>): void;
		sayFirstPageEnd(): void;
		sayListLoadedOrEmpty(): void;
		sayReloadEnd(): void;
		tellEmptyAnswer(): void;
		scrollAreaToTop(): void;
		loadNextPageIfThresholdReached(): void;
		handleRetry(): Promise<void>;
		handleReloadRetry(): Promise<void>;
		handleNextPageRetry(): Promise<void>;
		focusAnswer(): void;
		moveFocusOntoEmptyState(): Promise<void>;
		focusArea(): void;
		isFocusLeftToList(): boolean;
		handleRowsAddedByFeed(count: number): void;
		handleRowRemovedByFeed(): void;
		countFeedRowsIntoNextPage(delta: number): void;
		gatherComposition(added: number, removed: number): void;
		openCompositionWindow(): void;
		closeCompositionWindow(): void;
		dropCompositionWindow(): void;
		handleSelect(rowId: number): void;
		handleRowActivate(rowId: number): void;
		moveFocus(event: KeyboardEvent, step: 1 | -1): void;
		focusFirstRowInView(event: KeyboardEvent): void;
		focusedRowId(): number | null;
		handFocusOffRowsLeaving(windowRows: CallListRow[]): void;
		handFocusOffEmptyStateLeaving(): void;
		dropActiveRowLeaving(windowRows: CallListRow[]): void;
		handFocusOffReplacedRows(): void;
	}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<{}> & Readonly<{}>, {}, {}, {
		CallRow: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
			row: {
				type: BX.Vue3.PropType<CallListRow>;
				required: true;
			};
			selected: {
				type: BooleanConstructor;
				default: boolean;
			};
			tabStop: {
				type: BooleanConstructor;
				default: boolean;
			};
		}>, {
			actionId: string;
			participantsLabelId: string;
			captionId: string;
			timeId: string;
			followUpId: string;
			unseenId: string;
		}, {
			isLayerOpen: boolean;
			isLayerPinned: boolean;
			layerBindElement: HTMLElement | null;
			layerFocusTrap: false | Readonly<{
				initialFocus: "container";
			}>;
			openTimer: number;
			closeTimer: number;
		}, {
			testId(): string;
			avatarTestId(): string;
			titleTestId(): string;
			followUpTestId(): string;
			captionTestId(): string;
			participantsTestId(): string;
			hasParticipants(): boolean;
			timeTestId(): string;
			asideTestId(): string;
			unseenTestId(): string;
			hasAside(): boolean;
			rowModifiers(): Record<string, boolean>;
			labelledBy(): string;
			actionLabel(): string;
			outcomeLabel(): string;
			durationLabel(): string;
			followUpLabel(): string;
			timeLabel(): string;
		}, {
			getMessage(messageId: string, replacements?: Record<string, string>): string;
			contains(node: Node): boolean;
			handleClick(): void;
			handleFocusIn(): void;
			handleButtonArrowRight(event: KeyboardEvent): void;
			handleStackArrowLeft(event: KeyboardEvent): void;
			handleParticipantsPress(): void;
			stackNode(): HTMLElement | null;
			openLayer(isPinned: boolean): void;
			pinLayer(): void;
			closeLayer(): void;
			closeLayerReturningFocus(focused: EventTarget | null): void;
			handleProfileOpening(): void;
			handleStackEnter(): void;
			handleStackLeave(): void;
			handleLayerEnter(): void;
			handleLayerLeave(): void;
			scheduleClose(): void;
			cancelOpenTimer(): void;
			cancelCloseTimer(): void;
			cancelTimers(): void;
			listenToEscape(): void;
			stopListeningToEscape(): void;
			handleDocumentEscape(event: KeyboardEvent): void;
			listenToEscapeKeyUp(): void;
			stopListeningToEscapeKeyUp(): void;
			handleEscapeKeyUp(event: KeyboardEvent): void;
		}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, ("activate" | "select")[], "activate" | "select", BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
			row: {
				type: BX.Vue3.PropType<CallListRow>;
				required: true;
			};
			selected: {
				type: BooleanConstructor;
				default: boolean;
			};
			tabStop: {
				type: BooleanConstructor;
				default: boolean;
			};
		}>> & Readonly<{
			onActivate?: ((...args: any[]) => any) | undefined;
			onSelect?: ((...args: any[]) => any) | undefined;
		}>, {
			selected: boolean;
			tabStop: boolean;
		}, {}, {
			CallRowAvatar: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
				testId: {
					type: StringConstructor;
					required: true;
				};
				title: {
					type: StringConstructor;
					required: true;
				};
				avatar: {
					type: StringConstructor;
					default: null;
				};
				color: {
					type: StringConstructor;
					default: null;
				};
				hasFollowUp: {
					type: BooleanConstructor;
					default: boolean;
				};
			}>, Object, {}, {
				hasOwnLook(): boolean;
				followUpTestId(): string;
			}, {}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
				testId: {
					type: StringConstructor;
					required: true;
				};
				title: {
					type: StringConstructor;
					required: true;
				};
				avatar: {
					type: StringConstructor;
					default: null;
				};
				color: {
					type: StringConstructor;
					default: null;
				};
				hasFollowUp: {
					type: BooleanConstructor;
					default: boolean;
				};
			}>> & Readonly<{}>, {
				avatar: string;
				color: string;
				hasFollowUp: boolean;
			}, {}, {
				CallAvatar: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
					testId: {
						type: StringConstructor;
						default: null;
						required: true;
					};
					testState: {
						type: StringConstructor;
						default: null;
					};
					testMeta: {
						type: StringConstructor;
						default: null;
					};
					label: {
						type: StringConstructor;
						default: null;
					};
					image: {
						type: StringConstructor;
						default: null;
					};
					size: {
						type: (NumberConstructor | null)[];
						default: null;
					};
					corner: {
						type: BooleanConstructor;
						default: boolean;
					};
					caller: {
						type: BooleanConstructor;
						default: boolean;
					};
					speaker: {
						type: BooleanConstructor;
						default: boolean;
					};
					color: {
						type: StringConstructor;
						default: null;
					};
					tag: {
						type: StringConstructor;
						default: string;
						validator: (value: string) => boolean;
					};
					lazyImage: {
						type: BooleanConstructor;
						default: boolean;
					};
				}>, {}, {
					imageError: boolean;
				}, {
					hashColor(): string;
					abbreviation(): string;
					pulseElements(): number;
					encodedImage(): string | null;
					imageLoading(): 'lazy' | null;
					additionalClasses(): string[];
					cssVariables(): Record<string, string>;
					computedTestState(): string | null;
				}, {
					handleImageError(): void;
				}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
					testId: {
						type: StringConstructor;
						default: null;
						required: true;
					};
					testState: {
						type: StringConstructor;
						default: null;
					};
					testMeta: {
						type: StringConstructor;
						default: null;
					};
					label: {
						type: StringConstructor;
						default: null;
					};
					image: {
						type: StringConstructor;
						default: null;
					};
					size: {
						type: (NumberConstructor | null)[];
						default: null;
					};
					corner: {
						type: BooleanConstructor;
						default: boolean;
					};
					caller: {
						type: BooleanConstructor;
						default: boolean;
					};
					speaker: {
						type: BooleanConstructor;
						default: boolean;
					};
					color: {
						type: StringConstructor;
						default: null;
					};
					tag: {
						type: StringConstructor;
						default: string;
						validator: (value: string) => boolean;
					};
					lazyImage: {
						type: BooleanConstructor;
						default: boolean;
					};
				}>> & Readonly<{}>, {
					testId: string;
					testState: string;
					testMeta: string;
					label: string;
					image: string;
					size: number | null;
					corner: boolean;
					caller: boolean;
					speaker: boolean;
					color: string;
					tag: string;
					lazyImage: boolean;
				}, {}, {}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
				CallIcon: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
					icon: {
						type: StringConstructor;
						required: true;
						validator: (value: string) => boolean;
					};
					color: {
						type: StringConstructor;
						default: string;
						validator: (value: string) => boolean;
					};
					size: {
						type: NumberConstructor;
						default: number;
						validator: (value: number) => boolean;
					};
				}>, {}, {}, {
					additionalClasses(): string[];
					additionalStyles(): Record<string, string>;
				}, {}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
					icon: {
						type: StringConstructor;
						required: true;
						validator: (value: string) => boolean;
					};
					color: {
						type: StringConstructor;
						default: string;
						validator: (value: string) => boolean;
					};
					size: {
						type: NumberConstructor;
						default: number;
						validator: (value: number) => boolean;
					};
				}>> & Readonly<{}>, {
					color: string;
					size: number;
				}, {}, {}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
				FollowUpMark: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
					testId: {
						type: StringConstructor;
						required: true;
					};
				}>, Object, {}, {}, {}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
					testId: {
						type: StringConstructor;
						required: true;
					};
				}>> & Readonly<{}>, {}, {}, {
					CallIcon: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
						icon: {
							type: StringConstructor;
							required: true;
							validator: (value: string) => boolean;
						};
						color: {
							type: StringConstructor;
							default: string;
							validator: (value: string) => boolean;
						};
						size: {
							type: NumberConstructor;
							default: number;
							validator: (value: number) => boolean;
						};
					}>, {}, {}, {
						additionalClasses(): string[];
						additionalStyles(): Record<string, string>;
					}, {}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
						icon: {
							type: StringConstructor;
							required: true;
							validator: (value: string) => boolean;
						};
						color: {
							type: StringConstructor;
							default: string;
							validator: (value: string) => boolean;
						};
						size: {
							type: NumberConstructor;
							default: number;
							validator: (value: number) => boolean;
						};
					}>> & Readonly<{}>, {
						color: string;
						size: number;
					}, {}, {}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
				}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
			}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
			ParticipantsPopup: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
				sourceCallId: {
					type: NumberConstructor;
					required: true;
				};
				participants: {
					type: BX.Vue3.PropType<CallParticipant[]>;
					required: true;
				};
				total: {
					type: NumberConstructor;
					default: number;
				};
				bindElement: {
					type: {
						new (): HTMLElement;
						prototype: HTMLElement;
					};
					default: null;
				};
				focusTrap: {
					type: (BooleanConstructor | ObjectConstructor)[];
					default: boolean;
				};
				quiet: {
					type: BooleanConstructor;
					default: boolean;
				};
			}>, {
				bindOptions: CallPopupBindOptions;
				maxHeight: number;
				frameClass: string;
			}, {
				roster: CallParticipant[] | null;
				isRosterLoading: boolean;
				hasRosterError: boolean;
				isAlive: boolean;
			}, {
				gateway(): CallParticipantsGateway | null;
				opener(): UserProfileOpener | null;
				outbox(): AnnounceOutbox | null;
				titleLabel(): string;
				isGuestList(): boolean;
				shownParticipants(): CallParticipant[];
				carriesWholeRoster(): boolean;
				moreCount(): number;
				moreLabel(): string;
				rosterRequest(): CallRosterRequest;
				items(): {
					participant: CallParticipant;
					link: string;
				}[];
			}, {
				getMessage(messageId: string, replacements?: Record<string, string>): string;
				say(messageId: string, replacements?: Record<string, string>): void;
				itemTestId(userId: number): string;
				nameTestId(userId: number): string;
				avatarTestId(userId: number): string;
				isOfRequest(request: CallRosterRequest): boolean;
				loadRoster(): Promise<void>;
				contains(node: Node): boolean;
				requestReposition(): void;
				handleItemClick(event: MouseEvent, userId: number): void;
			}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, ("close" | "pointer-enter" | "pointer-leave" | "profile-opening")[], "close" | "pointer-enter" | "pointer-leave" | "profile-opening", BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
				sourceCallId: {
					type: NumberConstructor;
					required: true;
				};
				participants: {
					type: BX.Vue3.PropType<CallParticipant[]>;
					required: true;
				};
				total: {
					type: NumberConstructor;
					default: number;
				};
				bindElement: {
					type: {
						new (): HTMLElement;
						prototype: HTMLElement;
					};
					default: null;
				};
				focusTrap: {
					type: (BooleanConstructor | ObjectConstructor)[];
					default: boolean;
				};
				quiet: {
					type: BooleanConstructor;
					default: boolean;
				};
			}>> & Readonly<{
				onClose?: ((...args: any[]) => any) | undefined;
				"onPointer-enter"?: ((...args: any[]) => any) | undefined;
				"onPointer-leave"?: ((...args: any[]) => any) | undefined;
				"onProfile-opening"?: ((...args: any[]) => any) | undefined;
			}>, {
				total: number;
				bindElement: HTMLElement;
				focusTrap: boolean | Record<string, any>;
				quiet: boolean;
			}, {}, {
				CallAvatar: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
					testId: {
						type: StringConstructor;
						default: null;
						required: true;
					};
					testState: {
						type: StringConstructor;
						default: null;
					};
					testMeta: {
						type: StringConstructor;
						default: null;
					};
					label: {
						type: StringConstructor;
						default: null;
					};
					image: {
						type: StringConstructor;
						default: null;
					};
					size: {
						type: (NumberConstructor | null)[];
						default: null;
					};
					corner: {
						type: BooleanConstructor;
						default: boolean;
					};
					caller: {
						type: BooleanConstructor;
						default: boolean;
					};
					speaker: {
						type: BooleanConstructor;
						default: boolean;
					};
					color: {
						type: StringConstructor;
						default: null;
					};
					tag: {
						type: StringConstructor;
						default: string;
						validator: (value: string) => boolean;
					};
					lazyImage: {
						type: BooleanConstructor;
						default: boolean;
					};
				}>, {}, {
					imageError: boolean;
				}, {
					hashColor(): string;
					abbreviation(): string;
					pulseElements(): number;
					encodedImage(): string | null;
					imageLoading(): 'lazy' | null;
					additionalClasses(): string[];
					cssVariables(): Record<string, string>;
					computedTestState(): string | null;
				}, {
					handleImageError(): void;
				}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
					testId: {
						type: StringConstructor;
						default: null;
						required: true;
					};
					testState: {
						type: StringConstructor;
						default: null;
					};
					testMeta: {
						type: StringConstructor;
						default: null;
					};
					label: {
						type: StringConstructor;
						default: null;
					};
					image: {
						type: StringConstructor;
						default: null;
					};
					size: {
						type: (NumberConstructor | null)[];
						default: null;
					};
					corner: {
						type: BooleanConstructor;
						default: boolean;
					};
					caller: {
						type: BooleanConstructor;
						default: boolean;
					};
					speaker: {
						type: BooleanConstructor;
						default: boolean;
					};
					color: {
						type: StringConstructor;
						default: null;
					};
					tag: {
						type: StringConstructor;
						default: string;
						validator: (value: string) => boolean;
					};
					lazyImage: {
						type: BooleanConstructor;
						default: boolean;
					};
				}>> & Readonly<{}>, {
					testId: string;
					testState: string;
					testMeta: string;
					label: string;
					image: string;
					size: number | null;
					corner: boolean;
					caller: boolean;
					speaker: boolean;
					color: string;
					tag: string;
					lazyImage: boolean;
				}, {}, {}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
				CallPopup: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
					open: {
						type: BooleanConstructor;
						default: boolean;
					};
					bindElement: {
						type: {
							new (): HTMLElement;
							prototype: HTMLElement;
						};
						default: null;
					};
					bindOptions: {
						type: BX.Vue3.PropType<CallPopupBindOptions>;
						default: () => CallPopupBindOptions;
					};
					offsetLeft: {
						type: NumberConstructor;
						default: number;
					};
					angle: {
						type: BX.Vue3.PropType<CallPopupAngle>;
						default: boolean;
					};
					maxHeight: {
						type: NumberConstructor;
						default: null;
					};
					focusTrap: {
						type: BX.Vue3.PropType<boolean | FocusTrapOptions | undefined>;
						default: boolean;
					};
					closeByEsc: {
						type: BooleanConstructor;
						default: boolean;
					};
					ariaLabel: {
						type: StringConstructor;
						default: null;
					};
					className: {
						type: StringConstructor;
						default: null;
					};
				}>, {}, {
					isDismissed: boolean;
					frameKey: number;
				}, {
					isShown(): boolean;
					popupOptions(): PopupOptions;
					frameListeners(): {
						close: () => void;
					};
				}, {
					adjustPosition(): void;
					getUiPopup(): {
						container: HTMLElement | null;
						adjustPosition: () => void;
					} | null;
					contains(node: Node): boolean;
					isPressOutside(event: MouseEvent): boolean;
					listenToFrame(): void;
					isCurrentFrame(frame: EventTarget | null): boolean;
					handleFramePointerEnter(event: MouseEvent): void;
					handleFramePointerLeave(event: MouseEvent): void;
					handleFrameClose(frameKey: number): void;
				}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, ("hidden" | "pointer-enter" | "pointer-leave")[], "hidden" | "pointer-enter" | "pointer-leave", BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
					open: {
						type: BooleanConstructor;
						default: boolean;
					};
					bindElement: {
						type: {
							new (): HTMLElement;
							prototype: HTMLElement;
						};
						default: null;
					};
					bindOptions: {
						type: BX.Vue3.PropType<CallPopupBindOptions>;
						default: () => CallPopupBindOptions;
					};
					offsetLeft: {
						type: NumberConstructor;
						default: number;
					};
					angle: {
						type: BX.Vue3.PropType<CallPopupAngle>;
						default: boolean;
					};
					maxHeight: {
						type: NumberConstructor;
						default: null;
					};
					focusTrap: {
						type: BX.Vue3.PropType<boolean | FocusTrapOptions | undefined>;
						default: boolean;
					};
					closeByEsc: {
						type: BooleanConstructor;
						default: boolean;
					};
					ariaLabel: {
						type: StringConstructor;
						default: null;
					};
					className: {
						type: StringConstructor;
						default: null;
					};
				}>> & Readonly<{
					onHidden?: ((...args: any[]) => any) | undefined;
					"onPointer-enter"?: ((...args: any[]) => any) | undefined;
					"onPointer-leave"?: ((...args: any[]) => any) | undefined;
				}>, {
					open: boolean;
					bindElement: HTMLElement;
					bindOptions: PopupTargetOptions;
					offsetLeft: number;
					angle: boolean | {
						offset: number;
						position?: 'top' | 'bottom' | 'left' | 'right';
					} | undefined;
					maxHeight: number;
					focusTrap: boolean | FocusTrapOptions | undefined;
					closeByEsc: boolean;
					ariaLabel: string;
					className: string;
				}, {}, {
					UiPopup: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
						id: {
							type: StringConstructor;
							default: () => string;
						};
						options: {
							type: BX.Vue3.PropType<PopupOptions | null>;
							default: null;
						};
					}>, {
						instance: BX.Main.Popup | null;
						popupHTML: string | null;
						freezeOwners: Set<string>;
					}, {}, {
						popupContainer(): string;
						container(): HTMLElement;
						popupOptions(): PopupOptions & {
							id: string;
						};
						defaultOptions(): PopupOptions;
					}, {
						contains(element: HTMLElement): boolean;
						adjustPosition(): void;
						freeze(): void;
						unfreeze(): void;
						freezeBy(owner: string): void;
						unfreezeBy(owner: string): void;
						getPopupInstance(): BX.Main.Popup;
						autoHideHandler({ target }: MouseEvent): boolean;
						closePopup(): void;
					}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, "close"[], "close", BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
						id: {
							type: StringConstructor;
							default: () => string;
						};
						options: {
							type: BX.Vue3.PropType<PopupOptions | null>;
							default: null;
						};
					}>> & Readonly<{
						onClose?: ((...args: any[]) => any) | undefined;
					}>, {
						id: string;
						options: PopupOptions | null;
					}, {}, {}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
				}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
			}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
			ParticipantsStack: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
				testId: {
					type: StringConstructor;
					required: true;
				};
				labelId: {
					type: StringConstructor;
					required: true;
				};
				participants: {
					type: BX.Vue3.PropType<CallParticipant[]>;
					required: true;
				};
				total: {
					type: NumberConstructor;
					required: true;
				};
				expanded: {
					type: BooleanConstructor;
					default: boolean;
				};
			}>, {}, {}, {
				visibleParticipants(): CallParticipant[];
				participantsCount(): number;
				moreCount(): number;
				participantsLabel(): string;
			}, {
				faceTestId(userId: number): string;
			}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, "press"[], "press", BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
				testId: {
					type: StringConstructor;
					required: true;
				};
				labelId: {
					type: StringConstructor;
					required: true;
				};
				participants: {
					type: BX.Vue3.PropType<CallParticipant[]>;
					required: true;
				};
				total: {
					type: NumberConstructor;
					required: true;
				};
				expanded: {
					type: BooleanConstructor;
					default: boolean;
				};
			}>> & Readonly<{
				onPress?: ((...args: any[]) => any) | undefined;
			}>, {
				expanded: boolean;
			}, {}, {
				CallAvatar: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
					testId: {
						type: StringConstructor;
						default: null;
						required: true;
					};
					testState: {
						type: StringConstructor;
						default: null;
					};
					testMeta: {
						type: StringConstructor;
						default: null;
					};
					label: {
						type: StringConstructor;
						default: null;
					};
					image: {
						type: StringConstructor;
						default: null;
					};
					size: {
						type: (NumberConstructor | null)[];
						default: null;
					};
					corner: {
						type: BooleanConstructor;
						default: boolean;
					};
					caller: {
						type: BooleanConstructor;
						default: boolean;
					};
					speaker: {
						type: BooleanConstructor;
						default: boolean;
					};
					color: {
						type: StringConstructor;
						default: null;
					};
					tag: {
						type: StringConstructor;
						default: string;
						validator: (value: string) => boolean;
					};
					lazyImage: {
						type: BooleanConstructor;
						default: boolean;
					};
				}>, {}, {
					imageError: boolean;
				}, {
					hashColor(): string;
					abbreviation(): string;
					pulseElements(): number;
					encodedImage(): string | null;
					imageLoading(): 'lazy' | null;
					additionalClasses(): string[];
					cssVariables(): Record<string, string>;
					computedTestState(): string | null;
				}, {
					handleImageError(): void;
				}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
					testId: {
						type: StringConstructor;
						default: null;
						required: true;
					};
					testState: {
						type: StringConstructor;
						default: null;
					};
					testMeta: {
						type: StringConstructor;
						default: null;
					};
					label: {
						type: StringConstructor;
						default: null;
					};
					image: {
						type: StringConstructor;
						default: null;
					};
					size: {
						type: (NumberConstructor | null)[];
						default: null;
					};
					corner: {
						type: BooleanConstructor;
						default: boolean;
					};
					caller: {
						type: BooleanConstructor;
						default: boolean;
					};
					speaker: {
						type: BooleanConstructor;
						default: boolean;
					};
					color: {
						type: StringConstructor;
						default: null;
					};
					tag: {
						type: StringConstructor;
						default: string;
						validator: (value: string) => boolean;
					};
					lazyImage: {
						type: BooleanConstructor;
						default: boolean;
					};
				}>> & Readonly<{}>, {
					testId: string;
					testState: string;
					testMeta: string;
					label: string;
					image: string;
					size: number | null;
					corner: boolean;
					caller: boolean;
					speaker: boolean;
					color: string;
					tag: string;
					lazyImage: boolean;
				}, {}, {}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
			}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
		}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
		EmptyState: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
			title: {
				type: StringConstructor;
				default: undefined;
			};
			description: {
				type: StringConstructor;
				default: undefined;
			};
			testId: {
				type: StringConstructor;
				default: string;
			};
		}>, {
			titleId: string;
		}, {}, {
			shownTitle(): string;
			shownDescription(): string;
		}, {
			getMessage(messageId: string): string;
		}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
			title: {
				type: StringConstructor;
				default: undefined;
			};
			description: {
				type: StringConstructor;
				default: undefined;
			};
			testId: {
				type: StringConstructor;
				default: string;
			};
		}>> & Readonly<{}>, {
			title: string;
			description: string;
			testId: string;
		}, {}, {}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
		ListSkeleton: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
			testId: {
				type: StringConstructor;
				required: true;
			};
		}>, {}, {}, {}, {}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
			testId: {
				type: StringConstructor;
				required: true;
			};
		}>> & Readonly<{}>, {}, {}, {}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
	}, {
		unseen: {
			mounted(el: HTMLElement, binding: BX.Vue3.DirectiveBinding<number | null>): void;
			updated(el: HTMLElement, binding: BX.Vue3.DirectiveBinding<number | null>): void;
			beforeUnmount(el: HTMLElement, binding: BX.Vue3.DirectiveBinding<number | null>): void;
		};
	}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;

	const ListLoad: {
		readonly FirstPage: 'first-page';
		readonly Reload: 'reload';
	};

	const ChatPanelHost: BX.Vue3.DefineComponent<{}, ChatPanelHostSetup, ChatPanelHostState, {
		panel(): ChatPanel | null;
		selectedRowId(): number | null;
		showsPromo(): boolean;
		announcement(): string;
	}, {
		getMessage(messageId: string): string;
		applySelection(rowId: number | null, previousRowId: number | null): void;
		showChat(panel: ChatPanel, dialogId: string | null): void;
		takeChatDown(panel: ChatPanel, previousRowId: number | null): void;
		returnFocus(rowId: number | null): void;
		focusRowAfterSwitch(rowId: number): void;
		hasFocusInColumn(): boolean;
		focusRow(rowId: number): void;
	}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<{}> & Readonly<{}>, {}, {}, {
		ChatPanelLoader: BX.Vue3.DefineComponent<{}, {}, {}, {}, {
			getMessage(messageId: string): string;
		}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<{}> & Readonly<{}>, {}, {}, {}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
		Promo: BX.Vue3.DefineComponent<{}, {
			titleId: string;
			block: BX.Vue3.Ref<HTMLElement | null>;
			isScrollable: BX.Vue3.Ref<boolean>;
			isFocused: BX.Vue3.Ref<boolean>;
		}, {}, {
			hasTabStop(): boolean;
			titlePhrase(): string;
			titleParts(): BrandAccentParts | null;
			plainTitle(): string;
			features(): {
				id: string;
				text: string;
			}[];
		}, {
			getMessage(messageId: string): string;
		}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<{}> & Readonly<{}>, {}, {}, {}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
	}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;

	const SyncCallsPage: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
		pageTitle: {
			type: StringConstructor;
			required: true;
		};
	}>, SyncCallsPageSetup, {}, {}, {
		getMessage(messageId: string): string;
		handleLayoutEscape(event: KeyboardEvent): void;
	}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
		pageTitle: {
			type: StringConstructor;
			required: true;
		};
	}>> & Readonly<{}>, {}, {}, {
		CallList: BX.Vue3.DefineComponent<{}, {
			callHistoryStore: ReturnType<BX.Call.Component.View.useCallHistoryStore>;
			syncCallsPageStore: ReturnType<typeof useSyncCallsPageStore>;
			area: BX.Vue3.Ref<HTMLElement | null>;
			virtualWindow: BX.Vue3.ComputedRef<VirtualWindowRows<CallListRow>>;
			measureWindow: () => void;
			errorMessageId: string;
			nextPageErrorMessageId: string;
			reloadErrorMessageId: string;
			announceOutbox: AnnounceOutbox | null;
		}, {
			rowsBeforeNextPage: number;
			queryOfNextPage: CallHistoryQuerySnapshot | null;
			activeRowId: number | null;
			seenMarker: SeenMarker | null;
			rowsByFeedDuringNextPage: number | null;
			rowsAddedByFeed: number;
			rowsRemovedByFeed: number;
			compositionWindow: ReturnType<typeof setTimeout> | null;
			shouldMeasureThresholdAfterRender: boolean;
		}, {
			rows(): CallListRow[];
			selectedRowId(): number | null;
			appliedQuery(): CallHistoryQuerySnapshot | null;
			listLoad(): ("first-page" | "reload") | null;
			showsSkeleton(): boolean;
			showsError(): boolean;
			showsEmptyState(): boolean;
			isEmptyStateDrawn(): boolean;
			showsNothingFound(): boolean;
			emptyStateProps(): Record<string, string>;
			emptyStateTitleId(): string;
			showsReloadError(): boolean;
			isLoadingNextPage(): boolean;
			showsNextPageSkeleton(): boolean;
			showsNextPageError(): boolean;
			canLoadNextPage(): boolean;
			isWorking(): boolean;
			isActiveRowInWindow(): boolean;
		}, {
			getMessage(messageId: string, replacements?: Record<string, string>): string;
			say(messageId: string, replacements?: Record<string, string>): void;
			sayFirstPageEnd(): void;
			sayListLoadedOrEmpty(): void;
			sayReloadEnd(): void;
			tellEmptyAnswer(): void;
			scrollAreaToTop(): void;
			loadNextPageIfThresholdReached(): void;
			handleRetry(): Promise<void>;
			handleReloadRetry(): Promise<void>;
			handleNextPageRetry(): Promise<void>;
			focusAnswer(): void;
			moveFocusOntoEmptyState(): Promise<void>;
			focusArea(): void;
			isFocusLeftToList(): boolean;
			handleRowsAddedByFeed(count: number): void;
			handleRowRemovedByFeed(): void;
			countFeedRowsIntoNextPage(delta: number): void;
			gatherComposition(added: number, removed: number): void;
			openCompositionWindow(): void;
			closeCompositionWindow(): void;
			dropCompositionWindow(): void;
			handleSelect(rowId: number): void;
			handleRowActivate(rowId: number): void;
			moveFocus(event: KeyboardEvent, step: 1 | -1): void;
			focusFirstRowInView(event: KeyboardEvent): void;
			focusedRowId(): number | null;
			handFocusOffRowsLeaving(windowRows: CallListRow[]): void;
			handFocusOffEmptyStateLeaving(): void;
			dropActiveRowLeaving(windowRows: CallListRow[]): void;
			handFocusOffReplacedRows(): void;
		}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<{}> & Readonly<{}>, {}, {}, {
			CallRow: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
				row: {
					type: BX.Vue3.PropType<CallListRow>;
					required: true;
				};
				selected: {
					type: BooleanConstructor;
					default: boolean;
				};
				tabStop: {
					type: BooleanConstructor;
					default: boolean;
				};
			}>, {
				actionId: string;
				participantsLabelId: string;
				captionId: string;
				timeId: string;
				followUpId: string;
				unseenId: string;
			}, {
				isLayerOpen: boolean;
				isLayerPinned: boolean;
				layerBindElement: HTMLElement | null;
				layerFocusTrap: false | Readonly<{
					initialFocus: "container";
				}>;
				openTimer: number;
				closeTimer: number;
			}, {
				testId(): string;
				avatarTestId(): string;
				titleTestId(): string;
				followUpTestId(): string;
				captionTestId(): string;
				participantsTestId(): string;
				hasParticipants(): boolean;
				timeTestId(): string;
				asideTestId(): string;
				unseenTestId(): string;
				hasAside(): boolean;
				rowModifiers(): Record<string, boolean>;
				labelledBy(): string;
				actionLabel(): string;
				outcomeLabel(): string;
				durationLabel(): string;
				followUpLabel(): string;
				timeLabel(): string;
			}, {
				getMessage(messageId: string, replacements?: Record<string, string>): string;
				contains(node: Node): boolean;
				handleClick(): void;
				handleFocusIn(): void;
				handleButtonArrowRight(event: KeyboardEvent): void;
				handleStackArrowLeft(event: KeyboardEvent): void;
				handleParticipantsPress(): void;
				stackNode(): HTMLElement | null;
				openLayer(isPinned: boolean): void;
				pinLayer(): void;
				closeLayer(): void;
				closeLayerReturningFocus(focused: EventTarget | null): void;
				handleProfileOpening(): void;
				handleStackEnter(): void;
				handleStackLeave(): void;
				handleLayerEnter(): void;
				handleLayerLeave(): void;
				scheduleClose(): void;
				cancelOpenTimer(): void;
				cancelCloseTimer(): void;
				cancelTimers(): void;
				listenToEscape(): void;
				stopListeningToEscape(): void;
				handleDocumentEscape(event: KeyboardEvent): void;
				listenToEscapeKeyUp(): void;
				stopListeningToEscapeKeyUp(): void;
				handleEscapeKeyUp(event: KeyboardEvent): void;
			}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, ("activate" | "select")[], "activate" | "select", BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
				row: {
					type: BX.Vue3.PropType<CallListRow>;
					required: true;
				};
				selected: {
					type: BooleanConstructor;
					default: boolean;
				};
				tabStop: {
					type: BooleanConstructor;
					default: boolean;
				};
			}>> & Readonly<{
				onActivate?: ((...args: any[]) => any) | undefined;
				onSelect?: ((...args: any[]) => any) | undefined;
			}>, {
				selected: boolean;
				tabStop: boolean;
			}, {}, {
				CallRowAvatar: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
					testId: {
						type: StringConstructor;
						required: true;
					};
					title: {
						type: StringConstructor;
						required: true;
					};
					avatar: {
						type: StringConstructor;
						default: null;
					};
					color: {
						type: StringConstructor;
						default: null;
					};
					hasFollowUp: {
						type: BooleanConstructor;
						default: boolean;
					};
				}>, Object, {}, {
					hasOwnLook(): boolean;
					followUpTestId(): string;
				}, {}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
					testId: {
						type: StringConstructor;
						required: true;
					};
					title: {
						type: StringConstructor;
						required: true;
					};
					avatar: {
						type: StringConstructor;
						default: null;
					};
					color: {
						type: StringConstructor;
						default: null;
					};
					hasFollowUp: {
						type: BooleanConstructor;
						default: boolean;
					};
				}>> & Readonly<{}>, {
					avatar: string;
					color: string;
					hasFollowUp: boolean;
				}, {}, {
					CallAvatar: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
						testId: {
							type: StringConstructor;
							default: null;
							required: true;
						};
						testState: {
							type: StringConstructor;
							default: null;
						};
						testMeta: {
							type: StringConstructor;
							default: null;
						};
						label: {
							type: StringConstructor;
							default: null;
						};
						image: {
							type: StringConstructor;
							default: null;
						};
						size: {
							type: (NumberConstructor | null)[];
							default: null;
						};
						corner: {
							type: BooleanConstructor;
							default: boolean;
						};
						caller: {
							type: BooleanConstructor;
							default: boolean;
						};
						speaker: {
							type: BooleanConstructor;
							default: boolean;
						};
						color: {
							type: StringConstructor;
							default: null;
						};
						tag: {
							type: StringConstructor;
							default: string;
							validator: (value: string) => boolean;
						};
						lazyImage: {
							type: BooleanConstructor;
							default: boolean;
						};
					}>, {}, {
						imageError: boolean;
					}, {
						hashColor(): string;
						abbreviation(): string;
						pulseElements(): number;
						encodedImage(): string | null;
						imageLoading(): 'lazy' | null;
						additionalClasses(): string[];
						cssVariables(): Record<string, string>;
						computedTestState(): string | null;
					}, {
						handleImageError(): void;
					}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
						testId: {
							type: StringConstructor;
							default: null;
							required: true;
						};
						testState: {
							type: StringConstructor;
							default: null;
						};
						testMeta: {
							type: StringConstructor;
							default: null;
						};
						label: {
							type: StringConstructor;
							default: null;
						};
						image: {
							type: StringConstructor;
							default: null;
						};
						size: {
							type: (NumberConstructor | null)[];
							default: null;
						};
						corner: {
							type: BooleanConstructor;
							default: boolean;
						};
						caller: {
							type: BooleanConstructor;
							default: boolean;
						};
						speaker: {
							type: BooleanConstructor;
							default: boolean;
						};
						color: {
							type: StringConstructor;
							default: null;
						};
						tag: {
							type: StringConstructor;
							default: string;
							validator: (value: string) => boolean;
						};
						lazyImage: {
							type: BooleanConstructor;
							default: boolean;
						};
					}>> & Readonly<{}>, {
						testId: string;
						testState: string;
						testMeta: string;
						label: string;
						image: string;
						size: number | null;
						corner: boolean;
						caller: boolean;
						speaker: boolean;
						color: string;
						tag: string;
						lazyImage: boolean;
					}, {}, {}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
					CallIcon: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
						icon: {
							type: StringConstructor;
							required: true;
							validator: (value: string) => boolean;
						};
						color: {
							type: StringConstructor;
							default: string;
							validator: (value: string) => boolean;
						};
						size: {
							type: NumberConstructor;
							default: number;
							validator: (value: number) => boolean;
						};
					}>, {}, {}, {
						additionalClasses(): string[];
						additionalStyles(): Record<string, string>;
					}, {}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
						icon: {
							type: StringConstructor;
							required: true;
							validator: (value: string) => boolean;
						};
						color: {
							type: StringConstructor;
							default: string;
							validator: (value: string) => boolean;
						};
						size: {
							type: NumberConstructor;
							default: number;
							validator: (value: number) => boolean;
						};
					}>> & Readonly<{}>, {
						color: string;
						size: number;
					}, {}, {}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
					FollowUpMark: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
						testId: {
							type: StringConstructor;
							required: true;
						};
					}>, Object, {}, {}, {}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
						testId: {
							type: StringConstructor;
							required: true;
						};
					}>> & Readonly<{}>, {}, {}, {
						CallIcon: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
							icon: {
								type: StringConstructor;
								required: true;
								validator: (value: string) => boolean;
							};
							color: {
								type: StringConstructor;
								default: string;
								validator: (value: string) => boolean;
							};
							size: {
								type: NumberConstructor;
								default: number;
								validator: (value: number) => boolean;
							};
						}>, {}, {}, {
							additionalClasses(): string[];
							additionalStyles(): Record<string, string>;
						}, {}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
							icon: {
								type: StringConstructor;
								required: true;
								validator: (value: string) => boolean;
							};
							color: {
								type: StringConstructor;
								default: string;
								validator: (value: string) => boolean;
							};
							size: {
								type: NumberConstructor;
								default: number;
								validator: (value: number) => boolean;
							};
						}>> & Readonly<{}>, {
							color: string;
							size: number;
						}, {}, {}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
					}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
				}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
				ParticipantsPopup: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
					sourceCallId: {
						type: NumberConstructor;
						required: true;
					};
					participants: {
						type: BX.Vue3.PropType<CallParticipant[]>;
						required: true;
					};
					total: {
						type: NumberConstructor;
						default: number;
					};
					bindElement: {
						type: {
							new (): HTMLElement;
							prototype: HTMLElement;
						};
						default: null;
					};
					focusTrap: {
						type: (BooleanConstructor | ObjectConstructor)[];
						default: boolean;
					};
					quiet: {
						type: BooleanConstructor;
						default: boolean;
					};
				}>, {
					bindOptions: CallPopupBindOptions;
					maxHeight: number;
					frameClass: string;
				}, {
					roster: CallParticipant[] | null;
					isRosterLoading: boolean;
					hasRosterError: boolean;
					isAlive: boolean;
				}, {
					gateway(): CallParticipantsGateway | null;
					opener(): UserProfileOpener | null;
					outbox(): AnnounceOutbox | null;
					titleLabel(): string;
					isGuestList(): boolean;
					shownParticipants(): CallParticipant[];
					carriesWholeRoster(): boolean;
					moreCount(): number;
					moreLabel(): string;
					rosterRequest(): CallRosterRequest;
					items(): {
						participant: CallParticipant;
						link: string;
					}[];
				}, {
					getMessage(messageId: string, replacements?: Record<string, string>): string;
					say(messageId: string, replacements?: Record<string, string>): void;
					itemTestId(userId: number): string;
					nameTestId(userId: number): string;
					avatarTestId(userId: number): string;
					isOfRequest(request: CallRosterRequest): boolean;
					loadRoster(): Promise<void>;
					contains(node: Node): boolean;
					requestReposition(): void;
					handleItemClick(event: MouseEvent, userId: number): void;
				}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, ("close" | "pointer-enter" | "pointer-leave" | "profile-opening")[], "close" | "pointer-enter" | "pointer-leave" | "profile-opening", BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
					sourceCallId: {
						type: NumberConstructor;
						required: true;
					};
					participants: {
						type: BX.Vue3.PropType<CallParticipant[]>;
						required: true;
					};
					total: {
						type: NumberConstructor;
						default: number;
					};
					bindElement: {
						type: {
							new (): HTMLElement;
							prototype: HTMLElement;
						};
						default: null;
					};
					focusTrap: {
						type: (BooleanConstructor | ObjectConstructor)[];
						default: boolean;
					};
					quiet: {
						type: BooleanConstructor;
						default: boolean;
					};
				}>> & Readonly<{
					onClose?: ((...args: any[]) => any) | undefined;
					"onPointer-enter"?: ((...args: any[]) => any) | undefined;
					"onPointer-leave"?: ((...args: any[]) => any) | undefined;
					"onProfile-opening"?: ((...args: any[]) => any) | undefined;
				}>, {
					total: number;
					bindElement: HTMLElement;
					focusTrap: boolean | Record<string, any>;
					quiet: boolean;
				}, {}, {
					CallAvatar: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
						testId: {
							type: StringConstructor;
							default: null;
							required: true;
						};
						testState: {
							type: StringConstructor;
							default: null;
						};
						testMeta: {
							type: StringConstructor;
							default: null;
						};
						label: {
							type: StringConstructor;
							default: null;
						};
						image: {
							type: StringConstructor;
							default: null;
						};
						size: {
							type: (NumberConstructor | null)[];
							default: null;
						};
						corner: {
							type: BooleanConstructor;
							default: boolean;
						};
						caller: {
							type: BooleanConstructor;
							default: boolean;
						};
						speaker: {
							type: BooleanConstructor;
							default: boolean;
						};
						color: {
							type: StringConstructor;
							default: null;
						};
						tag: {
							type: StringConstructor;
							default: string;
							validator: (value: string) => boolean;
						};
						lazyImage: {
							type: BooleanConstructor;
							default: boolean;
						};
					}>, {}, {
						imageError: boolean;
					}, {
						hashColor(): string;
						abbreviation(): string;
						pulseElements(): number;
						encodedImage(): string | null;
						imageLoading(): 'lazy' | null;
						additionalClasses(): string[];
						cssVariables(): Record<string, string>;
						computedTestState(): string | null;
					}, {
						handleImageError(): void;
					}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
						testId: {
							type: StringConstructor;
							default: null;
							required: true;
						};
						testState: {
							type: StringConstructor;
							default: null;
						};
						testMeta: {
							type: StringConstructor;
							default: null;
						};
						label: {
							type: StringConstructor;
							default: null;
						};
						image: {
							type: StringConstructor;
							default: null;
						};
						size: {
							type: (NumberConstructor | null)[];
							default: null;
						};
						corner: {
							type: BooleanConstructor;
							default: boolean;
						};
						caller: {
							type: BooleanConstructor;
							default: boolean;
						};
						speaker: {
							type: BooleanConstructor;
							default: boolean;
						};
						color: {
							type: StringConstructor;
							default: null;
						};
						tag: {
							type: StringConstructor;
							default: string;
							validator: (value: string) => boolean;
						};
						lazyImage: {
							type: BooleanConstructor;
							default: boolean;
						};
					}>> & Readonly<{}>, {
						testId: string;
						testState: string;
						testMeta: string;
						label: string;
						image: string;
						size: number | null;
						corner: boolean;
						caller: boolean;
						speaker: boolean;
						color: string;
						tag: string;
						lazyImage: boolean;
					}, {}, {}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
					CallPopup: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
						open: {
							type: BooleanConstructor;
							default: boolean;
						};
						bindElement: {
							type: {
								new (): HTMLElement;
								prototype: HTMLElement;
							};
							default: null;
						};
						bindOptions: {
							type: BX.Vue3.PropType<CallPopupBindOptions>;
							default: () => CallPopupBindOptions;
						};
						offsetLeft: {
							type: NumberConstructor;
							default: number;
						};
						angle: {
							type: BX.Vue3.PropType<CallPopupAngle>;
							default: boolean;
						};
						maxHeight: {
							type: NumberConstructor;
							default: null;
						};
						focusTrap: {
							type: BX.Vue3.PropType<boolean | FocusTrapOptions | undefined>;
							default: boolean;
						};
						closeByEsc: {
							type: BooleanConstructor;
							default: boolean;
						};
						ariaLabel: {
							type: StringConstructor;
							default: null;
						};
						className: {
							type: StringConstructor;
							default: null;
						};
					}>, {}, {
						isDismissed: boolean;
						frameKey: number;
					}, {
						isShown(): boolean;
						popupOptions(): PopupOptions;
						frameListeners(): {
							close: () => void;
						};
					}, {
						adjustPosition(): void;
						getUiPopup(): {
							container: HTMLElement | null;
							adjustPosition: () => void;
						} | null;
						contains(node: Node): boolean;
						isPressOutside(event: MouseEvent): boolean;
						listenToFrame(): void;
						isCurrentFrame(frame: EventTarget | null): boolean;
						handleFramePointerEnter(event: MouseEvent): void;
						handleFramePointerLeave(event: MouseEvent): void;
						handleFrameClose(frameKey: number): void;
					}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, ("hidden" | "pointer-enter" | "pointer-leave")[], "hidden" | "pointer-enter" | "pointer-leave", BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
						open: {
							type: BooleanConstructor;
							default: boolean;
						};
						bindElement: {
							type: {
								new (): HTMLElement;
								prototype: HTMLElement;
							};
							default: null;
						};
						bindOptions: {
							type: BX.Vue3.PropType<CallPopupBindOptions>;
							default: () => CallPopupBindOptions;
						};
						offsetLeft: {
							type: NumberConstructor;
							default: number;
						};
						angle: {
							type: BX.Vue3.PropType<CallPopupAngle>;
							default: boolean;
						};
						maxHeight: {
							type: NumberConstructor;
							default: null;
						};
						focusTrap: {
							type: BX.Vue3.PropType<boolean | FocusTrapOptions | undefined>;
							default: boolean;
						};
						closeByEsc: {
							type: BooleanConstructor;
							default: boolean;
						};
						ariaLabel: {
							type: StringConstructor;
							default: null;
						};
						className: {
							type: StringConstructor;
							default: null;
						};
					}>> & Readonly<{
						onHidden?: ((...args: any[]) => any) | undefined;
						"onPointer-enter"?: ((...args: any[]) => any) | undefined;
						"onPointer-leave"?: ((...args: any[]) => any) | undefined;
					}>, {
						open: boolean;
						bindElement: HTMLElement;
						bindOptions: PopupTargetOptions;
						offsetLeft: number;
						angle: boolean | {
							offset: number;
							position?: 'top' | 'bottom' | 'left' | 'right';
						} | undefined;
						maxHeight: number;
						focusTrap: boolean | FocusTrapOptions | undefined;
						closeByEsc: boolean;
						ariaLabel: string;
						className: string;
					}, {}, {
						UiPopup: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
							id: {
								type: StringConstructor;
								default: () => string;
							};
							options: {
								type: BX.Vue3.PropType<PopupOptions | null>;
								default: null;
							};
						}>, {
							instance: BX.Main.Popup | null;
							popupHTML: string | null;
							freezeOwners: Set<string>;
						}, {}, {
							popupContainer(): string;
							container(): HTMLElement;
							popupOptions(): PopupOptions & {
								id: string;
							};
							defaultOptions(): PopupOptions;
						}, {
							contains(element: HTMLElement): boolean;
							adjustPosition(): void;
							freeze(): void;
							unfreeze(): void;
							freezeBy(owner: string): void;
							unfreezeBy(owner: string): void;
							getPopupInstance(): BX.Main.Popup;
							autoHideHandler({ target }: MouseEvent): boolean;
							closePopup(): void;
						}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, "close"[], "close", BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
							id: {
								type: StringConstructor;
								default: () => string;
							};
							options: {
								type: BX.Vue3.PropType<PopupOptions | null>;
								default: null;
							};
						}>> & Readonly<{
							onClose?: ((...args: any[]) => any) | undefined;
						}>, {
							id: string;
							options: PopupOptions | null;
						}, {}, {}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
					}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
				}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
				ParticipantsStack: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
					testId: {
						type: StringConstructor;
						required: true;
					};
					labelId: {
						type: StringConstructor;
						required: true;
					};
					participants: {
						type: BX.Vue3.PropType<CallParticipant[]>;
						required: true;
					};
					total: {
						type: NumberConstructor;
						required: true;
					};
					expanded: {
						type: BooleanConstructor;
						default: boolean;
					};
				}>, {}, {}, {
					visibleParticipants(): CallParticipant[];
					participantsCount(): number;
					moreCount(): number;
					participantsLabel(): string;
				}, {
					faceTestId(userId: number): string;
				}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, "press"[], "press", BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
					testId: {
						type: StringConstructor;
						required: true;
					};
					labelId: {
						type: StringConstructor;
						required: true;
					};
					participants: {
						type: BX.Vue3.PropType<CallParticipant[]>;
						required: true;
					};
					total: {
						type: NumberConstructor;
						required: true;
					};
					expanded: {
						type: BooleanConstructor;
						default: boolean;
					};
				}>> & Readonly<{
					onPress?: ((...args: any[]) => any) | undefined;
				}>, {
					expanded: boolean;
				}, {}, {
					CallAvatar: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
						testId: {
							type: StringConstructor;
							default: null;
							required: true;
						};
						testState: {
							type: StringConstructor;
							default: null;
						};
						testMeta: {
							type: StringConstructor;
							default: null;
						};
						label: {
							type: StringConstructor;
							default: null;
						};
						image: {
							type: StringConstructor;
							default: null;
						};
						size: {
							type: (NumberConstructor | null)[];
							default: null;
						};
						corner: {
							type: BooleanConstructor;
							default: boolean;
						};
						caller: {
							type: BooleanConstructor;
							default: boolean;
						};
						speaker: {
							type: BooleanConstructor;
							default: boolean;
						};
						color: {
							type: StringConstructor;
							default: null;
						};
						tag: {
							type: StringConstructor;
							default: string;
							validator: (value: string) => boolean;
						};
						lazyImage: {
							type: BooleanConstructor;
							default: boolean;
						};
					}>, {}, {
						imageError: boolean;
					}, {
						hashColor(): string;
						abbreviation(): string;
						pulseElements(): number;
						encodedImage(): string | null;
						imageLoading(): 'lazy' | null;
						additionalClasses(): string[];
						cssVariables(): Record<string, string>;
						computedTestState(): string | null;
					}, {
						handleImageError(): void;
					}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
						testId: {
							type: StringConstructor;
							default: null;
							required: true;
						};
						testState: {
							type: StringConstructor;
							default: null;
						};
						testMeta: {
							type: StringConstructor;
							default: null;
						};
						label: {
							type: StringConstructor;
							default: null;
						};
						image: {
							type: StringConstructor;
							default: null;
						};
						size: {
							type: (NumberConstructor | null)[];
							default: null;
						};
						corner: {
							type: BooleanConstructor;
							default: boolean;
						};
						caller: {
							type: BooleanConstructor;
							default: boolean;
						};
						speaker: {
							type: BooleanConstructor;
							default: boolean;
						};
						color: {
							type: StringConstructor;
							default: null;
						};
						tag: {
							type: StringConstructor;
							default: string;
							validator: (value: string) => boolean;
						};
						lazyImage: {
							type: BooleanConstructor;
							default: boolean;
						};
					}>> & Readonly<{}>, {
						testId: string;
						testState: string;
						testMeta: string;
						label: string;
						image: string;
						size: number | null;
						corner: boolean;
						caller: boolean;
						speaker: boolean;
						color: string;
						tag: string;
						lazyImage: boolean;
					}, {}, {}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
				}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
			}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
			EmptyState: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
				title: {
					type: StringConstructor;
					default: undefined;
				};
				description: {
					type: StringConstructor;
					default: undefined;
				};
				testId: {
					type: StringConstructor;
					default: string;
				};
			}>, {
				titleId: string;
			}, {}, {
				shownTitle(): string;
				shownDescription(): string;
			}, {
				getMessage(messageId: string): string;
			}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
				title: {
					type: StringConstructor;
					default: undefined;
				};
				description: {
					type: StringConstructor;
					default: undefined;
				};
				testId: {
					type: StringConstructor;
					default: string;
				};
			}>> & Readonly<{}>, {
				title: string;
				description: string;
				testId: string;
			}, {}, {}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
			ListSkeleton: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
				testId: {
					type: StringConstructor;
					required: true;
				};
			}>, {}, {}, {}, {}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
				testId: {
					type: StringConstructor;
					required: true;
				};
			}>> & Readonly<{}>, {}, {}, {}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
		}, {
			unseen: {
				mounted(el: HTMLElement, binding: BX.Vue3.DirectiveBinding<number | null>): void;
				updated(el: HTMLElement, binding: BX.Vue3.DirectiveBinding<number | null>): void;
				beforeUnmount(el: HTMLElement, binding: BX.Vue3.DirectiveBinding<number | null>): void;
			};
		}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
		CallListHeader: BX.Vue3.DefineComponent<{}, {
			callHistoryStore: ReturnType<BX.Call.Component.View.useCallHistoryStore>;
			menuId: string;
			CLEAR_ICON_SIZE: number;
			SEARCH_MAX_LENGTH: number;
		}, {
			isMenuOpen: boolean;
			reloadTimerId: ReturnType<typeof setTimeout> | null;
			isFilterButtonPressed: boolean;
		}, {
			getMessage(): BX.Call.Plugin.LocFunction;
			filter(): CallListFilterType;
			isFiltered(): boolean;
			search(): string;
			isReloading(): boolean;
			filterButtonLabel(): string;
		}, {
			toggleMenu(event: MouseEvent): void;
			handleButtonEscape(event: KeyboardEvent): void;
			openMenuOnSelected(): Promise<void>;
			openMenuOnLast(): Promise<void>;
			handleSelect(value: CallListFilterType): void;
			handleClose(reason: "outside" | "tab" | FilterMenuCloseReason): void;
			handleSearchInput(event: Event): void;
			clearSearch(): void;
			handleSearchEscape(event: KeyboardEvent): void;
			scheduleReload(): void;
			reloadListNow(): void;
			stopReloadTimer(): void;
			handleDocumentPointerDown(event: PointerEvent): void;
			handleFocusOut(event: FocusEvent): void;
			staysWithMenu(node: Node): boolean;
			isOnFilterButton(node: Node): boolean;
		}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<{}> & Readonly<{}>, {}, {}, {
			CallIcon: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
				icon: {
					type: StringConstructor;
					required: true;
					validator: (value: string) => boolean;
				};
				color: {
					type: StringConstructor;
					default: string;
					validator: (value: string) => boolean;
				};
				size: {
					type: NumberConstructor;
					default: number;
					validator: (value: number) => boolean;
				};
			}>, {}, {}, {
				additionalClasses(): string[];
				additionalStyles(): Record<string, string>;
			}, {}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
				icon: {
					type: StringConstructor;
					required: true;
					validator: (value: string) => boolean;
				};
				color: {
					type: StringConstructor;
					default: string;
					validator: (value: string) => boolean;
				};
				size: {
					type: NumberConstructor;
					default: number;
					validator: (value: number) => boolean;
				};
			}>> & Readonly<{}>, {
				color: string;
				size: number;
			}, {}, {}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
			FilterMenu: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
				value: {
					type: StringConstructor;
					required: true;
				};
				menuId: {
					type: StringConstructor;
					required: true;
				};
			}>, {
				CHECK_ICON_SIZE: number;
			}, {}, {
				getMessage(): BX.Call.Plugin.LocFunction;
				items(): {
					value: CallListFilterType;
					label: string;
					testId: string;
				}[];
			}, {
				itemButtons(): HTMLButtonElement[];
				focusItemAt(index: number): void;
				focusSelected(): void;
				focusFirst(): void;
				focusLast(): void;
				moveFocus(event: KeyboardEvent, step: number): void;
				emitClose(reason: FilterMenuCloseReason): void;
				handleSelect(value: CallListFilterType): void;
				handleEscape(event: KeyboardEvent): void;
			}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, ("close" | "select")[], "close" | "select", BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
				value: {
					type: StringConstructor;
					required: true;
				};
				menuId: {
					type: StringConstructor;
					required: true;
				};
			}>> & Readonly<{
				onClose?: ((...args: any[]) => any) | undefined;
				onSelect?: ((...args: any[]) => any) | undefined;
			}>, {}, {}, {
				CallIcon: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
					icon: {
						type: StringConstructor;
						required: true;
						validator: (value: string) => boolean;
					};
					color: {
						type: StringConstructor;
						default: string;
						validator: (value: string) => boolean;
					};
					size: {
						type: NumberConstructor;
						default: number;
						validator: (value: number) => boolean;
					};
				}>, {}, {}, {
					additionalClasses(): string[];
					additionalStyles(): Record<string, string>;
				}, {}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
					icon: {
						type: StringConstructor;
						required: true;
						validator: (value: string) => boolean;
					};
					color: {
						type: StringConstructor;
						default: string;
						validator: (value: string) => boolean;
					};
					size: {
						type: NumberConstructor;
						default: number;
						validator: (value: number) => boolean;
					};
				}>> & Readonly<{}>, {
					color: string;
					size: number;
				}, {}, {}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
			}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
		}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
		Promo: BX.Vue3.DefineComponent<{}, {
			titleId: string;
			block: BX.Vue3.Ref<HTMLElement | null>;
			isScrollable: BX.Vue3.Ref<boolean>;
			isFocused: BX.Vue3.Ref<boolean>;
		}, {}, {
			hasTabStop(): boolean;
			titlePhrase(): string;
			titleParts(): BrandAccentParts | null;
			plainTitle(): string;
			features(): {
				id: string;
				text: string;
			}[];
		}, {
			getMessage(messageId: string): string;
		}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<{}> & Readonly<{}>, {}, {}, {}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
	}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
}
