import { Core } from 'im.v2.application.core';
import { runAction } from 'im.v2.lib.rest';
import { RestMethod } from 'im.v2.const';

import type { ImModelChat } from 'im.v2.model';

/**
 * The surfaces a discussion is followed and unfollowed from. Only the client can tell them apart, so
 * it names the one the gesture came from and the server builds the label of follow_comments /
 * unfollow_comments out of it (AC-017). The parameter is optional: an unnamed source leaves the event
 * exactly as it was.
 */
export const CommentSubscriptionSource = Object.freeze({
	threadHeader: 'thread_header',
	threadContextMenu: 'thread_context_menu',
	// The item of the context menu of a message - a surface mobile has and web does not. Kept here
	// because the dictionary describes the parameter of the method, not the list of web surfaces.
	contextMenu: 'context_menu',
	// The bell of the plate under a message. A surface of its own rather than a borrowed
	// `context_menu`: the plate is no menu item, and the server appends `c_element = more` to that
	// value, which would be plainly wrong here.
	messagePlate: 'message_plate',
});

type SubscriptionSource = $Values<typeof CommentSubscriptionSource>;

function buildSubscriptionData(messageId: number, source: ?SubscriptionSource): Object
{
	const data = {
		postId: messageId,
		createIfNotExists: true,
		autoJoin: true,
	};

	if (source)
	{
		data.source = source;
	}

	return data;
}

export const CommentsService = {
	subscribe(messageId: number, source: ?SubscriptionSource = null): void
	{
		void Core.getStore().dispatch('messages/comments/subscribe', messageId);

		return runAction(RestMethod.imV2ChatCommentSubscribe, {
			data: buildSubscriptionData(messageId, source),
		}).catch(([error]) => {
			console.error('CommentsService: subscribe error', error);
		});
	},

	unsubscribe(messageId: number, source: ?SubscriptionSource = null): void
	{
		void Core.getStore().dispatch('messages/comments/unsubscribe', messageId);

		return runAction(RestMethod.imV2ChatCommentUnsubscribe, {
			data: buildSubscriptionData(messageId, source),
		}).catch(([error]) => {
			console.error('CommentsService: unsubscribe error', error);
		});
	},

	readAllChannelComments(channelDialogId: string): void
	{
		const { chatId }: ImModelChat = Core.getStore().getters['chats/get'](channelDialogId, true);
		const currentChannelCounter: number = Core.getStore().getters['counters/getChildrenTotalCounter'](chatId);
		if (currentChannelCounter === 0)
		{
			return Promise.resolve();
		}

		void Core.getStore().dispatch('counters/clearByParentId', { parentChatId: chatId });

		return runAction(RestMethod.imV2ChatCommentReadAll, {
			data: { dialogId: channelDialogId },
		}).catch(([error]) => {
			console.error('CommentsService: readAllChannelComments error', error);
		});
	},
};
