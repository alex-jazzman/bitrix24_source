/**
 * @module im/messenger/const/comment-subscription-source
 */
jn.define('im/messenger/const/comment-subscription-source', (require, exports, module) => {
	/**
	 * The surface a subscription to a discussion was asked from. The server sees the request and not
	 * the button behind it, so the client names the surface and the server builds the label of
	 * follow_comments / unfollow_comments out of it (AC-017: the three entries are told apart).
	 *
	 * The parameter is optional: a call that names no source is reported the way it was before
	 * threads existed.
	 */
	const CommentSubscriptionSource = Object.freeze({
		// the "watch" toggle of the thread header
		threadHeader: 'thread_header',
		// the item of the menu of the thread as a whole
		threadContextMenu: 'thread_context_menu',
		// the item of the context menu of the message a discussion hangs on
		contextMenu: 'context_menu',
	});

	module.exports = { CommentSubscriptionSource };
});
