/**
 * @module im/messenger/application/lib/dialog-manager/src/nested-strategy/channel-comments
 */
jn.define('im/messenger/application/lib/dialog-manager/src/nested-strategy/channel-comments', (require, exports, module) => {
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { withTimeout } = require('im/messenger/lib/utils');
	const { VisibilityManager } = require('im/messenger/lib/visibility-manager');
	const { BaseNestedStrategy } = require('im/messenger/application/lib/dialog-manager/src/nested-strategy/base');

	const OPEN_PARENT_TIMEOUT = 2000;

	/**
	 * @class ChannelCommentsNestedStrategy
	 *
	 * Raises the channel of a post under the comment chat being opened, so that going back from
	 * the thread leads to the channel and not straight to wherever the thread was opened from.
	 *
	 * The channel is opened by re-entering the general open method with nested strategies off:
	 * that flag is what rules recursion out. A channel that itself lives inside a collab comes up
	 * without the tab navigation of that collab — a named and accepted consequence.
	 *
	 * Only a caller that declares the parent in the options of the open gets the channel raised.
	 * Opening the very same comment chat by its address alone — a push, a deep link — stays a
	 * single screen, even though the model would have answered the parent by this point.
	 */
	class ChannelCommentsNestedStrategy extends BaseNestedStrategy
	{
		/**
		 * @param {DialogHelper|null} dialogHelper
		 * @param {NestedStrategyFacts} facts
		 * @return {boolean}
		 */
		shouldApply(dialogHelper, facts)
		{
			return facts.isChannelComment && facts.parentChatIdFromOptions > 0;
		}

		/**
		 * @param {DialogHelper|null} dialogHelper
		 * @param {NestedStrategyFacts} facts
		 * @return {Promise<void>}
		 */
		async execute(dialogHelper, facts)
		{
			const parentDialogId = facts.parentDialogId ?? `chat${facts.parentChatIdFromOptions}`;

			const dialogManager = serviceLocator.get('dialog-manager');
			if (!dialogManager)
			{
				return;
			}

			// The screen the thread was opened from: entering a thread from its own parent leaves that
			// parent right under it, and raising a second copy of it is what the reader sees as the chat
			// opening twice. The registry answers this at once and holds while the screen does; the
			// visibility flag is cleared when the thread closes and nothing claims it back on the way
			// out, so from the second entry on it would report the parent as gone.
			const screenBelow = dialogManager.getLastOpenDialog?.();
			if (screenBelow && String(screenBelow.getDialogId()) === String(parentDialogId))
			{
				return;
			}

			const isParentVisible = await VisibilityManager.getInstance().checkIsDialogVisible({
				dialogId: parentDialogId,
			});
			if (isParentVisible)
			{
				return;
			}

			// The timeout ends the wait for the parent and not the open itself: that one keeps
			// running. The flag is what the manager asks right before the parent would reach the
			// screen, so a channel answering late is dropped instead of landing over the thread.
			let isWaitForParentOver = false;
			const openParentPromise = dialogManager.openDialog({
				dialogId: parentDialogId,
				skipNestedStrategy: true,
				// the refusal of the parent belongs to this chain alone: without an answer of
				// its own the standard toast would land over the thread that opened fine
				onOpenError: () => true,
				shouldCancelOpen: () => isWaitForParentOver,
			});

			try
			{
				// on timeout the manager logs the error and opens the thread anyway: only the chain
				// back degrades, the thread itself is never held hostage to the parent
				await withTimeout(openParentPromise, OPEN_PARENT_TIMEOUT);
			}
			finally
			{
				isWaitForParentOver = true;
			}
		}
	}

	module.exports = { ChannelCommentsNestedStrategy };
});
