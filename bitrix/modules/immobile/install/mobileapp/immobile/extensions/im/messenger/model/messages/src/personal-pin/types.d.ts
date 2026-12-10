import { MessagesModelState } from '../types/messages';
import { MessengerModel, PayloadData } from '../../../base';
import { SyncRawMessage, SyncRawPin } from '../../../../provider/services/sync/types/sync-list-result';

declare type PersonalPinModelState = {
	id: number,
	messageId: number,
	chatId: number,
	authorId: number,
	dateCreate: Date,
	message: MessagesModelState
};

declare type PersonalPin = Omit<PersonalPinModelState, 'message'>

declare type PersonalPinModelCollection = {
	collection: Record<number, Array<PersonalPin>>
	messageCollection: Record<number, MessagesModelState>
	hasNextPage: Record<number, boolean>
}

export type PersonalPinMessengerModel = MessengerModel<PersonalPinModelCollection>;

declare type PersonalPinSetChatCollectionPayload = {
	pins?: Array<SyncRawPin>,
	messages?: Array<SyncRawMessage>,
	// the chat an empty list belongs to: with records the chat is read from the first of them
	chatId?: number,
	actionName?: string,
	// whether the answer left a page behind. Absent means unknown, and unknown is read as incomplete:
	// only a set that covered the whole chat lets the local base take rows off
	hasNextPage?: boolean,
}

declare type PersonalPinSetHasNextPagePayload = {
	chatId: number,
	hasNextPage: boolean,
}

declare type PersonalPinSetPayload = {
	pin: SyncRawPin,
	messages: Array<SyncRawMessage>,
	actionName?: string,
	// set by setList alone: a page of the server keeps the order it came in
	isServerPage?: boolean,
}

declare type PersonalPinSetListPayload = {
	pins: Array<SyncRawPin>,
	messages: Array<SyncRawMessage>,
	actionName?: string,
}

declare type PersonalPinDeletePayload = {
	chatId: number,
	messageId: number,
}

declare type PersonalPinDeleteByIdListPayload = {
	idList: Array<number>,
	actionName?: string,
}

declare type PersonalPinDeleteByChatIdPayload = {
	chatId: number,
}

declare type PersonalPinDeleteMessagesByIdListPayload = {
	idList: Array<number>,
}

declare type PersonalPinUpdateMessagesPayload = {
	messageList: Array<PersonalPinUpdateMessageItem>,
}

export type PersonalPinModelActions =
	'messagesModel/personalPinModel/setChatCollection'
	| 'messagesModel/personalPinModel/setFromLocalDatabase'
	| 'messagesModel/personalPinModel/setHasNextPage'
	| 'messagesModel/personalPinModel/set'
	| 'messagesModel/personalPinModel/setList'
	| 'messagesModel/personalPinModel/setListFromSync'
	| 'messagesModel/personalPinModel/delete'
	| 'messagesModel/personalPinModel/deleteByIdList'
	| 'messagesModel/personalPinModel/deleteByIdListFromSync'
	| 'messagesModel/personalPinModel/deleteMessagesByChatId'
	| 'messagesModel/personalPinModel/deleteMessagesByIdList'
	| 'messagesModel/personalPinModel/updateMessages'

export type PersonalPinModelMutation =
	'messagesModel/personalPinModel/setChatCollection'
	| 'messagesModel/personalPinModel/setHasNextPage'
	| 'messagesModel/personalPinModel/add'
	| 'messagesModel/personalPinModel/addInOrder'
	| 'messagesModel/personalPinModel/updatePin'
	| 'messagesModel/personalPinModel/delete'
	| 'messagesModel/personalPinModel/deleteByIdList'
	| 'messagesModel/personalPinModel/deleteByChatId'
	| 'messagesModel/personalPinModel/deleteMessagesByIdList'
	| 'messagesModel/personalPinModel/updateMessages'

export type PersonalPinSetChatCollectionActions = 'setChatCollection' | 'setFromLocalDatabase';
export interface PersonalPinSetChatCollectionData extends PayloadData
{
	pins: Array<PersonalPin>;
	messages: Array<MessagesModelState>;
	chatId: number;
	hasNextPage: boolean;
}

export type PersonalPinSetHasNextPageActions = 'setHasNextPage';
export interface PersonalPinSetHasNextPageData extends PayloadData
{
	chatId: number;
	hasNextPage: boolean;
}

export type PersonalPinAddActions = 'add' | 'set' | 'setListFromSync';
export interface PersonalPinAddData extends PayloadData
{
	pin: PersonalPin;
	message: MessagesModelState;
	chatId: number;
}

export type PersonalPinUpdatePinActions = 'set' | 'setListFromSync';
export interface PersonalPinUpdatePinData extends PayloadData
{
	pin: PersonalPin;
	chatId: number;
}

export type PersonalPinDeleteActions = 'delete';
export interface PersonalPinDeleteData extends PayloadData
{
	messageId: number;
	chatId: number;
}

export type PersonalPinDeleteByIdListActions = 'deleteByIdList' | 'deleteByIdListFromSync';
export interface PersonalPinDeleteByIdListData extends PayloadData
{
	idList: Array<number>;
}

export type PersonalPinDeleteByChatIdActions = 'deleteMessagesByChatId';
export interface PersonalPinDeleteByChatIdData extends PayloadData
{
	chatId: number;
}

export type PersonalPinDeleteMessagesByIdListActions = 'deleteMessagesByIdList';
export interface PersonalPinDeleteMessagesByIdListData extends PayloadData
{
	idList: Array<number>;
}

declare type PersonalPinUpdateMessageItem = {
	id: number,
	fields: Partial<MessagesModelState>,
}

export type PersonalPinUpdateMessagesActions = 'updateMessages';
export interface PersonalPinUpdateMessagesData extends PayloadData
{
	messageList: Array<PersonalPinUpdateMessageItem>;
}
