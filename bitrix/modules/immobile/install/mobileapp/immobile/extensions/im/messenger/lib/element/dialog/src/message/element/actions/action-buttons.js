/**
 * @module im/messenger/lib/element/dialog/message/element/actions/action-buttons
 */
jn.define('im/messenger/lib/element/dialog/message/element/actions/action-buttons', (require, exports, module) => {
	const { Feature } = require('im/messenger/lib/feature');
	const { Icon } = require('assets/icons');
	const { Color } = require('tokens');
	const { MessageActionType } = require('im/messenger/const');

	// The waiting of the repeat is the dimmed button of the panel, without any movement: the only
	// value the contract of the button gives us is the color, and a blinking timer would mean
	// redrawing the message through the native bridge on every cycle.
	const ActionTint = Object.freeze({
		active: Color.accentMainPrimaryalt.toHex(),
		neutral: Color.chatOtherCopilot2.toHex(),
		waiting: Color.chatOtherCopilot2.toHex(0.6),
	});

	/**
	 * @class ActionButtons
	 */
	class ActionButtons
	{
		#isLiked;
		#isDisliked;
		#isRegenerateAvailable;
		#isRegenerateWaiting;

		/**
		 * @param {object} options
		 * @param {boolean} options.isLiked
		 * @param {boolean} options.isDisliked
		 * @param {boolean} options.isRegenerateAvailable verdict of the display rule for this answer,
		 *   ready-made: the panel knows nothing about the chat it belongs to
		 * @param {boolean} [options.isRegenerateWaiting] whether the repeat of this answer is being
		 *   waited for: the color of the waiting comes from the lock and lives nowhere else
		 */
		constructor({ isLiked, isDisliked, isRegenerateAvailable, isRegenerateWaiting = false })
		{
			this.#isLiked = isLiked;
			this.#isDisliked = isDisliked;
			this.#isRegenerateAvailable = isRegenerateAvailable;
			this.#isRegenerateWaiting = isRegenerateWaiting;
		}

		/**
		 * @param {object} options
		 * @param {boolean} options.isLiked
		 * @param {boolean} options.isDisliked
		 * @param {boolean} options.isRegenerateAvailable
		 * @param {boolean} [options.isRegenerateWaiting]
		 * @return {ActionButtons}
		 */
		static create(options)
		{
			return new ActionButtons(options);
		}

		/**
		 * @return {MessageFooterActionButton[]}
		 */
		toMessageFormat()
		{
			if (!Feature.isMessageActionsSupported || !Feature.isBitrixGptV2Available)
			{
				return [];
			}

			return [
				this.#getCopyButton(),
				...(this.#isRegenerateAvailable ? [this.#getRegenerateButton()] : []),
				...(Feature.isAiAssistantFeedbackAvailable ? [this.#getLikeButton(), this.#getDislikeButton()] : []),
				this.#getForwardButton(),
			];
		}

		/**
		 * @return {MessageFooterActionButton}
		 */
		#getCopyButton()
		{
			return {
				id: MessageActionType.copy,
				iconName: Icon.COPY.getIconName(),
				tint: ActionTint.neutral,
			};
		}

		/**
		 * @return {MessageFooterActionButton}
		 */
		#getRegenerateButton()
		{
			return {
				id: MessageActionType.regenerate,
				iconName: Icon.REFRESH.getIconName(),
				tint: this.#isRegenerateWaiting ? ActionTint.waiting : ActionTint.neutral,
			};
		}

		/**
		 * @return {MessageFooterActionButton}
		 */
		#getLikeButton()
		{
			const iconName = this.#isLiked ? Icon.SOLID_LIKE.getIconName() : Icon.LIKE.getIconName();
			const tint = this.#isLiked ? ActionTint.active : ActionTint.neutral;

			return {
				id: MessageActionType.like,
				iconName,
				tint,
			};
		}

		/**
		 * @return {MessageFooterActionButton}
		 */
		#getDislikeButton()
		{
			const iconName = this.#isDisliked ? Icon.SOLID_DISIKE.getIconName() : Icon.DISLIKE.getIconName();
			const tint = this.#isDisliked ? ActionTint.active : ActionTint.neutral;

			return {
				id: MessageActionType.dislike,
				iconName,
				tint,
			};
		}

		/**
		 * @return {MessageFooterActionButton}
		 */
		#getForwardButton()
		{
			return {
				id: MessageActionType.forward,
				iconName: Icon.FORWARD.getIconName(),
				tint: ActionTint.neutral,
			};
		}
	}

	module.exports = { ActionButtons };
});
