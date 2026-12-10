/**
 * @module im/messenger/db/repository/comment
 */
jn.define('im/messenger/db/repository/comment', (require, exports, module) => {
	const { Type } = require('type');
	const { PerfPoint } = require('debug/prism');

	const { CommentTable } = require('im/messenger/db/table');
	const { getLoggerWithContext } = require('im/messenger/lib/logger');
	const logger = getLoggerWithContext('repository--copilot', 'CommentRepository');

	/**
	 * @class CommentRepository
	 */
	class CommentRepository
	{
		constructor()
		{
			/**
			 * @type {CommentTable}
			 */
			this.commentTable = new CommentTable();
		}

		/**
		 * @param {Array<RelationCommentInfo>} relationCommentInfoList
		 * @return {Promise<{lastInsertId: number, columns: *[], changes: number, rows: *[], errors: Error[]}|void>}
		 */
		async saveFromModel(relationCommentInfoList)
		{
			// the write of the model is the third source of the wait of an opening thread, and it
			// carries a read of its own, so the read of the stored numbers is measured apart
			const point = new PerfPoint('save-comment-info', `relations ${relationCommentInfoList.length}`).start();
			const commentListToAdd = [];
			relationCommentInfoList.forEach((relationCommentInfo) => {
				const commentToAdd = this.commentTable.validate(relationCommentInfo);

				commentListToAdd.push(commentToAdd);
			});

			try
			{
				const commentListToWrite = await this.#keepStoredReplyCount(commentListToAdd, point);

				point.startPoint('write-relations');

				return await this.commentTable.add(commentListToWrite, true)
					.finally(() => point.endPoint('write-relations'))
				;
			}
			finally
			{
				point.end();
			}
		}

		/**
		 * @param {Array<RestCommentInfo>} commentInfoList
		 * @return {Promise<{lastInsertId: number, columns: *[], changes: number, rows: *[], errors: Error[]}|void>}
		 */
		async saveFromRest(commentInfoList)
		{
			const commentListToAdd = [];
			commentInfoList.forEach((commentInfo) => {
				// the row is written whole, so a cell without the parent chat would break
				// the reading by parent chat at a cold start
				if (!Type.isNumber(commentInfo.parentChatId) || commentInfo.parentChatId <= 0)
				{
					logger.warn(`${this.constructor.name}.saveFromRest: cell without parent chat`, commentInfo);

					return;
				}

				commentListToAdd.push(this.commentTable.validate(this.#convertRestToTableFormat(commentInfo)));
			});

			return this.commentTable.add(await this.#keepStoredReplyCount(commentListToAdd), true);
		}

		/**
		 * The row goes to the base whole - the write is an INSERT OR REPLACE - so a package that
		 * carries no number would replace the aggregate of the server with nothing on the first write
		 * of any neighbouring field. Such a package therefore takes the number of the stored row with
		 * it, and only a number of its own ever replaces the saved one.
		 *
		 * @param {Array<CommentStoredData>} commentList
		 * @param {PerfPoint} [point] - the read happens only for a package without the number, so the
		 *        absence of the sub point is an answer of its own
		 * @return {Promise<Array<CommentStoredData>>}
		 */
		async #keepStoredReplyCount(commentList, point = null)
		{
			const chatIdListWithoutReplyCount = commentList
				.filter((comment) => !Type.isNumber(comment.replyCount) && Type.isNumber(comment.commentChatId))
				.map((comment) => comment.commentChatId)
			;

			if (!Type.isArrayFilled(chatIdListWithoutReplyCount))
			{
				return commentList;
			}

			point?.startPoint('read-stored-reply-count');
			const storedReplyCountMap = await this.#getStoredReplyCountMap(chatIdListWithoutReplyCount)
				.finally(() => point?.endPoint('read-stored-reply-count', {
					itemsCount: chatIdListWithoutReplyCount.length,
				}))
			;

			return commentList.map((comment) => {
				if (Type.isNumber(comment.replyCount) || !storedReplyCountMap.has(comment.commentChatId))
				{
					return comment;
				}

				return { ...comment, replyCount: storedReplyCountMap.get(comment.commentChatId) };
			});
		}

		/**
		 * @param {Array<number>} commentChatIdList
		 * @return {Promise<Map<number, number>>}
		 */
		async #getStoredReplyCountMap(commentChatIdList)
		{
			// read without restoring the rows: the stored number needs no conversion, and restoring
			// would parse the neighbouring columns of every row for nothing
			const result = await this.commentTable.getListByIds(commentChatIdList, false);
			const storedReplyCountMap = new Map();

			(result?.items ?? []).forEach((comment) => {
				if (Type.isNumber(comment.replyCount))
				{
					storedReplyCountMap.set(comment.commentChatId, comment.replyCount);
				}
			});

			return storedReplyCountMap;
		}

		/**
		 * @param {number} commentChatId
		 * @return {Promise<RelationCommentInfo | null>}
		 */
		async getByCommentChatId(commentChatId)
		{
			return this.commentTable.getById(commentChatId);
		}

		/**
		 * @param {number} parentChatId
		 * @return {Array<RelationCommentInfo>}
		 */
		async getByParentChatId(parentChatId)
		{
			const result = await this.commentTable.getList({ filter: { parentChatId } });

			logger.log(`${this.constructor.name}.getByParentChatId.items:`, result?.items);

			return result?.items ?? [];
		}

		/**
		 * @param {number} parentChatId
		 * @return {Promise<void>}
		 */
		async deleteByParentChatId(parentChatId)
		{
			return this.commentTable.delete({
				parentChatId,
			});
		}

		/**
		 * Deleting the chat of the discussion clears the rows whose parent it is, and the row of the
		 * discussion itself keeps that chat in commentChatId, so it needs a delete of its own.
		 *
		 * @param {number} commentChatId
		 * @return {Promise<void>}
		 */
		async deleteByCommentChatId(commentChatId)
		{
			return this.commentTable.delete({
				commentChatId,
			});
		}

		/**
		 * @param {RestCommentInfo} commentInfo
		 * @return {RelationCommentInfo}
		 */
		#convertRestToTableFormat(commentInfo)
		{
			/** @type {RelationCommentInfo} */
			const row = {
				commentChatId: commentInfo.chatId,
				parentMessageId: commentInfo.messageId,
				parentChatId: commentInfo.parentChatId,
			};

			// an absent value differs from a zero: the plate of a row without data looks as it does today
			if (Type.isNumber(commentInfo.messageCount))
			{
				row.messageCount = commentInfo.messageCount;
			}

			if (Type.isNumber(commentInfo.replyCount))
			{
				row.replyCount = commentInfo.replyCount;
			}

			if (Type.isArray(commentInfo.lastUserIds))
			{
				row.lastUserIds = commentInfo.lastUserIds;
			}

			if (Type.isBoolean(commentInfo.isUserSubscribed))
			{
				row.isUserSubscribed = commentInfo.isUserSubscribed;
			}

			return row;
		}
	}

	module.exports = {
		CommentRepository,
	};
});
