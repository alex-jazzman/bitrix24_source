/* eslint-disable */
this.BX = this.BX || {};
this.BX.Messenger = this.BX.Messenger || {};
this.BX.Messenger.v2 = this.BX.Messenger.v2 || {};
(function (exports, im_v2_application_core, im_v2_lib_rest, im_v2_const) {
	'use strict';

	/**
	 * The surfaces a discussion is followed and unfollowed from. Only the client can tell them apart, so
	 * it names the one the gesture came from and the server builds the label of follow_comments /
	 * unfollow_comments out of it (AC-017). The parameter is optional: an unnamed source leaves the event
	 * exactly as it was.
	 */
	const CommentSubscriptionSource = Object.freeze({
		threadHeader: 'thread_header',
		threadContextMenu: 'thread_context_menu',
		// The item of the context menu of a message - a surface mobile has and web does not. Kept here
		// because the dictionary describes the parameter of the method, not the list of web surfaces.
		contextMenu: 'context_menu',
		// The bell of the plate under a message. A surface of its own rather than a borrowed
		// `context_menu`: the plate is no menu item, and the server appends `c_element = more` to that
		// value, which would be plainly wrong here.
		messagePlate: 'message_plate'
	});
	function buildSubscriptionData(messageId, source) {
		const data = {
			postId: messageId,
			createIfNotExists: true,
			autoJoin: true
		};
		if (source) {
			data.source = source;
		}
		return data;
	}
	const CommentsService = {
		subscribe(messageId, source = null) {
			void im_v2_application_core.Core.getStore().dispatch('messages/comments/subscribe', messageId);
			return im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2ChatCommentSubscribe, {
				data: buildSubscriptionData(messageId, source)
			}).catch(([error]) => {
				console.error('CommentsService: subscribe error', error);
			});
		},
		unsubscribe(messageId, source = null) {
			void im_v2_application_core.Core.getStore().dispatch('messages/comments/unsubscribe', messageId);
			return im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2ChatCommentUnsubscribe, {
				data: buildSubscriptionData(messageId, source)
			}).catch(([error]) => {
				console.error('CommentsService: unsubscribe error', error);
			});
		},
		readAllChannelComments(channelDialogId) {
			const {
				chatId
			} = im_v2_application_core.Core.getStore().getters['chats/get'](channelDialogId, true);
			const currentChannelCounter = im_v2_application_core.Core.getStore().getters['counters/getChildrenTotalCounter'](chatId);
			if (currentChannelCounter === 0) {
				return Promise.resolve();
			}
			void im_v2_application_core.Core.getStore().dispatch('counters/clearByParentId', {
				parentChatId: chatId
			});
			return im_v2_lib_rest.runAction(im_v2_const.RestMethod.imV2ChatCommentReadAll, {
				data: {
					dialogId: channelDialogId
				}
			}).catch(([error]) => {
				console.error('CommentsService: readAllChannelComments error', error);
			});
		}
	};

	exports.CommentSubscriptionSource = CommentSubscriptionSource;
	exports.CommentsService = CommentsService;

})(this.BX.Messenger.v2.Service = this.BX.Messenger.v2.Service || {}, BX.Messenger.v2.Application, BX.Messenger.v2.Lib, BX.Messenger.v2.Const);
//# sourceMappingURL=comments.bundle.js.map
