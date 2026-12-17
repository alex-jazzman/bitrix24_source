import { MessengerModel, PayloadData } from '../../base';
import { DialogId } from '../../../types/common';
import { SectionRecentValue } from '../../../provider/pull/base/types/recent';

export enum MessageStatus
{
	received = 'received',
	delivered = 'delivered',
	error = 'error',
}

declare type RecentMessage = {
	id: number,
	chatId: number,
	senderId: string,
	date: Date | null,
	status: MessageStatus,
	subTitleIcon: string,
	sending: boolean,
	text: string,
	params: object,
}

export type RecentDraftReturn = {
	/** The sections whose sets the draft put the id back into. */
	sections: Array<string>,
	/** The sections of them the draft wrote to b_im_recent_section; the rest were there before. */
	storedSections: Array<string>,
	/** The message the element had at that moment: a newer one gives the row back to the list. */
	messageId: number | string,
};

export type RecentModelState = {
	id: string,
	message: RecentMessage,
	ownMessage: RecentMessage | null,
	dateMessage: Date | null,
	lastActivityDate: Date,
	unread: boolean,
	pinned: boolean,
	liked: boolean,
	invitation?: {
		isActive: boolean,
		originator: number,
		canResend: boolean,
	},
	options: {
		defaultUserRecord?: boolean,
		birthdayPlaceholder?: boolean,
		/** The row exists because of a draft and is taken off when that draft is cleared. */
		draftRow?: boolean,
		/**
		 * An element of the list a draft put back into the sets of the sections it had fallen out of;
		 * an emptied draft takes it off those sections alone. null once the note is taken off.
		 */
		draftReturn?: RecentDraftReturn | null,
	},
	uploadingState?: {
		message: RecentMessage,
		lastActivityDate: Date,
	},
	sticker: boolean,
};

export type RecentModelCollection = {
	collection: Record<DialogId, RecentModelState>,
	nestedIdCollection: Record<number, Partial<Record<string, Set<DialogId>>>>,
}

export type RecentMessengerModel = MessengerModel<RecentModelCollection>;

export type RecentModelActions =
	'recentModel/set'
	| 'recentModel/syncFilteredIdCollection'
	| 'recentModel/setChat'
	| 'recentModel/setCopilot'
	| 'recentModel/setChannel'
	| 'recentModel/setCollab'
	| 'recentModel/setTask'
	| 'recentModel/setOpenline'
	| 'recentModel/setFirstPageByRecentSection'
	| 'recentModel/setFirstPageShapeByRecentSection'
	| 'recentModel/setByRecentSection'
	| 'recentModel/setFirstPageByTab'
	| 'recentModel/setByRecentConfigTabs'
	| 'recentModel/setByRecentConfigTabsBatch'
	| 'recentModel/setSectionMembership'
	| 'recentModel/setGroupCollection'
	| 'recentModel/hideByRecentConfigTabs'
	| 'recentModel/delete'
	| 'recentModel/deleteFromModel'
	| 'recentModel/deleteDraftRow'
	| 'recentModel/update'
	| 'recentModel/like'
	| 'recentModel/updateMessageStatus'

export type RecentMessageStatusFact = {
	id: DialogId;
	messageId: number;
	status: MessageStatus.received | MessageStatus.delivered;
}

type RecentItemListPayload = {
	itemList: RecentModelState | Array<RecentModelState>;
	parentChatId?: number;
}

export type RecentModelActionParams = {
	'recentModel/set': Array<RecentModelState>;
	'recentModel/syncFilteredIdCollection': {
		tabId: string;
		parentChatId?: number;
		/** Recent sections of the tab: always sent, and a tab with its own section sends that one. */
		sections?: Set<string>;
	};
	'recentModel/setChat': RecentItemListPayload;
	'recentModel/setCopilot': RecentItemListPayload;
	'recentModel/setChannel': RecentItemListPayload;
	'recentModel/setCollab': RecentItemListPayload;
	'recentModel/setTask': RecentItemListPayload & { parentChatId: number };
	'recentModel/setOpenline': RecentItemListPayload;
	'recentModel/setFirstPageByRecentSection': {
		recentSection: SectionRecentValue;
		itemList: Array<RecentModelState>;
		parentChatId?: number;
		tabId?: string;
	};
	/** The short form of the first page: identifiers of the section and nothing else. */
	'recentModel/setFirstPageShapeByRecentSection': {
		recentSection: SectionRecentValue;
		itemIds: Array<string>;
		parentChatId?: number;
		tabId?: string;
	};
	'recentModel/setByRecentSection': {
		recentSection: SectionRecentValue;
		itemList: Array<RecentModelState>;
		parentChatId?: number;
		tabId?: string;
	};
	'recentModel/setFirstPageByTab': {
		tab: string;
		itemList: Array<RecentModelState>;
		parentChatId?: number;
	};
	'recentModel/setByRecentConfigTabs': SetByRecentConfigTabsPayload;
	'recentModel/setByRecentConfigTabsBatch': {
		items: Array<SetByRecentConfigTabsPayload>;
	};
	/** Sections of rows the collection already holds; the rows themselves are not written. */
	'recentModel/setSectionMembership': {
		items: Array<SetSectionMembershipEntry>;
	};
	'recentModel/setGroupCollection': {
		groups: Record<string, Array<RecentModelState>>;
		parentChatId?: number;
	};
	'recentModel/hideByRecentConfigTabs': {
		id: string;
		fromSections: Array<SectionRecentValue>;
		parentChatId?: number;
	};
	'recentModel/delete': { id: string; actionName?: string };
	'recentModel/deleteFromModel': { id: string; actionName?: string };
	'recentModel/deleteDraftRow': { dialogId: string };
	'recentModel/update': Array<Partial<RecentModelState>>;
	'recentModel/like': { id: string; messageId: number; liked: boolean };
	/** Facts of known rows only: a fact matches `message` or `ownMessage` of the row by the id of the message. */
	'recentModel/updateMessageStatus': Array<RecentMessageStatusFact>;
}

export type RecentModelMutation =
	'recentModel/setNestedIdCollection'
	| 'recentModel/storeNestedIdCollection'
	| 'recentModel/deleteFromNestedIdCollection'
	| 'recentModel/deleteIdFromNestedIdCollection'
	| 'recentModel/add'
	| 'recentModel/update'
	| 'recentModel/delete'
;

// region Mutation: setNestedIdCollection
export type RecentSetNestedIdCollectionActions =
	'setChat'
	| 'setCopilot'
	| 'setChannel'
	| 'setCollab'
	| 'setTask'
	| 'setOpenline'
	| 'setByRecentConfigTabs'
	| 'setSectionMembership'
	| 'setByRecentSection'
	| 'setFirstPageShapeByRecentSection'
	| 'setGroupCollection'
	;

export interface RecentSetNestedIdCollectionData extends PayloadData
{
	recentSection: SectionRecentValue;
	itemIds: Array<string>;
	parentChatId?: number;
}
// endregion

// region Mutation: storeNestedIdCollection
export type RecentStoreNestedIdCollectionActions =
	'setFirstPageByTab'
	| 'setFirstPageByRecentSection'
	| 'setFirstPageShapeByRecentSection'
	;

export interface RecentStoreNestedIdCollectionData extends PayloadData
{
	recentSection: SectionRecentValue;
	itemIds: Array<string>;
	parentChatId?: number;
}
// endregion

// region Mutation: deleteFromNestedIdCollection
export type RecentDeleteFromNestedIdCollectionActions = 'hideByRecentConfigTabs';

export interface RecentDeleteFromNestedIdCollectionData extends PayloadData
{
	recentSection: SectionRecentValue;
	id: string;
	parentChatId?: number;
}
// endregion

// region Mutation: deleteIdFromNestedIdCollection
export type RecentDeleteIdFromNestedIdCollectionActions = 'delete';

export interface RecentDeleteIdFromNestedIdCollectionData extends PayloadData
{
	id: string;
}
// endregion

// region Action: setByRecentConfigTabs
export type SetByRecentConfigTabsPayload = {
	sections: Array<SectionRecentValue>;
	itemList: RecentModelState | Array<RecentModelState>;
	parentChatId?: number;
}

export type SetSectionMembershipEntry = {
	dialogId: string;
	sections: Array<SectionRecentValue>;
	parentChatId?: number;
}
// endregion

// region Mutation: add
export type RecentAddActions = 'set' | 'setFirstPageByTab' | 'setFromPush' | 'setFromSync';
export interface RecentAddData extends PayloadData
{
	recentItemList: Array<{ fields: RecentModelState }>;
}
// endregion

// region Mutation: update
export type RecentUpdateActions =
	'set'
	| 'update'
	| 'setFromPush'
	| 'setFromSync'
	| 'like'
	;
export interface RecentUpdateData extends PayloadData
{
	recentItemList: Array<{ fields: Partial<RecentModelState> }>;
}
// endregion

// region Mutation: delete
export type RecentDeleteActions = 'delete' | 'deleteFromModel';
export interface RecentDeleteData extends PayloadData
{
	id: string;
}
