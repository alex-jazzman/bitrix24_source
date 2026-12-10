/**
 * @module im/messenger/lib/channel-comments-opener
 */
jn.define('im/messenger/lib/channel-comments-opener', (require, exports, module) => {
	const { Type } = require('type');
	const { DialogType } = require('im/messenger/const');
	const { getLogger } = require('im/messenger/lib/logger');
	const { ChatService } = require('im/messenger/provider/services/chat');

	const logger = getLogger('channel-comments-opener');

	const PARENT_ENTITY_TYPE = 'chat';

	/**
	 * @param {object} params
	 * @param {string} [params.dialogId] - the comment chat itself
	 * @param {number} [params.postId] - the post it belongs to, the fallback address
	 * @return {Promise<string|null>}
	 */
	async function resolveCommentDialogId({ dialogId, postId })
	{
		if (Type.isStringFilled(dialogId))
		{
			return dialogId;
		}

		try
		{
			// the service rejects an invalid postId and answers 0 when the chat missed the store
			const loadedDialogId = await new ChatService().loadCommentChatWithMessagesByPostId(postId);
			if (!loadedDialogId)
			{
				logger.error('createOpenChannelCommentsOptions: the comment chat is not in the store', postId);

				return null;
			}

			return String(loadedDialogId);
		}
		catch (error)
		{
			logger.error('createOpenChannelCommentsOptions: failed to load the comment chat', postId, error);

			return null;
		}
	}

	/**
	 * The comments of a channel post opened from outside the channel: everything about the parent
	 * comes with the call, so no opened channel is needed to gather it (TPL-03). A refusal is told
	 * by null: the caller answers for it, no exception leaves here.
	 *
	 * @param {object} params
	 * @param {string} [params.dialogId] - the comment chat, empty when only the post is known
	 * @param {number} params.messageId - the found reply
	 * @param {number} params.parentChatId
	 * @param {string} [params.parentDialogId] - the ready address of the parent for the nested strategy
	 * @param {string} [params.parentTitle]
	 * @param {number} [params.postId]
	 * @return {Promise<DialogOpenOptions|null>}
	 */
	async function createOpenChannelCommentsOptions(params)
	{
		const dialogId = await resolveCommentDialogId(params);
		if (!dialogId)
		{
			return null;
		}

		return {
			dialogId,
			// unlike the task ones, the comments of a channel get no integration settings while the
			// dialog is being resolved: without the type the chat opens as an ordinary one
			chatType: DialogType.comment,
			messageId: params.messageId,
			withMessageHighlight: true,
			integrationSettings: {
				relatedEntity: {
					type: PARENT_ENTITY_TYPE,
					id: params.parentChatId,
					customData: {
						parentChatName: params.parentTitle,
						parentDialogId: params.parentDialogId,
					},
				},
			},
		};
	}

	module.exports = { createOpenChannelCommentsOptions };
});
