declare interface PinPanelItem<T> {
	title: string,
	item: T,
}

declare type PinOrderBlocks = {
	commonPins: Array<PinModelState>,
	personalPins: Array<PersonalPinModelState>,
}

// a record of the header sequence: the kind of the mark tells two entries of one message apart
// and which title the header carries
declare type PinOrderEntry = (PinModelState | PersonalPinModelState) & {
	isPersonal: boolean,
}

// place of a record in the merged sequence and the length of that same sequence; the header is
// the only surface that shows them, and they always come as one pair
declare type PinOrderPosition = {
	position: number,
	total: number,
}

// runtime values live in PinListFilter; this union is the type of those literals
declare type PinListFilterId = 'all' | 'personal' | 'common'

declare type PinListEmptyKind = 'personal' | 'common' | 'search'

declare type PinListSourceParams = PinOrderBlocks & {
	commonHasNextPage?: boolean,
	personalHasNextPage?: boolean,
}

declare type PinListCellContext = {
	users?: Record<number, UsersModelState>,
	files?: Array<FilesModelState>,
}

declare type PinListCellTestId = {
	item: string,
	title: string,
	mark: string,
	preview: string,
	date: string,
	avatar: string,
}

declare type PinListItemActionId = 'goToMessage' | 'deletePin' | 'deletePersonalPin'

declare type PinListCellActions = {
	unpinActionId: PinListItemActionId | null,
	menuActionIds: Array<PinListItemActionId>,
}

declare type PinListCellProps = {
	key: string,
	type?: 'pin',
	messageId: number,
	isPersonal: boolean,
	authorId: number,
	authorName: string,
	avatarUri: string,
	preview: string,
	highlightedPreview?: string,
	date: number,
	displayedDate: string,
	showMark: boolean,
	unpinActionId?: PinListItemActionId | null,
	menuActionIds?: Array<PinListItemActionId>,
	testId: PinListCellTestId,
	onClick?: () => void,
	onLongClick?: (target?: any) => void,
}

declare type PinListEmptyItem = {
	key: string,
	type: 'empty',
	kind: PinListEmptyKind,
	testId: string,
}

declare type PinListRowItem = PinListCellProps | PinListEmptyItem

declare type PinListSelectPayload = {
	id: number,
	messageId: number,
	isPersonal: boolean,
}

declare type PinListOptions = {
	dialogId: DialogId,
	chatId: number,
	locator: DialogLocator,
	onSelectListItem: (item: PinListSelectPayload) => void,
}

declare type PinListFilterChip = {
	id: PinListFilterId,
	count: number,
	selected: boolean,
	testId: string,
}

declare type PinListViewModelOptions = {
	query?: string,
	searchOpened?: boolean,
	source?: PinListSourceParams,
	canUnpinCommon?: boolean,
}

declare type PinListViewModel = {
	items: Array<PinListRowItem>,
	emptyKind: PinListEmptyKind | null,
	filter: PinListFilterId,
	listCount: number,
	query: string,
	filterBarVisible: boolean,
	searchOffered: boolean,
	chips: Array<PinListFilterChip>,
}

declare type PinListViewState = {
	items: Array<PinListRowItem>,
	emptyKind: PinListEmptyKind | null,
	filter: PinListFilterId,
	query: string,
	filterBarVisible: boolean,
	chips: Array<PinListFilterChip>,
}

// the drawn part of the snapshot plus the callbacks; listCount and searchOffered belong to the
// controller, which owns the widget title and the search button
declare type PinListViewProps = PinListViewState & {
	onItemSelected: (item: PinListCellProps) => void,
	onFilterSelected?: (filter: PinListFilterId) => void,
	onItemAction?: (actionId: PinListItemActionId, item: PinListCellProps) => void,
}
