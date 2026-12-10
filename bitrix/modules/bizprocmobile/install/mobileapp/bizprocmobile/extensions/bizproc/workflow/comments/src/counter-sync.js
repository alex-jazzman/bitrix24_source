/**
 * @module bizproc/workflow/comments/src/counter-sync
 */
jn.define('bizproc/workflow/comments/src/counter-sync', (require, exports, module) => {
	const { readPullComment } = require('bizproc/workflow/comments/src/button-rules');

	const COMMENT_COUNTER_ACTION = 'bizprocmobile.Workflow.getCommentCounter';

	/**
	 * The discussions of processes read wholesale - every chat of the user, or a folder of them.
	 * The push names no process and carries no numbers of one.
	 *
	 * @param {object} event
	 * @return {boolean}
	 */
	function isCommentsViewedPull(event)
	{
		return event?.command === 'commentsViewed';
	}

	/**
	 * @param {object} response
	 * @return {?{ all: number, new: number }}
	 */
	function readCommentCounterResponse(response)
	{
		const all = response?.data?.all;
		const newCount = response?.data?.new;
		if (!Number.isInteger(all) || !Number.isInteger(newCount))
		{
			return null;
		}

		return { all, new: newCount };
	}

	/**
	 * Keeps the numbers of the button of one process in step with the pushes of the module.
	 *
	 * A comment of the process carries its numbers and they are taken as they come. A reading of the
	 * discussions wholesale carries none: whatever the old storage still holds survives it, so a zero would
	 * be a guess, and the numbers of the process are asked anew. Only the last of the overlapping events is
	 * applied, and nothing is applied once the button is gone.
	 */
	class CommentCounterSync
	{
		/**
		 * @param {{
		 *     getWorkflowId: function(): string,
		 *     runAction: function(string, object): Promise<object>,
		 *     onCounter: function({ all: number, new: number }): void,
		 * }} options
		 */
		constructor(options)
		{
			this.getWorkflowId = options.getWorkflowId;
			this.runAction = options.runAction;
			this.onCounter = options.onCounter;

			this.generation = 0;
			this.isDestroyed = false;
		}

		/**
		 * @param {object} event
		 */
		handlePull(event)
		{
			if (this.isDestroyed)
			{
				return;
			}

			const counter = readPullComment(event, this.getWorkflowId());
			if (counter)
			{
				// A reread still on its way was asked before this comment and would bring older numbers.
				this.generation++;
				this.onCounter(counter);

				return;
			}

			if (isCommentsViewedPull(event))
			{
				void this.refresh();
			}
		}

		/**
		 * @return {Promise<void>}
		 */
		refresh()
		{
			const workflowId = this.getWorkflowId();
			if (this.isDestroyed || !workflowId)
			{
				return Promise.resolve();
			}

			this.generation++;
			const generation = this.generation;

			return Promise.resolve()
				.then(() => this.runAction(COMMENT_COUNTER_ACTION, { data: { workflowId } }))
				.then((response) => {
					if (this.isDestroyed || generation !== this.generation)
					{
						return;
					}

					const counter = readCommentCounterResponse(response);
					if (counter)
					{
						this.onCounter(counter);
					}
				})
				// The numbers on the screen stay as they were: a failed reread is not a reason to change them.
				.catch(() => {})
			;
		}

		destroy()
		{
			this.isDestroyed = true;
		}
	}

	module.exports = {
		COMMENT_COUNTER_ACTION,
		CommentCounterSync,
		isCommentsViewedPull,
		readCommentCounterResponse,
	};
});
