/**
 * @module im/messenger/provider/rest/comment
 */
jn.define('im/messenger/provider/rest/comment', (require, exports, module) => {
	const { Type } = require('type');
	const { RestMethod } = require('im/messenger/const');
	const { callMethod } = require('im/messenger/lib/rest');

	/**
	 * API-01 clamps the page size to 1..200 on its own; the bounds are repeated here so a caller
	 * cannot silently get a page of a size it did not ask for.
	 */
	const MIN_LIMIT = 1;
	const MAX_LIMIT = 200;

	/**
	 * @class CommentRest
	 */
	class CommentRest
	{
		/**
		 * The same params serve the batch of the sidebar and a direct page request, so they are
		 * built in one place: the batch cannot go through the promise below, it only carries a
		 * method name and a plain params object.
		 *
		 * @param {ThreadListRequestOptions} options
		 * @return {ThreadListRequestParams}
		 */
		buildThreadListParams(options)
		{
			const { dialogId, limit, offset } = options;

			if (!Type.isStringFilled(dialogId) && !Type.isNumber(dialogId))
			{
				throw new TypeError('CommentRest: dialogId of the parent chat is required');
			}

			/** @type {ThreadListRequestParams} */
			const params = { dialogId: String(dialogId) };

			if (Type.isNumber(limit))
			{
				params.limit = Math.min(Math.max(limit, MIN_LIMIT), MAX_LIMIT);
			}

			if (Type.isNumber(offset) && offset > 0)
			{
				params.offset = offset;
			}

			return params;
		}

		/**
		 * API-01: the discussions of the parent chat addressed by dialogId. Pagination is by offset
		 * and not by a cursor, because the order depends on what the reader has left unread.
		 *
		 * @param {ThreadListRequestOptions} options
		 * @return {Promise<RestResult>} rejects with the error of the request, it is not swallowed here
		 */
		getThreadList(options)
		{
			return callMethod(RestMethod.imV2ChatCommentList, this.buildThreadListParams(options));
		}
	}

	module.exports = { CommentRest };
});
