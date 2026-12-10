import { MessagesModelState } from '../../../../model/messages/src/types/messages';
import { FilesModelState } from '../../../../model/files/src/types';
import { DialoguesModelState } from '../../../../model/dialogues/src/types';
import { UsersModelState } from '../../../../model/users/src/types';
import {DialogLocator} from "../../types/dialog";
import {DialogWidgetMessageMenu, DialogWidgetMessageMultiLevelMenu} from "../../../../view/dialog/types/dialog";

export type MessageContextMenuActionItem = MessageContextMenuSeparator | MessageContextMultiLevelMenuActionItem | {
	id: string,
	testId: string,
	type: 'button',
	text: string,
	iconName: string,
	iconFallbackUrl: string,
	/** @deprecated after API 54 use iconName and iconFallbackUrl instead */
	iconSvg?: string,
	style?: {
		fontColor?: string,
		iconColor?: string
	},
};

export type MessageContextMenuSectionItem = {
	id: string,
	title: string,
	iconName: string,
	iconUrl: string,
	style?: {
		title?: object
		icon?: object
	},
};

export type MessageContextMultiLevelMenuActionItem = {
	type: 'base' | 'subtitle',
	id: string,
	title: string,
	subtitle?: string,
	sectionCode: string,
	iconName: string,
	iconUrl: string,
	counterValue: string,
	titleIconName: string,
	titleIconUrl: string,
	titleBadgeValue: string,
	leadingIconName?: string,
	leadingIconUrl?: string,
	avatar?: ReadInfoStackItem,
	photo?: string,
	iconStack?: ReadInfoStackItem[],
	maxVisibleStackIcons?: number,
	skeleton?: ReadInfoMenuItemSkeleton,
	checked: boolean,
	disable: boolean,
	keepsEnabledAppearance?: boolean,
	nextMenu?: MessageContextMultiLevelNextMenuActionItem,
	styles?: {
		counter?: MultiLevelMenuActionItemStyleData,
		title?: MultiLevelMenuActionItemStyleData,
		subtitle?: MultiLevelMenuActionItemStyleData,
		titleIcon?: MultiLevelMenuActionItemStyleData,
		titleBadge?: MultiLevelMenuActionItemStyleData,
		checked?: MultiLevelMenuActionItemStyleData,
	}
};

export type MessageContextMultiLevelNextMenuActionItem = {
	items: MessageContextMultiLevelMenuActionItem[],
	sections: MessageContextMenuSectionItem[],
	icon?: string,
	iconName?: string,
	iconUrl?: string,
	title?: string,
	styles?: MessageContextMultiLevelNextMenuStyles,
};

export type MessageContextMultiLevelNextMenuStyles = {
	title?: MultiLevelMenuActionItemStyleData,
	icon?: MultiLevelMenuActionItemStyleData,
};

export type MultiLevelMenuActionItemStyleData = {
	color: string
	backgroundColor: string,
	font: {
		color: string,
		colorGradient?: {
			colors: Array<string>,
			positions: Array<number>,
			angle: number,
		}
	}
};

export type MessageContextMenuReactionItem = {
	id: string,
	testId: string,
	imageUrl: string,
	lottieUrl: string,
	svgUrl: string,
};

export type MessageContextTreeSectionNode = {
	sectionId: string,
	children: string[],
	nextMenuActionType?: string,
};

declare type MessageContextMenuSeparator = {
	type: 'separator',
};

export type ReadInfoMenuIcon = {
	iconName: string,
	iconUrl: string,
};

export type ReadInfoStackItem = {
	id: string,
	text: string,
	backgroundColor: string,
	imageUrl?: string,
};

export type ReadInfoTailRow = {
	id: number,
	userId: number,
	date: Date,
	reaction: string | null,
};

export type ReadInfoStateOptions = {
	isViewedOnlyRow: boolean,
	isOwnMessage: boolean,
	viewedByOthers: boolean,
	reactionsCount: number,
};

export type ReadInfoState = {
	visible: boolean,
	clickable: boolean,
};

export type ReadInfoTailViewedCountState = {
	value: number | null,
};

export type ReadInfoTailFirstPageOptions = {
	resetViewedCount?: boolean,
};

export type ReadInfoTailFilter = {
	lastId?: number,
};

export type ReadInfoTailMessageIdParam = { id: number } | { messageId: number };

export type ReadInfoTailRequestData = ReadInfoTailMessageIdParam & {
	includeViewedCount: 'Y' | 'N',
	limit: number,
	order: { id: 'DESC' },
	filter: ReadInfoTailFilter,
};

export type ReadInfoReactionTailItem = {
	id: number,
	userId: number,
	dateCreate: string,
	reaction: string,
};

export type ReadInfoViewerTailItem = {
	id: number,
	userId: number,
	dateView: string,
};

export type ReadInfoTailSourceItem = ReadInfoReactionTailItem | ReadInfoViewerTailItem;

export type ReadInfoTailResponse = {
	hasNextPage?: boolean,
	viewedCount?: number | null,
	users?: UsersModelState[],
	reactions?: ReadInfoReactionTailItem[],
	views?: ReadInfoViewerTailItem[],
};

export type ReadInfoTailActionRunner = (
	methodName: string,
	request: { data: ReadInfoTailRequestData },
) => Promise<ReadInfoTailResponse>;

export type ReadInfoTailServiceOptions = {
	viewedCountState?: ReadInfoTailViewedCountState,
	actionRunner?: ReadInfoTailActionRunner,
};

interface IReadInfoTailSource {
	viewedCount: number | null;
	getItemsPerPage(): number;
	getSourcePageSize(): number;
	setSourcePageSize(size: number): void;
	hasMoreItemsToLoad(): boolean;
	hasFailedRequest(): boolean;
	loadFirstPage(messageId: number, options?: ReadInfoTailFirstPageOptions): Promise<ReadInfoTailRow[]>;
	loadNextPage(messageId: number): Promise<ReadInfoTailRow[]>;
}

interface IReadInfoTailService {
	getViewedCount(): number | null;
	hasMoreItemsToLoad(): boolean;
	hasFailedRequest(): boolean;
	hasDeduplicationBudget?(): boolean;
	loadFirstPage(messageId: number): Promise<ReadInfoTailRow[]>;
	loadNextPage(messageId: number): Promise<ReadInfoTailRow[]>;
}

export type ReadInfoMixedTailOptions = {
	includeReactions?: boolean,
	includeViews?: boolean,
	reactionsSource?: IReadInfoTailSource,
	viewersSource?: IReadInfoTailSource,
	actionRunner?: ReadInfoTailActionRunner,
};

export type ReadInfoMenuDataOptions = {
	messageModel: MessagesModelState,
	dialogModel: DialoguesModelState,
	tailServiceFactory?: (options: ReadInfoMixedTailOptions) => IReadInfoTailService,
};

export type ReadInfoListItemData = {
	actionId: string,
	userId: number,
	title: string,
	subtitle: string,
	subtitleIconName: string,
	avatar: ReadInfoStackItem,
	reactionIconUrl?: string,
};

export type ReadInfoMenuItemSkeleton = {
	title?: boolean,
	subtitle?: boolean,
	iconStack?: {
		count: number,
	},
};

export type ReadInfoMenuDataFactory = (params: {
	messageModel: MessagesModelState,
	dialogModel: DialoguesModelState,
}) => IReadInfoMenuData;

export type MultiLevelMessageMenuManagerOptions = {
	readInfoMenuDataFactory?: ReadInfoMenuDataFactory,
};

interface IReadInfoMenuData {
	prepare(): Promise<void>;
	isVisible(): boolean;
	isClickable(): boolean;
	setSkeletonMode(value: boolean): void;
	isSkeletonMode(): boolean;
	setStaticMode(value: boolean): void;
	isStaticMode(): boolean;
	getSkeleton(): ReadInfoMenuItemSkeleton | null;
	isViewedOnlyRow(): boolean;
	isAwaitingSubtitle(): boolean;
	getTitle(): string;
	getSubtitle(): string;
	getReactionsCount(): number;
	getIcon(): ReadInfoMenuIcon | null;
	getPhotoUrl(): string | null;
	getLeadingIcon(): ReadInfoMenuIcon | null;
	getIconStack(): ReadInfoStackItem[] | null;
	getListItemsData(): ReadInfoListItemData[];
	hasMoreListRowsToLoad(): boolean;
	loadNextPage(): Promise<ReadInfoListItemData[]>;
	refreshLoadedPages(): Promise<ReadInfoListItemData[]>;
}

interface IMessageMenuActionHelper {
	messageModel: MessagesModelState;
	fileModel?: FilesModelState;
	transcriptModel?: TranscriptModelState;
	dialogModel: DialoguesModelState;
	userModel: UsersModelState;
	isPinned: boolean;
	isPersonallyPinned: boolean;
	isUserSubscribed: boolean;
	readInfoMenuData: IReadInfoMenuData | null;

	isPossibleReact(): boolean;

	isPossibleReply(): boolean;

	isPossibleCopy(): boolean;

	isPossibleCopyLink(): boolean;

	isPossibleTextSelection(): boolean;

	getExpandedTranscriptText(): string;

	isPossibleMark(): boolean;

	isPossiblePin(): boolean;

	isPossibleUnpin(): boolean;

	isPossiblePersonalPin(): boolean;

	isPossiblePersonalUnpin(): boolean;

	isPossibleForward(): boolean;

	isPossibleCreate(): boolean;

	isPossibleTaskCreate(): boolean;

	isPossibleEventCreate(): boolean;

	isPossibleSaveFile(): boolean;

	isPossibleDownloadToDevice(): boolean;

	isPossibleSaveSeveralFiles(): boolean;

	isPossibleSaveToLibrary(): boolean;

	isPossibleSaveMediaToLibrary(): boolean;

	isPossibleShowProfile(): boolean;

	isPossibleCallFeedback(): boolean;

	isPossibleMultiselect(): boolean;

	isPossibleEdit(): boolean;

	isPossibleDelete(): boolean;

	isPossibleSubscribe(): boolean;

	isPossibleUnsubscribe(): boolean;

	isPossibleResend(): boolean;

	isPossibleFinishVote(): boolean;

	isPossibleRevote(): boolean;

	isPossibleOpenVoteResult(): boolean;

	isPossibleAskCopilot(): boolean;

	isPossibleGoToRootMessage(): boolean;

	getThreadRoot(): { parentDialogId: string, rootMessageId: number } | null;

	isDialogCopilot(): boolean;

	isDialogThread(): boolean;

	hostsThreads(): boolean;

	isAiAssistantMessage(): boolean;

	isAdmin(): boolean;

	isManager(): boolean;
}

interface IMessageMenuView {
	reactionList: string[];
	showMoreReactions: boolean;

	get actions(): Array<MessageContextMultiLevelMenuActionItem>;

	addReaction(reaction: MessageContextMenuReactionItem): this;
	addSeparator(): this;
	addAction(action: MessageContextMenuActionItem, options: object): this;

	setMoreReactionsSetting(value: boolean): this;
	setReactionVersion(value: number): this;

	clearUnnecessarySeparators(): void;

	toDialogWidgetMessageMenu(): DialogWidgetMessageMenu;
}

interface IMessageMultiMenuView {
	showMoreReactions: boolean;
	reactionList: MessageContextMenuReactionItem[],
	actionListItems: MessageContextMultiLevelMenuActionItem[],
	actionListSections: MessageContextMenuSectionItem[],

	get actions(): Array<MessageContextMultiLevelMenuActionItem>;

	addReaction(reaction: MessageContextMenuReactionItem): this;
	addSeparator(): this;
	addAction(action: MessageContextMenuActionItem, options: object): this;
	addSection(section: MessageContextMenuSectionItem): this;

	setMoreReactionsSetting(value: boolean): this;

	toDialogWidgetMessageMenu(): DialogWidgetMessageMultiLevelMenu;
}

type MessageMenuControllerCreateParams = {
	serviceLocator: DialogLocator,
	getDialog: () => DialoguesModelState,
}

export interface IOneLevelMessageMenuManager {
	readonly actionHelper: IMessageMenuActionHelper;
	get handlers(): Record<string, (actionHelper: IMessageMenuActionHelper) => void>;
	get actions(): Record<string, (menu: IMessageMenuView, actionHelper: IMessageMenuActionHelper) => void>;

	createMenu(): Promise<DialogWidgetMessageMenu>;
	createErrorMenu(): Promise<DialogWidgetMessageMenu>;
	createSendingMenu(): Promise<DialogWidgetMessageMenu>;

	getActions(messageId?: number): Promise<Record<string, (menu: IMessageMenuView, actionHelper: IMessageMenuActionHelper) => void>>;
	getActionHandlers(messageId?: number): Promise<Record<string, (actionHelper: IMessageMenuActionHelper) => void>>;

	getOrderedActions(): Promise<string[]>;
	getOrderedActionsForErrorMessage(): Promise<string[]>;

	invokeActionHandler(actionId: string, params: MessageMenuActionTapParams): void;
}

export interface IMultiLevelMessageMenuManager {
	readonly actionHelper: IMessageMenuActionHelper;

	get handlers(): Record<string, (actionHelper: IMessageMenuActionHelper) => void>;
	get actions(): Record<string, (menu: IMessageMenuView, actionHelper: IMessageMenuActionHelper) => void>;
	get sections(): Record<string, MessageContextMenuSectionItem>;

	createMenu(): Promise<DialogWidgetMessageMultiLevelMenu>;
	createErrorMenu(): Promise<DialogWidgetMessageMultiLevelMenu>;
	createSendingMenu(): Promise<DialogWidgetMessageMultiLevelMenu>;

	getActions(messageId?: number): Promise<Record<string, (menu: IMessageMenuView, actionHelper: IMessageMenuActionHelper) => void>>;
	getActionHandlers(messageId?: number): Promise<Record<string, (actionHelper: IMessageMenuActionHelper) => void>>;

	getOrderedActionTree(messageId?: number): Promise<(string|object)[]>;
	getOrderedErrorActionTree(messageId?: number): Promise<(string|object)[]>;
	getOrderedSendingActionTree(messageId?: number): Promise<(string|object)[]>;

	getSection(messageId?: number): Promise<Record<string, MessageContextMenuSectionItem>>;
	getErrorMenuSection(messageId?: number): Promise<Record<string, MessageContextMenuSectionItem>>;
	getSendingMenuSection(messageId?: number): Promise<Record<string, MessageContextMenuSectionItem>>;

	invokeAction(actionId: string, view: IMessageMultiMenuView, options: object): void;
	invokeActionHandler(actionId: string, params: MessageMenuActionTapParams): void;
	invokeSection(actionId: string): MessageContextMenuSectionItem;
}

/**
 * `tapSource` tells which block of the message the long tap that opened the menu landed on. The
 * native side attaches it to every item unconditionally and interprets nothing itself; an item
 * that does not read it behaves exactly as it does without the field.
 */
export type MessageMenuActionTapParams = {
	sectionId: string,
	tapSource?: 'message' | 'transcript' | string,
}

export type MessageMenuActionHandlerParams = MessageMenuActionTapParams & {
	actionId: string,
}
