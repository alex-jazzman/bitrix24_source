import { DialogId } from '../../../types/common';
import { MessengerModel } from '../../base';

declare type CommentInfoModelState = {
	chatId: number,
	dialogId: DialogId,
	messageId: number,
	lastUserIds: Array<number>,
	messageCount: number,
	// the aggregate of the replies themselves: no system greeting inside, unlike messageCount.
	// null while no number has come yet - the plate of such an element shows nothing
	replyCount: number | null,
	isUserSubscribed: boolean,
	showLoader: boolean,
}

declare type RelationCommentInfo = {
	commentChatId: number,
	parentMessageId: number,
	parentChatId: number,
	isUserSubscribed: boolean,
	// absent while the element of the model has no data of the plate yet
	messageCount?: number,
	replyCount?: number,
	lastUserIds?: Array<number>,
};

// a cell of the commentInfo section with the parent chat resolved by its consumer
declare type RestCommentInfo = CommentInfoModelState & {
	parentChatId: number,
};

declare type CommentModelActions = 'commentModel/setComments'
	| 'commentModel/setCommentsFromSync'
	| 'commentModel/setComment'
	| 'commentModel/setFromLocalDatabase'
	| 'commentModel/updateComment'
	| 'commentModel/setCounters'
	| 'commentModel/setCommentWithCounter'
	| 'commentModel/deleteComments'
	| 'commentModel/deleteChannelCounters'
	| 'commentModel/clearAllCounters'
	| 'commentModel/subscribe'
	| 'commentModel/unsubscribe'
	| 'commentModel/showLoader'
	| 'commentModel/hideLoader'
	;

declare type CommentModelMutation = 'commentModel/setComments'
	| 'commentModel/setCounters'
	| 'commentModel/setCommentsWithCounters'
	| 'commentModel/deleteComments'
	| 'commentModel/deleteComment'
	| 'commentModel/deleteChannelCounters'
	;

declare type CommentsSetCommentsActions = 'setComments'
	| 'setCommentsFromSync'
	| 'updateComment'
	| 'setComment'
	| 'setFromLocalDatabase'
	| 'subscribe'
	| 'unsubscribe'
	| 'showLoader'
	| 'hideLoader';
declare type CommentsSetCommentsData = {
	commentList: Array<CommentInfoModelState>
}

declare type CommentsDeleteCommentActions = 'deleteCommentByMessageId';
declare type CommentsDeleteCommentData = {
	messageId: number,
	channelChatId: number,
	commentDialogId: DialogId,
	commentChatId: number,
}

declare type CommentsSetCountersActions = 'setCounters' | 'clearAllCounters';
declare type CommentsSetCountersData = {
	chatCounterMap: Record<channelChatId, Record<commentChatId, number>>,
	affectedChannels?: Array<number>, // for clearAllCounters action
	affectedComments?: Array<number>, // for clearAllCounters action
}

declare type CommentsDeleteChannelCountersActions = 'commentModel/deleteChannelCounters';
declare type CommentsDeleteChannelCountersData = {
	channelId: number,
	commentChatIdList: Array<number>,
}

declare type commentMessageId = number;
declare type channelChatId = number;
declare type commentChatId = number;

declare type CommentModelCollection = {
	commentCollection: Record<commentMessageId, CommentInfoModelState>,
	countersCollection: Record<channelChatId, Record<commentChatId, number>>,
}

export type CommentMessengerModel = MessengerModel<CommentModelCollection>;
